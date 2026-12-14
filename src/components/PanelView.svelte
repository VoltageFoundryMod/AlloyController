<script lang="ts" module>
  /**
   * The panel is composed once at its module's design width (see
   * PanelLayout.stageWidth) and then scaled to whatever the window is, rather
   * than reflowing. That is the whole point: a layout that reflows has to look
   * right at every width, which in practice means it looks deliberate at none —
   * sections either stretch into half-empty outlines on a wide monitor or wrap
   * into a column stacked down the left. Zooming a fixed composition keeps the
   * proportions the layout was tuned for.
   */

  /**
   * The width below which the panel is not worth zooming — it stacks instead.
   *
   * ⚠ This is **only** the stacking threshold (see `shouldStack`), not a
   * floor on the zoom. On the width axis a floor is right, because the
   * alternative below it is pan-and-hunt and stacking beats that. On the
   * *height* axis it is wrong, because the alternative below it is a panel
   * with its bottom band clipped or behind a scrollbar, and a smaller panel
   * beats both. Width can afford a floor because it has somewhere to go when
   * it hits one; height has nowhere.
   */
  export const MIN_SCALE = 0.62;
  /** Nor grow past it — knobs the size of coasters help nobody. */
  const MAX_SCALE = 1.3;
  /**
   * Sanity floor on the zoom, not a legibility one.
   *
   * Deliberately far below anything usable: its job is to stop a degenerate
   * measurement (a frame measured mid-layout at a few pixels) producing a
   * scale of zero, not to decide when the panel has become too small. That
   * judgement belongs to MIN_SCALE and the stacking rule above.
   */
  const ABS_MIN_SCALE = 0.25;

  /**
   * Should the panel stack into one column instead of zooming? (M78d)
   *
   * Zooming a fixed composition is the right answer everywhere there is room
   * for it. Where there is not, it does not produce a smaller panel — it
   * produces the same panel behind a horizontal scrollbar, pan-and-hunt, with
   * every knob too small to grab. So the sections stack at their *native* size
   * and the page scrolls vertically, which is the one thing a phone is good
   * at. That deliberately reverses the module comment above, but only where
   * its premise — that there is room to zoom into — is false.
   *
   * ⚠ This was a fixed 820 px breakpoint and that was wrong twice over.
   *
   * It was a guess rather than a measurement: the frame only scrolls once the
   * fit falls under MIN_SCALE, which for Alloy Flux's 1900-unit stage is
   * 1178 px and for Alloy Coil's 1050-unit one is 651 px. One number cannot be
   * right for both, and 820 was right for neither — it left Alloy Flux
   * scrolling horizontally between 820 and 1178, which is exactly where a
   * **phone in landscape** sits at ~844 px. The complaint that started this
   * was a landscape phone showing the desktop panel.
   *
   * Deriving it from the stage instead makes it true per module and by
   * construction: stack precisely when the panel could not be shown whole.
   * Coil at 844 px fits at 0.80 and correctly stays zoomed.
   *
   * Takes the **viewport** width, never the frame's. The rail gives its width
   * back when the layout stacks, so measuring the frame would feed back on
   * itself: narrow → rail becomes a sheet → frame is wider → not narrow →
   * rail takes width again, oscillating forever at one particular window size.
   */
  export function shouldStack(viewportW: number, stageW: number): boolean {
    return viewportW < stageW * MIN_SCALE;
  }
</script>

<script lang="ts">
  /**
   * PanelView — the module as a single screen of controls.
   *
   * Replaces the scrolling list of range sliders with the layout in
   * lib/panelLayout.ts, drawn in the panel's own visual language. It owns none
   * of the state: values, refs and hints all belong to App.svelte, which is
   * what lets the panel and the older list view be two renderings of one patch
   * rather than two copies of it.
   */
  import type { CCParam } from "../lib/paramMap";
  import type { PanelControl, ResolvedSection } from "../lib/panelLayout";
  import { layoutFor, pagesFor, stageWidthFor } from "../lib/panelLayout";
  import Knob from "./panel/Knob.svelte";
  import PanelSelect from "./panel/PanelSelect.svelte";
  import PanelSection from "./panel/PanelSection.svelte";
  import FxChainVisual from "./FxChainVisual.svelte";
  import EnvelopeGraph from "./EnvelopeGraph.svelte";
  import FilterResponse, { type FilterModeName } from "./FilterResponse.svelte";
  import ScaleKeys from "./panel/ScaleKeys.svelte";

  let {
    moduleId,
    map,
    paramValues = $bindable(),
    selectValues = $bindable(),
    sliderRefs,
    selectRefs,
    sliderHints = {},
    sliderDisplays = {},
    sliderLabels = {},
    sliderSubs = {},
    disabledParams = new Set<string>(),
    stacked = false,
  }: {
    moduleId: string;
    map: CCParam[];
    /** Float values keyed by CC — slider-type params only. */
    paramValues: Record<number, number>;
    /** Raw CC values keyed by CC — select-type params only. */
    selectValues: Record<number, number>;
    /** Written by bind:this so App can push inbound CC into each control. */
    sliderRefs: Record<number, { applyCC: (v: number) => void }>;
    selectRefs: Record<number, { applyCC: (v: number) => void }>;
    /** Mode-contextual hints and readouts, keyed by param name. */
    sliderHints?: Record<string, string | undefined>;
    sliderDisplays?: Record<string, string | undefined>;
    /**
     * Legends that follow the patch, keyed by param name, over the layout's
     * own: Alloy Strike's macro knobs, named by the engine each part runs.
     */
    sliderLabels?: Record<string, string | undefined>;
    /**
     * Sublabels that follow the patch, over the layout's own: Alloy Strike's
     * mixer strips name the sound each part is running under the part number.
     */
    sliderSubs?: Record<string, string | undefined>;
    /** Param names the current mode ignores — drawn greyed and inert. */
    disabledParams?: Set<string>;
    /**
     * Stack into one column at native size instead of zooming (M78d).
     *
     * Owned by App.svelte rather than decided here, because the same answer
     * has to move the utility rail and the connection bar as well — three
     * places computing it separately is three chances for them to disagree
     * mid-resize and for the rail to keep a third of a phone screen while the
     * panel below it has already stacked. App derives it with `shouldStack()`
     * from this module, so there is one rule and one reading of it.
     */
    stacked?: boolean;
  } = $props();

  const allSections = $derived(layoutFor(moduleId, map));

  // Pages (PanelLayout.pages): a tab strip, and only the active page's
  // sections on the stage. The choice is remembered per module, so a reload
  // or a reconnect comes back to the page you were on.
  const pages = $derived(pagesFor(moduleId));
  const PAGE_KEY = "alloy.panelPage.";
  let pageIdx = $state(0);
  $effect(() => {
    // Re-read when the module changes (App keys this component on it, so
    // that is on mount in practice).
    let saved = "";
    try {
      saved = localStorage.getItem(PAGE_KEY + moduleId) ?? "";
    } catch {
      /* storage unavailable: start on the first page */
    }
    pageIdx = Math.max(0, pages.indexOf(saved));
  });
  const activePage = $derived(pages[pageIdx] ?? pages[0]);
  const sections = $derived(
    pages.length
      ? allSections.filter((s) => s.page === activePage)
      : allSections,
  );
  function choosePage(i: number) {
    pageIdx = i;
    try {
      localStorage.setItem(PAGE_KEY + moduleId, pages[i]);
    } catch {
      /* not worth failing a tab click over */
    }
  }
  // Design width is per module — see PanelLayout.stageWidth.
  const stageW = $derived(stageWidthFor(moduleId));

  // ── Zoom to fit ────────────────────────────────────────────────────────────
  // The stage is laid out at stageW and transform-scaled. A transform does not
  // affect layout, so the wrapper is also given the scaled height explicitly —
  // without that the page would reserve the unscaled height and leave a gap
  // below the panel (or clip it, when scaled up).
  let frameEl = $state<HTMLElement | null>(null);
  let stageEl = $state<HTMLElement | null>(null);
  let scale = $state(1);
  let stageHeight = $state(0);

  $effect(() => {
    if (!frameEl || !stageEl) return;
    const frame = frameEl;
    const stage = stageEl;

    const measure = () => {
      // Stacked, at native size: there is no zoom to compute and the stage-box
      // is not sized from `scale` either, so measuring would only fight the
      // ResizeObserver it is triggered by.
      if (stacked) {
        scale = 1;
        return;
      }
      // offsetHeight is the *layout* height, which a transform does not
      // affect — so this stays the stage's natural size however it is scaled,
      // and the fit below cannot oscillate.
      const natural = stage.offsetHeight;
      stageHeight = natural;

      const availW = frame.clientWidth;
      // The frame's own box, not a sum derived from the window.
      //
      // ⚠ Not `window.innerHeight` minus an estimate of the chrome: an
      // estimate that under-counts shows only on a stage bound by height
      // (Alloy Coil's), as a vertical scrollbar. The shell bounds its own
      // height and gives this frame what is left, so the frame's clientHeight
      // *is* the available height — nothing to under-count, and no constant to
      // keep in step with the CSS. It cannot
      // feed back either: the frame is a flex child sized by its parent, and
      // the stage inside is absolutely positioned, so neither this measurement
      // nor the scale it produces can change what is being measured.
      const availH = frame.clientHeight;
      if (availW <= 0 || availH <= 0 || natural <= 0) return;

      // Fit both axes, not just width: fitting width alone pushes the effects
      // band off the bottom of the screen on a wide monitor — the panel grows
      // exactly when there is no more vertical room for it.
      //
      // ⚠ Floored at ABS_MIN_SCALE, *not* at MIN_SCALE. At MIN_SCALE, a window
      // (or an open drawer) squeezing the frame past 0.62 would leave the stage
      // hanging over the edge, clipped or behind a scrollbar — both worse than
      // a smaller panel. MIN_SCALE exists so a *narrow* layout stacks instead
      // of becoming pan-and-hunt, and the stacking rule enforces it on the axis
      // where it means something. Letting height keep shrinking is what makes
      // "the panel always fits" true by construction.
      const fit = Math.min(availW / stageW, availH / natural);
      scale = Math.min(MAX_SCALE, Math.max(ABS_MIN_SCALE, fit));
    };

    measure();
    // The frame tracks both axes of the space the shell gives it; the stage's
    // own height changes when a section grows (a mode switch revealing a
    // control, a legend wrapping). Observing the frame now covers the window
    // resize case too, since the shell is bounded by the viewport and passes
    // that down — so there is no separate window listener to keep in step.
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    ro.observe(stage);
    return () => ro.disconnect();
  });

  // The inline diagrams need a handful of specific parameters. Resolving them
  // by name rather than by CC number is what keeps them module-safe: CC 92 is
  // Alloy Flux's COLOR and Alloy Coil's revdecay.
  const ccOf = $derived(new Map(map.map((p) => [p.name, p.cc] as const)));

  /** Current float value of a named slider param, or `fallback`. */
  function val(name: string, fallback: number): number {
    const cc = ccOf.get(name);
    return cc === undefined ? fallback : (paramValues[cc] ?? fallback);
  }

  /** True when a named select param sits in the upper half of its CC range. */
  function isHigh(name: string): boolean {
    const cc = ccOf.get(name);
    return cc === undefined ? false : (selectValues[cc] ?? 0) >= 64;
  }

  /**
   * Which option of a named select is current, as an index into its own option
   * list — so a diagram reads the same list the switch beside it draws and the
   * two cannot disagree. Falls back to the first option.
   */
  function optionIdx(name: string): number {
    const param = map.find((p) => p.name === name);
    const cc = param?.cc;
    if (!param?.options || cc === undefined) return 0;
    const v = selectValues[cc] ?? 0;
    const idx = param.options.findIndex((o) => v >= o.ccMin && v <= o.ccMax);
    return idx < 0 ? 0 : idx;
  }

  /** Label of the current option of a named select. */
  function optionLabel(name: string): string | undefined {
    return map.find((p) => p.name === name)?.options?.[optionIdx(name)]?.label;
  }

  // Name of the selected scale, read out of the parameter's own option list so
  // the indicator cannot disagree with the dropdown beside it.
  const scaleLabel = $derived(optionLabel("scale"));

  // Filter mode as the plot names it. The option order in params.json follows
  // FilterMode in dsp/FilterEngine.h, so the index is the enum.
  const FILTER_MODES: FilterModeName[] = ["off", "lp", "hp", "bp", "notch"];
  const filterMode = $derived(
    FILTER_MODES[optionIdx("filtermode")] ?? ("off" as FilterModeName),
  );
  const cutoffParam = $derived(map.find((p) => p.name === "filtercutoff"));
</script>

<!-- Both drawn as snippets rather than inline, because a section can now put
     either one in two places: a diagram sits across the top of a section or
     inside one of its columns, and a control sits in the row or in a column.
     Two copies of this markup is two places for the bindings to drift. -->
{#snippet diagram(section: ResolvedSection)}
  {#if section.visual === "fxchain"}
    <div class="visual">
      <FxChainVisual
        filterPost={isHigh("fxfilterpos")}
        delayPost={isHigh("fxdelaypos")}
      />
    </div>
  {:else if section.visual === "scale"}
    <div class="visual scale">
      <ScaleKeys
        scaleCC={selectValues[ccOf.get("scale") ?? -1] ?? 0}
        label={scaleLabel}
      />
    </div>
  {:else if section.visual === "filter"}
    <div class="visual filter">
      <FilterResponse
        mode={filterMode}
        ladder={isHigh("filtertype")}
        cutoff={val("filtercutoff", 1000)}
        resonance={val("filterres", 0)}
        {cutoffParam}
      />
    </div>
  {:else if section.visual === "envelope"}
    <div class="visual envelope">
      <EnvelopeGraph
        isAdsr={isHigh("envtype")}
        attack={val("adsrattack", 0.05)}
        decay={val("adsrdecay", 0.1)}
        sustain={val("adsrsustain", 0.8)}
        release={val("adsrrelease", 0.3)}
        curve={val("curve", 0.5)}
        curveTime={val("curvetime", 1.0)}
      />
    </div>
  {/if}
{/snippet}

{#snippet control(param: CCParam, spec: PanelControl)}
  {#if param.type === "select"}
    <PanelSelect
      {param}
      label={spec.label}
      variant={spec.control === "knob" ? undefined : spec.control}
      icons={spec.icons}
      initial={selectValues[param.cc]}
      bind:this={selectRefs[param.cc]}
      onchange={(v) => (selectValues[param.cc] = v)}
    />
  {:else}
    <Knob
      {param}
      label={sliderLabels[param.name] ?? spec.label}
      sub={sliderSubs[param.name] ?? spec.sub}
      size={spec.size}
      icons={spec.icons}
      disabled={disabledParams.has(param.name)}
      bind:value={paramValues[param.cc]}
      bind:this={sliderRefs[param.cc]}
      hint={sliderHints[param.name]}
      displayOverride={sliderDisplays[param.name]}
    />
  {/if}
{/snippet}

<div class="panel">
  {#if pages.length > 1}
    <div class="pages" role="tablist" aria-label="Panel pages">
      {#each pages as name, i (name)}
        <button
          role="tab"
          class="page-tab"
          class:on={i === pageIdx}
          aria-selected={i === pageIdx}
          onclick={() => choosePage(i)}>{name}</button
        >
      {/each}
    </div>
  {/if}
  <div class="frame" class:stacked bind:this={frameEl}>
    <!-- Carries the *scaled* size as real layout, which the transformed stage
         inside it cannot: a transform never changes an element's layout box,
         so the stage still measures stageW wide at any zoom — overflowing the
         frame on every window narrower than the design width, with a
         horizontal scrollbar under content that visibly fits. With the box
         sized correctly, `margin: auto` also centres it. -->
    <!-- Stacked: the stage is in normal flow at its natural height, so the box
         must not impose the scaled size it has no scale for. -->
    <div
      class="stage-box"
      style:width={stacked ? "100%" : `${stageW * scale}px`}
      style:height={stacked ? "auto" : `${stageHeight * scale}px`}
    >
      <div
        class="stage"
        bind:this={stageEl}
        style:width={stacked ? "100%" : `${stageW}px`}
        style:transform={stacked ? "none" : `scale(${scale})`}
      >
        <div class="grid">
          {#each sections as section (section.key)}
            <PanelSection
              title={section.title}
              span={section.span}
              dialBox={section.dialBox}
              iconRow={section.iconRow}
              stretch={section.stretch}
            >
              {#if !section.visualInStack}
                {@render diagram(section)}
              {/if}

              {#each section.items as entry (entry.key)}
                {#if entry.kind === "stack"}
                  {#if entry.breakBefore}
                    <div class="break"></div>
                  {/if}
                  <div class="stack">
                    {#if entry.visual === "above"}
                      {@render diagram(section)}
                    {/if}
                    {#each entry.items as { param, control: spec } (param.cc)}
                      {@render control(param, spec)}
                    {/each}
                    {#if entry.visual === "below"}
                      {@render diagram(section)}
                    {/if}
                  </div>
                {:else}
                  {#if entry.control.breakBefore}
                    <div class="break"></div>
                  {/if}
                  {@render control(entry.param, entry.control)}
                {/if}
              {/each}
            </PanelSection>
          {/each}
        </div>
      </div>
    </div>
  </div>
</div>

<style>
  /* Contour texture, the flowing topographic lines silkscreened behind the
   * controls on the panel. Low-contrast on purpose — at full strength it
   * competes with the arcs, and the arcs are the thing you read. */
  .panel {
    position: relative;
    /* Fills the room the shell gives it and passes the remainder to .frame,
       which is what makes frame.clientHeight the real available height. */
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    padding: 26px 20px 20px;
    background-image: radial-gradient(
        ellipse 120% 80% at 50% -10%,
        rgba(192, 137, 74, 0.05),
        transparent 60%
      ),
      repeating-linear-gradient(
        104deg,
        transparent 0 13px,
        rgba(192, 137, 74, 0.028) 13px 14px
      );
  }

  /* The page tabs sit above the frame, outside the zoomed stage, so they stay
     one size whatever the page is scaled to. The frame below takes what is
     left, which is what the fit measures. */
  .pages {
    display: flex;
    gap: 6px;
    margin-bottom: 14px;
    flex: none;
  }
  .page-tab {
    font: inherit;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    padding: 6px 16px;
    color: var(--text-dim);
    background: var(--bg-raised);
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .page-tab:hover {
    color: var(--text);
  }
  .page-tab.on {
    color: var(--copper-bright);
    border-color: var(--copper-deep);
    background: var(--copper-dim);
  }

  .frame {
    /* Takes whatever height .panel has left. This is the measurement the fit
       is computed from, so it must be the frame's real box and not something
       derived — see the note in measure(). */
    flex: 1;
    min-height: 0;
    /* ⚠ Vertically **hidden**, which is safe again now the fit has no
       MIN_SCALE floor: the scale always absorbs the frame's height, so the
       stage cannot be taller than the box holding it and there is nothing to
       scroll to.

       Hidden rather than `auto` deliberately — `auto` put a scrollbar on the
       panel for a few pixels of decoration. Section titles straddle the top
       rule of their own box (see .grid's padding), so the stage's painted
       extent runs a little past its layout box; clipping that is exactly what
       the original `overflow-y: hidden` was for, and letting it grow a
       scrollbar instead is how Alloy Coil came to have one while sitting
       comfortably inside its frame with nothing open.

       Horizontally `auto` stays: a window narrow enough to need it has
       already stacked, so it is a belt-and-braces case rather than a routine
       one. */
    overflow-x: auto;
    overflow-y: hidden;
  }

  .stage-box {
    position: relative;
    margin: 0 auto;
  }

  .stage {
    /* Taken out of flow so it cannot push .stage-box, whose size is the scaled
       one set above; top-left origin so the scale is predictable. */
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: top left;
  }

  /* ── Phone layout (M78d) ────────────────────────────────────────────────
     One column at native size, scrolled vertically. Everything here is the
     stage metaphor being switched off rather than adjusted: the stage rejoins
     normal flow, stops being transformed, and the twelve-column grid — whose
     hand-tuned spans only mean anything at the design width — collapses so
     every section takes the full width it is given. */
  .frame.stacked {
    overflow-x: hidden;
    overflow-y: visible;
  }
  .frame.stacked .stage {
    position: static;
  }
  .frame.stacked .grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px 0;
    padding-inline: 4px;
  }
  /* PanelSection sets `grid-column: span var(--span)`, and a span of 5 in a
     one-column grid does not clamp — it invents four implicit columns and puts
     the section in a row of its own that is five screens wide. Reaching into
     the child's scope is the only way to say "ignore the span"; the span itself
     stays authored in panelLayout.ts, where it belongs for every other width. */
  .frame.stacked :global(.section) {
    grid-column: 1 / -1;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 24px 18px;
    /* Room for the section titles, which straddle the top rule and so stick
       out above their own box. The frame below clips vertically to keep the
       horizontal scroll honest, and without this the top band's legends lost
       their upper half to it. */
    padding: 5px;
    /* Sections take their natural height rather than stretching to the tallest
       in the row. Stretching kept the outlines tidy but left small groups —
       Voice, FX Chain, Chorus — as three controls adrift in a tall empty box,
       which reads as something missing rather than as alignment. */
    align-items: start;
  }

  /* Forces the next control onto a new line inside a section. */
  .break {
    flex-basis: 100%;
    height: 0;
    margin: 0;
  }

  /* Capped rather than full-bleed: stretching a diagram across a six-column
     section flattens it into a line with a lot of empty grid either side. */
  .visual {
    flex-basis: 100%;
    max-width: 450px;
    min-width: 0;
    margin-bottom: 2px;
  }

  /* Both plots are sized by width and take their height from their viewBox, so
     these widths are the whole size: 300 and 290 land them within two pixels
     of the same height, which is what keeps the two band-2 sections looking
     like a pair. Neither takes the full row — the switches stand beside them
     and the knobs go underneath.

     The envelope's width is also what guarantees VELOCITY keeps its line: 300
     plus TYPE and VELOCITY and their gaps is about 585 of the 928px a
     seven-column section has inside it, so there is no wrap to be had. */
  .visual.envelope {
    flex-basis: auto;
    width: 300px;
    max-width: none;
  }

  /* Sized to leave the mode and algorithm switches (about 290px together, plus
     gaps) comfortable room inside a five-column section.

     Dropped by a knob's reserved legend height (Knob's .head is 33px plus its
     3px margin) so the plot starts on the dial line rather than on the legend
     line. Sharing the row's top edge instead left it floating a full legend
     above the two dials beside it. */
  .visual.filter {
    flex-basis: auto;
    width: 290px;
    max-width: none;
    margin: 36px 0 0;
  }

  /* The scale strip is a small fixed-size graphic, not a diagram that wants
     the section width. */
  .visual.scale {
    max-width: none;
    display: flex;
    justify-content: center;
  }

  /* One column of a section's row — see PanelStack. It takes the width of its
     widest member and nothing more, so it costs the row no width a plain
     control would not have, and the members centre on each other rather than
     lining up on a left edge that only one of them reaches. */
  .stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  /* Inside a column the diagram is a member of it, not a band across the
     section — so it drops the full-basis and the fixed widths the section-wide
     placements above give it. Last, because those rules match at the same
     specificity and this one has to win. */
  .stack .visual {
    flex-basis: auto;
    width: auto;
    max-width: none;
    margin: 0;
  }

</style>
