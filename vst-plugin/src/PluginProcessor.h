#pragma once

#include <juce_audio_processors/juce_audio_processors.h>

/**
 * The Alloy Controller plugin — a control surface, not an instrument.
 *
 * It renders no audio. The stereo output exists only so the plugin can register
 * as `kInstrument` and land on a MIDI track in every host; `processBlock()`
 * clears it every time.
 *
 * What it *does* do, or will once the pieces below land:
 *
 *   • exposes every parameter in `params.json` as a host-automatable parameter,
 *   • owns the module's MIDI port directly (the DAW is not in the MIDI path),
 *   • forwards host note events to that port alongside its own CC and SysEx,
 *   • serialises the patch into the session.
 *
 * See references/AlloyFlux-VST-Controller.md. The threading rule from that
 * document holds here and is not negotiable: **no blocking I/O on the audio
 * thread, ever.** MIDI is written from a dedicated sender thread fed by a
 * lock-free FIFO, the same discipline as the firmware's control→audio
 * publishing.
 */
class AlloyControllerProcessor final : public juce::AudioProcessor
{
  public:
    AlloyControllerProcessor();
    ~AlloyControllerProcessor() override = default;

    void prepareToPlay(double sampleRate,
                       int    maximumExpectedSamplesPerBlock) override;
    void releaseResources() override {}
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    bool isBusesLayoutSupported(const BusesLayout&) const override;

    juce::AudioProcessorEditor* createEditor() override;
    bool                        hasEditor() const override { return true; }

    const juce::String getName() const override { return JucePlugin_Name; }

    // Accepts MIDI so host note events can be forwarded to the module. Produces
    // none: VST3 will not carry our SysEx, so the plugin writes to the port
    // itself rather than handing events back to the host.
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

  private:
    /**
     * ⚠️ Placeholder. The real layout is generated from `params.json` by a new
     * emitter in `tools/gen_params.py`, alongside the C++, TypeScript and
     * Markdown ones, so the plugin's parameter list cannot fall out of step
     * with the firmware's CC table.
     *
     * Two decisions that emitter has to honour, both recorded in the design doc
     * because they are expensive to change after a release:
     *
     *   • The list is the **static union of both modules**, namespaced
     *     `flux.<name>` / `coil.<name>`. A VST3 parameter list is fixed at
     *     instantiation, and the same CC number means different things in the
     *     two modules, so they cannot be merged.
     *   • Parameter IDs are those namespaced names. JUCE hashes them into
     *     VST3's uint32 ParamIDs, which makes them stable across releases —
     *     and makes **renaming a parameter in params.json a breaking change**
     *     that silently detaches every saved automation lane.
     */
    static juce::AudioProcessorValueTreeState::ParameterLayout
    makeParameterLayout();

    juce::AudioProcessorValueTreeState apvts;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AlloyControllerProcessor)
};
