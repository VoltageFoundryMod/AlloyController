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

/**
 * The catalogue's view of each engine, in the same order (EngineId's). The
 * name comes from the engineN select's own option label, so only what the
 * firmware's kInfo carries beyond it is here: the category (kInfo's second
 * field) and a one-line description for the browser. A family (808, 909, ...)
 * is the first word of the name, which is why the catalogue can group by it
 * when more arrive (milestone S7).
 */
export interface StrikeEngineInfo {
  /** Mirrors kInfo's category in src/engines/registry.cpp. */
  category: string;
  /** What it is and what its macros do, in a sentence or two. */
  blurb: string;
}

export const STRIKE_ENGINE_INFO: readonly StrikeEngineInfo[] = [
  {
    category: "Kick",
    blurb:
      "A sine with a falling pitch sweep and a noise click. Long DECAY for the boom; SWEEP is how far the pitch drops.",
  },
  {
    category: "Snare",
    blurb:
      "Two tuned bodies and high-passed noise, each with its own decay. SNAPPY is the noise.",
  },
  {
    category: "Hat",
    blurb:
      "Six square oscillators at the 808's frequencies, blended with noise. Short DECAY is a closed hat, long is open.",
  },
  {
    category: "Tom",
    blurb:
      "The kick's circuit in a higher, shorter range: a sine with a pitch sweep. Tune it across the kit.",
  },
  {
    category: "Perc",
    blurb:
      "Rim shot and clave: a short ping of two partials with a noise click. PARTIAL moves the second tone.",
  },
  {
    category: "Clap",
    blurb:
      "Band-passed noise in three quick bursts and a decaying tail. SPREAD sets the gap between bursts.",
  },
  {
    category: "Perc",
    blurb:
      "Two squares at the 808's 540:800 ratio through a band-pass, with a sharp strike and then the ring.",
  },
];
