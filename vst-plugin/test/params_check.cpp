/**
 * Host check for the plugin's parameter layer (M48).
 *
 * `make vst-params-check`. Builds against JUCE but instantiates no plugin and
 * opens no MIDI port, so it runs anywhere the plugin builds.
 *
 * What it is actually defending, in order of how expensive the bug would be:
 *
 *   1. **Every parameter reaches the host.** The failure that prompted all of
 *      this was a parameter list of one entry called "placeholder": the plugin
 *      loaded, the window looked right, and nothing could be automated. A count
 *      is a crude test and it is exactly the one that would have caught it.
 *
 *   2. **Position → CC → position is stable.** Everything downstream assumes a
 *      value the module echoes back lands on the same parameter value it left
 *      from. If it does not, the echo-suppression shadow in the processor never
 *      settles and a knob crawls on its own — a symptom that looks like a MIDI
 *      problem and is not.
 *
 *   3. **Discrete bands round-trip to their own floor.** A choice parameter
 *      spans a range of CC values but only ever emits the bottom of its band.
 *
 *   4. **Ids are unique and namespaced.** They are hashed into VST3 ParamIDs,
 *      so a collision silently merges two automation lanes.
 */

#include <juce_audio_processors/juce_audio_processors.h>

#include "../src/ParamBridge.h"

#include <cstdio>
#include <set>

namespace
{
int failures = 0;

void check(bool ok, const juce::String& what)
{
    if(ok)
        return;
    std::printf("  FAIL  %s\n", what.toRawUTF8());
    ++failures;
}

/**
 * The smallest processor an APVTS will attach to.
 *
 * The list is checked through a real `AudioProcessorValueTreeState` rather than
 * by reading the ParameterLayout, which exposes no way to enumerate itself —
 * and this is the better test regardless: it is the same registration path the
 * plugin uses, so a parameter the layout builds but the APVTS rejects is caught
 * here rather than in somebody's DAW.
 */
struct Host final : public juce::AudioProcessor
{
    Host() : apvts(*this, nullptr, "check", alloy::makeParameterLayout()) {}

    const juce::String getName() const override { return "check"; }
    void               prepareToPlay(double, int) override {}
    void               releaseResources() override {}
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override {}
    juce::AudioProcessorEditor* createEditor() override { return nullptr; }
    bool                        hasEditor() const override { return false; }
    bool                        acceptsMidi() const override { return false; }
    bool                        producesMidi() const override { return false; }
    double             getTailLengthSeconds() const override { return 0.0; }
    int                getNumPrograms() override { return 1; }
    int                getCurrentProgram() override { return 0; }
    void               setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void               changeProgramName(int, const juce::String&) override {}
    void               getStateInformation(juce::MemoryBlock&) override {}
    void               setStateInformation(const void*, int) override {}

    juce::AudioProcessorValueTreeState apvts;
};
} // namespace

int main()
{
    juce::ScopedJuceInitialiser_GUI juceInit;

    std::printf("Alloy Controller parameter check\n");

    // ── 1. The list ──────────────────────────────────────────────────────────
    // The count is not hardcoded against a number typed here: it is checked
    // against the generated table, so adding a parameter to params.json moves
    // both together. What is being tested is that every row the table declares
    // is actually *registered* — built into a layout is not the same thing.
    Host host;

    const int registered = host.getParameters().size();

    std::printf("  %d in the generated table, %d registered\n",
                (int)alloy::kParamSpecCount,
                registered);

    check(registered == (int)alloy::kParamSpecCount,
          "host sees " + juce::String(registered) + " parameters, table "
              "has " + juce::String((int)alloy::kParamSpecCount));

    check(alloy::kParamSpecCount > 100,
          "suspiciously few parameters - is the table still a "
          "placeholder?");

    // Every id the processor looks up at runtime has to resolve. It caches
    // these pointers once at construction and would otherwise carry a null
    // for the rest of the session.
    for(int i = 0; i < (int)alloy::kParamSpecCount; ++i)
        check(host.apvts.getParameter(alloy::kParamSpecs[i].id) != nullptr,
              juce::String(alloy::kParamSpecs[i].id)
                  + ": not registered under its own id");

    // ── 2/3. Round trips ─────────────────────────────────────────────────────
    for(int i = 0; i < (int)alloy::kParamSpecCount; ++i)
    {
        const auto&        s = alloy::kParamSpecs[i];
        const juce::String id(s.id);

        if(s.kind == alloy::ParamKind::Choice)
        {
            for(int o = 0; o < (int)s.numOptions; ++o)
            {
                const int floor = (int)s.options[o].ccMin;

                // Every value inside the band has to resolve to this option,
                // and the option's own floor has to be inside it.
                check(alloy::optionForCC(s, floor) == o,
                      id + ": option " + juce::String(o)
                          + " does not contain its own ccMin");

                check(alloy::optionForCC(s, (int)s.options[o].ccMax) == o,
                      id + ": option " + juce::String(o)
                          + " does not contain its own ccMax");
            }

            // Bands must be ordered and must not overlap. Overlap is the
            // dangerous one: `optionForCC` returns the first match, so two
            // bands claiming the same byte make a round trip land on whichever
            // was declared first and the parameter jumps under the user.
            for(int o = 0; o < (int)s.numOptions; ++o)
            {
                check(s.options[o].ccMin <= s.options[o].ccMax,
                      id + ": option " + juce::String(o) + " is inverted");

                if(o > 0)
                    check(s.options[o].ccMin > s.options[o - 1].ccMax,
                          id + ": options " + juce::String(o - 1) + " and "
                              + juce::String(o) + " overlap");
            }

            // ⚠️ Deliberately NOT a check that the bands cover all 128 values.
            // Alloy Flux's `scale` is a 15-entry quantizer table of one-wide
            // bands, so CC 15-127 belong to no option at all — and that is
            // correct: those bytes are meaningless for that parameter, and
            // `optionForCC` returning -1 is what makes the processor ignore
            // them rather than snap the scale to something arbitrary.

            continue;
        }

        // Continuous: every CC in the parameter's sub-range must survive
        // cc → position → cc unchanged.
        for(int cc = (int)s.ccLo; cc <= (int)s.ccHi; ++cc)
        {
            const float pos  = alloy::ccToPos(s, cc);
            const int   back = alloy::posToCC(s, pos);
            check(back == cc,
                  id + ": CC " + juce::String(cc) + " round-trips to "
                      + juce::String(back));
        }

        // The default has to be inside the range, not merely finite: a default
        // position outside 0–1 is how a parameter boots to a value its own
        // slider cannot reach.
        check(s.defaultPos >= 0.0f && s.defaultPos <= 1.0f,
              id + ": default position " + juce::String(s.defaultPos)
                  + " is outside 0–1");

        // The readout must be a number and not "nan" — a log parameter whose
        // min is zero produces one, and it reaches the host's lane.
        const auto shown = alloy::formatPos(s, s.defaultPos);
        check(!shown.containsIgnoreCase("nan"),
              id + ": default reads as \"" + shown + "\"");
    }

    // ── 4. Ids ───────────────────────────────────────────────────────────────
    std::set<juce::String> ids;
    for(int i = 0; i < (int)alloy::kParamSpecCount; ++i)
    {
        const juce::String id(alloy::kParamSpecs[i].id);

        check(ids.insert(id).second, "duplicate parameter id: " + id);
        check(id.contains("."),
              id + ": not namespaced — the two modules reuse CC numbers, so an "
                   "un-namespaced id will collide");
        check(alloy::indexForId(id) == i, id + ": does not resolve to itself");
    }

    if(failures == 0)
        std::printf("  OK\n");
    else
        std::printf("  %d failure(s)\n", failures);

    return failures == 0 ? 0 : 1;
}
