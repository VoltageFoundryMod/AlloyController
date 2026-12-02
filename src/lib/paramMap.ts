/**
 * Parameter maps, keyed by module.
 *
 * Hand-written, unlike the per-module tables it re-exports — those are emitted
 * into src/lib/generated/ by tools/gen-params.mjs from each module's
 * params.json. Every module's table is in the bundle and the active one is
 * picked at runtime, from whichever module answered the discovery probe (see
 * activeModule.ts).
 *
 * That costs nothing over a build-time branch, which would not tree-shake
 * either: Rollup keeps a namespace import alive once anything reads through
 * it. A few KB in a ~98 KB bundle.
 *
 * Reactive consumers subscribe to `params`; parsers and other non-reactive
 * callers take `currentParams()`.
 */

import { derived, type Readable } from "svelte/store";
import { activeModule, currentModule } from "./activeModule";
import type { CCParam } from "./paramMapTypes";
import { REGISTRY } from "./generated/registry";

export type { CCParam, ParamType, SelectOption } from "./paramMapTypes";
export { ccToFloat, floatToCC } from "./paramMapTypes";

/** One module's tables. A parameter's `category` is a UI grouping read out
 *  of the data at runtime (see panelLayout.ts), not a compile-time type. */
export interface ModuleParams {
  readonly PARAM_MAP: CCParam[];
}

const TABLES: Readonly<Record<string, ModuleParams>> = Object.fromEntries(
  REGISTRY.map((m) => [m.info.id, { PARAM_MAP: m.params }]),
);

/** Tables for a module id. Falls back to Alloy Flux rather than throwing. */
export function paramsFor(moduleId: string): ModuleParams {
  return TABLES[moduleId] ?? TABLES.alloyflux ?? Object.values(TABLES)[0];
}

/** Tables for the active module, for code that cannot subscribe. */
export function currentParams(): ModuleParams {
  return paramsFor(currentModule().id);
}

/** Tables for the active module, following it as it changes. */
export const params: Readable<ModuleParams> = derived(activeModule, (m) =>
  paramsFor(m.id),
);
