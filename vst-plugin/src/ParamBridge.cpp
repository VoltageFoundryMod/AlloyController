#include "ParamBridge.h"

#include <cmath>
#include <limits>
#include <vector>

namespace
{
/** A generated `const char *` column that may legitimately be null. */
juce::String text(const char* s)
{
    return s != nullptr ? juce::String(juce::CharPointer_UTF8(s))
                        : juce::String();
}
} // namespace

namespace alloy
{

float posToValue(const ParamSpec& s, float pos)
{
    float t = juce::jlimit(0.0f, 1.0f, pos);
    if(s.skew != 1.0f && t > 0.0f)
        t = std::pow(t, s.skew);
    if(s.logScale)
        return s.dispMin * std::pow(s.dispMax / s.dispMin, t);
    return s.dispMin + t * (s.dispMax - s.dispMin);
}

float valueToPos(const ParamSpec& s, float value)
{
    float t = s.logScale ? std::log(value / s.dispMin)
                               / std::log(s.dispMax / s.dispMin)
                         : (value - s.dispMin) / (s.dispMax - s.dispMin);
    if(t <= 0.0f)
        return 0.0f;
    if(t >= 1.0f)
        return 1.0f;
    if(s.skew != 1.0f)
        t = std::pow(t, 1.0f / s.skew);
    return t;
}

int posToCC(const ParamSpec& s, float pos)
{
    const float t = juce::jlimit(0.0f, 1.0f, pos);
    return (int)std::lround(s.ccLo + t * (float)(s.ccHi - s.ccLo));
}

float ccToPos(const ParamSpec& s, int cc)
{
    const int span = s.ccHi - s.ccLo;
    if(span <= 0)
        return 0.0f;
    return juce::jlimit(0.0f, 1.0f, (float)(cc - s.ccLo) / (float)span);
}

int optionForCC(const ParamSpec& s, int cc)
{
    for(int i = 0; i < (int)s.numOptions; ++i)
        if(cc >= (int)s.options[i].ccMin && cc <= (int)s.options[i].ccMax)
            return i;
    return -1;
}

namespace
{
    /** Value → the number shown. Mirrors ParamDescriptor::toDisplay(). */
    float toDisplay(const ParamSpec& s, float value)
    {
        if(s.gainDb)
            return value > 0.0f ? 20.0f * std::log10(value)
                                : -std::numeric_limits<float>::infinity();
        return value;
    }

    float fromDisplay(const ParamSpec& s, float shown)
    { return s.gainDb ? std::pow(10.0f, shown / 20.0f) : shown; }
} // namespace

juce::String formatPos(const ParamSpec& s, float pos)
{
    const auto unit = (s.unit != nullptr && *s.unit != 0) ? " " + text(s.unit)
                                                          : juce::String();

    const float shown = toDisplay(s, posToValue(s, pos));

    // A zero gain is −inf dB, which is the honest bottom of the taper and has
    // to be rendered rather than let through toFixed as "-Infinity".
    if(!std::isfinite(shown))
        return (shown < 0 ? juce::String(juce::CharPointer_UTF8("\xe2\x88\x92"))
                          : juce::String())
               + "inf" + unit;

    return juce::String(shown, (int)s.digits) + unit;
}

float parsePos(const ParamSpec& s, const juce::String& str)
{
    const auto trimmed = str.trim();

    // A choice parameter's text is one of its labels; the host asks for those
    // through AudioParameterChoice and never reaches here, but a typed-in
    // string still has to resolve to something rather than to zero.
    if(s.kind == ParamKind::Choice)
    {
        for(int i = 0; i < (int)s.numOptions; ++i)
            if(trimmed.equalsIgnoreCase(text(s.options[i].label)))
                return ccToPos(s, s.options[i].ccMin);
        return 0.0f;
    }

    // "−inf dB" and "-inf" both mean the bottom of a gain taper.
    if(trimmed.containsIgnoreCase("inf"))
        return trimmed.startsWithChar('-')
                       || trimmed.startsWith(
                           juce::String(juce::CharPointer_UTF8("\xe2\x88\x92")))
                   ? 0.0f
                   : 1.0f;

    // getFloatValue() stops at the first non-numeric character, so a trailing
    // unit ("440 Hz") needs no stripping — but a leading typographic minus
    // does, since it is not the ASCII one the parser knows.
    const auto ascii = trimmed.replace(
        juce::String(juce::CharPointer_UTF8("\xe2\x88\x92")), "-");

    return valueToPos(s, fromDisplay(s, ascii.getFloatValue()));
}

int indexForId(const juce::String& id)
{
    for(int i = 0; i < (int)kParamSpecCount; ++i)
        if(id == kParamSpecs[i].id)
            return i;
    return -1;
}

juce::AudioProcessorValueTreeState::ParameterLayout makeParameterLayout()
{
    juce::AudioProcessorValueTreeState::ParameterLayout layout;

    // One group per module, so a host's parameter browser shows one collapsible
    // group each rather than ~150 flat rows. The category is folded into the
    // parameter's display name instead of becoming a third level: hosts vary
    // wildly in how deep a group tree they will render, and two levels is the
    // depth all of them handle.
    //
    // The groups come from kParamModules, which the generator writes from
    // modules.json, so a new module needs no edit here.
    std::vector<std::unique_ptr<juce::AudioProcessorParameterGroup>> groups;
    for(int m = 0; m < (int)kParamModuleCount; ++m)
        groups.push_back(std::make_unique<juce::AudioProcessorParameterGroup>(
            kParamModules[m].key, kParamModules[m].name, "|"));

    for(int i = 0; i < (int)kParamSpecCount; ++i)
    {
        const auto& s = kParamSpecs[i];

        // ⚠️ The version hint is 1 and must stay 1. JUCE folds it into the
        // hash that becomes the VST3 ParamID, so bumping it detaches every
        // automation lane saved against every parameter at once.
        const juce::ParameterID pid{s.id, 1};

        const auto shown = text(s.category) + " " + text(s.label);

        std::unique_ptr<juce::RangedAudioParameter> param;

        if(s.kind == ParamKind::Choice)
        {
            juce::StringArray choices;
            for(int o = 0; o < (int)s.numOptions; ++o)
                choices.add(text(s.options[o].label));

            param = std::make_unique<juce::AudioParameterChoice>(
                pid, shown, choices, (int)s.defaultOption);
        }
        else
        {
            // Range is position, not value — see the header. The readout is
            // what carries the engineering units.
            // The table has static storage duration, so a pointer into it
            // outlives every parameter that closes over it.
            const auto* sp = &s;

            param = std::make_unique<juce::AudioParameterFloat>(
                pid,
                shown,
                juce::NormalisableRange<float>{0.0f, 1.0f},
                s.defaultPos,
                juce::AudioParameterFloatAttributes{}
                    .withStringFromValueFunction([sp](float v, int)
                                                 { return formatPos(*sp, v); })
                    .withValueFromStringFunction([sp](const juce::String& t)
                                                 { return parsePos(*sp, t); })
                    .withLabel(text(s.unit)));
        }

        const juce::String mod(s.module);
        for(int m = 0; m < (int)kParamModuleCount; ++m)
            if(mod == kParamModules[m].key)
            {
                groups[(size_t)m]->addChild(std::move(param));
                break;
            }
        // The generator emits a group for every module it emits rows for.
        jassert(param == nullptr);
    }

    for(auto& g : groups)
        layout.add(std::move(g));
    return layout;
}

} // namespace alloy
