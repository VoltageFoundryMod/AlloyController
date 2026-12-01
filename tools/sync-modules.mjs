#!/usr/bin/env node
/**
 * Copy each module's contract (params.json, and MANUAL.md if it has one) from
 * its own repository into modules/<id>/.
 *
 *   npm run sync                   sibling checkouts where present, else GitHub
 *   npm run sync -- --remote       always GitHub, at the ref modules.json names
 *   npm run sync -- --summary F    also write a Markdown summary to F (CI)
 *
 * The result is committed. That is what keeps this repository buildable by
 * anyone: the module repositories are private, so a build that fetched from
 * them would work only for whoever holds a token. Syncing is the one step
 * that needs access, and its output arrives as a reviewable diff.
 *
 * Sources and refs are in modules.json. Remote reads authenticate with
 * MODULES_TOKEN, GH_TOKEN or GITHUB_TOKEN, else with `gh auth token`.
 */

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const remoteOnly = args.includes("--remote");
const summaryPath = args.includes("--summary")
  ? args[args.indexOf("--summary") + 1]
  : null;

const FILES = [
  { name: "params.json", required: true },
  { name: "MANUAL.md", required: false },
];

const registry = JSON.parse(readFileSync(join(root, "modules.json"), "utf8"));

let token = null;
function getToken() {
  if (token !== null) return token;
  token =
    process.env.MODULES_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
  if (!token) {
    try {
      token = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
    } catch {
      token = "";
    }
  }
  return token;
}

async function gh(path, accept = "application/vnd.github+json") {
  const t = getToken();
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
    },
  });
  return res;
}

/** The commit a source's configured ref points at, and a label for it. */
async function resolveRef(src) {
  let ref = src.ref ?? "main";
  if (ref === "release") {
    const r = await gh(`/repos/${src.repo}/releases/latest`);
    if (!r.ok) throw new Error(`${src.repo}: no latest release (HTTP ${r.status})`);
    ref = (await r.json()).tag_name;
  }
  const r = await gh(
    `/repos/${src.repo}/commits/${encodeURIComponent(ref)}`,
    "application/vnd.github.sha",
  );
  if (!r.ok)
    throw new Error(
      `${src.repo}@${ref}: HTTP ${r.status}` +
        (r.status === 404 ? " (no access? check the token)" : ""),
    );
  const sha = (await r.text()).trim();
  return { sha, label: `${src.repo}@${ref} (${sha.slice(0, 7)})` };
}

async function readRemote(src, sha, path) {
  const r = await gh(
    `/repos/${src.repo}/contents/${path}?ref=${sha}`,
    "application/vnd.github.raw",
  );
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${src.repo}/${path}: HTTP ${r.status}`);
  return await r.text();
}

function siblingLabel(dir) {
  try {
    const sha = execFileSync("git", ["-C", dir, "rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
    }).trim();
    const dirty = execFileSync("git", ["-C", dir, "status", "--porcelain"], {
      encoding: "utf8",
    }).trim();
    return `${dir} (${sha}${dirty ? ", uncommitted changes" : ""})`;
  } catch {
    return dir;
  }
}

/** Normalise line endings so a Windows checkout does not produce a diff. */
const lf = (s) => s.replace(/\r\n/g, "\n");

async function main() {
  const report = [];
  let changed = 0;

  for (const src of registry.sources) {
    const sibling = src.sibling ? resolve(root, src.sibling) : null;
    const local = !remoteOnly && sibling && existsSync(sibling);
    let read;
    let label;
    if (local) {
      label = siblingLabel(sibling).replace(sibling, src.sibling);
      read = async (path) => {
        const f = join(sibling, path);
        return existsSync(f) ? readFileSync(f, "utf8") : null;
      };
    } else {
      const { sha, label: l } = await resolveRef(src);
      label = l;
      read = (path) => readRemote(src, sha, path);
    }
    console.log(`${src.id}: ${label}`);
    report.push(`- **${src.id}** from ${label}`);

    for (const [id, dir] of Object.entries(src.modules)) {
      const outDir = join(root, "modules", id);
      mkdirSync(outDir, { recursive: true });
      for (const { name, required } of FILES) {
        const text = await read(`${dir}/${name}`);
        const dst = join(outDir, name);
        const before = existsSync(dst) ? readFileSync(dst, "utf8") : null;
        if (text === null) {
          if (required) throw new Error(`${src.repo}: ${dir}/${name} not found`);
          if (before !== null) {
            rmSync(dst);
            changed++;
            console.log(`  ${id}/${name}: removed (no longer in the source)`);
            report.push(`  - \`${id}/${name}\` removed`);
          }
          continue;
        }
        const after = lf(text);
        if (after === before) continue;
        writeFileSync(dst, after);
        changed++;
        console.log(`  ${id}/${name}: ${before === null ? "added" : "updated"}`);
        report.push(`  - \`${id}/${name}\` ${before === null ? "added" : "updated"}`);
      }
    }
  }

  console.log(changed ? `sync: ${changed} file(s) changed` : "sync: up to date");
  if (summaryPath) writeFileSync(summaryPath, report.join("\n") + "\n");
}

main().catch((err) => {
  console.error(`sync: ${err.message}`);
  process.exit(1);
});
