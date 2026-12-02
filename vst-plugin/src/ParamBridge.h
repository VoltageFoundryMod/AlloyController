#pragma once

#include <juce_audio_processors/juce_audio_processors.h>

#include "Parameters.generated.h"

/**
 * The parameter layer: host parameters ⇄ control position ⇄ MIDI CC.
 *
 * Everything here is a free function over one `alloy::ParamSpec` row. There is
 * no state and no ownership — the APVTS owns the values, the generated table
 * owns the description, and this file is only the arithmetic between them.
 *
 * ── Why a host parameter is a *position*, not a value ────────────────────────
 *
 * A VST3 parameter is normalised 0–1, and 0–1 is exactly the "control
 * position" that `ParamDescriptor::fromPos()` in the firmware, `posToValue()`
 * in the web app and a 7-bit CC all already share. Declaring the host
 * parameter over position rather than over the engineering range means the
 * skew and log curves are applied in exactly one place — the readout — and the
 * wire conversion is a multiply:
 *
 *     position ──► round(ccLo + pos·(ccHi−ccLo)) ──► CC
 *
 * The alternative (a `NormalisableRange` carrying min/max/skew) would put a
 * second implementation of the curve inside JUCE, where it could disagree with
 * ours in the last bit and move a knob by one CC step on a round trip. That is
 * the bug the M63d skew work existed to prevent, and this arrangement makes it
 * unrepresentable.
 *
 * ⚠️ The consequence to know about: a host's *generic* editor shows 0–1 on its
 * slider. The number beside it is correct and carries the right unit, because
 * `formatPos()` below renders it — but the slider travel is position, and that
 * is deliberate.
 */
namespace alloy
{

/** Control position 0–1 → engineering value. Mirrors ParamDescriptor::fromPos()
 *  and posToValue() in paramMapTypes.ts; all three must agree. */
float posToValue(const ParamSpec& s, float pos);

/** Engineering value → control position 0–1. Mirrors ParamDescriptor::toPos(). */
float valueToPos(const ParamSpec& s, float value);

/**
 * Control position → the CC byte that carries it.
 *
 * `ccLo`/`ccHi` are a *sub-range*: Alloy Flux's transpose lives in CC 0–48, so
 * full travel is 48 steps and not 127. Everything else spans the full byte.
 */
int posToCC(const ParamSpec& s, float pos);

/** The inverse. A CC outside the sub-range clamps rather than extrapolating. */
float ccToPos(const ParamSpec& s, int cc);

/** Which option band a CC value falls in, or -1. Discrete parameters only. */
int optionForCC(const ParamSpec& s, int cc);

/** The readout: value, transformed, rounded to the honest number of decimals,
 *  with its unit. Mirrors formatValue() in paramMapTypes.ts. */
juce::String formatPos(const ParamSpec& s, float pos);

/** A typed-in readout back to a position. The inverse of formatPos() as far as
 *  a host's text entry needs; unparseable text yields the current position's
 *  nearest sane reading rather than throwing. */
float parsePos(const ParamSpec& s, const juce::String& str);

/**
 * The whole parameter list, in params.json declaration order.
 *
 * ⚠️ The union of both modules, 125 entries, declared statically. A VST3
 * parameter list is fixed at instantiation, so "one plugin that follows the
 * answering module" cannot mean a list that changes when it does — and the two
 * modules cannot share entries by CC number, because the same CC is a
 * different control in each. The inactive module's half is inert.
 */
juce::AudioProcessorValueTreeState::ParameterLayout makeParameterLayout();

/** Index into `kParamSpecs` for a parameter id, or -1. */
int indexForId(const juce::String& id);

} // namespace alloy
