/**
 * The engine catalogue's open state — which part it is choosing a sound for,
 * or null when closed.
 *
 * A store rather than a prop because the thing that opens it, a part's engine
 * button, is inside PanelView's scaled stage, and the catalogue itself has to
 * be a sibling of that (a fixed-position card inside a transformed ancestor
 * renders at the wrong size and place; see ModMatrixOverlay). App.svelte
 * renders it and applies what it picks.
 */
import { writable } from "svelte/store";

/** 1-based part number, or null. */
export const engineCatalogPart = writable<number | null>(null);

export const openEngineCatalog = (part: number) => engineCatalogPart.set(part);
export const closeEngineCatalog = () => engineCatalogPart.set(null);

/** Move to another part while the catalogue is open, wrapping at the ends. */
export const stepEngineCatalog = (delta: number, parts = 6) =>
  engineCatalogPart.update((p) =>
    p === null ? p : ((((p - 1 + delta) % parts) + parts) % parts) + 1,
  );
