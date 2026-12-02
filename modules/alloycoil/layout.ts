// Panel layout for this module: where each parameter sits and how large.
// The types and the rules (12-column bands, the catch-all for anything
// left unplaced) are in src/lib/panelLayout.ts.

import type { PanelLayout } from "../../src/lib/panelLayout";

/**
 * Alloy Coil — two bands of twelve.
 *
 * The feedback loop is the instrument here: gain and body are what you play,
 * and the two filters are how you keep the loop from running away. They are
 * sized accordingly. Thirteen parameters against Alloy Flux's forty, so the
 * sections are wider per control rather than more numerous.
 *
 * Every section stretches. Left to hug their contents, the ones carrying a
 * glyph strip stand a row taller than the ones that do not, and with only two
 * or three outlines to a band the mismatch is the first thing you see.
 */
export const layout: PanelLayout = {
  stageWidth: 1050,
  sections: [
    // ── Band 1 ────────────────────────────────────────────────────── 5 + 7
    {
      title: "Resonator",
      span: 5,
      stretch: true,
      controls: [
        { name: "pitch", size: "lg", label: "Pitch", sub: "string" },
        // A step down from PITCH: the string's pitch is the thing you play
        // here, and two dials at the same weight left the section with no
        // first read.
        { name: "excite", label: "Exciter In" },
        // RING — the string's own decay (SHIFT + FB GAIN on the panel).
        { name: "ring", size: "sm", label: "Ring", sub: "string" },
        // The strike (CoilStrike.h): beside EXCITE because it enters the loop
        // through the same input and EXCITE scales it.
        { name: "striketone", size: "sm", label: "Tone", sub: "strike" },
        { name: "strike", control: "segmented", label: "Strike" },
        { name: "strikedyn", control: "segmented", label: "Dynamics" },
      ],
    },
    {
      title: "Feedback",
      span: 7,
      stretch: true,
      controls: [
        { name: "fbgain", size: "lg", label: "Gain" },
        // BODY is the length of the feedback delay — MANUAL.md calls short "a
        // tight metallic ping" and long "a hollow, tube-like resonance", which
        // is the space around the source opening up.
        {
          name: "fbbody",
          size: "lg",
          label: "Body",
          icons: ["room-sm", "room-md", "room-lg"],
        },
        // Both filters are drawn by what they leave: the LPF opens from dark to
        // flat as it sweeps up, the HPF goes the other way and thins out.
        { name: "fblpf", size: "sm", label: "LPF", icons: ["lp", "flat"] },
        { name: "fbhpf", size: "sm", label: "HPF", icons: ["flat", "hp"] },
      ],
    },

    // ── Band 2 ────────────────────────────────────────────────── 5 + 4 + 3
    {
      title: "Echo",
      span: 5,
      stretch: true,
      controls: [
        { name: "echosend", size: "lg", label: "Send" },
        // Same pair as Alloy Flux's delay TIME — one echo vocabulary, two
        // modules.
        { name: "echotime", label: "Time", icons: ["echo-near", "echo-far"] },
        { name: "echofb", label: "Feedback" },
        // The panel's WARP button. On the module it is momentary — held, the
        // tail dives and comes back on release — but CC 20 is a latch, because
        // a CC carries a value and not a gesture, so it draws as a switch
        // rather than as something to hold.
        //
        // On its own line deliberately, not by wrapping: three knobs already
        // fill this section's width and a fourth control would spill onto a
        // second row anyway. Better to place it there and have it centre under
        // them, which is also where the button sits on the panel — below the
        // knob row, not in it. Same glyph pair TIME uses, read the same way:
        // the far echo is the time you set, the near one is warp halving it.
        {
          name: "warp",
          control: "segmented",
          label: "Warp",
          icons: ["echo-far", "echo-near"],
          breakBefore: true,
        },
        // M53 — a division of the tempo in place of TIME.
        { name: "echosync", control: "dropdown", label: "Sync" },
      ],
    },
    {
      title: "Reverb",
      span: 4,
      stretch: true,
      controls: [
        { name: "revmix", size: "lg" },
        // How long the tail runs on.
        {
          name: "revdecay",
          label: "Decay",
          icons: ["decay-short", "decay-long"],
        },
      ],
    },
    {
      title: "Output",
      span: 3,
      stretch: true,
      controls: [{ name: "vol", size: "lg", label: "Level" }],
    },
  ],
};
