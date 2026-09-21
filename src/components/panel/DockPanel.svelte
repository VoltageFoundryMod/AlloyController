<script lang="ts">
  /**
   * DockPanel — one panel in the right-hand utility rail.
   *
   * The rail has had three shapes, and the reasoning is worth keeping because
   * the obvious answer was wrong twice.
   *
   * It began as a **draggable overlay**, which solved "it covers the controls"
   * by making the user move the window — work handed to the person using it.
   * So it became a **dock** that took its width out of the panel's: PanelView
   * measures the room it is left and zooms to fit, so opening a panel shrank
   * the control surface rather than hiding part of it, and nothing ever needed
   * moving.
   *
   * ⚠ That is now also gone, and for a reason the dock could not have seen
   * coming: it assumed there was ground to give. Once the panel is fitted to
   * the window — which is the normal state, and the only state in a plugin
   * window the user has sized deliberately — "giving ground" means shrinking
   * every knob on screen to make room for a list of ten preset names. The
   * trade only ever looked good because the panel had slack.
   *
   * So the rail **covers a strip of the panel** and is dismissed by clicking
   * anywhere else. The part of the docking argument that survives is the part
   * that mattered: nothing has to be dragged out of the way. ModMatrixOverlay
   * reached the same answer earlier and for the same reason.
   */
  import type { Snippet } from "svelte";

  let {
    title,
    onclose,
    children,
  }: {
    title: string;
    onclose: () => void;
    children: Snippet;
  } = $props();
</script>

<section class="dock-panel" aria-label={title}>
  <header class="bar">
    <span class="title">{title}</span>
    <button class="close" onclick={onclose} aria-label={`Close ${title}`}
      >✕</button
    >
  </header>
  <div class="body">
    {@render children()}
  </div>
</section>

<style>
  .dock-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    /* Fills the rail, so `.body` below is the one thing that scrolls and its
       scrollbar is the panel's own rather than the rail's. Two nested
       scrollers is how the drawer ended up with a pair of vertical bars. */
    flex: 1;
    min-width: 0;
    border-radius: 8px;
    margin-left: 8px;
    background: var(--bg-panel);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px 6px 12px;
    border-bottom: 1px solid var(--hairline);
    border-radius: 7px 7px 0 0;
    background: var(--bg-raised);
  }

  .title {
    flex: 1;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--copper);
    white-space: nowrap;
  }

  .close {
    font: inherit;
    font-size: 0.75rem;
    line-height: 1;
    padding: 3px 7px;
    border: 1px solid transparent;
    border-radius: var(--radius);
    background: transparent;
    color: var(--text-faint);
    cursor: pointer;
  }
  .close:hover {
    color: var(--err);
    border-color: rgba(208, 90, 82, 0.45);
    background: rgba(208, 90, 82, 0.12);
  }

  /* The single scroll owner. Vertical only: the rail is a fixed width and
     everything in it is expected to fit that width or ellipsise, so a
     horizontal scrollbar here is always a symptom rather than a feature —
     hiding it makes the next one show up as clipped content, which is far
     easier to spot and fix than a bar that quietly appears. */
  .body {
    flex: 1;
    padding: 12px 14px;
    overflow-y: auto;
    overflow-x: hidden;
    min-height: 0;
    min-width: 0;
  }
</style>
