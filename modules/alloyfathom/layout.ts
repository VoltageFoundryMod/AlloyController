// Panel layout for this module: where each parameter sits and how large.
// The types and the rules (12-column bands, the catch-all for anything
// left unplaced) are in src/lib/panelLayout.ts.

import type { PanelLayout } from "../../src/lib/panelLayout";

/**
 * Alloy Fathom — one band of twelve.
 *
 * The three macros are the instrument, and they are drawn as the hardware
 * draws them: X, Y and Z large across the top, each with its CV amount
 * directly under it, so the column says "this knob, and how much its jack
 * moves it". Twelve parameters, so the same narrow stage Alloy Coil uses.
 */
export const layout: PanelLayout = {
  stageWidth: 1050,
  sections: [
    // ── Band 1 ────────────────────────────────────────────────── 6 + 3 + 3
    {
      title: "Macros",
      span: 6,
      stretch: true,
      controls: [
        { name: "x", size: "lg", label: "X", sub: "chord" },
        { name: "y", size: "lg", label: "Y", sub: "octave" },
        { name: "z", size: "lg", label: "Z", sub: "timbre" },
        // The attenuverters, each under the macro whose jack it scales — the
        // panel's bottom row, which sits two rows under the same columns.
        { name: "xatt", size: "sm", label: "X CV", breakBefore: true },
        { name: "yatt", size: "sm", label: "Y CV", sub: "LFO1 normal" },
        { name: "zatt", size: "sm", label: "Z CV", sub: "LFO2 normal" },
      ],
    },
    {
      title: "Choir",
      span: 3,
      stretch: true,
      controls: [
        // ANIMATE does what MOTION does on Alloy Flux — movement, deeper as it
        // turns — so it borrows MOTION's glyphs, as LFO RATE borrows DRIFT
        // RATE's. One vocabulary across the platform.
        {
          name: "animate",
          size: "lg",
          sub: "detune / width",
          icons: ["flat", "wave-shallow", "wave-deep"],
        },
        { name: "index", sub: "wavetable" },
        {
          name: "lforate",
          size: "sm",
          label: "LFO Rate",
          icons: ["wave-slow", "wave-fast"],
          breakBefore: true,
        },
      ],
    },
    {
      title: "Pitch",
      span: 3,
      stretch: true,
      controls: [
        { name: "pitch", size: "lg", sub: "V/Oct" },
        { name: "fine", size: "sm", label: "Fine" },
        // Output level has no section of its own: alone it would be a mostly
        // empty outline, and on the panel it is a SHIFT-secondary anyway.
        { name: "vol", label: "Level", breakBefore: true },
      ],
    },
  ],
};
