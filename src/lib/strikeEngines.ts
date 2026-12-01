/**
 * Alloy Strike — what each engine calls its five macros.
 *
 * Every part has the same five macro CCs (tune, decay, tone, snap, drive), and
 * each engine gives them its own meaning: a hat's SNAP is its noise blend, a
 * kick's TONE is the depth of its pitch sweep. The panel relabels a part's
 * knobs from the engine that part is running.
 *
 * Indexed by engine option, in the order of the `engineN` options in Strike's
 * params.json, which is EngineId's order. Mirrors kInfo in the firmware's
 * src/engines/registry.cpp: keep the two in step when an engine is added.
 */
export const STRIKE_MACROS = ["tune", "decay", "tone", "snap", "drive"] as const;

export const STRIKE_MACRO_LABELS: readonly (readonly string[])[] = [
  ["Tune", "Decay", "Sweep", "Snap", "Drive"], // 808 Kick
  ["Tune", "Decay", "Tone", "Snappy", "Drive"], // 808 Snare
  ["Tune", "Decay", "Tone", "Noise", "Drive"], // 808 Hat
  ["Tune", "Decay", "Sweep", "Snap", "Drive"], // 808 Tom
  ["Tune", "Decay", "Partial", "Click", "Drive"], // 808 Rim
  ["Tune", "Decay", "Tone", "Spread", "Drive"], // 808 Clap
  ["Tune", "Decay", "Tone", "Snap", "Drive"], // 808 Cowbell
];
