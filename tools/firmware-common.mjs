/**
 * Shared by tools/mirror-firmware.mjs and scripts/fetch-firmware.mjs.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** modules.json and every modules/<id>/module.json, keyed by id. */
export function loadModules(root) {
  const registry = JSON.parse(readFileSync(join(root, "modules.json"), "utf8"));
  const modules = {};
  for (const src of registry.sources)
    for (const id of Object.keys(src.modules))
      modules[id] = JSON.parse(
        readFileSync(join(root, "modules", id, "module.json"), "utf8"),
      );
  return { registry, modules };
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A firmware asset name, as each module repository's release workflow writes
 * it. Groups: 1 the module's firmware prefix, 2 the version, 3 the board.
 *
 *   AlloyFlux-v0.2.0.uf2         one image for both boards → board "any"
 *   AlloyFlux-v0.1.0-pico2w.uf2  a per-board image (v0.1.0) → that board
 */
export function assetPattern(mods) {
  const names = mods.map((m) => escape(m.firmware)).join("|");
  return new RegExp(`^(${names})-(.+?)(?:-(pico2w|pico2))?\\.uf2$`);
}

/**
 * The part of a release body written for players: what sits between the
 * alloy:notes markers. Without them, whatever precedes the install text, or
 * the whole body if that is gone too.
 */
const INSTALL_TEXT = /\*\*Firmware\*\* — easiest from the Alloy Controller|Easiest to install from the Alloy Controller|Firmware for /;

export function releaseNotes(body) {
  if (!body) return "";
  const m = /<!-- alloy:notes -->([\s\S]*?)<!-- \/alloy:notes -->/.exec(body);
  if (m) return m[1].trim();
  const cut = body.search(INSTALL_TEXT);
  return (cut >= 0 ? body.slice(0, cut) : body).trim();
}
