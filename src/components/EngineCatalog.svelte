<script lang="ts">
  /**
   * EngineCatalog — Alloy Strike's sound browser, in place of a dropdown.
   *
   * Opened from a part's engine button (lib/engineCatalog.ts). Every engine is
   * a card: its name, its category, what its five macros are called and a
   * line on what it is. Clicking a card gives that sound to the part and plays
   * the part's note, so choosing is listening; the Play button repeats it.
   * Filter by category or search by name as the list grows (milestone S7).
   *
   * ⚠ Rendered by App.svelte as a sibling of PanelView, never inside it: the
   * stage is a transformed ancestor, and a fixed-position card inside one is
   * scaled and offset with it. See ModMatrixOverlay.
   */
  import { midi } from "../lib/midi";
  import type { CCParam } from "../lib/paramMap";
  import {
    STRIKE_ENGINE_INFO,
    STRIKE_MACRO_LABELS,
  } from "../../modules/alloystrike/engines";
  import { DEFAULT_NOTES, noteName, strikeSettings } from "../lib/strikeSettings";
  import { engineCatalogPart, stepEngineCatalog } from "../lib/engineCatalog";

  const PARTS = [1, 2, 3, 4, 5, 6] as const;

  let {
    part,
    map,
    selectValues,
    onpick,
    onclose,
  }: {
    /** 1-based part the sound is for. */
    part: number;
    map: CCParam[];
    /** Raw CC values keyed by CC, to find the part's current engine. */
    selectValues: Record<number, number>;
    /** Give the part option `index` of its engine select. */
    onpick: (part: number, index: number) => void;
    onclose: () => void;
  } = $props();

  const param = $derived(map.find((p) => p.name === `engine${part}`));
  const options = $derived(param?.options ?? []);
  /** The option index a part is running, or -1. */
  function engineOf(n: number): number {
    const p = map.find((x) => x.name === `engine${n}`);
    if (!p?.options) return -1;
    const v = selectValues[p.cc] ?? p.default ?? 0;
    return p.options.findIndex((o) => v >= o.ccMin && v <= o.ccMax);
  }
  const currentIdx = $derived(engineOf(part));
  /** Each part's current sound, for the strip that jumps between parts. */
  const partSounds = $derived(
    PARTS.map((n) => {
      const p = map.find((x) => x.name === `engine${n}`);
      const i = engineOf(n);
      return i >= 0 ? (p?.options?.[i]?.label ?? "") : "";
    }),
  );

  interface Card {
    index: number;
    name: string;
    category: string;
    blurb: string;
    macros: readonly string[];
  }
  const cards = $derived<Card[]>(
    options.map((o, i) => ({
      index: i,
      name: o.label,
      category: STRIKE_ENGINE_INFO[i]?.category ?? "Other",
      blurb: STRIKE_ENGINE_INFO[i]?.blurb ?? "",
      macros: STRIKE_MACRO_LABELS[i] ?? [],
    })),
  );

  const categories = $derived([...new Set(cards.map((c) => c.category))]);
  let category = $state("All");
  let query = $state("");

  const shown = $derived(
    cards.filter(
      (c) =>
        (category === "All" || c.category === category) &&
        (query.trim() === "" ||
          `${c.name} ${c.category} ${c.blurb}`
            .toLowerCase()
            .includes(query.trim().toLowerCase())),
    ),
  );

  // The note this part answers to: the module's own map when it has reported
  // one, the default otherwise.
  const note = $derived(
    $strikeSettings?.note[part - 1] ?? DEFAULT_NOTES[part - 1] ?? 36,
  );

  function play() {
    midi.sendNoteOn(note, 110);
    midi.sendNoteOff(note);
  }

  function choose(index: number) {
    onpick(part, index);
    // The CC has to reach the module before the note does, or the old sound
    // plays: they travel in order, but give the engine swap a moment to land.
    setTimeout(play, 40);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onclose();
      return;
    }
    // Left and right move between parts, unless the search box wants them.
    const t = e.target as HTMLElement;
    if (t.tagName === "INPUT" || t.tagName === "SELECT") return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      stepEngineCatalog(e.key === "ArrowLeft" ? -1 : 1);
    }
  }

  let cardEl = $state<HTMLElement | null>(null);
  $effect(() => {
    cardEl?.focus();
  });
</script>

<svelte:window on:keydown={onKeydown} />

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="scrim" onclick={onclose}></div>

<div
  class="card"
  bind:this={cardEl}
  role="dialog"
  aria-modal="true"
  aria-label={`Sounds for part ${part}`}
  tabindex="-1"
>
  <header class="bar">
    <button
      class="step"
      onclick={() => stepEngineCatalog(-1)}
      aria-label="Previous part"
      title="Previous part (←)">‹</button
    >
    <span class="title">Sounds — Part {part}</span>
    <button
      class="step"
      onclick={() => stepEngineCatalog(1)}
      aria-label="Next part"
      title="Next part (→)">›</button
    >
    <span class="spacer"></span>
    <span class="note">plays {noteName(note)}</span>
    <button class="play" onclick={play} title="Play the part's note again"
      >▶ Play</button
    >
    <button class="close" onclick={onclose} aria-label="Close sound browser"
      >✕</button
    >
  </header>

  <div class="parts" role="tablist" aria-label="Part">
    {#each PARTS as n (n)}
      <button
        role="tab"
        class="part-tab"
        class:on={n === part}
        aria-selected={n === part}
        onclick={() => engineCatalogPart.set(n)}
      >
        <span class="pn">{n}</span>
        <span class="ps">{partSounds[n - 1]}</span>
      </button>
    {/each}
  </div>

  <div class="filters">
    <div class="chips" role="group" aria-label="Category">
      {#each ["All", ...categories] as c (c)}
        <button
          class="chip"
          class:on={category === c}
          aria-pressed={category === c}
          onclick={() => (category = c)}>{c}</button
        >
      {/each}
    </div>
    <input
      class="search"
      type="search"
      placeholder="Search sounds"
      aria-label="Search sounds"
      bind:value={query}
    />
  </div>

  <div class="body">
    {#if shown.length === 0}
      <p class="empty">No sound matches.</p>
    {:else}
      <div class="grid">
        {#each shown as c (c.index)}
          <button
            class="engine"
            class:current={c.index === currentIdx}
            aria-pressed={c.index === currentIdx}
            onclick={() => choose(c.index)}
          >
            <span class="top">
              <span class="name">{c.name}</span>
              <span class="cat">{c.category}</span>
            </span>
            <span class="blurb">{c.blurb}</span>
            <span class="macros">
              {#each c.macros as m, k (k)}
                <span class="macro">{m}</span>
              {/each}
            </span>
            {#if c.index === currentIdx}
              <span class="badge">On part {part}</span>
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(8, 9, 11, 0.62);
  }

  .card {
    position: fixed;
    z-index: 61;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(860px, calc(100vw - 32px));
    max-height: min(88vh, 760px);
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
  .spacer {
    flex: 1;
  }
  .step {
    font: inherit;
    font-size: 1.1rem;
    line-height: 1;
    width: 28px;
    height: 26px;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    background: transparent;
    color: var(--copper-bright);
    cursor: pointer;
  }
  .step:hover {
    background: var(--copper-dim);
    border-color: var(--copper-deep);
  }

  /* One tab per part, naming the sound it holds, so a part is found by what it
     plays rather than by number. */
  .parts {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 6px;
    padding: 10px 14px 0;
  }
  .part-tab {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    min-width: 0;
    font: inherit;
    padding: 5px 8px;
    color: var(--text-dim);
    background: transparent;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .part-tab:hover {
    color: var(--text);
  }
  .part-tab.on {
    color: var(--copper-bright);
    border-color: var(--copper-deep);
    background: var(--copper-dim);
  }
  .pn {
    font-size: 0.6rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--copper);
  }
  .ps {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.72rem;
  }

  .title {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--copper);
  }
  .note {
    font-family: var(--font-num);
    font-size: 0.68rem;
    color: var(--text-faint);
  }
  .play,
  .close {
    font: inherit;
    font-size: 0.66rem;
    line-height: 1;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    padding: 5px 9px;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    background: transparent;
    color: var(--text-dim);
    cursor: pointer;
  }
  .play:hover {
    color: var(--copper-bright);
    border-color: var(--copper-deep);
  }
  .close {
    border-color: transparent;
    text-transform: none;
    font-size: 0.75rem;
    color: var(--text-faint);
  }
  .close:hover {
    color: var(--err);
    border-color: rgba(208, 90, 82, 0.45);
    background: rgba(208, 90, 82, 0.12);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--hairline);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    flex: 1;
  }
  .chip {
    font: inherit;
    font-size: 0.68rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 4px 11px;
    border: 1px solid var(--hairline-strong);
    border-radius: 999px;
    background: transparent;
    color: var(--text-dim);
    cursor: pointer;
  }
  .chip:hover {
    color: var(--text);
  }
  .chip.on {
    color: var(--copper-bright);
    border-color: var(--copper-deep);
    background: var(--copper-dim);
  }
  .search {
    font: inherit;
    font-size: 0.78rem;
    width: 180px;
    padding: 5px 8px;
    color: var(--text);
    background: var(--bg-sunken);
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
  }

  .body {
    padding: 14px;
    overflow-y: auto;
    min-height: 0;
  }
  .empty {
    margin: 0;
    font-size: 0.8rem;
    color: var(--text-dim);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 10px;
  }
  .engine {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    font: inherit;
    text-align: left;
    padding: 10px 12px 12px;
    color: var(--text);
    background: var(--bg-raised);
    border: 1px solid var(--hairline);
    border-radius: 8px;
    cursor: pointer;
    transition:
      border-color 90ms,
      background 90ms;
  }
  .engine:hover {
    border-color: var(--copper-deep);
  }
  .engine:focus-visible {
    outline: none;
    border-color: var(--copper);
    box-shadow: 0 0 0 2px var(--copper-glow);
  }
  .engine.current {
    border-color: var(--copper);
    background: var(--copper-dim);
  }
  .top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .name {
    font-size: 0.9rem;
    font-weight: 600;
  }
  .cat {
    font-size: 0.6rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--copper);
  }
  .blurb {
    font-size: 0.74rem;
    line-height: 1.45;
    color: var(--text-dim);
  }
  .macros {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: auto;
  }
  .macro {
    font-size: 0.6rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 2px 6px;
    border: 1px solid var(--hairline-strong);
    border-radius: 3px;
    color: var(--text-faint);
  }
  .badge {
    position: absolute;
    top: -8px;
    right: 10px;
    font-size: 0.58rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--copper);
    color: var(--bg);
  }
</style>
