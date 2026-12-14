// Panel layout for this module: where each parameter sits and how large.
// The types and the rules (12-column bands, the catch-all for anything
// left unplaced) are in src/lib/panelLayout.ts.

import type { PanelLayout, PanelStack } from "../../src/lib/panelLayout";

/**
 * Alloy Strike — six drum parts, as six channel strips, twice over.
 *
 * Band 1 is the sound of each part: the engine on top, then its five macros.
 * Band 2 is the mixer: level, pan and bus. One column per part in both, so a
 * column reads as one drum from its engine down to where it is sent.
 *
 * The macro labels here are the generic names (TUNE, DECAY, TONE, SNAP,
 * DRIVE). App.svelte replaces them with the engine's own (lib/strikeEngines.ts,
 * e.g. a hat's SNAP reads NOISE), following each part's engine select.
 *
 * CHOKE sits with the mixer: parts in one group cut each other (closed and
 * open hat share group A by default).
 */
const soundStrip = (n: number): PanelStack => ({
  stack: [
    { name: `engine${n}`, control: "catalog", label: `Part ${n}` },
    { name: `tune${n}`, size: "md", label: "Tune" },
    { name: `decay${n}`, size: "md", label: "Decay" },
    { name: `tone${n}`, size: "sm", label: "Tone" },
    { name: `snap${n}`, size: "sm", label: "Snap" },
    { name: `drive${n}`, size: "sm", label: "Drive" },
  ],
});

const mixStrip = (n: number): PanelStack => ({
  stack: [
    { name: `level${n}`, size: "md", label: `Part ${n}` },
    { name: `pan${n}`, size: "sm", label: "Pan" },
    { name: `bus${n}`, control: "dropdown", label: "Bus" },
    { name: `choke${n}`, control: "dropdown", label: "Choke" },
  ],
});

export const layout: PanelLayout = {
  stageWidth: 1050,
  // Two pages instead of one wall of knobs: each is half the height, so the
  // stage zooms about twice as large and the knobs are easier to hit. Kits
  // and settings are the rail's Presets, Triggers and Settings.
  pages: ["Parts", "Mix"],
  sections: [
    // ── Band 1 ──────────────────────────────────────────────────────── 12
    {
      title: "Sounds",
      page: "Parts",
      span: 12,
      controls: [1, 2, 3, 4, 5, 6].map(soundStrip),
    },
    // ── Band 2 ──────────────────────────────────────────────────────── 12
    {
      title: "Mix",
      page: "Mix",
      span: 12,
      controls: [1, 2, 3, 4, 5, 6].map(mixStrip),
    },
    // ── Band 3 ──────────────────────────────────────────────────── 6 + 6
    {
      title: "Output",
      page: "Mix",
      span: 6,
      stretch: true,
      controls: [{ name: "volume", size: "lg", label: "Level" }],
    },
    {
      title: "Test",
      page: "Mix",
      span: 6,
      stretch: true,
      controls: [{ name: "testtone", label: "Test Tone", sub: "1 kHz" }],
    },
  ],
};
