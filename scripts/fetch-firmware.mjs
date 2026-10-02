#!/usr/bin/env node
/**
 * Mirror recent firmware releases into the Controller's site, for its updater.
 *
 *   node scripts/fetch-firmware.mjs dist/firmware
 *
 * Writes `<out>/manifest.json` and `<out>/<tag>/<asset>.uf2` for the last few
 * releases. The page then fetches everything from its own origin, which is the
 * point: GitHub's release downloads redirect to a host that sends no CORS
 * headers, so a browser cannot read them directly, and the anonymous API limit
 * (60 requests an hour, per IP) is not something a user's update should hinge
 * on. The deploy job runs this after `vite build` — not before — so the PWA's
 * precache never includes megabytes of firmware.
 *
 * Never fails the deploy. No token, no network, no releases yet: all of them
 * write an empty manifest, and the updater says there is nothing to install
 * rather than the site not shipping at all.
 *
 * Env: GH_TOKEN (or GITHUB_TOKEN), GITHUB_REPOSITORY (owner/name), and
 * FIRMWARE_RELEASES, how many releases to keep (default 6).
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const out = process.argv[2] ?? "dist/firmware";
const repo = process.env.GITHUB_REPOSITORY || "VoltageFoundryMod/AlloyPlatform";
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
const keep = Number(process.env.FIRMWARE_RELEASES || 6);

// The names are made by release.yml's Package step; the two must agree.
//   AlloyFlux-v0.2.0.uf2         one image for both boards (M94 on) → "any"
//   AlloyFlux-v0.1.0-pico2w.uf2  a per-board image (v0.1.0)         → its board
const ASSET = /^(AlloyFlux|AlloyCoil|AlloyFathom)-(.+?)(?:-(pico2w|pico2))?\.uf2$/;
const MODULE_ID = {
  AlloyFlux: "alloyflux",
  AlloyCoil: "alloycoil",
  AlloyFathom: "alloyfathom",
};

const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function writeManifest(releases) {
  await mkdir(out, { recursive: true });
  const manifest = { generated: new Date().toISOString(), repo, releases };
  await writeFile(
    join(out, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  console.log(`firmware: ${releases.length} release(s) → ${out}/manifest.json`);
}

async function main() {
  const res = await fetch(
    `https://api.github.com/repos/${repo}/releases?per_page=30`,
    { headers },
  );
  if (!res.ok) throw new Error(`releases: HTTP ${res.status}`);
  const all = await res.json();

  const releases = [];
  for (const rel of all) {
    if (rel.draft) continue;
    const images = {};
    for (const asset of rel.assets ?? []) {
      const m = ASSET.exec(asset.name);
      if (!m) continue;
      const [, mod, , board = "any"] = m;
      const id = MODULE_ID[mod];

      // The asset endpoint with octet-stream is what works for a private
      // repository too; browser_download_url needs a cookie there.
      const dl = await fetch(asset.url, {
        headers: { ...headers, Accept: "application/octet-stream" },
      });
      if (!dl.ok) {
        console.warn(`firmware: skipping ${asset.name}: HTTP ${dl.status}`);
        continue;
      }
      const bytes = new Uint8Array(await dl.arrayBuffer());
      const dir = join(out, rel.tag_name);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, asset.name), bytes);

      images[id] ??= {};
      images[id][board] = {
        file: `${rel.tag_name}/${asset.name}`,
        size: bytes.length,
      };
    }
    // A release from before the .uf2 assets were attached (zips only) has
    // nothing the updater can flash, and does not count towards `keep`.
    if (Object.keys(images).length === 0) continue;

    releases.push({
      version: rel.tag_name,
      date: rel.published_at,
      prerelease: !!rel.prerelease,
      notes: releaseNotes(rel.body),
      images,
    });
    if (releases.length >= keep) break;
  }
  await writeManifest(releases);
}

/**
 * The part of a release body written for players: what release.yml placed
 * between the alloy:notes markers (the tag's message). Without the markers —
 * notes typed into GitHub's release editor — whatever precedes release.yml's
 * install text, or the whole body if that is gone too. The install text and
 * the generated changelog are for the release page only, and that page is not
 * linked: the repository is private, so users would get a 404.
 */
const INSTALL_TEXT = "**Firmware** — easiest from the Alloy Controller";

function releaseNotes(body) {
  if (!body) return "";
  const m = /<!-- alloy:notes -->([\s\S]*?)<!-- \/alloy:notes -->/.exec(body);
  if (m) return m[1].trim();
  const cut = body.indexOf(INSTALL_TEXT);
  return (cut >= 0 ? body.slice(0, cut) : body).trim();
}

main().catch(async (err) => {
  console.warn(`firmware: ${err.message} — publishing an empty catalogue`);
  await writeManifest([]);
});
