<script lang="ts" module>
  import { formatValue } from "../lib/paramMapTypes";

  /**
   * The rate readout, with the decimals chosen per value rather than per
   * parameter.
   *
   * `displayDigits()` deliberately derives one precision from a parameter's
   * range and holds it all the way round, so a control does not gain and lose
   * digits as it is turned — the right rule, and the wrong one here. This
   * range spans three decades, and the shared rule gives a log parameter with
   * a span over 10 a single decimal: the bottom of the sweep then reads
   * "0.0 Hz" at 0.02 Hz, which looks like a stopped LFO rather than a slow
   * one.
   *
   * Two decimals below 1 Hz and one above is the reading that stays honest at
   * both ends. It is kept local rather than pushed into displayDigits(): no
   * other parameter in either module covers this much range, and widening the
   * shared rule to suit one would add digits to controls that read better
   * without them.
   */
  function rateText(param: CCParam, hz: number): string {
    return formatValue(param, hz, hz < 1 ? 2 : 1);
  }
</script>

<script lang="ts">
  /**
   * ModMatrixOverlay — the modulation matrix (M45), over the panel.
   *
   * Over rather than beside, which reverses what DockPanel argues for, and the
   * premise is what changed rather than the principle. A utility rail buys its
   * space out of the panel's width and PanelView re-zooms to fit, so opening
   * one shrinks the control surface instead of hiding it — right for Presets,
   * which you read while the panel keeps its meaning. A grid is not that: it
   * wants a squarish area a 300–400 px column cannot give, and it is a task
   * you finish and close. Covering the panel for a moment costs less than
   * re-zooming every knob on the way in and again on the way out.
   *
   * ⚠ Rendered as a sibling of PanelView, never inside it. The stage is a CSS
   * transform scaled as low as 0.62 — a child would inherit that and render at
   * 8 px, and a native <select> popup does not follow a transformed ancestor,
   * so every dropdown would open offset from the control that owns it.
   *
   * Four source rows against four destination columns, with an independent
   * depth at every intersection. Both axes are *selectors*, which is what
   * makes a dense grid affordable: sixteen depths plus eight pickers is 24
   * CCs, against the 81 an all-sources × all-destinations table would need.
   * One row lighting three cells is one source reaching three destinations —
   * the shape the earlier list-of-routings rendering could not show.
   *
   * Nothing here is module-specific: rows, columns and their option lists are
   * all read out of PARAM_MAP by name, so Alloy Flux's nine sources and Alloy
   * Coil's ten arrive without a branch.
   */
  import type { CCParam } from "../lib/paramMap";
  import { floatToCC } from "../lib/paramMap";
  import { midi } from "../lib/midi";
  import Knob from "./panel/Knob.svelte";
  import PanelSelect from "./panel/PanelSelect.svelte";
  import type { GlyphName } from "./panel/Glyph.svelte";

  let {
    map,
    paramValues = $bindable(),
    selectValues = $bindable(),
    externalTempo = null,
    onclose,
  }: {
    map: CCParam[];
    /** Float values keyed by CC — the depths and the LFO rate. */
    paramValues: Record<number, number>;
    /** Raw CC values keyed by CC — every selector. */
    selectValues: Record<number, number>;
    /** The tempo an external clock is imposing (M96, CC 108/109), or null
     *  while the Tempo dial is the one in force. */
    externalTempo?: { bpm: number; jack: boolean; held: boolean } | null;
    onclose: () => void;
  } = $props();

  // ── The grid, discovered from the map ─────────────────────────────────────
  // By name rather than by CC, for the reason params.json calls out: `name` is
  // the stable API and the CC is an allocation detail. `modsrcR` / `moddstC` /
  // `moddepthRC` is the naming both modules use, so a 5 × 5 grid appears here
  // by adding it there and nowhere else.
  const byName = $derived(new Map(map.map((p) => [p.name, p])));

  const rows = $derived(
    Array.from({ length: 8 }, (_, i) => byName.get(`modsrc${i + 1}`)).filter(
      (p): p is CCParam => !!p,
    ),
  );
  const cols = $derived(
    Array.from({ length: 8 }, (_, i) => byName.get(`moddst${i + 1}`)).filter(
      (p): p is CCParam => !!p,
    ),
  );
  /** depth[r][c], or undefined where params.json has no such cell. */
  const cells = $derived(
    rows.map((_, r) =>
      cols.map((__, c) => byName.get(`moddepth${r + 1}${c + 1}`)),
    ),
  );

  const lfoRate = $derived(byName.get("lforate"));
  const lfoShape = $derived(byName.get("lfoshape"));
  const lfoMode = $derived(byName.get("lfomode"));
  const lfoPolarity = $derived(byName.get("lfopolarity"));

  // M53 — the clock. Tempo is only used with no external clock arriving — MIDI
  // clock, or the expander's CLOCK IN (M96); LFO Sync replaces the rate with a
  // division of whichever tempo is in force.
  const tempo = $derived(byName.get("tempo"));
  const lfoSync = $derived(byName.get("lfosync"));

  // M52 — the macro, and the per-row locks that opt out of it.
  const macro = $derived(byName.get("modmacro"));
  const locks = $derived(rows.map((_, r) => byName.get(`modlock${r + 1}`)));

  const macroValue = $derived(
    macro ? (paramValues[macro.cc] ?? macro.default) : 1,
  );
  const isLocked = (r: number) => {
    const p = locks[r];
    return p ? idxOf(p) > 0 : false;
  };
  function toggleLock(r: number) {
    const p = locks[r];
    if (p) setSelect(p, isLocked(r) ? 0 : 1);
  }

  /** The expander's jack sources — related, but not part of the grid. */
  const jacks = $derived(
    map.filter((p) => p.category === "Expander" && p.name.endsWith("src")),
  );

  // M45c — which incoming CC the "MIDI CC" source follows. A plain CC number,
  // so it is sent raw rather than scaled: `modccsrc` is `special` in
  // params.json precisely because its value *is* a CC number.
  const modCc = $derived(byName.get("modccsrc"));
  const modCcValue = $derived(
    modCc ? Math.round(paramValues[modCc.cc] ?? modCc.default) : 1,
  );
  function setModCc(n: number) {
    if (!modCc) return;
    const v = Math.max(0, Math.min(127, Math.round(n)));
    paramValues[modCc.cc] = v;
    midi.sendCC(modCc.cc, v);
  }
  /**
   * The well-known controllers, so the common cases need no number typed.
   *
   * Short labels because these sit on one line beside the number, and the
   * four continuous ones only: CC 64 is a pedal switch, which makes a poor
   * modulation source and already means "sustain" to the module.
   */
  const kNamedCcs: Record<number, string> = {
    1: "Wheel",
    2: "Breath",
    4: "Foot",
    11: "Expr",
  };

  // ── Reading and writing ───────────────────────────────────────────────────
  // Driven straight off `paramValues` / `selectValues`, which App.svelte keeps
  // current from inbound CC and patch dumps. No `applyCC` ref to register, and
  // therefore none to leave dangling when this unmounts — which matters here
  // more than on the panel, because this is built and destroyed every time the
  // button is pressed.

  function optionIdx(param: CCParam, ccVal: number): number {
    const i =
      param.options?.findIndex((o) => ccVal >= o.ccMin && ccVal <= o.ccMax) ??
      -1;
    return i < 0 ? 0 : i;
  }

  const idxOf = (param: CCParam) =>
    optionIdx(param, selectValues[param.cc] ?? 0);

  const labelOf = (param: CCParam) =>
    param.options?.[idxOf(param)]?.label ?? "—";

  function setSelect(param: CCParam, idx: number) {
    const opt = param.options?.[idx];
    if (!opt) return;
    // The band's lower bound; the firmware accepts anywhere inside it.
    selectValues[param.cc] = opt.ccMin;
    midi.sendCC(param.cc, opt.ccMin);
  }

  function setFloat(param: CCParam, value: number) {
    const v = Math.max(param.min, Math.min(param.max, value));
    paramValues[param.cc] = v;
    midi.sendCC(param.cc, floatToCC(param, v));
  }

  // A cleared cell arrives as exactly 0, not +0.0079: ccToFloat() snaps the
  // CC that zero encodes to. Without that every cell opened reading "1".
  const depthOf = (r: number, c: number) => {
    const p = cells[r]?.[c];
    return p ? (paramValues[p.cc] ?? 0) : 0;
  };

  // Option 0 is "Off" / "None" on both lists, by construction in params.json.
  const rowLive = (r: number) => idxOf(rows[r]) > 0;
  const colLive = (c: number) => idxOf(cols[c]) > 0;

  /**
   * The depth a cell actually applies — the macro's doing, unless the row has
   * opted out. Mirrors ModMatrix::effectiveDepth() in the firmware.
   *
   * The cell shows the *set* number and draws its bar at this: the number is
   * what you dialled and stays put under the macro, while the bar is what the
   * module is doing with it. One control, both readings.
   */
  const effectiveDepth = (r: number, c: number) =>
    isLocked(r) ? depthOf(r, c) : depthOf(r, c) * macroValue;

  /** A cell only does something if its row, its column and its depth all do. */
  const cellLive = (r: number, c: number) =>
    rowLive(r) && colLive(c) && effectiveDepth(r, c) !== 0;

  const liveCount = $derived(
    rows.reduce(
      (n, _, r) =>
        n + cols.reduce((m, __, c) => m + (cellLive(r, c) ? 1 : 0), 0),
      0,
    ),
  );

  function clearAll() {
    for (const p of rows) setSelect(p, 0);
    for (const p of cols) setSelect(p, 0);
    for (const row of cells) for (const p of row) if (p) setFloat(p, 0);
  }

  // ── Cell editing ──────────────────────────────────────────────────────────
  // Dragged *relatively* rather than set from the pointer's position in the
  // cell. A cell is ~64 px wide and holds the full ±1 range, so an absolute
  // mapping would make one pixel worth 3 % and the control unusable; a
  // relative drag can be as fine as the gesture is long, and starts from
  // wherever the value already is.
  const kDragRangePx = 160; // full −1…+1 travel per this much vertical drag

  let drag = $state<{ cc: number; startY: number; startV: number } | null>(
    null,
  );

  function onCellPointerDown(e: PointerEvent, param: CCParam) {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    drag = {
      cc: param.cc,
      startY: e.clientY,
      startV: paramValues[param.cc] ?? 0,
    };
  }

  function onCellPointerMove(e: PointerEvent, param: CCParam) {
    if (drag?.cc !== param.cc) return;
    // Up is more positive, which is the direction a fader moves.
    const dv = ((drag.startY - e.clientY) / kDragRangePx) * 2;
    let v = drag.startV + dv;
    // Snap through zero: without it a cell can rest at 0.004 — visually empty,
    // audibly nothing, and impossible to clear by hand. One CC step either
    // side, matching the resolution the wire actually carries.
    if (Math.abs(v) < 1 / 127) v = 0;
    setFloat(param, v);
  }

  function onCellPointerUp(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    if (el.hasPointerCapture(e.pointerId))
      el.releasePointerCapture(e.pointerId);
    drag = null;
  }

  function onCellKeydown(e: KeyboardEvent, param: CCParam) {
    const cur = paramValues[param.cc] ?? 0;
    const step = e.shiftKey ? 0.01 : 1 / 127; // fine, or one CC step
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      e.preventDefault();
      setFloat(param, cur - step);
    } else if (e.key === "ArrowUp" || e.key === "ArrowRight") {
      e.preventDefault();
      setFloat(param, cur + step);
    } else if (e.key === "Home" || e.key === "0" || e.key === "Delete") {
      e.preventDefault();
      setFloat(param, 0);
    }
  }

  const pct = (v: number) => Math.round(v * 100);

  // ── LFO ───────────────────────────────────────────────────────────────────
  // One glyph per shape, in the option order params.json declares. Paired by
  // position rather than by label, and PanelSelect only draws them when the
  // counts match — so a shape added to the enum without a glyph here falls
  // back to plain labels rather than lighting the wrong picture.
  const LFO_GLYPHS: GlyphName[] = [
    "triangle",
    "saw", // Saw ↑ — the same rising glyph the oscillator's SHAPE morph uses
    "saw-down", // Saw ↓ — its vertical mirror

    "square",
    "sample-hold",
  ];

  const rateHz = $derived(
    lfoRate ? (paramValues[lfoRate.cc] ?? lfoRate.default) : 1,
  );

  /**
   * The period, as a second reading of the same number.
   *
   * Hertz stops being the useful unit at the bottom of this range: 0.02 Hz is
   * a 50-second cycle, and on a drone instrument that is the figure a player
   * is actually thinking in — "one sweep per minute", not "a fiftieth of a
   * cycle per second". Shown only below 1 Hz, where the two readings diverge;
   * above it the Hz figure is the natural one and a second number would just
   * be noise.
   */
  const periodText = $derived(
    rateHz > 0 && rateHz < 1 ? `${(1 / rateHz).toFixed(1)} s` : "",
  );

  // ── Live waveform preview ────────────────────────────────────────────────
  // ⚠ This is a *local* redraw of the same shape at the same rate, not the
  // module's actual phase — nothing reports the LFO's live value over MIDI, so
  // there is nothing to lock to. It answers "what shape, how fast" at a glance,
  // which a number and a static glyph together still do not, and it is honest
  // about the one thing it cannot claim: it will not be in step with what you
  // are hearing.
  //
  // Mirrors CvOutEngine's own shapes exactly — including S&H stepping on the
  // wrap and the unipolar 0–1 range — so the picture cannot drift from the DSP.
  /** Cycles drawn across the box. Two, so a square reads as alternating. */
  const kWaveCycles = 2;

  // ⚠ One phasor for both the trace and the dot, running 0…kWaveCycles rather
  // than 0…1. Keeping a per-cycle phase and dividing it for the dot is what
  // put the dot through only the first half of a two-cycle picture; and for
  // S&H the dot and the trace were drawing from two separate generators, so
  // the dot sat at a level the trace did not show. Both now read the same
  // `wavePhase` and the same `shLevels`, which makes the two agree by
  // construction rather than by keeping two sequences in step.
  let wavePhase = $state(0);
  let shLevels = $state<number[]>([0.5, 0.25]);

  $effect(() => {
    // Depends on nothing but mounting: the rate is read inside the frame
    // callback so changing it does not restart the animation.
    let raf = 0;
    let last = performance.now();
    let seed = 0x1234567;
    const rand01 = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) & 0xffffff) / 16777215;
    };
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); // a backgrounded tab can
      last = now; // hand back a huge dt
      let p = wavePhase + rateHz * dt;
      // New S&H levels for the whole picture at the wrap, not one at a time:
      // both cycles are on screen at once, so refreshing them together reads
      // as the trace re-drawing rather than as its left half twitching while
      // the dot is standing on it.
      while (p >= kWaveCycles) {
        p -= kWaveCycles;
        shLevels = [rand01(), rand01()];
      }
      wavePhase = p;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const shapeIdx = $derived(lfoShape ? idxOf(lfoShape) : 0);

  /**
   * One cycle as (t, value) vertices — the shape's corners, not samples of it.
   *
   * ⚠ This replaced a 96-point uniform sampling, and the sampling is what made
   * the "vertical" edges lean: a discontinuity falls *between* two samples, so
   * the polyline drew a steep diagonal from the last point before the edge to
   * the first point after it. No sampling rate fixes that — it only makes the
   * diagonal shorter. All five shapes are piecewise linear, so the corners can
   * be emitted exactly instead, and an edge becomes two vertices at the same x
   * and is therefore exactly vertical however the box is stretched.
   *
   * Cheaper too: at most four vertices a cycle against ninety-six samples.
   *
   * Index order is params.json's option order, which is CvOut::LfoShape's.
   */
  function cycleVerts(held: number): [number, number][] {
    switch (shapeIdx) {
      case 1:
        return [
          [0, 0],
          [1, 1],
        ]; // Saw ↑ — rises, then drops at the wrap
      case 2:
        return [
          [0, 1],
          [1, 0],
        ]; // Saw ↓ — falls, then jumps back
      case 3:
        return [
          [0, 1],
          [0.5, 1],
          [0.5, 0],
          [1, 0],
        ]; // square
      case 4:
        return [
          [0, held],
          [1, held],
        ]; // sample & hold
      default:
        return [
          [0, 0],
          [0.5, 1],
          [1, 0],
        ]; // triangle
    }
  }

  /**
   * The same shape evaluated at one point, for the dot.
   *
   * Interpolated from `cycleVerts` rather than written out a second time: two
   * copies of five shapes is two places for the trace and the dot to disagree,
   * and they already did once over S&H.
   */
  function shapeAt(t: number, held: number): number {
    const vs = cycleVerts(held);
    for (let i = 1; i < vs.length; i++) {
      const [t0, v0] = vs[i - 1];
      const [t1, v1] = vs[i];
      if (t <= t1) {
        // A vertical segment has no span to interpolate across; the value
        // below it is the one that has just been left.
        return t1 === t0 ? v0 : v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
      }
    }
    return vs[vs.length - 1][1];
  }

  /** Which drawn cycle a 0…kWaveCycles position falls in, and where in it. */
  function splitCycle(u: number): [number, number] {
    const c = Math.min(kWaveCycles - 1, Math.floor(u));
    return [c, u - c];
  }

  // Vertical layout of the trace box, in viewBox units. The 4-unit margins
  // are not decoration: the stroke is drawn centred on the path, so a peak
  // sitting exactly on the edge loses half its width to the clip — which is
  // what a triangle at full amplitude did before these existed.
  const kWaveTop = 4;
  const kWaveBottom = 24;
  const kWaveH = 28;
  const yFor = (v: number) => kWaveBottom - v * (kWaveBottom - kWaveTop);

  /**
   * kWaveCycles cycles of the shape as an SVG polyline, in a 0–100 × 0–28 box.
   *
   * Two rather than one so square and S&H read as repeating rather than as a
   * single step. The S&H levels come from `shLevels`, which the animation also
   * reads — so the height the dot sits at is the height the trace draws.
   */
  const wavePath = $derived.by(() => {
    const pts: string[] = [];
    for (let c = 0; c < kWaveCycles; c++) {
      for (const [t, v] of cycleVerts(shLevels[c] ?? 0.5)) {
        const x = ((c + t) / kWaveCycles) * 100;
        pts.push(`${x.toFixed(2)},${yFor(v).toFixed(2)}`);
      }
    }
    return pts.join(" ");
  });

  // The dot is placed with CSS percentages over the SVG rather than drawn
  // inside it. The trace is stretched to the element's width with
  // `preserveAspectRatio="none"` — which is right for a waveform and fatal for
  // a circle, since the same transform turns `r` into an ellipse. Outside the
  // SVG it stays round whatever the box's aspect turns out to be.
  //
  // Both coordinates come off the same `wavePhase` the trace is built from, so
  // the dot crosses the whole box in kWaveCycles periods and rides the line.
  const dotLeftPct = $derived((wavePhase / kWaveCycles) * 100);
  const dotTopPct = $derived.by(() => {
    const [cycle, t] = splitCycle(wavePhase);
    return (yFor(shapeAt(t, shLevels[cycle] ?? 0.5)) / kWaveH) * 100;
  });

  // ── Dismissal ─────────────────────────────────────────────────────────────
  // Escape closes, and the scrim closes. Both, because this covers the panel:
  // an overlay with only one way out is what makes covering feel worse than
  // docking.
  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onclose();
    }
  }

  let cardEl = $state<HTMLElement | null>(null);
  $effect(() => {
    cardEl?.focus();
  });
</script>

<svelte:window on:keydown={onKeydown} />

<!-- The scrim is a plain div with a click handler rather than a button: it is
     a dismissal target, not a control, and announcing it would put a nameless
     button before the dialog in the reading order. Escape is the keyboard
     route, and the close button is in the card. -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="scrim" onclick={onclose}></div>

<div
  class="card"
  bind:this={cardEl}
  role="dialog"
  aria-modal="true"
  aria-label="Modulation matrix"
  tabindex="-1"
>
  <header class="bar">
    <span class="title">Matrix</span>

    <span class="count" class:none={liveCount === 0}>
      {liveCount} routed
    </span>
    <button class="reset" onclick={clearAll}>Reset</button>
    <button class="close" onclick={onclose} aria-label="Close modulation matrix"
      >✕</button
    >
  </header>

  <div class="body">
    <!-- Two columns on a desktop: the grid on the left, everything that feeds
         it on the right. Stacked, the card came to 968px of content in a
         690px-wide window — a tall thin strip that scrolled on any laptop,
         with 200px of unused width sitting beside the grid the whole time.
         Turning that height into width is the whole fix. Collapses back to one
         column below the breakpoint, where there is no width to spend. -->
    <div class="col-main">
      {#if rows.length === 0 || cols.length === 0}
        <p class="empty">This module has no modulation matrix.</p>
      {:else}
        <div class="matrix">
          <!-- Its own class, not `.axis-dst`. It was borrowing that one for
               the styling, which also handed it the axis label's grid
               placement and — the part that bit — the phone rule that hides
               both axis labels when there is no room for them. A title is not
               an axis label and should survive that. -->
          <span class="matrix-title">Modulation Matrix</span>

          <span class="axis-src">Source</span>

          <div
            class="grid"
            style:--cols={cols.length}
            style:--rows={rows.length}
          >
            {#each rows as rowParam, r (rowParam.cc)}
              <!-- No lit state: a picker looks the same whether or not it names
                 something. See the note in the stylesheet. -->
              <div class="rowhead">
                <select
                  aria-label={rowParam.label}
                  value={idxOf(rowParam)}
                  onchange={(e) =>
                    setSelect(rowParam, +(e.target as HTMLSelectElement).value)}
                >
                  {#each rowParam.options ?? [] as o, i}
                    <option value={i}>{o.label}</option>
                  {/each}
                </select>
                <!-- The row's opt-out from the macro. A padlock rather than a
                   word: it sits inside the header next to a dropdown that is
                   already as wide as the names it holds. -->
                {#if locks[r]}
                  <button
                    class="lock"
                    class:on={isLocked(r)}
                    aria-pressed={isLocked(r)}
                    onclick={() => toggleLock(r)}
                    title={isLocked(r)
                      ? "Locked — the macro does not scale this row"
                      : "Following the macro"}
                    aria-label={`Row ${r + 1} macro lock`}
                  >
                    {isLocked(r) ? "🔒" : "🔓"}
                  </button>
                {/if}
              </div>

              {#each cols as _colParam, c (c)}
                {@const cell = cells[r]?.[c]}
                {@const v = depthOf(r, c)}
                {#if cell}
                  <div
                    class="cell"
                    class:on={cellLive(r, c)}
                    class:dim={v !== 0 && !cellLive(r, c)}
                    role="slider"
                    tabindex="0"
                    aria-label={cell.label}
                    aria-valuemin={-100}
                    aria-valuemax={100}
                    aria-valuenow={pct(v)}
                    onpointerdown={(e) => onCellPointerDown(e, cell)}
                    onpointermove={(e) => onCellPointerMove(e, cell)}
                    onpointerup={onCellPointerUp}
                    onpointercancel={onCellPointerUp}
                    ondblclick={() => setFloat(cell, 0)}
                    onkeydown={(e) => onCellKeydown(e, cell)}
                  >
                    <!-- Empty rather than "0": sixteen zeros is a wall of digits
                       that hides the two that matter, and blankness is what
                       makes the routing pattern readable at a glance. -->
                    <span class="val">{v === 0 ? "" : pct(v)}</span>
                    {#if v !== 0}
                      {@const ev = effectiveDepth(r, c)}
                      <span class="bar-track">
                        <span class="centre"></span>
                        <!-- Drawn at the *effective* depth while the number
                           above stays the one you set, so turning the macro
                           down visibly shrinks the bars without erasing what
                           was dialled. -->
                        <span
                          class="fill"
                          class:neg={ev < 0}
                          style:left={`${ev < 0 ? 50 + ev * 50 : 50}%`}
                          style:width={`${Math.abs(ev) * 50}%`}
                        ></span>
                      </span>
                    {/if}
                  </div>
                {:else}
                  <div class="cell missing" aria-hidden="true"></div>
                {/if}
              {/each}
            {/each}

            <!-- Column headers along the bottom, as on the hardware this
                 follows: the grid is read downward into its destinations, so
                 the label sits where the column arrives rather than where it
                 starts.

                 The macro sits in the corner beside them, as a bare dial the
                 size of a cell — no legend, no readout. That is what lets the
                 row work: everything in it is one cell tall, so the corner
                 reads as part of the grid rather than as a widget parked in
                 it. The dial's own pointer is the readout, and the Knob keeps
                 its aria-label, so nothing is lost but the two lines of text
                 that were making it a head taller than everything else. -->
            <div
              class="corner"
              title="Macro — scales every row that is not locked"
            >
              {#if macro}
                <Knob
                  param={macro}
                  bind:value={paramValues[macro.cc]}
                  label="Macro"
                  size="sm"
                />
                <span class="macro-label" aria-hidden="true">Macro</span>
              {/if}
            </div>
            <!-- ⚠ A native <select> cannot wrap the option it is showing —
                 the closed control is always one clipped line, whatever
                 `white-space` says. "Delay Feedback" in a 65px cell was
                 "Delay Fee…".

                 So the real select stays, invisible and full-size, and the
                 chosen label is drawn behind it as an ordinary span that
                 wraps. Every native behaviour is kept — the popup anchors to
                 the right cell, keyboard works, a phone still gets its own
                 picker — and only the painting changes. The span is
                 aria-hidden so the label is not announced twice; the select
                 keeps the accessible name. -->
            {#each cols as colParam (colParam.cc)}
              <div class="colhead">
                <span class="colhead-text" aria-hidden="true"
                  >{labelOf(colParam)}</span
                >
                <select
                  aria-label={colParam.label}
                  value={idxOf(colParam)}
                  onchange={(e) =>
                    setSelect(colParam, +(e.target as HTMLSelectElement).value)}
                >
                  {#each colParam.options ?? [] as o, i}
                    <option value={i}>{o.label}</option>
                  {/each}
                </select>
              </div>
            {/each}

            <!-- Column 1 of this row is deliberately empty: the macro sits a
                 row above it, in the grid's corner. -->
            <span class="axis-dst">Destination</span>
          </div>
        </div>
        <br />
        <p class="note">
          Drag a cell for depth, double-click to clear. A column sums, and is
          clamped to its parameter's range.
        </p>

        <!-- Under the grid rather than in the side rail, for two reasons. It
             configures a *source* — one of the rows immediately above — so it
             belongs beside them. And the rail is the tall column: at a 800px
             window the card is 736px and the rail's own contents already fill
             it, while this side has 300px of room going spare. -->
        {#if modCc}
          <!-- One row, no heading of its own: the label carries it. A heading
               plus a row plus a note is 160px, and at a 720px-tall window the
               card has about 605 to give — see the comment above on why this
               block moved here at all.

               One number, because the value *is* a CC number — a select of all
               128 would be a scroll, and a slider would make 1 hard to hit.
               The named controllers sit beside it as shortcuts. -->
          <div class="midicc">
            <label class="field">
              <span class="field-label">MIDI CC</span>
              <input
                type="number"
                min="0"
                max="127"
                step="1"
                value={modCcValue}
                aria-label="MIDI CC source number"
                onchange={(e) =>
                  setModCc(+(e.target as HTMLInputElement).value)}
              />
              <div class="spin-buttons">
                <button class="spin-up" onclick={() => setModCc(modCcValue + 1)}
                  >▲</button
                >
                <button
                  class="spin-down"
                  onclick={() => setModCc(modCcValue - 1)}>▼</button
                >
              </div>
            </label>
            <div class="cc-presets">
              {#each Object.entries(kNamedCcs) as [n, label] (n)}
                <button
                  type="button"
                  class:on={modCcValue === +n}
                  onclick={() => setModCc(+n)}>{label}</button
                >
              {/each}
            </div>
          </div>
          <p class="note">
            Sets the CC mapped to the matrix <strong>MIDI CC</strong> source — If
            set to a CC used by other parameter, that matrix line will use it as
            well.
          </p>
        {/if}
        {#if jacks.length > 0}
          <h4 class="group">Expander CV Out</h4>
          <div class="jacks">
            {#each jacks as j (j.cc)}
              <label class="field">
                <span class="field-label">{j.label.replace(" Source", "")}</span
                >
                <select
                  value={idxOf(j)}
                  onchange={(e) =>
                    setSelect(j, +(e.target as HTMLSelectElement).value)}
                >
                  {#each j.options ?? [] as o, i}
                    <option value={i}>{o.label}</option>
                  {/each}
                </select>
              </label>
            {/each}
          </div>
          <p class="note">
            What each jack carries. Independent of the grid, which needs no
            expander attached.
          </p>
        {/if}
      {/if}
    </div>

    <div class="col-side">
      {#if tempo && lfoSync}
        <h4 class="group first">Clock</h4>
        <div class="clock">
          <!-- Dimmed while a live clock overrides it: the dial still works —
               moving it is how a held tempo is let go — but it is not what
               the module is playing to. -->
          <div class:overridden={externalTempo && !externalTempo.held}>
            <Knob
              param={tempo}
              bind:value={paramValues[tempo.cc]}
              label="Tempo"
              size="sm"
            />
          </div>
          {#key selectValues[lfoSync.cc]}
            <PanelSelect
              param={lfoSync}
              initial={selectValues[lfoSync.cc]}
              variant="dropdown"
              label="LFO Sync"
              onchange={(cc) => (selectValues[lfoSync.cc] = cc)}
            />
          {/key}
        </div>
        {#if externalTempo}
          <p class="clock-ext">
            Following <b>{externalTempo.jack ? "CLOCK IN" : "MIDI clock"}</b>
            — {externalTempo.bpm.toFixed(1)} BPM{externalTempo.held
              ? ", held"
              : ""}
          </p>
        {/if}
        <p class="note">
          An external clock — MIDI clock, or a clock patched into the expander's
          CLOCK IN — sets the tempo whenever it is arriving, and its last tempo
          is held after it stops; Tempo takes over again once it is moved. A
          synced LFO in Free mode also locks to the beat.
        </p>
      {/if}
      {#if lfoRate && lfoShape}
        <h4 class="group">LFO</h4>
        <div class="lfo">
          <!-- The dial is the panel's own Knob, so the LFO rate feels like every
             other continuous control and carries the same log curve, the same
             drag travel and the same readout rules. `displayOverride` is the
             one departure — see rateText() for why its digits are chosen per
             value here rather than per parameter. -->
          <div class="lfo-dial">
            <Knob
              param={lfoRate}
              bind:value={paramValues[lfoRate.cc]}
              label="Rate"
              size="md"
              displayOverride={rateText(lfoRate, rateHz)}
            />
            <!-- The period, under the Hz reading rather than replacing it: a
               drone patch is set in seconds per cycle and a fast one in Hz,
               and which is which changes as you turn the dial. -->
            <span class="period" class:hidden={!periodText}>{periodText}</span>
          </div>

          <div class="lfo-right">
            <!-- A local redraw of the shape at the set rate — see the note on
               cycleVerts. It is the thing that makes "0.05 Hz" and "square"
               mean something without turning the module on. -->
            <div class="wave-box">
              <svg
                class="wave"
                viewBox="0 0 100 28"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <line class="mid" x1="0" y1="14" x2="100" y2="14" />
                <polyline class="trace" points={wavePath} />
              </svg>
              <span
                class="dot"
                style:left={`${dotLeftPct}%`}
                style:top={`${dotTopPct}%`}
              ></span>
            </div>
          </div>

          <!-- Segmented with glyphs, the same shape-picker idiom the panel's
             wave morph and filter mode use. Rebuilt with the shape's CC as
             its key: PanelSelect reads its starting option once at
             construction, so an inbound patch dump has to remount it.

             Spans both columns of .lfo rather than sitting beside the trace:
             five glyph-and-label segments want about 400px and the trace's
             column is 316, so in there it overflowed — and worse, its
             min-content squeezed the matrix column next door until the grid's
             cells had quietly shrunk from 92px to 66. -->
          <div class="lfo-shape">
            {#key selectValues[lfoShape.cc]}
              <PanelSelect
                param={lfoShape}
                initial={selectValues[lfoShape.cc]}
                variant="segmented"
                label="Shape"
                icons={LFO_GLYPHS}
                onchange={(cc) => (selectValues[lfoShape.cc] = cc)}
              />
            {/key}
          </div>

          <!-- Gate behaviour and polarity, as switches rather than dropdowns:
             four and two options respectively, and both are things you flip
             while listening rather than pick from a list. A direct child of
             .lfo so it can span both its columns — see .lfo-modes. -->
          <div class="lfo-modes">
            {#if lfoMode}
              {#key selectValues[lfoMode.cc]}
                <PanelSelect
                  param={lfoMode}
                  initial={selectValues[lfoMode.cc]}
                  variant="segmented"
                  label="Gate"
                  onchange={(cc) => (selectValues[lfoMode.cc] = cc)}
                />
              {/key}
            {/if}
            {#if lfoPolarity}
              {#key selectValues[lfoPolarity.cc]}
                <PanelSelect
                  param={lfoPolarity}
                  initial={selectValues[lfoPolarity.cc]}
                  variant="segmented"
                  label="Polarity"
                  icons={["wave-shallow", "wave-deep"]}
                  onchange={(cc) => (selectValues[lfoPolarity.cc] = cc)}
                />
              {/key}
            {/if}
          </div>
        </div>
        <p class="note">
          Free-running, with its own rate. The trace is the shape the module
          runs, but is not locked to its phase.
        </p>
      {/if}
    </div>
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(8, 9, 11, 0.62);
  }

  /* Centred on the viewport rather than on the panel row: the row's height
     changes with the module and with the dock, and a card that moves between
     modules reads as a different window each time. */
  .card {
    position: fixed;
    z-index: 61;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    /* Wide enough for the grid and the LFO side by side. It was 690 and one
       column, which came to 968px of content and scrolled on every laptop —
       see the note at the top of .body. */
    width: min(980px, calc(100vw - 32px));
    /* 92vh rather than 86: the content comes to 653px and a 768px-tall laptop
       viewport left it 3px short, which is a scrollbar for nothing. */
    max-height: min(92vh, 860px);
    display: flex;
    flex-direction: column;
    border: 1px solid var(--hairline-strong);
    border-radius: 10px;
    background: var(--bg-panel);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    outline: none;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 8px 8px 14px;
    border-bottom: 1px solid var(--hairline);
    border-radius: 9px 9px 0 0;
    background: var(--bg-raised);
  }
  .title {
    flex: 1;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--copper);
  }
  /* The macro, as a bare dial filling the grid's corner cell.
     Its legend and readout are hidden rather than never rendered: the Knob
     builds them itself, and the `.dial` inside keeps the aria-label either
     way — so the control stays named for a screen reader while showing only
     the pointer, which is the whole reason it now fits on one cell's line. */
  .corner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: var(--cell);
  }
  .corner :global(.head),
  .corner :global(.panel-readout) {
    display: none;
  }
  /* ⚠ The dial box reserves a glyph strip under the dial whether or not the
     knob has icons — 22px of it — which floated this dial above the centre of
     its cell and pushed the knob 89px tall inside a 65px box. Nothing here
     carries icons, so the reservation is collapsed. */
  .corner :global(.dial-box) {
    height: auto;
    min-height: 0;
  }
  /* The dial is sized from the same `--cell` as the squares rather than from
     the Knob's own `sm` width, so "as big as a cell" stays true if the cell
     size is ever changed. The column gap goes with it: with the legend and
     readout hidden it was still adding its 1px between them, which is how a
     66px dial measured 67px tall in a 65px row. */
  .corner :global(.knob) {
    --knob-w: var(--cell);
    gap: 0;
  }
  /* The caption beside the dial. Small caps in the axis labels' colour, so it
     reads as part of the grid's own lettering rather than as a knob legend —
     the Knob's own legend is the thing being hidden above. */
  .corner .macro-label {
    flex: none;
    order: -1;
    font-size: 0.5rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    line-height: 1;
    text-transform: uppercase;
    color: var(--copper-deep);
    white-space: nowrap;
  }

  .count {
    font-family: var(--font-num);
    font-size: 0.68rem;
    color: var(--copper-bright);
  }
  .count.none {
    color: var(--text-faint);
  }
  .reset,
  .close {
    font: inherit;
    font-size: 0.66rem;
    line-height: 1;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    padding: 4px 8px;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    background: transparent;
    color: var(--text-faint);
    cursor: pointer;
  }
  .reset:hover {
    color: var(--text);
  }
  .close {
    border-color: transparent;
    text-transform: none;
    font-size: 0.75rem;
  }
  .close:hover {
    color: var(--err);
    border-color: rgba(208, 90, 82, 0.45);
    background: rgba(208, 90, 82, 0.12);
  }

  /* `overflow: auto` is the honest fallback for a genuinely short window —
     not the normal case: at every desktop size the content fits without it. */
  .body {
    display: grid;
    grid-template-columns: auto minmax(300px, 1fr);
    gap: 4px 22px;
    align-items: start;
    padding: 14px;
    overflow: auto;
    min-height: 0;
  }
  .col-main,
  .col-side {
    min-width: 0;
  }
  /* The LFO heading starts level with the top of the grid rather than a row
     below it — there is nothing above it in this column to clear. */
  .group.first {
    margin-top: 0;
    padding-top: 0;
    border-top: none;
  }

  /* SOURCE wraps the grid; DESTINATION lives *inside* it, on the row below
     the column headers — see the note in the markup for why the macro knob
     made that necessary.

     Shrink-to-fit and centred as one block, rather than a full-width container
     with centred tracks inside it — that left the SOURCE label pinned to the
     card's edge with 140px of nothing between it and the grid it names. */
  .matrix {
    display: grid;
    grid-template-columns: auto auto;
    justify-content: center;
    gap: 6px;
    align-items: center;
  }
  .axis-src,
  .axis-dst,
  .matrix-title {
    font-size: 0.85rem;
    font-weight: 600;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--copper-deep);
  }
  /* Across the whole block, above both the grid and its SOURCE label. */
  .matrix-title {
    grid-column: 1 / -1;
    text-align: center;
    color: var(--copper);
    margin-bottom: 2px;
  }
  .axis-src {
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    justify-self: center;
  }
  /* Spans the cell columns, on its own row under the headers. */
  .axis-dst {
    grid-column: 2 / -1;
    text-align: center;
    padding-top: 4px;
  }

  /* One header column plus one per destination.
     The cell columns are capped rather than `1fr`: stretched across an 800px
     card they came out 160 wide by 56 tall, which reads as a table of rows
     that happen to sit side by side rather than as a grid. Capped and centred,
     with `aspect-ratio: 1` on the cell, the block is square and so is every
     cell in it. The header column stays `auto` so a long source name does not
     squeeze them. */
  .grid {
    /* One place for the cell size. The cells, the column headers and the
       macro dial's corner all read it, so the grid stays square whatever it
       is set to. */
    --cell: 65px;
    display: grid;
    grid-template-columns:
      minmax(6.5rem, auto)
      repeat(var(--cols), var(--cell));
    gap: 3px;
  }

  .rowhead,
  .colhead {
    display: flex;
    align-items: center;
    min-width: 0;
    padding: 2px 4px;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--bg-sunken);
    transition:
      border-color 120ms,
      background 120ms;
  }
  /* A destination header is one cell tall, like everything else in its row —
     so the bottom row reads as a row of the grid rather than as a strip of
     dropdowns tacked under it. */
  .colhead {
    position: relative;
    height: var(--cell);
    justify-content: center;
    padding: 2px;
    cursor: pointer;
  }
  /* The select covers the whole cell and paints nothing: `opacity` rather
     than `color: transparent` because it takes the native arrow with it, and
     the arrow is width this cell cannot spare. It still receives every click
     and keypress, and its popup still anchors here. */
  .colhead select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    opacity: 0;
    cursor: pointer;
    /* ⚠ `opacity: 0` does not hide the browser's own focus ring. Every other
       select here replaces the UA `outline: auto` with a copper one, so it
       never shows; this one was left with the default, and after a click it
       drew Chrome's white ring on top of the cell's copper one — two rings,
       one of them not ours. The cell below carries the visible ring; the
       control that actually holds focus must draw nothing. */
    outline: none;

    /* ⚠ An invisible control still dresses its popup. Chrome takes the option
       list's ground, its selected row and its font from the <select>'s own
       computed style — not from the `option` rules, which only reach the rows
       themselves. Left unstyled, this one computed to black-on-white in Arial
       while every other picker here was 204,211,220 on transparent in the
       panel's UI face, so the destination list opened as a white system menu
       with a blue selected row: the same list, wearing the wrong clothes.
       `opacity: 0` hides the control, never the popup it opens. */
    font-family: var(--font-ui);
    font-size: 0.84rem;
    color: var(--text);
    background: transparent;
  }
  /* The label the cell actually shows. Wraps, centres, and breaks inside a
     word only if one is too long for 65px on its own. */
  .colhead-text {
    pointer-events: none;
    /* Belt to the braces above: the select swallows the pointer, so a drag
       cannot start here — but a long-press on a touch screen, or a selection
       dragged in from outside the grid, would otherwise highlight a label
       that is meant to read as part of the control. */
    user-select: none;
    width: 100%;
    text-align: center;
    font-family: var(--font-ui);
    font-size: 0.66rem;
    line-height: 1.2;
    white-space: normal;
    overflow-wrap: anywhere;
    color: var(--text);
    flex: 0 0 auto;
  }
  /* The focus ring moves to the cell: the select itself is invisible, so its
     own outline would be too. */
  .colhead:hover {
    border-color: var(--hairline-strong);
  }
  .colhead:focus-within {
    outline: 2px solid var(--copper);
    outline-offset: 1px;
  }
  /* The row's macro opt-out. Faint until engaged, because "following the
     macro" is the normal state and sixteen loud padlocks would compete with
     the routing itself for attention. */
  .lock {
    flex: none;
    font-size: 0.62rem;
    line-height: 1;
    padding: 2px 3px;
    border: none;
    border-radius: 3px;
    background: transparent;
    opacity: 0.28;
    cursor: pointer;
    filter: grayscale(1);
    transition:
      opacity 120ms,
      filter 120ms;
  }
  .lock:hover {
    opacity: 0.75;
  }
  .lock.on {
    opacity: 1;
    filter: none;
  }
  .lock:focus-visible {
    outline: 2px solid var(--copper);
    outline-offset: 1px;
    opacity: 1;
  }

  /* Both span the full width of .lfo, under the dial and the trace alike. */
  .lfo-shape,
  .lfo-modes {
    grid-column: 1 / -1;
    min-width: 0;
  }
  .lfo-modes {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
  }
  /* Last resort if a narrower card ever leaves even the full width short: the
     segments wrap rather than push the column — and the column's min-content
     is what steals width from the matrix beside it. */
  .lfo-shape :global(.segmented),
  .lfo-modes :global(.segmented) {
    flex-wrap: wrap;
  }

  /* ⚠ A selector looks the same whether or not it names something. A lit
     state for chosen pickers, with four rows, four columns and two jacks on
     screen, makes the block read as ten different-looking controls that
     change shape as you fill them in. The routing is already legible from
     the cells, which are the thing that actually carries a depth, and from
     the "N routed" count in the bar — so only the cells light up. */

  /* Centred, in the panel's own UI face, and a step up in size.
     `font-family` is set rather than left to `font: inherit`: a <select> is a
     replaced element and several browsers hand it the system UI font
     regardless of what it inherits, which is what made these read as browser
     chrome sitting inside the panel rather than as part of it.
     `text-align-last` is the property that actually centres the *closed*
     select — `text-align` alone only reaches the option list in some
     engines. */
  .rowhead select,
  .field select {
    flex: 1;
    min-width: 0;
    font-family: var(--font-ui);
    font-size: 0.84rem;
    letter-spacing: 0.01em;
    text-align: center;
    text-align-last: center;
    padding: 4px 2px;
    border: none;
    border-radius: 3px;
    background: transparent;
    color: var(--text);
    cursor: pointer;
  }
  /* No arrow on the grid's own pickers. A source row and a destination cell
     are read as a pair — one names what moves, the other what it moves — and
     only the row could carry a chevron, because the destination's control is
     invisible and its label has to wrap. One of the two having an arrow made
     them look like different kinds of control, which is the thing this whole
     block is trying not to do. `appearance: none` removes the arrow and the
     UA bezel with it; the popup, the keyboard handling and the accessible
     name are untouched. The expander's jacks keep theirs — they are ordinary
     rows in a rail, not cells in a grid. */
  .rowhead select {
    appearance: none;
    -webkit-appearance: none;
  }
  /* The option list is drawn by the OS and centring it is not reliably
     supported, so it is left to read left-aligned — the closed control is
     what sits in the grid and what this rule is for.

     Destination headers are not in this set: theirs is invisible and the
     label is a span beside it — see `.colhead-text`. */
  .rowhead select:focus-visible,
  .field select:focus-visible {
    outline: 2px solid var(--copper);
    outline-offset: 1px;
  }
  /* The popup is drawn by the OS and does not inherit the page's colours, so
     the options need their own — otherwise a dark-themed list can render as
     dark text on a dark ground. */
  option {
    background: var(--bg-raised);
    color: var(--text);
  }

  .cell {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    aspect-ratio: 1;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--bg-sunken);
    cursor: ns-resize;
    touch-action: none; /* or a drag scrolls the card on a touch screen */
    transition:
      border-color 120ms,
      background 120ms;
  }
  .cell.on {
    border-color: var(--copper);
    background: rgba(192, 137, 74, 0.1);
  }
  /* A depth set on a row or column that is currently Off/None. It is doing
     nothing, and silently blanking it would lose a number the user typed —
     so it is shown, faded, as something to notice rather than to trust. */
  .cell.dim {
    border-color: var(--hairline-strong);
    border-style: dashed;
  }
  .cell.dim .val {
    color: var(--text-faint);
  }
  .cell:focus-visible {
    outline: 2px solid var(--copper);
    outline-offset: 1px;
  }
  .cell.missing {
    border-style: dashed;
    opacity: 0.3;
    cursor: default;
  }

  .val {
    font-family: var(--font-num);
    font-size: 0.86rem;
    color: var(--copper-bright);
    line-height: 1;
  }

  .bar-track {
    position: relative;
    width: 70%;
    height: 5px;
    border-radius: 1px;
    background: rgba(255, 255, 255, 0.05);
  }
  .centre {
    position: absolute;
    top: -1px;
    bottom: -1px;
    left: 50%;
    width: 1px;
    background: var(--hairline-strong);
  }
  .fill {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--copper);
    border-radius: 1px;
  }
  /* Negative depth inverts the source, so it gets its own colour rather than
     a copper bar pointing the other way — direction says which way it moves,
     colour says it is an inversion. */
  .fill.neg {
    background: var(--led-2);
  }

  .note {
    margin: 8px 0 0;
    font-size: 0.72rem;
    line-height: 1.45;
    color: var(--text-faint);
  }

  .group {
    margin: 18px 0 8px;
    padding-top: 8px;
    border-top: 1px solid var(--hairline);
    font-size: 0.6rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--text-faint);
  }

  /* Dial on the left, trace on the right, and the two mode switches across
     the full width underneath.
     They started inside the right column, where Gate (four segments) and
     Polarity (two) came to more than it was wide — so Polarity wrapped onto
     its own line and fell off the bottom of the card. Given the whole width
     they sit side by side with room to spare. */
  .lfo {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 12px 18px;
    align-items: start;
  }
  .lfo-dial {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 5.5rem;
  }
  .period {
    margin-top: 1px;
    font-family: var(--font-num);
    font-size: 0.68rem;
    color: var(--text-faint);
  }
  /* Hidden rather than removed: the row below the readout keeps its height as
     the dial crosses 1 Hz, so the shape picker beside it does not jump. */
  .period.hidden {
    visibility: hidden;
  }

  /* Centred against the dial beside it, not pinned to the top of the row.
     The dial column is a legend, then the knob, then two readouts — so
     top-aligning put the trace level with the word RATE, leaving the knob
     sitting well below its own waveform. Centring lines the trace up with the
     middle of the dial, which is what the eye pairs them by. */
  .lfo-right {
    align-self: center;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
  }
  .wave-box {
    position: relative;
    height: 54px;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--bg-sunken);
    overflow: hidden;
    width: 70%;
  }
  .wave {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* Dashed, so it reads as a reference line rather than as part of the trace —
     a solid rule at mid height looks like a square wave sitting behind the
     shape you actually selected. */
  .wave .mid {
    stroke: var(--hairline-strong);
    stroke-width: 1;
    stroke-dasharray: 2 3;
    vector-effect: non-scaling-stroke;
  }
  .wave .trace {
    fill: none;
    stroke: var(--copper);
    stroke-width: 1.6;
    /* The viewBox is stretched to the element's width, so a uniform stroke
       would come out thinner vertically than horizontally. */
    vector-effect: non-scaling-stroke;
    stroke-linejoin: round;
  }
  .dot {
    position: absolute;
    width: 7px;
    height: 7px;
    margin: -3.5px 0 0 -3.5px; /* centre on the point, not below-right of it */
    border-radius: 50%;
    background: var(--copper-bright);
    box-shadow: 0 0 6px var(--copper-glow);
    pointer-events: none;
  }

  .jacks {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* M45c — the CC number, and shortcuts to the controllers that have names.
     Built out of the same `.field` the jacks use so the block reads as one
     more row of the same kind, with the number where their select sits. */
  /* ⚠ The left column is an `auto` grid track, so a paragraph in it sizes the
     track by its *max-content* — one unwrapped line — and every pixel that
     wins comes off the LFO rail beside it, which has a 300px floor and starts
     wrapping its segmented controls when it hits it. Adding the CC note took
     the column from 506px to 628 and folded SHAPE onto two rows. Capping the
     prose is what keeps the split where the grid wants it; the measure is a
     comfortable one to read anyway. */
  .col-main .note {
    max-width: 56ch;
  }

  /* One line: the number, then the shortcuts to the controllers that have
     names. `nowrap` and a shrinkable preset row rather than `flex-wrap`,
     because wrapping put the shortcuts on a line of their own and they read
     as a second, unrelated control there. Below ~360px the phone rule at the
     bottom lets them wrap again, which is the one width where they must. */
  .midicc {
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 8px;
    margin-top: 14px;
  }
  .midicc .field {
    flex: 0 0 auto;
    padding-right: 10px;
  }
  .midicc input {
    width: 4.5rem;
    min-width: 0;
    padding: 4px 6px;
    border: none;
    border-radius: 3px;
    background: transparent;
    font-family: var(--font-ui);
    font-size: 0.84rem;
    text-align: center;
    color: var(--text);
  }
  .midicc input:focus-visible {
    outline: 2px solid var(--copper);
    outline-offset: 1px;
  }

  .midicc input::-webkit-outer-spin-button,
  .midicc input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  /* Firefox */
  .midicc input[type="number"] {
    -moz-appearance: textfield;
  }

  .spin-up,
  .spin-down {
    flex: 0 0 auto;
    padding: 4px 8px;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--bg-sunken);
    font-family: var(--font-ui);
    font-size: 0.62rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-faint);
    cursor: pointer;
    transition:
      border-color 120ms,
      color 120ms;
  }
  .spin-up:hover,
  .spin-down:hover {
    border-color: var(--hairline-strong);
    color: var(--text);
  }

  .cc-presets {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    gap: 4px;
  }
  /* Sized to their labels, not stretched across the line: under the grid this
     row has 600px to play with, and four buttons growing to fill it read as
     four big empty slabs rather than as shortcuts beside a number. */
  .cc-presets button {
    flex: 0 1 auto;
    min-width: 4.5rem;
    padding: 4px 8px;
    white-space: nowrap;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--bg-sunken);
    font-family: var(--font-ui);
    font-size: 0.62rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-faint);
    cursor: pointer;
    transition:
      border-color 120ms,
      color 120ms;
  }
  .cc-presets button:hover {
    border-color: var(--hairline-strong);
    color: var(--text);
  }
  .cc-presets button.on {
    border-color: var(--copper-deep);
    background: rgba(192, 137, 74, 0.08);
    color: var(--copper-bright);
  }
  /* The expander rows, built like the grid's own headers rather than as a
     label with a browser dropdown after it: same border, same sunken ground,
     same lit state when the jack is carrying something. */
  .field {
    /* Two jacks to a line wherever the line can hold them. The basis is what
       decides that: 240px each meant they only ever fitted side by side in the
       one-column layout, so in the two-column one — where the side rail is
       ~420px and has the room — they stacked anyway. 180 puts the wrap point
       at ~368px of rail, which is under every width the rail actually takes
       and still above the phone's ~330, where a shared line would leave the
       select too narrow for "Envelope". */
    flex: 1 1 180px;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 4px 6px 4px 12px;
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    background: var(--bg-sunken);
    transition:
      border-color 120ms,
      background 120ms;
  }
  .field-label {
    flex: none;
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--text-faint);
    white-space: nowrap;
  }

  .empty {
    margin: 0;
    font-size: 0.8rem;
    color: var(--text-faint);
  }

  /* Phone width. A 4 × 4 grid of selects genuinely does not fit ~360 px, so
     the header column collapses to a narrow strip and the cells shrink to
     their numbers — the grid stays a grid, which is the point of it, and the
     source names move into the select's own popup where there is room. */
  /* One column again below the point where two stop fitting: the grid wants
     ~500px and the LFO ~320, so under about 900 there is no width to split. */
  @media (max-width: 900px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }
    .group.first {
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1px solid var(--hairline);
    }
  }

  @media (max-width: 620px) {
    /* The bar still wraps: it holds a title, a count and two buttons, and
       that is close enough to 390px to want the escape hatch. The macro is no
       longer in there — it is a full-width fader under the grid, which needs
       no narrow-screen special case. */
    .bar {
      flex-wrap: wrap;
    }

    /* The one width where the CC shortcuts cannot share a line with the
       number and still be readable — four labels plus a 4.5rem field needs
       ~340px, and the rail here is narrower than that. */
    .midicc {
      flex-wrap: wrap;
    }

    .rowhead select {
      font-size: 0.62rem;
    }
    .colhead-text {
      font-size: 0.56rem;
      line-height: 1.15;
    }
    /* The cap goes and the columns share what is left, so the grid fills a
       narrow screen instead of sitting in a centred column with margins it
       cannot afford. `aspect-ratio` still holds, so the cells stay square —
       just smaller. */
    .grid {
      grid-template-columns:
        minmax(3.4rem, auto)
        repeat(var(--cols), minmax(0, 1fr));
      justify-content: stretch;
      gap: 2px;
    }
    .val {
      font-size: 0.72rem;
    }
    .axis-src,
    .axis-dst {
      display: none;
    }
    .matrix {
      grid-template-columns: minmax(0, 1fr);
      justify-content: stretch;
    }
    .matrix > .grid {
      grid-column: 1;
    }

    /* The dial and the trace stop sharing a line: at this width the trace was
       squeezed to about 150px, which is not enough for two cycles to read. */
    .lfo {
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
    }
    .lfo-dial {
      align-self: flex-start;
    }

    /* Five glyph-and-label segments do not fit 390px — SQUARE and S&H fell off
       the end. The glyph *is* the label for a waveform, so the text is the
       part that goes; `clip-path` rather than `display: none` keeps it in the
       accessibility tree, so each button is still announced by name. */
    .lfo-right :global(.seg span) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .lfo-right :global(.seg) {
      min-width: 0;
    }
  }
  /* M96 — the tempo an external clock imposes, and the dial it overrides. */
  .overridden {
    opacity: 0.45;
  }
  .clock-ext {
    margin: 0.35rem 0 0;
    font-size: 0.8rem;
    color: var(--text-dim);
    font-variant-numeric: tabular-nums;
  }
  .clock-ext b {
    color: var(--copper-bright);
    font-weight: 600;
  }

  /* M53 — tempo dial beside the sync picker. */
  .clock {
    display: flex;
    align-items: flex-end;
    gap: 16px;
  }
</style>
