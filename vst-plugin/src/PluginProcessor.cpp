#include "PluginProcessor.h"

#include "PluginEditor.h"

AlloyControllerProcessor::AlloyControllerProcessor()
: AudioProcessor(BusesProperties().withOutput("Output",
                                              juce::AudioChannelSet::stereo(),
                                              true)),
  apvts(*this, nullptr, "AlloyController", makeParameterLayout())
{
}

juce::AudioProcessorValueTreeState::ParameterLayout
AlloyControllerProcessor::makeParameterLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;

    // ⚠️ One placeholder parameter so the skeleton has a valid layout and the
    // host has something to show. Replaced wholesale by the generated union of
    // both modules' parameters — see the note in the header.
    layout.add(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID{"placeholder", 1},
        "Placeholder",
        juce::NormalisableRange<float>{0.0f, 1.0f},
        0.0f));

    return layout;
}

void AlloyControllerProcessor::prepareToPlay(double, int)
{
    // Nothing to prepare: no DSP, no allocation, no sample-rate-dependent state.
    // The MIDI sender thread is started when a port is opened, not here.
}

bool AlloyControllerProcessor::isBusesLayoutSupported(
    const BusesLayout& layouts) const
{
    // One stereo output that only ever carries silence. Accepting just this
    // keeps hosts from probing arrangements that would imply we process audio.
    return layouts.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
}

void AlloyControllerProcessor::processBlock(juce::AudioBuffer<float>& buffer,
                                            juce::MidiBuffer&         midi)
{
    juce::ScopedNoDenormals noDenormals;

    // Silence, always. This plugin is a control surface; the engine lives in
    // the firmware and in VCV.
    buffer.clear();

    // ⚠️ Host note events arrive here and are destined for the module's MIDI
    // port — but they must not be written from this thread. They go onto a
    // lock-free FIFO drained by the sender thread, which is why host-forwarded
    // notes are quantised to the block boundary (±1 buffer). That is inherent
    // to the arrangement and fine for a control surface; it is not fine for a
    // hard-timed sequencer, and the manual should say so.
    juce::ignoreUnused(midi);
}

juce::AudioProcessorEditor* AlloyControllerProcessor::createEditor()
{ return new AlloyControllerEditor(*this); }

void AlloyControllerProcessor::getStateInformation(juce::MemoryBlock& destData)
{
    // ⚠️ Interim: the APVTS tree only. The shipping format is the same CC-pair
    // payload as a PATCH_DUMP, which makes session recall and the existing
    // `.syx` export one format — plus this instance's *binding* (module,
    // channel, last port), without which a two-instance session cannot reopen
    // with each instance still pointing at its own module.
    if(auto xml = apvts.copyState().createXml())
        copyXmlToBinary(*xml, destData);
}

void AlloyControllerProcessor::setStateInformation(const void* data,
                                                   int         sizeInBytes)
{
    if(auto xml = getXmlFromBinary(data, sizeInBytes))
        if(xml->hasTagName(apvts.state.getType()))
            apvts.replaceState(juce::ValueTree::fromXml(*xml));

    // The plugin must load and show its UI with **no device connected** — a
    // session opened away from the hardware cannot fail to instantiate.
}

// The factory the wrappers call.
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{ return new AlloyControllerProcessor(); }
