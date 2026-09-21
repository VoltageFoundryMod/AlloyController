#include "PluginProcessor.h"

#include "PluginEditor.h"

#include <algorithm>

namespace
{
/**
 * How often the parameter scan runs, in Hz.
 *
 * ⚠️ Matched to the firmware's `kControlRate`. The module samples its controls
 * 128 times a second and a CC is seven bits, so an automation lane drawn as a
 * smooth ramp produces a new float every audio block of which almost all are
 * bytes the module would discard. Scanning at the rate the module can actually
 * absorb is the thinning: it costs one comparison per parameter per tick and
 * is the difference between a twenty-lane automation pass working and choking
 * the wire.
 */
constexpr int kScanRateHz = 128;
} // namespace

AlloyControllerProcessor::AlloyControllerProcessor()
: AudioProcessor(
      BusesProperties()
          .withInput("Input", juce::AudioChannelSet::stereo(), true)
          .withOutput("Output", juce::AudioChannelSet::stereo(), true)),
  apvts(*this, nullptr, "AlloyController", alloy::makeParameterLayout())
{
    params.reserve(alloy::kParamSpecCount);
    for(int i = 0; i < (int)alloy::kParamSpecCount; ++i)
        params.push_back(apvts.getParameter(alloy::kParamSpecs[i].id));

    // -1 is "never sent", which is what makes the first tick after a port opens
    // push the whole patch rather than nothing.
    lastSentCC.assign(alloy::kParamSpecCount, -1);

    link.onReceive
        = [this](const juce::uint8* d, int n) { handleIncoming(d, n); };

    startTimerHz(kScanRateHz);
}

AlloyControllerProcessor::~AlloyControllerProcessor()
{
    // Before the MidiLink goes: its inbound callback closes over `this`.
    stopTimer();
    link.onReceive = nullptr;
}

void AlloyControllerProcessor::prepareToPlay(double, int)
{
    // Nothing to prepare: no DSP, no allocation, no sample-rate-dependent
    // state. The MIDI sender thread runs from construction, not from here —
    // the plugin must work with its window open and the transport stopped.
}

bool AlloyControllerProcessor::isBusesLayoutSupported(
    const BusesLayout& layouts) const
{
    // An insert has to accept whatever the track it lands on is. Mono and
    // stereo, in matching out — anything else would make a host refuse to
    // instantiate it on a perfectly ordinary track.
    const auto& out = layouts.getMainOutputChannelSet();

    if(out != juce::AudioChannelSet::mono()
       && out != juce::AudioChannelSet::stereo())
        return false;

    return layouts.getMainInputChannelSet() == out;
}

void AlloyControllerProcessor::processBlock(juce::AudioBuffer<float>& buffer,
                                            juce::MidiBuffer&         midi)
{
    juce::ScopedNoDenormals noDenormals;

    // Who owns a parameter right now. See the field's declaration: while the
    // transport rolls, automation lanes do, and nothing else may write one.
    if(auto* head = getPlayHead())
        if(const auto pos = head->getPosition())
            transportPlaying.store(pos->getIsPlaying(),
                                   std::memory_order_relaxed);

    // ⚠️ The buffer is deliberately untouched. This is an insert effect: the
    // audio on the track flows through it. Clearing it here — which looks
    // right for a plugin that "makes no sound" — would silence the track it is
    // dropped on.
    //
    // Only the channels the host gave us beyond our input need clearing, which
    // for a matched in/out layout is none.
    for(int ch = getTotalNumInputChannels(); ch < getTotalNumOutputChannels();
        ++ch)
        buffer.clear(ch, 0, buffer.getNumSamples());

    // Host note events go straight onto the FIFO — `MidiLink::send()` only
    // writes into a lock-free queue, so this stays safe on the audio thread.
    // The module hears them merged with our own CC and SysEx.
    //
    // Notes only: a CC arriving from the host track would collide with the
    // parameter layer, which already owns every CC the module understands.
    for(const auto meta : midi)
    {
        const auto m = meta.getMessage();
        if(m.isNoteOnOrOff() || m.isPitchWheel() || m.isChannelPressure()
           || m.isAftertouch())
            link.send(m);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Parameters ⇄ CC
// ─────────────────────────────────────────────────────────────────────────────

int AlloyControllerProcessor::paramForCC(int ccNumber) const
{
    for(int i = 0; i < (int)alloy::kParamSpecCount; ++i)
    {
        const auto& s = alloy::kParamSpecs[i];
        // ⚠️ Scoped to the bound module. The two modules reuse CC numbers for
        // different controls — CC 74 is AlloyFlux's Cutoff and Alloy Coil's
        // Feedback LPF — so an unscoped lookup would move the wrong parameter
        // in the half that is inert.
        if(s.cc == ccNumber && module == juce::String(s.module))
            return i;
    }
    return -1;
}

int AlloyControllerProcessor::currentCC(int index) const
{
    const auto& s = alloy::kParamSpecs[index];
    auto*       p = params[(size_t)index];

    if(p == nullptr)
        return -1;

    if(s.kind == alloy::ParamKind::Choice)
    {
        // A choice's wire value is the bottom of its band, which is what the
        // module's own menus send and what a round trip therefore returns.
        const auto* choice = dynamic_cast<juce::AudioParameterChoice*>(p);
        const int   idx    = choice != nullptr ? choice->getIndex() : 0;
        return idx >= 0 && idx < (int)s.numOptions ? (int)s.options[idx].ccMin
                                                   : -1;
    }

    return alloy::posToCC(s, p->getValue());
}

void AlloyControllerProcessor::timerCallback()
{
    // ⚠️ Deliberately NOT gated on a MIDI port being open. This loop does two
    // jobs — it puts CC on the wire *and* it is the only thing that moves the
    // on-screen panel under automation. Returning early when no module is
    // connected used to kill both, so a session opened away from the hardware
    // showed a panel frozen while its lanes played.
    const bool wired = link.isOutputOpen();

    // Collected across the whole scan and handed over once. See onMidiToEditor.
    std::vector<RawMessage> toPage;

    for(int i = 0; i < (int)alloy::kParamSpecCount; ++i)
    {
        const auto& s = alloy::kParamSpecs[i];

        // The inactive module's half is inert. Sending it would put the other
        // module's CC map on the wire.
        if(module != juce::String(s.module))
            continue;

        const int cc = currentCC(i);
        if(cc < 0 || cc == lastSentCC[(size_t)i])
            continue;

        lastSentCC[(size_t)i] = cc;

        const auto msg = juce::MidiMessage::controllerEvent(channel, s.cc, cc);

        if(wired)
            link.send(msg);

        // The panel follows by hearing the CC it would have heard from the
        // module. That is the whole reason the page needs no automation code:
        // its existing `onCC` listeners move the control, and
        // `shouldIgnoreInbound` already guards the return trip.
        toPage.emplace_back(msg.getRawData(),
                            msg.getRawData() + msg.getRawDataSize());
    }

    if(!toPage.empty() && onMidiToEditor != nullptr)
        onMidiToEditor(toPage);
}

int AlloyControllerProcessor::applyCC(int  ccNumber,
                                      int  ccValue,
                                      bool notifyHost)
{
    const int i = paramForCC(ccNumber);
    if(i < 0 || params[(size_t)i] == nullptr)
        return -1;

    const auto& s = alloy::kParamSpecs[i];
    auto*       p = params[(size_t)i];

    float norm   = 0.0f;
    int   shadow = ccValue;

    if(s.kind == alloy::ParamKind::Choice)
    {
        const int opt = alloy::optionForCC(s, ccValue);
        if(opt < 0)
            return -1;
        norm = s.numOptions > 1 ? (float)opt / (float)(s.numOptions - 1) : 0.0f;

        // ⚠️ The shadow records the band's *floor*, not the byte that arrived.
        // A discrete parameter occupies a range of CC values but the timer only
        // ever emits the floor, so shadowing the raw byte would leave the two
        // permanently unequal — and the timer would re-send the same option
        // 128 times a second for as long as the plugin was open.
        shadow = (int)s.options[opt].ccMin;
    }
    else
    {
        norm = alloy::ccToPos(s, ccValue);
    }

    // ⚠️ Recorded *before* the value is written. The timer compares against
    // this, so setting it first is what stops the change being sent straight
    // back out to the module that just reported it — a loop that shows up as a
    // knob crawling on its own.
    lastSentCC[(size_t)i] = shadow;

    if(notifyHost)
        p->setValueNotifyingHost(norm);
    else
        p->setValue(norm);

    return i;
}

void AlloyControllerProcessor::observeOutgoingCC(int ccChannel,
                                                 int ccNumber,
                                                 int ccValue)
{
    // A CC for a different channel is not this instance's module.
    if(ccChannel != channel)
        return;

    // notifyHost: this is the user's own hand on the page's control, so the
    // host should see it — that is what a record-armed automation lane writes.
    applyCC(ccNumber, ccValue, true);
}

void AlloyControllerProcessor::handleIncoming(const juce::uint8* data,
                                              int                numBytes)
{
    // Everything reaches the page unchanged: the discovery probe, the patch
    // dumps and the traffic monitor all live there and expect raw bytes.
    if(onMidiToEditor != nullptr)
        onMidiToEditor({RawMessage(data, data + numBytes)});

    if(numBytes != 3)
        return;

    const juce::MidiMessage m(data, numBytes);
    if(!m.isController() || m.getChannel() != channel)
        return;

    // ⚠️ **While the transport rolls, the lane owns the parameter and module
    // feedback must not touch it.** This is not about echo suppression — the
    // `lastSentCC` shadow already handles that — it is about what
    // `setValueNotifyingHost()` *means*. To a host it means "the user just
    // grabbed this control", and a host that hears it during playback treats
    // the lane as overridden and stops applying it. The module echoes its state
    // every 250 ms, so that override fired four times a second for as long as
    // the transport ran: the panel sat frozen and only a stop/restart, which
    // clears the override, moved it to the right value.
    //
    // The bytes have already reached the page above, so the panel still mirrors
    // a hardware knob turned mid-playback. Only the host parameter is left
    // alone, and only while the lane is driving it.
    if(transportPlaying.load(std::memory_order_relaxed))
        return;

    // Stopped: a hardware knob is the most recent edit, so the host parameter
    // follows it and a session stays in step with the panel.
    //
    // ⚠️ Notified without a surrounding gesture, deliberately. Module feedback
    // is a diff emitted every 250 ms, so a knob sweep arrives as four steps a
    // second — ample for mirroring a panel, and far too coarse to be worth
    // writing into an automation lane.
    applyCC(m.getControllerNumber(), m.getControllerValue(), true);
}

// ─────────────────────────────────────────────────────────────────────────────
// The editor's seam
// ─────────────────────────────────────────────────────────────────────────────

void AlloyControllerProcessor::paramGesture(const juce::String& id, bool begin)
{
    const int i = alloy::indexForId(id);
    if(i < 0 || params[(size_t)i] == nullptr)
        return;

    if(begin)
        params[(size_t)i]->beginChangeGesture();
    else
        params[(size_t)i]->endChangeGesture();
}

void AlloyControllerProcessor::sendFromEditor(const juce::uint8* data,
                                              int                numBytes)
{
    link.send(data, numBytes);

    // Snoop on the way past. The page's control path is unchanged — it sends
    // CC exactly as it does in a browser — and the host parameter follows from
    // here, which is why no component had to learn which shell it is in.
    if(numBytes == 3)
    {
        const juce::MidiMessage m(data, numBytes);
        if(m.isController())
            observeOutgoingCC(m.getChannel(),
                              m.getControllerNumber(),
                              m.getControllerValue());
    }
}

void AlloyControllerProcessor::setBinding(const juce::String& newModule,
                                          int                 newChannel)
{
    const bool changed = newModule != module || newChannel != channel;

    module  = newModule;
    channel = juce::jlimit(1, 16, newChannel);

    // A rebind invalidates every shadow: the CC numbers now mean something
    // else, and the next tick should push the whole patch to the new target
    // rather than assume the old one's bytes are still in place.
    if(changed)
        std::fill(lastSentCC.begin(), lastSentCC.end(), -1);
}

juce::AudioProcessorEditor* AlloyControllerProcessor::createEditor()
{ return new AlloyControllerEditor(*this); }

// ─────────────────────────────────────────────────────────────────────────────
// Session state
// ─────────────────────────────────────────────────────────────────────────────

void AlloyControllerProcessor::getStateInformation(juce::MemoryBlock& destData)
{
    auto tree = apvts.copyState();

    // ⚠️ Interim format: the APVTS tree, which recalls every parameter and is
    // enough for a session to reopen where it left off. The shipping format is
    // the same CC-pair payload as a PATCH_DUMP, which would make session recall
    // and the existing `.syx` export one format rather than two descriptions of
    // the same patch. Changing it is a state-compatibility break, so it wants
    // doing before anyone has sessions worth keeping.

    // Alongside the patch, this instance's *binding*. Without it a session with
    // two instances cannot reopen with each one still pointing at its own
    // module — which is why the active module cannot be read from the page's
    // localStorage here the way the browser build reads it.
    tree.setProperty("boundModule", module, nullptr);
    tree.setProperty("boundChannel", channel, nullptr);
    // Only the output. Inputs are not a choice — every port is listened on,
    // so there is nothing about them to restore.
    tree.setProperty("midiOut", link.outputIdentifier(), nullptr);

    if(auto xml = tree.createXml())
        copyXmlToBinary(*xml, destData);
}

void AlloyControllerProcessor::setStateInformation(const void* data,
                                                   int         sizeInBytes)
{
    auto xml = getXmlFromBinary(data, sizeInBytes);
    if(xml == nullptr || !xml->hasTagName(apvts.state.getType()))
        return;

    auto tree = juce::ValueTree::fromXml(*xml);
    apvts.replaceState(tree);

    setBinding(tree.getProperty("boundModule", "flux").toString(),
               (int)tree.getProperty("boundChannel", 1));

    // ⚠️ A failed open is not an error here. The plugin must load and show its
    // UI with **no device connected** — a session opened away from the
    // hardware, or on a machine where the port is called something else, cannot
    // fail to instantiate. The user repoints it from the page.
    link.openOutput(tree.getProperty("midiOut", "").toString());
    link.openAllInputs();
}

// The factory the wrappers call.
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{ return new AlloyControllerProcessor(); }
