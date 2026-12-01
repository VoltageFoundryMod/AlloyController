#!/usr/bin/env node
/**
 * Generate everything the Controller derives from the modules' params.json.
 *
 *   node tools/gen-params.mjs           write the outputs
 *   node tools/gen-params.mjs --check   exit 1 if a committed output is stale
 *
 * Inputs, per module, all under modules/<id>/:
 *   params.json  the module's parameter contract, synced from its own repo
 *                (tools/sync-modules.mjs) and never edited here
 *   module.json  identity: name, SysEx signature, VST namespace, firmware name
 *   layout.ts    where each parameter sits on the panel
 *
 * Module order is the order modules.json lists them in. ⚠️ That order is an
 * interface for the VST plugin: it is the order a host's parameter browser
 * shows, so a new module goes at the end, never in the middle.
 *
 * Outputs:
 *   src/lib/generated/paramMap.<id>.ts   per module (git-ignored)
 *   src/lib/generated/registry.ts        imports every module (git-ignored)
 *   vst-plugin/src/Parameters.generated.h  every module with "vst": true
 *                                          (COMMITTED: see below)
 *
 * The plugin header is committed although it is generated. Every `id` in it is
 * hashed into a VST3 ParamID, so a diff to it is a change to a released
 * interface, and a reviewer should see it in the pull request that causes it,
 * which is usually a contract sync. CI runs `--check` to keep the two in step.
 *
 * Ported from Alloy's tools/gen_params.py (the gen_ts and gen_vst halves). The
 * C++ firmware tables and the manuals' CC maps are still generated in each
 * module's own repo by that script, from the same params.json. The checks in
 * validate() below are the contract both generators rely on.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const GEN_DIR = join(root, "src", "lib", "generated");
const VST_OUTPUT = join(root, "vst-plugin", "src", "Parameters.generated.h");
const posix = (p) => relative(root, p).split("\\").join("/");

// ── Loading and validation ───────────────────────────────────────────────────

/** Module ids in modules.json order. */
function moduleIds() {
  const reg = JSON.parse(readFileSync(join(root, "modules.json"), "utf8"));
  return reg.sources.flatMap((s) => Object.keys(s.modules));
}

function fail(msg) {
  console.error(`gen-params: ${msg}`);
  process.exit(1);
}

const KINDS = new Set(["float", "special", "enum"]);

/**
 * What both generators assume of a params.json. A sync PR that breaks one of
 * these fails here, in CI, rather than producing a table that compiles and
 * misbehaves.
 */
function validate(id, spec, info) {
  const where = `modules/${id}/params.json`;
  if (!Array.isArray(spec.params)) fail(`${where}: no "params" array`);
  if (!Array.isArray(spec.categories)) fail(`${where}: no "categories" array`);
  const seen = { cc: new Set(), name: new Set() };
  for (const p of spec.params) {
    const tag = `${where}: ${p.name ?? "(unnamed)"}`;
    for (const k of ["cc", "name", "label", "category", "kind", "default"])
      if (p[k] === undefined) fail(`${tag}: missing "${k}"`);
    if (!KINDS.has(p.kind)) fail(`${tag}: unknown kind ${JSON.stringify(p.kind)}`);
    if (!Number.isInteger(p.cc) || p.cc < 0 || p.cc > 127)
      fail(`${tag}: cc ${p.cc} is not 0-127`);
    for (const k of ["cc", "name"]) {
      if (seen[k].has(p[k])) fail(`${where}: duplicate ${k}: ${p[k]}`);
      seen[k].add(p[k]);
    }
    if (!spec.categories.includes(p.category))
      fail(`${tag}: unknown category ${JSON.stringify(p.category)}`);
    if (p.kind === "enum") {
      if (!Array.isArray(p.options) || !p.options.length)
        fail(`${tag}: an enum needs options`);
      if (!p.options.some((o) => o.value === p.default))
        fail(`${tag}: default ${JSON.stringify(p.default)} matches no option value`);
    } else {
      for (const k of ["min", "max"])
        if (p[k] === undefined) fail(`${tag}: missing "${k}"`);
    }
  }
  if (!/^[\x20-\x7e]{2}$/.test(info.sysex ?? ""))
    fail(`modules/${id}/module.json: "sysex" must be two ASCII characters`);
  if (!/^[a-z][a-z0-9]*$/.test(info.paramNs ?? ""))
    fail(`modules/${id}/module.json: "paramNs" must be a lowercase identifier`);
}

function load(id) {
  const dir = join(root, "modules", id);
  const paramsPath = join(dir, "params.json");
  const infoPath = join(dir, "module.json");
  if (!existsSync(infoPath)) fail(`modules/${id}/module.json is missing`);
  if (!existsSync(paramsPath))
    fail(
      `modules/${id}/params.json is missing. Run \`npm run sync\` to fetch ` +
        "it from the module's repository.",
    );
  if (!existsSync(join(dir, "layout.ts")))
    fail(`modules/${id}/layout.ts is missing`);
  const spec = JSON.parse(readFileSync(paramsPath, "utf8"));
  const info = JSON.parse(readFileSync(infoPath, "utf8"));
  if (info.id !== id) fail(`modules/${id}/module.json: id is ${info.id}`);
  validate(id, spec, info);
  return { id, spec, info, src: posix(paramsPath) };
}

// ── Number formatting ────────────────────────────────────────────────────────
//
// The Python original printed numbers with repr(), which keeps the int/float
// distinction JSON.parse throws away. Only the plugin header is committed, and
// there every number is a float literal, so pyFloat() is all that matters.

const numOf = (v) => (v !== null && typeof v === "object" ? v.value : v);

/** Python's repr() of a float: "1.0", "0.25", "1e-05". */
function pyFloat(x) {
  if (!Number.isFinite(x)) return String(x);
  const ax = Math.abs(x);
  if (ax !== 0 && (ax < 1e-4 || ax >= 1e16)) {
    // repr switches to exponent form at these bounds, with at least two
    // exponent digits.
    return x
      .toExponential()
      .replace(/e([+-])(\d)$/, "e$10$2")
      .replace(/\.?0*e/, "e");
  }
  return Number.isInteger(x) ? x.toFixed(1) : String(x);
}

/** A JS number literal for the TypeScript map. */
const tsNum = (v) => String(numOf(v));

/** Value → control position 0–1. Mirrors ParamDescriptor::toPos(). */
function toPos(p, value) {
  const lo = numOf(p.min);
  const hi = numOf(p.max);
  let t;
  if (p.scale === "log") {
    if (lo <= 0 || value <= 0)
      fail(`${p.name}: log scale needs a positive min and default`);
    t = Math.log(value / lo) / Math.log(hi / lo);
  } else {
    t = (value - lo) / (hi - lo);
  }
  t = Math.min(Math.max(t, 0), 1);
  const skew = p.skew ?? 1;
  return skew !== 1 ? t ** (1 / skew) : t;
}

/** Control position 0–1 → value. Mirrors ParamDescriptor::fromPos(). */
function fromPos(p, t) {
  const lo = numOf(p.min);
  const hi = numOf(p.max);
  const skew = p.skew ?? 1;
  if (skew !== 1 && t > 0) t = t ** skew;
  if (p.scale === "log") return lo * (hi / lo) ** t;
  return lo + t * (hi - lo);
}

/**
 * The default a display-re-parameterised slider boots to: the stored default
 * carried across at equal control position. See gen_params.py.
 */
function displayDefault(p, disp) {
  if ("displayDefault" in p) return p.displayDefault;
  const merged = { ...p, ...disp };
  return Math.round(fromPos(merged, toPos(p, p.default)) * 1e6) / 1e6;
}

// ── TypeScript parameter map ─────────────────────────────────────────────────

const q = (s) => JSON.stringify(s);

function genTs({ spec, src }) {
  const out = [
    `// GENERATED by tools/gen-params.mjs from ${src} — DO NOT EDIT BY HAND.\n\n`,
    'import type { CCParam } from "../paramMapTypes";\n\n',
    "export const PARAM_MAP: CCParam[] = [\n",
  ];
  // Authoring order, not CC order: the panel lays parameters out in the
  // sequence params.json curates.
  for (const p of spec.params) {
    out.push("  {\n");
    out.push(`    cc: ${p.cc},\n`);
    out.push(`    name: ${q(p.name)},\n`);
    out.push(`    label: ${q(p.label)},\n`);
    out.push(`    category: ${q(p.category)},\n`);
    if (p.kind === "float" || p.kind === "special") {
      // `display` presents the parameter in other units than the stored ones.
      // The CC is the same either way; only the readout differs.
      const d = { ...p, ...(p.display ?? {}) };
      out.push(`    min: ${tsNum(d.min)},\n`);
      out.push(`    max: ${tsNum(d.max)},\n`);
      const def = p.display ? displayDefault(p, p.display) : p.default;
      out.push(`    default: ${tsNum(def)},\n`);
      if (d.unit) out.push(`    unit: ${q(d.unit)},\n`);
      if (d.scale === "log") out.push('    scale: "log",\n');
      if (d.skew != null && Number(d.skew) !== 1)
        out.push(`    skew: ${tsNum(d.skew)},\n`);
      if (d.step != null) out.push(`    step: ${d.step},\n`);
      if (d.ccRange)
        out.push(
          `    ccRange: { min: ${d.ccRange.min}, max: ${d.ccRange.max} },\n`,
        );
      if (d.displayTransform)
        out.push(`    displayTransform: ${q(d.displayTransform)},\n`);
    } else {
      out.push("    min: 0,\n    max: 127,\n");
      // params.json's default is the stored value; the map's is a CC, so it is
      // resolved through the option table.
      const opt = p.options.find((o) => o.value === p.default);
      out.push(`    default: ${opt.ccMin},\n`);
      out.push('    type: "select",\n');
      out.push("    options: [\n");
      for (const o of p.options)
        out.push(
          `      { label: ${q(o.label)}, ccMin: ${o.ccMin}, ccMax: ${o.ccMax} },\n`,
        );
      out.push("    ],\n");
    }
    out.push("  },\n");
  }
  out.push("];\n");
  return out.join("");
}

function genRegistry(mods) {
  const out = [
    "// GENERATED by tools/gen-params.mjs from modules.json — DO NOT EDIT BY HAND.\n\n",
    'import type { ModuleEntry } from "../moduleTypes";\n',
  ];
  for (const { id } of mods) {
    out.push(`import ${id}Info from "../../../modules/${id}/module.json";\n`);
    out.push(`import { layout as ${id}Layout } from "../../../modules/${id}/layout";\n`);
    out.push(`import { PARAM_MAP as ${id}Params } from "./paramMap.${id}";\n`);
  }
  out.push("\n/** Every module, in modules.json order. */\n");
  out.push("export const REGISTRY: readonly ModuleEntry[] = [\n");
  for (const { id } of mods)
    out.push(
      `  { info: ${id}Info, layout: ${id}Layout, params: ${id}Params },\n`,
    );
  out.push("];\n");
  return out.join("");
}

// ── VST plugin parameter table ───────────────────────────────────────────────

const cstr = (s) =>
  s ? '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"' : "nullptr";
const vstFloat = (v) => `${pyFloat(Number(numOf(v)))}f`;
const L = (s, w) => String(s).padEnd(w);
const R = (s, w) => String(s).padStart(w);

/** Decimals for a readout. Mirrors displayDigits() in paramMapTypes.ts. */
function displayDigits(d) {
  if (d.displayTransform === "gain-db") return 1;
  if (d.step != null && d.step >= 1) return 0;
  const lo = numOf(d.min);
  const hi = numOf(d.max);
  const span = Math.max(Math.abs(lo), Math.abs(hi));
  if (span >= 100) return 0;
  if (d.scale === "log") return span >= 10 ? 1 : 2;
  const [ccLo, ccHi] = d.ccRange ? [d.ccRange.min, d.ccRange.max] : [0, 127];
  const res = (hi - lo) / Math.max(1, ccHi - ccLo);
  return res >= 0.5 ? 0 : res >= 0.05 ? 1 : res >= 0.005 ? 2 : 3;
}

/** Control position the parameter boots to, through the stored block. */
function vstDefaultPos(p) {
  if (p.kind === "special") {
    const lo = numOf(p.min);
    const hi = numOf(p.max);
    return (p.default - lo) / (hi - lo);
  }
  return toPos(p, p.default);
}

const VST_PREAMBLE = `// clang-format off
#pragma once

#include <cstdint>

namespace alloy
{

/// One band of a discrete parameter's CC range.
struct ParamOption
{
    const char *label;
    uint8_t     ccMin;
    uint8_t     ccMax;
};

/// Continuous parameters become host floats over control position;
/// discrete ones become a choice list. There is no third case — the
/// \`special\` rows in params.json are continuous as far as a host is
/// concerned, they simply read out as whole numbers.
enum class ParamKind : uint8_t
{
    Float,
    Choice
};

/// One host-automatable parameter.
///
/// WARNING: \`id\` is hashed into VST3's ParamID. It is a released
/// interface: renaming one detaches every automation lane saved
/// against it.
struct ParamSpec
{
    const char *id;       ///< "flux.mode" - namespaced, host-visible
    const char *module;   ///< "flux" | "coil" | "fathom"
    const char *name;     ///< the params.json name, unnamespaced
    const char *label;    ///< human label, as the panel shows it
    const char *category; ///< panel section, for host grouping
    uint8_t     cc;
    ParamKind   kind;
    uint8_t     ccLo;     ///< CC sub-range: position 0 maps here
    uint8_t     ccHi;     ///< ...and position 1 here
    float       defaultPos;

    // Readout only - never the wire. See the note in the generator.
    float       dispMin;
    float       dispMax;
    bool        logScale;
    float       skew;
    bool        gainDb;   ///< render as dB (20*log10), -inf at zero
    const char *unit;
    uint8_t     digits;

    // Choice only.
    const ParamOption *options;
    uint8_t            numOptions;
    uint8_t            defaultOption;
};

`;

function genVst(mods) {
  const srcs = mods.map((m) => m.src).join(", ");
  // ⚠️ "clang-format off" covers the WHOLE file, deliberately with no matching
  // "on": a formatter rewriting any part of it would fight `--check` forever.
  const out = [
    `// GENERATED by tools/gen-params.mjs from ${srcs} — DO NOT EDIT BY HAND.\n`,
    VST_PREAMBLE,
  ];

  const rows = mods.flatMap(({ info, spec }) =>
    spec.params.map((p) => [info.paramNs, p]),
  );

  // Option tables first: the ParamSpec rows point into them.
  for (const [key, p] of rows) {
    if (p.kind !== "enum") continue;
    out.push(`static const ParamOption kOpts_${key}_${p.name}[] = {\n`);
    for (const o of p.options)
      out.push(`    { ${L(cstr(o.label), 24)}, ${R(o.ccMin, 3)}, ${R(o.ccMax, 3)} },\n`);
    out.push("};\n");
  }
  out.push("\n");

  out.push("static const ParamSpec kParamSpecs[] = {\n");
  for (const [key, p] of rows) {
    const pid = `${key}.${p.name}`;
    const [ccLo, ccHi] = p.ccRange ? [p.ccRange.min, p.ccRange.max] : [0, 127];
    const head =
      `    { ${L(cstr(pid), 22)}, ${L(cstr(key), 8)}, ${L(cstr(p.name), 18)}, ` +
      `${L(cstr(p.label), 28)}, ${L(cstr(p.category), 14)}, ${R(p.cc, 3)}, `;

    if (p.kind === "enum") {
      const idx = p.options.findIndex((o) => o.value === p.default);
      const opt = p.options[idx];
      const k = `kOpts_${key}_${p.name}`;
      out.push(
        head +
          `ParamKind::Choice, ${R(ccLo, 3)}, ${R(ccHi, 3)}, ` +
          `${R(`${(opt.ccMin / 127).toFixed(6)}f`, 10)}, ` +
          "0.0f, 0.0f, false, 1.0f, false, nullptr, 0, " +
          `${k}, sizeof(${k}) / sizeof(${k}[0]), ${R(idx, 2)} },\n`,
      );
      continue;
    }

    // `display` restates the parameter in the units the panel prints. The CC
    // is unchanged; only the readout differs.
    const d = { ...p, ...(p.display ?? {}) };
    out.push(
      head +
        `ParamKind::Float,  ${R(ccLo, 3)}, ${R(ccHi, 3)}, ` +
        `${R(`${vstDefaultPos(p).toFixed(6)}f`, 10)}, ` +
        `${R(vstFloat(d.min), 12)}, ${R(vstFloat(d.max), 12)}, ` +
        `${L(d.scale === "log" ? "true" : "false", 5)}, ` +
        `${R(vstFloat(d.skew ?? 1), 8)}, ` +
        `${L(d.displayTransform === "gain-db" ? "true" : "false", 5)}, ` +
        `${L(cstr(d.unit ?? ""), 8)}, ${displayDigits(d)}, ` +
        "nullptr, 0, 0 },\n",
    );
  }
  out.push("};\n\n");
  out.push(
    "static const uint16_t kParamSpecCount\n" +
      "    = sizeof(kParamSpecs) / sizeof(kParamSpecs[0]);\n\n",
  );

  // One parameter group per module in the host's browser, in this order.
  out.push(
    "/// One host parameter group per module, in declaration order.\n" +
      "struct ParamModule\n{\n" +
      "    const char *key;   ///< ParamSpec::module\n" +
      "    const char *name;  ///< group name the host shows\n" +
      "};\n\n" +
      "static const ParamModule kParamModules[] = {\n",
  );
  for (const { info } of mods)
    out.push(`    { ${L(cstr(info.paramNs), 8)}, ${cstr(info.name)} },\n`);
  out.push(
    "};\n\n" +
      "static const uint8_t kParamModuleCount\n" +
      "    = sizeof(kParamModules) / sizeof(kParamModules[0]);\n\n",
  );
  out.push("} // namespace alloy\n");
  return out.join("");
}

// ── Main ─────────────────────────────────────────────────────────────────────

function main() {
  const check = process.argv.includes("--check");
  const mods = moduleIds().map(load);

  const ns = new Map();
  for (const { id, info } of mods) {
    if (ns.has(info.paramNs))
      fail(`${id} and ${ns.get(info.paramNs)} share paramNs "${info.paramNs}"`);
    ns.set(info.paramNs, id);
  }

  const vstMods = mods.filter((m) => m.info.vst);
  const vst = genVst(vstMods);
  if (check) {
    const cur = existsSync(VST_OUTPUT) ? readFileSync(VST_OUTPUT, "utf8") : "";
    if (cur !== vst) {
      console.error(
        `${posix(VST_OUTPUT)} is stale. Run \`npm run gen\` and commit it.\n` +
          "⚠️ Review the diff: every id in it is a VST3 ParamID, and a " +
          "renamed or removed one detaches users' saved automation.",
      );
      process.exit(1);
    }
    console.log(`${posix(VST_OUTPUT)}: up to date`);
    return;
  }

  mkdirSync(GEN_DIR, { recursive: true });
  for (const m of mods) {
    writeFileSync(join(GEN_DIR, `paramMap.${m.id}.ts`), genTs(m));
  }
  writeFileSync(join(GEN_DIR, "registry.ts"), genRegistry(mods));
  writeFileSync(VST_OUTPUT, vst);

  const per = mods.map((m) => `${m.id} ${m.spec.params.length}`).join(", ");
  console.log(`gen-params: ${per}`);
  console.log(
    `gen-params: ${posix(VST_OUTPUT)}: ` +
      `${vstMods.reduce((n, m) => n + m.spec.params.length, 0)} params ` +
      `(${vstMods.map((m) => m.info.paramNs).join(", ")})`,
  );
}

main();
