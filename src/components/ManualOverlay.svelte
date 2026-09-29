<script lang="ts">
  /**
   * ManualOverlay — the connected module's user manual, inside the Controller.
   *
   * The pages are rendered from modules/<id>/MANUAL.md at build time
   * (scripts/build-manuals.mjs) and ship in dist/, so this works offline and in
   * every shell: the installed PWA precaches them, and the phone apps and the
   * plugin embed them. An overlay rather than a navigation, because leaving the
   * page would drop the module's connection; an iframe rather than inlined
   * HTML, because the manual brings its own stylesheet and anchors.
   */
  import { onMount } from "svelte";
  import { isHostShell, isNativeShell } from "../lib/platform";

  let {
    moduleId,
    moduleName,
    onclose,
  }: { moduleId: string; moduleName: string; onclose: () => void } = $props();

  const src = $derived(
    `${import.meta.env.BASE_URL}manual/${moduleId}/index.html`,
  );
  // A new tab only means something in a browser; in the app shells and the
  // plugin it would try to leave the app.
  const canPopOut = !isHostShell() && !isNativeShell();

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onclose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
</script>

<div class="manual" role="dialog" aria-modal="true" aria-label="{moduleName} manual">
  <header>
    <span class="title">{moduleName} — Manual</span>
    <span class="spacer"></span>
    {#if canPopOut}
      <a href={src} target="_blank" rel="noopener">Open in new tab</a>
    {/if}
    <button class="close" onclick={onclose} aria-label="Close manual">✕</button>
  </header>
  <iframe {src} title="{moduleName} manual"></iframe>
</div>

<style>
  .manual {
    position: fixed;
    inset: 0;
    /* Above everything, the bottom drawer dock (100) included: the manual is
       the one thing on screen while it is open. */
    z-index: 200;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  header {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.45rem 16px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--hairline);
    font-size: 0.85rem;
  }
  .title {
    color: var(--text);
    font-weight: 600;
    letter-spacing: 0.04em;
  }
  .spacer {
    flex: 1;
  }
  a {
    color: var(--copper-bright);
    font-size: 0.78rem;
  }
  .close {
    background: none;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    color: var(--text);
    padding: 0.15rem 0.55rem;
    cursor: pointer;
    font: inherit;
  }
  .close:hover {
    border-color: var(--copper);
  }
  iframe {
    flex: 1;
    width: 100%;
    border: 0;
    background: var(--bg);
  }
</style>
