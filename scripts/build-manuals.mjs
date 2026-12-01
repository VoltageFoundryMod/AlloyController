#!/usr/bin/env node
/**
 * Render each module's MANUAL.md into the Controller: public/manual/<id>/.
 *
 *   node scripts/build-manuals.mjs
 *
 * Runs before every `vite build` and `vite` (the prebuild/predev npm scripts),
 * so the manuals ship inside dist/ — which is what makes them available
 * offline: the PWA precaches them (its glob takes every .html), and the phone
 * apps and the VST3 plugin embed dist/ whole. The output is generated and
 * git-ignored. modules/<id>/MANUAL.md is synced from the module's own repo (the
 * only copy anyone edits is there), and
 * the same file is what the vfmod.com product pages are published from.
 *
 * Anchors follow GitHub's heading ids exactly, so a manual's own links
 * (`[Clock](#clock)`) work the same here as when the Markdown is read on
 * GitHub. External links open in a new tab: the page is shown inside the
 * Controller, and following a link in place would navigate the app away.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked, TextRenderer } from "marked";

const here = dirname(fileURLToPath(import.meta.url));
const modulesDir = join(here, "..", "modules");
const outDir = join(here, "..", "public", "manual");

/** GitHub's heading slug: lowercase, punctuation dropped, spaces to hyphens. */
function slugify(text, seen) {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  return n ? `${base}-${n}` : base;
}

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

function render(markdown) {
  const seen = new Map();
  const toc = [];
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const plain = decode(
          this.parser.parseInline(tokens, new TextRenderer()),
        );
        const id = slugify(plain, seen);
        if (depth === 2) toc.push({ id, text: plain });
        const html = this.parser.parseInline(tokens);
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${html}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const t = title ? ` title="${title}"` : "";
        const external = /^[a-z]+:/i.test(href);
        const target = external ? ' target="_blank" rel="noopener"' : "";
        return `<a href="${href}"${t}${target}>${text}</a>`;
      },
    },
  });
  // Tables can be wider than a phone; wrap each so it scrolls on its own
  // instead of widening the page.
  const body = marked
    .parse(markdown)
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, "</table></div>");
  return { body, toc };
}

function page(title, { body, toc }) {
  const nav = toc
    .filter((h) => !/·/.test(h.text)) // the subtitle line is an h2 too
    .map((h) => `<li><a href="#${h.id}">${h.text}</a></li>`)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
:root {
  --bg: #131518; --bg-panel: #1a1d21; --bg-sunken: #0e1013;
  --copper: #c0894a; --copper-bright: #e0b072;
  --hairline: #2b3038; --text: #ccd3dc; --text-dim: #9aa4b3; --text-faint: #626c78;
  --font-ui: ui-sans-serif, "Segoe UI", system-ui, Roboto, sans-serif;
  --font-num: ui-monospace, "Cascadia Mono", "SF Mono", Consolas, monospace;
}
* { box-sizing: border-box; }
html { scroll-padding-top: 1rem; }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.6 var(--font-ui); }
.layout { display: grid; grid-template-columns: 15rem minmax(0, 1fr); max-width: 76rem; margin: 0 auto; }
nav.toc { position: sticky; top: 0; align-self: start; max-height: 100vh; overflow: auto;
  padding: 1.5rem 1rem; border-right: 1px solid var(--hairline); font-size: 0.85rem; }
nav.toc h2 { margin: 0 0 0.6rem; font-size: 0.65rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--text-faint); }
nav.toc ul { list-style: none; margin: 0; padding: 0; }
nav.toc li { margin: 0.15rem 0; }
nav.toc a { color: var(--text-dim); text-decoration: none; }
nav.toc a:hover { color: var(--copper-bright); }
main { padding: 1.5rem 2rem 4rem; min-width: 0; }
h1 { font-size: 1.9rem; margin: 0.2rem 0 0; color: #eef2f6; }
h2 { font-size: 1.35rem; margin: 2.2rem 0 0.6rem; color: #eef2f6; }
h1 + h2 { margin-top: 0.2rem; font-size: 1rem; font-weight: 500; color: var(--text-dim); }
h3 { font-size: 1.1rem; margin: 1.8rem 0 0.4rem; color: var(--copper-bright); }
h4 { font-size: 0.95rem; margin: 1.4rem 0 0.4rem; color: var(--text); }
h1, h2, h3, h4 { position: relative; }
.anchor { position: absolute; left: -1.1rem; color: var(--text-faint); text-decoration: none; opacity: 0; }
h1:hover .anchor, h2:hover .anchor, h3:hover .anchor, h4:hover .anchor { opacity: 1; }
a { color: var(--copper-bright); }
hr { border: 0; border-top: 1px solid var(--hairline); margin: 2rem 0; }
code { font-family: var(--font-num); font-size: 0.88em; background: var(--bg-panel); padding: 0.1em 0.35em; border-radius: 3px; }
pre { background: var(--bg-sunken); border: 1px solid var(--hairline); border-radius: 4px; padding: 0.8rem 1rem; overflow-x: auto; }
pre code { background: none; padding: 0; font-size: 0.85rem; }
blockquote { margin: 1rem 0; padding: 0.4rem 1rem; border-left: 3px solid var(--copper); background: var(--bg-panel); color: var(--text-dim); }
.table-wrap { overflow-x: auto; margin: 1rem 0; }
table { border-collapse: collapse; font-size: 0.88rem; }
th, td { border: 1px solid var(--hairline); padding: 0.35rem 0.6rem; text-align: left; vertical-align: top; }
th { background: var(--bg-panel); color: var(--text); }
tr:nth-child(even) td { background: rgba(255, 255, 255, 0.015); }
@media (max-width: 900px) {
  .layout { display: block; }
  nav.toc { position: static; max-height: none; border-right: 0; border-bottom: 1px solid var(--hairline); padding: 1rem 16px; }
  nav.toc ul { columns: 2; column-gap: 1rem; }
  main { padding: 1rem 16px 3rem; }
  .anchor { display: none; }
}
@media print {
  :root { --bg: #fff; --bg-panel: #f3f3f3; --bg-sunken: #f7f7f7; --hairline: #ccc;
    --text: #111; --text-dim: #333; --text-faint: #666; --copper: #8a5f31; --copper-bright: #8a5f31; }
  h1, h2 { color: #000; }
  nav.toc { display: none; }
  .layout { display: block; }
  a { color: inherit; }
}
</style>
</head>
<body>
<div class="layout">
<nav class="toc" aria-label="Contents"><h2>Contents</h2><ul>${nav}</ul></nav>
<main>
${body}
</main>
</div>
</body>
</html>
`;
}

const built = [];
for (const id of readdirSync(modulesDir)) {
  const src = join(modulesDir, id, "MANUAL.md");
  if (!existsSync(src)) continue;
  const md = readFileSync(src, "utf8");
  const title = (/^#\s+(.+)$/m.exec(md)?.[1] ?? `${id} manual`).trim();
  const dir = join(outDir, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), page(title, render(md)));
  built.push(id);
}
console.log(`manuals: ${built.join(", ") || "none found"} → public/manual/`);
