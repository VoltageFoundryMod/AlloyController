// Panel layout for this module: where each parameter sits and how large.
// The types and the rules (12-column bands, the catch-all for anything
// left unplaced) are in src/lib/panelLayout.ts.

import type { PanelLayout } from "../../src/lib/panelLayout";

/**
 * Alloy Flux — three bands of twelve columns.
 *
 * Order follows the signal, left to right and top to bottom: what the voice
 * is, then the oscillators, how they move, the envelope shaping them, the
 * filter, the output, and finally the effects.
 *
 * The large knobs are the ones that are large on the hardware — ROOT,
 * RELATION, SHAPE and MOTION — plus the one control that dominates each
 * downstream section (cutoff, level, and each effect's mix).
 */
export const layout: PanelLayout = {
  // 1900 wide, which buys band 1 two things: OSCILLATOR's six controls on one
  // line (676px against 749px of section; at 1700 FM IN would need a row of
  // its own), and enough room in VOICE for three columns rather than a row
  // that wraps.
  //
  // It costs little in zoom, and on most windows it gains. Both changes take
  // height *out* of band 1 — the oscillator's second knob row goes, and Voice
  // drops from a wrapped row plus a header strip to three columns, so the band
  // roughly halves. A window whose fit was decided by height (the common case
  // once the dock is open) therefore scales the panel up, not down; only a
  // genuinely narrow one pays for the extra width.
  stageWidth: 1900,
  sections: [
    // ── Band 1 ────────────────────────────────────────────────── 3 + 5 + 4
    {
      // Three columns, each a complete thought, instead of four controls in a
      // row that wrapped and a keyboard strip floating above them: what the
      // voice *is* (MODE), what it quantises to (QUANTIZE, with the strip
      // under it showing the notes that selection passes), and how the pitch
      // is offset (TRANSPOSE in semitones over SUB OCTAVE in octaves — the
      // same quantity at two scales, which is why they stack).
      title: "Voice",
      span: 3,
      stretch: true,
      visual: "scale",
      controls: [
        { name: "mode", control: "ladder", label: "Mode" },
        // The strip is read-only and reflects this dropdown and nothing else
        // (see ScaleKeys), so it belongs directly under it rather than across
        // the top of the section where it read as the section's header.
        {
          stack: [{ name: "scale", control: "dropdown", label: "Quantize" }],
          visual: "below",
        },
        {
          stack: [
            { name: "transpose", size: "sm", sub: "semitones" },
            // Lives here rather than in Oscillator: it is a voice-level pitch
            // choice, and it is the coarse end of the same axis TRANSPOSE
            // covers finely.
            {
              name: "suboct",
              control: "segmented",
              label: "Fatness Sub Octave",
            },
          ],
        },
      ],
    },
    {
      title: "Oscillator",
      span: 5,
      stretch: true,
      controls: [
        { name: "root", size: "lg", sub: "V/Oct" },
        { name: "rel", size: "lg", sub: "interval" },
        {
          name: "shape",
          size: "lg",
          sub: "wave morph",
          icons: ["sine", "triangle", "saw", "square", "pulse"],
        },
        // No sub: COLOR carries a mode-contextual hint ("FM depth" / "fine
        // detune") from App.svelte, and a fixed sublabel saying the same thing
        // would contradict it in half the voice modes.
        { name: "color" },
        {
          name: "fat",
          sub: "unison",
          icons: ["uni1", "uni2", "uni3"],
        },
        // Sixth on the line, which the stage is wide enough to hold: the six
        // come to 676px against 749px of section. A row of its own would cost
        // band 1 a full knob row to say one small thing.
        //
        // Small, and last rather than beside COLOR, because it is the one
        // control here that is not about the internal voice: it scales the
        // external FM IN jack. params.json says as much — "Not the same
        // control as COLOR, which is the internal FM index" — and the two
        // sitting adjacent at the same weight is the confusion that warns
        // about. FATNESS between them keeps that separation on one line.
        { name: "fmamt", size: "sm", label: "FM In", sub: "depth" },
      ],
    },
    {
      title: "Animation",
      span: 4,
      stretch: true,
      controls: [
        {
          name: "motion",
          size: "lg",
          sub: "drift / chorus",
          icons: ["flat", "wave-shallow", "wave-deep"],
        },
        {
          name: "dspeed",
          size: "sm",
          label: "Drift Rate",
          icons: ["wave-slow", "wave-fast"],
        },
        { name: "glidetime", size: "sm", label: "Glide Time" },
        // The two switches as one column rather than as two more entries in
        // the knob row. Side by side they were the widest thing in the section
        // and both sat short under the knob line; stacked, the column is as
        // tall as the knobs beside it and the section stops looking like a row
        // of controls with two odd ones tacked on the end.
        //
        // GLIDE stays adjacent to GLIDE TIME, which is the knob it enables.
        {
          stack: [
            // Off steps straight to the new note; on, it ramps there.
            { name: "glide", control: "segmented", icons: ["step", "slide"] },
            // Chorus lives here rather than in a section of its own. It is a
            // single parameter, so its own outline was three quarters empty —
            // and it belongs next to MOTION regardless: SynthEngine.cpp sets
            // `chorusDepth = _sMotion`, so MOTION *is* the chorus depth and
            // this selects which chorus that depth drives.
            { name: "chorusmode", control: "ladder", label: "Chorus" },
          ],
        },
      ],
    },

    // ── Band 2 ────────────────────────────────────────────────────── 7 + 5
    {
      title: "Envelope",
      span: 7,
      stretch: true,
      visual: "envelope",
      controls: [
        // The two topologies as their own outlines — a rise and a fall against
        // one that holds a sustain in between.
        {
          name: "envtype",
          control: "segmented",
          label: "Type",
          icons: ["env-ar", "env-adsr"],
        },
        // Flat line vs ramp: the two things velocity can do to the level.
        {
          name: "veloc",
          control: "segmented",
          label: "Velocity",
          icons: ["flat", "ramp"],
        },
        { name: "adsrattack", label: "Attack", breakBefore: true },
        { name: "adsrdecay", label: "Decay" },
        { name: "adsrsustain", label: "Sustain" },
        { name: "adsrrelease", label: "Release" },
        // "(ENV / RESPONSE)" is what the hardware silkscreen says under CURVE.
        { name: "curve", sub: "env / response" },
        { name: "curvetime", size: "sm", label: "Scale" },
        { name: "gatelen", size: "sm", label: "Gate" },
      ],
    },
    {
      title: "Filter",
      span: 5,
      stretch: true,
      visual: "filter",
      controls: [
        // The two knobs ride beside the plot, because they are the two the
        // plot draws — move one and the curve under your hand moves with it.
        // The switches, which pick *which* curve, take the line below. That
        // also keeps the two rows near enough in width (about 530 and 310) to
        // read as a stack rather than as a full-bleed row above a pair of
        // knobs adrift in the middle of the section.
        { name: "filtercutoff", size: "lg", label: "Cutoff" },
        { name: "filterres", label: "Resonance" },
        // The four SVF taps as the shapes they are, plus a flat line for OFF —
        // which is exactly what the plot draws when it is selected.
        {
          name: "filtermode",
          control: "segmented",
          label: "Mode",
          icons: ["flat", "lp", "hp", "bp", "notch"],
          breakBefore: true,
        },
        // Two poles against four: the difference the switch makes is the
        // steepness of the tail, so that is what the glyphs show.
        {
          name: "filtertype",
          control: "segmented",
          label: "Algorithm",
          icons: ["slope2", "slope4"],
        },
      ],
    },
    // ── Band 3 ────────────────────────────────────────────── 3 + 4 + 3 + 2
    {
      title: "Delay",
      span: 3,
      stretch: true,
      controls: [
        { name: "delaymix", size: "lg", label: "Mix" },
        // Repeats tightening up or spreading out.
        { name: "delaytime", label: "Time", icons: ["echo-near", "echo-far"] },
        { name: "delayfb", label: "Feedback" },
        // M53 — a division of the tempo in place of TIME. A dropdown: fifteen
        // divisions is a list, not a switch.
        {
          name: "delaysync",
          control: "dropdown",
          label: "Sync",
          breakBefore: true,
        },
        // M58 — also the DELAY knob turned fully up on the panel.
        { name: "delayfreeze", control: "segmented", label: "Freeze" },
      ],
    },
    {
      title: "Reverb",
      span: 4,
      stretch: true,
      controls: [
        { name: "revmix", size: "lg" },
        // The space around the source opening up.
        {
          name: "revsize",
          label: "Size",
          icons: ["room-sm", "room-md", "room-lg"],
        },
        // Damping is a low-pass on the tail, so it is drawn as one: flat at
        // zero, rolled off at full.
        { name: "revdamping", label: "Damping", icons: ["flat", "lp"] },
        // Rate and depth reuse the vocabulary MOTION and DRIFT RATE already
        // use, because they mean the same two things. Learn the pair once.
        {
          name: "revmodspeed",
          size: "sm",
          label: "Mod Rate",
          icons: ["wave-slow", "wave-fast"],
        },
        {
          name: "revmoddepth",
          size: "sm",
          label: "Mod Depth",
          icons: ["flat", "wave-shallow", "wave-deep"],
        },
      ],
    },
    {
      title: "FX Chain",
      span: 3,
      stretch: true,
      visual: "fxchain",
      controls: [
        { name: "fxfilterpos", control: "segmented", label: "Filter" },
        { name: "fxdelaypos", control: "segmented", label: "Delay" },
      ],
    },
    // Last, as the signal's last stop.
    {
      title: "Output",
      span: 2,
      stretch: true,
      controls: [
        { name: "vol", size: "lg", label: "Level" },
        // params.json labels this "Space (Stereo Width)"; on the panel the
        // parenthetical is the sublabel, not part of the legend.
        {
          name: "space",
          label: "Space",
          sub: "stereo width",
          icons: ["mono", "stereo", "wide"],
        },
      ],
    },
  ],
};
