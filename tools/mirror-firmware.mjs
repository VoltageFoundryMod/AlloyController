#!/usr/bin/env node
/**
 * Copy firmware from each module repository's releases into this repository's
 * releases, so the binaries are public and in one place.
 *
 *   node tools/mirror-firmware.mjs [--keep N] [--dry-run]
 *
 * For each source in modules.json, the newest N releases (default 6) that
 * carry a .uf2 for one of its modules become a release here tagged
 * `<source id>-<tag>`: alloy-v0.2.0, strike-v0.1.0. One that already exists is
 * left alone, so a run is cheap and idempotent, and a mirrored release is never
 * rewritten behind a user who already downloaded it.
 *
 * The release notes are copied between the `alloy:notes` markers, which is
 * where scripts/fetch-firmware.mjs reads them back for the updater.
 *
 * Env: MODULES_TOKEN reads the (private) source repositories; GH_TOKEN, with
 * contents:write here, creates the releases through the gh CLI;
 * GITHUB_REPOSITORY names this repository. Prints `created=<n>` to
 * $GITHUB_OUTPUT so the workflow can redeploy only when something changed.
 */

import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assetPattern, loadModules, releaseNotes } from "./firmware-common.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const keep = Number(args.includes("--keep") ? args[args.indexOf("--keep") + 1] : 6);
const self = process.env.GITHUB_REPOSITORY || "VoltageFoundryMod/AlloyController";
const sourceToken = process.env.MODULES_TOKEN || "";

async function api(path, token, accept = "application/vnd.github+json") {
  const res = await fetch(path.startsWith("http") ? path : `https://api.github.com${path}`, {
    headers: {
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  return res;
}

async function existingTags() {
  const tags = new Set();
  for (let page = 1; ; page++) {
    const r = await api(`/repos/${self}/releases?per_page=100&page=${page}`, process.env.GH_TOKEN);
    if (!r.ok) throw new Error(`${self} releases: HTTP ${r.status}`);
    const batch = await r.json();
    for (const rel of batch) tags.add(rel.tag_name);
    if (batch.length < 100) return tags;
  }
}

async function main() {
  const { registry, modules } = loadModules(root);
  const have = await existingTags();
  let created = 0;

  for (const src of registry.sources) {
    const mods = Object.keys(src.modules).map((id) => modules[id]);
    const pattern = assetPattern(mods);
    const r = await api(`/repos/${src.repo}/releases?per_page=30`, sourceToken);
    if (!r.ok) {
      console.warn(`mirror: ${src.repo}: HTTP ${r.status}, skipped`);
      continue;
    }
    let seen = 0;
    for (const rel of await r.json()) {
      if (rel.draft) continue;
      const assets = (rel.assets ?? []).filter((a) => pattern.test(a.name));
      if (!assets.length) continue;
      if (++seen > keep) break;

      const tag = `${src.id}-${rel.tag_name}`;
      if (have.has(tag)) continue;
      console.log(`mirror: ${src.repo}@${rel.tag_name} → ${tag} (${assets.map((a) => a.name).join(", ")})`);
      if (dryRun) continue;

      const dir = mkdtempSync(join(tmpdir(), "fw-"));
      const files = [];
      for (const a of assets) {
        // The asset endpoint with octet-stream works for a private repository;
        // browser_download_url would need a browser session there.
        const dl = await api(a.url, sourceToken, "application/octet-stream");
        if (!dl.ok) throw new Error(`${a.name}: HTTP ${dl.status}`);
        const f = join(dir, a.name);
        writeFileSync(f, new Uint8Array(await dl.arrayBuffer()));
        files.push(f);
      }

      const names = mods.filter((m) => assets.some((a) => a.name.startsWith(`${m.firmware}-`))).map((m) => m.name);
      const notes = releaseNotes(rel.body);
      const body = [
        notes ? `<!-- alloy:notes -->\n${notes}\n<!-- /alloy:notes -->\n` : "",
        `Firmware for ${names.join(", ")}, ${rel.tag_name}.`,
        "",
        "Easiest to install from the Alloy Controller at https://alloy.vfmod.com",
        "(Settings → Firmware, in Chrome or Edge). By hand: hold BOOTSEL while",
        "plugging in USB and copy the module's `.uf2` onto the RP2350 drive.",
      ].join("\n");
      const notesFile = join(dir, "notes.md");
      writeFileSync(notesFile, body);

      execFileSync(
        "gh",
        [
          "release", "create", tag,
          "--repo", self,
          "--target", "main",
          "--title", `${names.join(", ")} ${rel.tag_name}`,
          "--notes-file", notesFile,
          // The "latest release" badge stays on the desktop Controller's own
          // releases; firmware is reached through the updater.
          "--latest=false",
          ...(rel.prerelease ? ["--prerelease"] : []),
          ...files,
        ],
        { stdio: "inherit" },
      );
      created++;
    }
  }

  console.log(`mirror: ${created} release(s) created`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `created=${created}\n`);
}

main().catch((err) => {
  console.error(`mirror: ${err.message}`);
  process.exit(1);
});
