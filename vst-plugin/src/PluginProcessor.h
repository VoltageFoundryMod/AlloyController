#pragma once

#include <juce_audio_processors/juce_audio_processors.h>

#include <atomic>

#include "MidiLink.h"
#include "ParamBridge.h"

/**
 * The Alloy Controller plugin — a control surface, not an instrument.
 *
 * It renders no audio of its own. It is registered as an **effect** and sits on
 * an audio track as an insert, passing its input through untouched.
 *
 * ⚠️ Pass-through, not silence. An earlier revision registered as `kInstrument`
 * and cleared the buffer every block, which is correct for something that
 * occupies a track of its own and catastrophic for an insert: dropped onto an
 * audio track it would mute it. `processBlock()` below therefore leaves the
 * buffer alone, and the reason is recorded here because "clear the buffer, we
 * make no sound" is the obvious-looking change that would break it.
 *
 * What it does:
 *
 *   • exposes all 125 parameters of both modules as host-automatable
 *     parameters (see ParamBridge.h for why they are normalised positions),
 *   • owns the module's MIDI port directly — the DAW is not in the MIDI path,
 *   • converts automation into thinned CC, and CC feedback back into parameter
 *     values, without the two chasing each other,
 *   • serialises the patch and this instance's binding into the session.
 *
 * ── The three producers of a parameter change ────────────────────────────────
 *
 * A value can move for three reasons, and all three have to land in the same
 * place without looping:
 *
 *   1. **The host's automation lane.** `timerCallback()` notices the changed
 *      parameter, emits CC to the module, and synthesises the same CC *inbound*
 *      to the WebView so the panel follows — exactly as if the module had
 *      reported it, which means no new UI code.
 *   2. **The plugin's own GUI.** The page sends CC through the native
 *      transport; `observeOutgoingCC()` snoops it, updates the host parameter,
 *      and records the byte as already-sent so the timer does not send it
 *      again. Gesture boundaries arrive separately — see `paramGesture()`.
 *   3. **A knob on the hardware.** Inbound CC updates the host parameter by the
 *      same path, and is likewise recorded as already-sent so nothing is
 *      echoed back to the module.
 *
 * The single mechanism that keeps all three from feeding back is `lastSentCC` —
 * the CC byte each parameter was last known to agree with. Nothing is written
 * to the wire unless a parameter's CC differs from it.
 *
 * See references/AlloyFlux-VST-Controller.md. The threading rule from that
 * document holds here and is not negotiable: **no blocking I/O on the audio
 * thread, ever.**
 */
class AlloyControllerProcessor final : public juce::AudioProcessor,
                                       private juce::Timer
{
  public:
    AlloyControllerProcessor();
    ~AlloyControllerProcessor() override;

    void prepareToPlay(double sampleRate,
                       int    maximumExpectedSamplesPerBlock) override;
    void releaseResources() override {}
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    bool isBusesLayoutSupported(const BusesLayout&) const override;

    juce::AudioProcessorEditor* createEditor() override;
    bool                        hasEditor() const override { return true; }

    const juce::String getName() const override { return JucePlugin_Name; }

    // Accepts MIDI so host note events can be forwarded to the module. Kept on
    // the effect build deliberately: hosts differ on whether they will route
    // MIDI to an insert, and the ones that will should be able to.
    //
    // Produces none: VST3 will not carry our SysEx, so the plugin writes to the
    // port itself rather than handing events back to the host.
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }

    double getTailLengthSeconds() const override { return 0.0; }

    int                getNumPrograms() override { return 1; }
    int                getCurrentProgram() override { return 0; }
    void               setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void               changeProgramName(int, const juce::String&) override {}

    void getStateInformation(juce::MemoryBlock&) override;
    void setStateInformation(const void*, int) override;

    juce::AudioProcessorValueTreeState& state() { return apvts; }
    MidiLink&                           midi() { return link; }

    // ── The editor's seam ────────────────────────────────────────────────────
    // Everything the WebView can ask of the native side. All message-thread
    // only; the editor is the sole caller.

    /**
     * A drag started or ended on the page.
     *
     * ⚠️ This is what makes "click Automate, then click a control" work. A host
     * latches onto the parameter that reports a *gesture*, not onto one whose
     * value merely changed — which is why a plugin with a perfectly good
     * parameter list can still look unautomatable. Without the begin/end pair
     * crossing the bridge there is nothing for the host to latch onto.
     */
    void paramGesture(const juce::String& id, bool begin);

    /** Bytes the page wants on the wire. Snooped for parameter changes on the
     *  way past — see `observeOutgoingCC()`. */
    void sendFromEditor(const juce::uint8* data, int numBytes);

    /** Which module this instance drives, and on which channel. The page knows
     *  (it has spoken to the module); the native side needs it because the same
     *  CC number means different things in the two modules. */
    void         setBinding(const juce::String& module, int channel);
    juce::String boundModule() const { return module; }
    int          boundChannel() const { return channel; }

    /** One complete MIDI message. */
    using RawMessage = std::vector<juce::uint8>;

    /**
     * Messages the page should see, delivered as a batch. Set by the editor.
     *
     * ⚠️ A batch and not one call per message, because each call is a JSON
     * round trip across the WebView's IPC boundary. The scan runs at 128 Hz and
     * a multi-lane automation pass changes many parameters per tick, so
     * per-message delivery would put thousands of round trips a second through
     * that boundary and starve the page's own main thread — the panel would
     * stop repainting exactly when it has the most to show. One tick is one
     * message.
     */
    std::function<void(const std::vector<RawMessage>&)> onMidiToEditor;

  private:
    void timerCallback() override;

    /** Snoop a CC the page is sending: update the matching host parameter and
     *  mark the byte as already on the wire. */
    void observeOutgoingCC(int channel, int ccNumber, int ccValue);

    /** A CC that arrived from the module. Same as above, plus it reaches the
     *  page as ordinary inbound MIDI. */
    void handleIncoming(const juce::uint8* data, int numBytes);

    /** Apply a CC value to the parameter that owns it, without letting it be
     *  sent straight back out. Returns the parameter index, or -1. */
    int applyCC(int ccNumber, int ccValue, bool notifyHost);

    /** Index of the parameter owning `cc` in the currently bound module. */
    int paramForCC(int ccNumber) const;

    /** The CC byte a parameter's current position corresponds to. */
    int currentCC(int index) const;

    juce::AudioProcessorValueTreeState apvts;
    MidiLink                           link;

    // Resolved once at construction: getParameter() by string on every timer
    // tick, 125 parameters at 128 Hz, is a lot of hashing for nothing.
    std::vector<juce::RangedAudioParameter*> params;

    /**
     * The CC byte each parameter is known to agree with, or -1 for "never
     * sent". The whole echo-suppression and thinning mechanism.
     *
     * ⚠️ Message thread only. The timer, the editor's sends and the inbound
     * handler all run there — the audio thread never touches it, which is why
     * it needs no synchronisation and must not grow a path that does.
     */
    std::vector<int> lastSentCC;

    juce::String module  = "flux";
    int          channel = 1;

    /**
     * Whether the host's transport is rolling, sampled in `processBlock()`.
     *
     * ⚠️ This is not a nicety — it decides who owns a parameter right now.
     * While the transport plays, an automation lane owns every parameter it
     * covers, and anything else that writes one is fighting it. In particular
     * `setValueNotifyingHost()` means "the user just grabbed this control", and
     * a host that hears it mid-playback treats the lane as overridden and stops
     * applying it. See `handleIncoming()`.
     *
     * Written on the audio thread, read on the message thread, so it is atomic
     * and is never anything more than a hint — a block either side of the true
     * transport edge costs nothing.
     */
    std::atomic<bool> transportPlaying{false};

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AlloyControllerProcessor)
};
