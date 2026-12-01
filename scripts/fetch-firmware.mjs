#!/usr/bin/env node
/**
 * Copy recent firmware releases into the Controller's site, for its updater.
 *
 *   node scripts/fetch-firmware.mjs dist/firmware
 *
 * Writes `<out>/manifest.json` and `<out>/<tag>/<asset>.uf2` for the last few
 * releases of every module. The page then fetches everything from its own
 * origin: GitHub's release downloads redirect to a host that sends no CORS
 * headers, so a browser cannot read them directly, and the anonymous API limit
 * (60 requests an hour, per IP) is not something a user's update should hinge
 * on. The deploy job runs this after `vite build`, not before, so the PWA's
 * precache never includes megabytes of firmware.
 *
 * The releases read are this repository's own: tools/mirror-firmware.mjs
 * copies each module repository's firmware here as `<source id>-<tag>`, and
 * modules.json says which prefix belongs to which source. The manifest
 * carries the original tag as the version, which is what the firmware itself
 * reports.
 *
 * Never fails the deploy. No token, no network, no releases yet: all of them
 * write an empty manifest, and the updater says there is nothing to install
 * rather than the site not shipping at all.
 *
 * Env: GH_TOKEN (or GITHUB_TOKEN), GITHUB_REPOSITORY (owner/name), and
 * FIRMWARE_RELEASES, how many releases to keep per source (default 6).
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assetPattern, loadModules, releaseNotes } from "../tools/firmware-common.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = process.argv[2] ?? "dist/firmware";
const repo = process.env.GITHUB_REPOSITORY || "VoltageFoundryMod/AlloyController";
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
const keep = Number(process.env.FIRMWARE_RELEASES || 6);

const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function writeManifest(releases) {
  await mkdir(out, { recursive: true });
  const manifest = { generated: new Date().toISOString(), repo, releases };
  await writeFile(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`firmware: ${releases.length} release(s) → ${out}/manifest.json`);
}

async function main() {
  const { registry, modules } = loadModules(root);

  const all = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`,
      { headers },
    );
    if (!res.ok) throw new Error(`releases: HTTP ${res.status}`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) break;
  }

  const releases = [];
  for (const src of registry.sources) {
    const prefix = `${src.id}-`;
    const mods = Object.keys(src.modules).map((id) => modules[id]);
    const pattern = assetPattern(mods);
    const idOf = Object.fromEntries(mods.map((m) => [m.firmware, m.id]));

    let kept = 0;
    for (const rel of all) {
      if (rel.draft || !rel.tag_name.startsWith(prefix)) continue;
      const version = rel.tag_name.slice(prefix.length);
      const images = {};
      for (const asset of rel.assets ?? []) {
        const m = pattern.exec(asset.name);
        if (!m) continue;
        const [, fw, , board = "any"] = m;
        const dl = await fetch(asset.url, {
          headers: { ...headers, Accept: "application/octet-stream" },
        });
        if (!dl.ok) {
          console.warn(`firmware: skipping ${asset.name}: HTTP ${dl.status}`);
          continue;
        }
        const bytes = new Uint8Array(await dl.arrayBuffer());
        await mkdir(join(out, rel.tag_name), { recursive: true });
        await writeFile(join(out, rel.tag_name, asset.name), bytes);
        const id = idOf[fw];
        images[id] ??= {};
        images[id][board] = { file: `${rel.tag_name}/${asset.name}`, size: bytes.length };
      }
      if (Object.keys(images).length === 0) continue;

      releases.push({
        version,
        date: rel.published_at,
        prerelease: !!rel.prerelease,
        notes: releaseNotes(rel.body),
        images,
      });
      if (++kept >= keep) break;
    }
  }

  // Newest first across every source, as the updater lists them.
  releases.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  await writeManifest(releases);
}

main().catch(async (err) => {
  console.warn(`firmware: ${err.message} — publishing an empty catalogue`);
  await writeManifest([]);
});
