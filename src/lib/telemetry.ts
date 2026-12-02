/**
 * Telemetry — the module's STATUS stream (SysEx MONITOR / STATUS, AlloyPlatform
 * docs/reference/midi.md), recorded in the browser for troubleshooting.
 *
 * Runs whenever a module is connected and recording is on, not only while the
 * Status panel is open: a dropout someone noticed ten minutes ago is exactly
 * what the history is for. Rates: BACKGROUND_HZ normally, PANEL_HZ while the
 * Status panel is showing. The firmware takes the latest rate a port asked for,
 * and drops a subscription not renewed for 5 s.
 *
 * Kept:
 *   · `recent`: every STATUS of the last RECENT_MS, for the panel's live view;
 *   · `seconds`: one summary row per second for the last hour (worst block,
 *     underflows and over-budget blocks added that second, per-part peaks);
 *   · `events`: what changed — dropouts, restarts and their cause, audio
 *     stopping, BLE state, connects — the last MAX_EVENTS.
 * `seconds` and `events` are kept per module (one localStorage key each), so
 * flashing another module onto the board starts its own history instead of
 * mixing the two; switching back finds the old one. They persist, so a
 * reload, or the page crashing, does not lose them. buildReport() turns the
 * current module's record into text for an issue or a chat.
 *
 * Events that would fire on every STATUS while a problem lasts (blocks over
 * budget, underflows) are merged into one entry per COALESCE_MS, with the
 * count and the worst peak, so a struggling module cannot flood the log.
 */
import { get, writable } from "svelte/store";
import { midi } from "./midi";
import { activeModule, currentModule } from "./activeModule";
import { paramsFor } from "./paramMap";
import {
  formatFirmwareVersion,
  parseStatus,
  SysexCmd,
  type MonitorStatus,
} from "./patchSync";

const BACKGROUND_HZ = 2;
const PANEL_HZ = 10;
const RENEW_MS = 2000;
const RECENT_MS = 120_000;
const MAX_SECONDS = 3600;
const MAX_EVENTS = 500;
const SAVE_MS = 10_000;
const STORAGE_PREFIX = "alloy.telemetry.v2."; // + module id
const LEGACY_KEY = "alloy.telemetry.v1"; // one store for every module: dropped
const COALESCE_MS = 10_000;
const RECORD_KEY = "alloy.telemetry.record";

export const BLE_STATES = ["no radio", "idle", "advertising", "connected"];
export const RESET_CAUSES = [
  "power-on",
  "control core hang",
  "audio core stall",
  "watchdog",
];

export interface PartSample {
  peakUs: number;
  hits: number;
  sounding: boolean;
}

/** The driver's split of a block (voice modules' sections): the longest
 *  render and the longest I2S write since the previous STATUS. */
export interface DriverSplit {
  renderUs: number;
  writeUs: number;
}

/** A module-specific fact, for the panel and the report. */
export interface InfoItem {
  label: string;
  value: string;
  warn?: boolean;
}

/** A module-specific number, kept per second (summed or maxed) and written
 *  to the report's CSV as its own column. */
export interface Metric {
  key: string;
  value: number;
  agg: "max" | "sum";
}

export interface Sample {
  t: number; // Date.now()
  s: MonitorStatus;
  parts: PartSample[];
  driver: DriverSplit | null;
  info: InfoItem[];
  metrics: Metric[];
}

/** One second, summarised. Deltas are what that second added. */
export interface SecondRow {
  t: number; // epoch seconds
  n: number; // STATUS messages in it
  blockAvg: number;
  blockMax: number;
  peakMax: number;
  budget: number;
  latency: number;
  underflows: number;
  slow: number;
  ble: number;
  audioOk: boolean;
  parts: number[]; // per-part peak us
  renderMax?: number; // voice modules: longest render, us
  writeMax?: number; //  ... and longest I2S write
  metrics?: Record<string, number>; // per second, by Metric.agg
}

export interface TelemetryEvent {
  t: number; // Date.now()
  kind: string;
  detail: string;
}

export interface TelemetryState {
  recording: boolean;
  /** True while STATUS messages are arriving (one in the last 3 s). */
  receiving: boolean;
  latest: Sample | null;
  recent: Sample[];
  seconds: SecondRow[];
  events: TelemetryEvent[];
  /** Date.now() of each part's last hit, for the panel's flash. */
  hitAt: number[];
  /** Date.now() of the last underflow, at once (its event may be merged). */
  underflowAt: number;
}

function loadRecording(): boolean {
  try {
    return localStorage.getItem(RECORD_KEY) !== "0";
  } catch {
    return true;
  }
}

function loadSaved(id: string): { seconds: SecondRow[]; events: TelemetryEvent[] } {
  try {
    localStorage.removeItem(LEGACY_KEY);
    const raw = id ? localStorage.getItem(STORAGE_PREFIX + id) : null;
    if (raw) {
      const v = JSON.parse(raw);
      const cutoff = Date.now() / 1000 - MAX_SECONDS;
      return {
        seconds: (v.seconds ?? []).filter((r: SecondRow) => r.t > cutoff),
        events: v.events ?? [],
      };
    }
  } catch {
    /* corrupt or unavailable: start empty */
  }
  return { seconds: [], events: [] };
}

function createTelemetry() {
  const store = writable<TelemetryState>({
    recording: loadRecording(),
    receiving: false,
    latest: null,
    recent: [],
    seconds: [],
    events: [],
    hitAt: [],
    underflowAt: 0,
  });

  let started = false;
  let panelOpen = false;
  let connected = false;
  let moduleId = "";
  let prev: Sample | null = null;
  let lastAt = 0;
  // The second being summarised, and the STATUS before it (deltas are taken
  // against that, so a second's first sample counts too).
  let bucket: { t: number; rows: Sample[]; base?: MonitorStatus } | null = null;
  let dirty = false;
  // Merged events: count and worst peak since `since`, flushed every
  // COALESCE_MS or when the link or the module changes.
  const pending: Record<string, { n: number; peak: number; since: number }> = {};

  function accumulate(kind: string, n: number, peakUs: number) {
    const p = (pending[kind] ??= { n: 0, peak: 0, since: Date.now() });
    p.n += n;
    p.peak = Math.max(p.peak, peakUs);
  }

  function flushPending(force = false) {
    const now = Date.now();
    for (const [kind, p] of Object.entries(pending)) {
      if (!force && now - p.since < COALESCE_MS) continue;
      const secs = Math.max(1, Math.round((now - p.since) / 1000));
      const what = kind === "underflow" ? "underflows" : "blocks";
      event(kind, `+${p.n} ${what} in ${secs} s; worst peak ${p.peak} us`);
      delete pending[kind];
    }
  }

  function event(kind: string, detail = "") {
    store.update((st) => ({
      ...st,
      events: [...st.events.slice(-(MAX_EVENTS - 1)), { t: Date.now(), kind, detail }],
    }));
    dirty = true;
  }

  function rate() {
    return panelOpen ? PANEL_HZ : BACKGROUND_HZ;
  }

  function send(on: boolean) {
    if (!connected) return;
    midi.sendSysEx(SysexCmd.MONITOR, on ? [1, rate()] : [0]);
  }

  function renew() {
    if (get(store).recording || panelOpen) send(true);
  }

  // Strike's section, format 1: [1, n], then n x (peak us 14-bit, hits),
  // then a sounding mask.
  /** Voice modules' sections, format 1 (AlloyPlatform io/AudioMonitor.h):
   *  [1, render peak 14-bit, write peak 14-bit], then the module's own. */
  function readVoiceSection(extra: Uint8Array): {
    driver: DriverSplit | null;
    info: InfoItem[];
    metrics: Metric[];
  } {
    const metrics: Metric[] = [];
    if (extra.length < 5 || extra[0] !== 1) return { driver: null, info: [], metrics };
    const driver = {
      renderUs: ((extra[1] & 0x7f) << 7) | (extra[2] & 0x7f),
      writeUs: ((extra[3] & 0x7f) << 7) | (extra[4] & 0x7f),
    };
    const info: InfoItem[] = [];
    if (moduleId === "alloyflux" && extra.length >= 7) {
      // [5] VoiceMode, in the order of the `mode` parameter's options
      const mode = paramsFor("alloyflux").PARAM_MAP.find((x) => x.name === "mode");
      info.push({ label: "Voice mode", value: mode?.options?.[extra[5]]?.label ?? `${extra[5]}` });
      info.push({ label: "Voices holding a note", value: `${extra[6]}` });
      metrics.push({ key: "notes_held", value: extra[6], agg: "max" });
    } else if (moduleId === "alloycoil" && extra.length >= 9) {
      // [5..6] setter pushes since the last STATUS, [7..8] longest smoother
      // step, us: a slow block with pushes and a long step is the knobs.
      // [9..10] longest single engine frame, us: a slow block with one long
      // frame is a stall, not DSP.
      const n14 = (i: number) => ((extra[i] & 0x7f) << 7) | (extra[i + 1] & 0x7f);
      const pushes = n14(5);
      const stepUs = n14(7);
      info.push({ label: "Knob setter pushes", value: pushes ? `${pushes}` : "none (settled)", warn: pushes > 0 });
      info.push({ label: "Longest smoother step", value: `${stepUs} µs`, warn: stepUs > 100 });
      metrics.push({ key: "setter_pushes", value: pushes, agg: "sum" });
      metrics.push({ key: "smoother_step_max_us", value: stepUs, agg: "max" });
      if (extra.length >= 11) {
        const frameUs = n14(9);
        info.push({ label: "Longest engine frame", value: `${frameUs} µs`, warn: frameUs > 60 });
        metrics.push({ key: "engine_frame_max_us", value: frameUs, agg: "max" });
      }
    }
    return { driver, info, metrics };
  }

  function readParts(extra: Uint8Array): PartSample[] {
    if (moduleId !== "alloystrike" || extra.length < 2 || extra[0] !== 1) return [];
    const n = extra[1];
    if (extra.length < 3 + 3 * n) return [];
    const mask = extra[2 + 3 * n];
    const out: PartSample[] = [];
    for (let i = 0; i < n; i++) {
      const o = 2 + 3 * i;
      out.push({
        peakUs: ((extra[o] & 0x7f) << 7) | (extra[o + 1] & 0x7f),
        hits: extra[o + 2],
        sounding: ((mask >> i) & 1) !== 0,
      });
    }
    return out;
  }

  function closeBucket() {
    if (!bucket || bucket.rows.length === 0) return;
    const rows = bucket.rows;
    const last = rows[rows.length - 1].s;
    const nParts = rows[0].parts.length;
    const row: SecondRow = {
      t: bucket.t,
      n: rows.length,
      blockAvg: Math.round(rows.reduce((a, r) => a + r.s.blockUs, 0) / rows.length),
      blockMax: Math.max(...rows.map((r) => r.s.blockUs)),
      peakMax: Math.max(...rows.map((r) => r.s.peakUs)),
      budget: last.budgetUs,
      latency: last.latencyUs,
      underflows: 0,
      slow: 0,
      ble: last.ble,
      audioOk: rows.every((r) => r.s.audioOk),
      ...(rows.some((r) => r.driver)
        ? {
            renderMax: Math.max(...rows.map((r) => r.driver?.renderUs ?? 0)),
            writeMax: Math.max(...rows.map((r) => r.driver?.writeUs ?? 0)),
          }
        : {}),
      metrics: (() => {
        const m: Record<string, number> = {};
        for (const r of rows)
          for (const x of r.metrics)
            m[x.key] = x.agg === "sum" ? (m[x.key] ?? 0) + x.value : Math.max(m[x.key] ?? 0, x.value);
        return Object.keys(m).length ? m : undefined;
      })(),
      parts: Array.from({ length: nParts }, (_, i) =>
        Math.max(...rows.map((r) => r.parts[i]?.peakUs ?? 0)),
      ),
    };
    // Deltas against the sample before this second began.
    const first = rows[0].s;
    const base = bucket.base;
    row.underflows = Math.max(0, last.underflows - (base?.underflows ?? first.underflows));
    row.slow = Math.max(0, last.slowBlocks - (base?.slowBlocks ?? first.slowBlocks));
    store.update((st) => ({ ...st, seconds: [...st.seconds.slice(-(MAX_SECONDS - 1)), row] }));
    dirty = true;
  }

  function onStatus(s: MonitorStatus) {
    const st = get(store);
    if (!st.recording && !panelOpen) return;
    const now = Date.now();
    const voice = readVoiceSection(moduleId === "alloystrike" ? new Uint8Array() : s.extra);
    const sample: Sample = { t: now, s, parts: readParts(s.extra), ...voice };

    // What changed since the previous STATUS.
    if (!prev) {
      event(
        "status",
        `receiving; up ${s.uptimeS} s, last reset: ${RESET_CAUSES[s.lastReset]}`,
      );
    } else {
      if (s.uptimeS + 2 < prev.s.uptimeS)
        event("restart", `module restarted; cause: ${RESET_CAUSES[s.lastReset]}`);
      if (s.underflows > prev.s.underflows) {
        accumulate("underflow", s.underflows - prev.s.underflows, s.peakUs);
        store.update((x) => ({ ...x, underflowAt: now }));
      }
      if (s.slowBlocks > prev.s.slowBlocks)
        accumulate("over budget", s.slowBlocks - prev.s.slowBlocks, s.peakUs);
      if (s.audioOk !== prev.s.audioOk)
        event("audio", s.audioOk ? "running again" : "stopped");
      if (s.ble !== prev.s.ble)
        event("bluetooth", `${BLE_STATES[prev.s.ble]} -> ${BLE_STATES[s.ble]}`);
    }

    flushPending();

    const hitAt = [...get(store).hitAt];
    sample.parts.forEach((p, i) => {
      if (prev && prev.parts[i] && p.hits !== prev.parts[i].hits) hitAt[i] = now;
    });

    // The per-second summary.
    const sec = Math.floor(now / 1000);
    if (!bucket || bucket.t !== sec) {
      closeBucket();
      bucket = { t: sec, rows: [], base: prev?.s };
    }
    bucket.rows.push(sample);

    prev = sample;
    lastAt = now;
    store.update((x) => ({
      ...x,
      receiving: true,
      latest: sample,
      recent: [...x.recent.filter((r) => now - r.t < RECENT_MS), sample],
      hitAt,
    }));
  }

  function save() {
    if (!dirty || !moduleId) return;
    dirty = false;
    const st = get(store);
    try {
      localStorage.setItem(
        STORAGE_PREFIX + moduleId,
        JSON.stringify({ seconds: st.seconds, events: st.events }),
      );
    } catch {
      /* full or unavailable: the in-memory copy still works */
    }
  }

  /** Start listening. Idempotent; App calls it once. */
  function start() {
    if (started) return;
    started = true;

    midi.onSysEx((body) => {
      const s = parseStatus(body);
      if (s) onStatus(s);
    });

    midi.subscribe((m) => {
      if (m.connected === connected) return;
      connected = m.connected;
      flushPending(true);
      event("link", connected ? `connected (${m.transport})` : "disconnected");
      prev = null;
      if (connected) renew();
    });

    activeModule.subscribe((m) => {
      if (m.id === moduleId) return;
      // Close out the old module's record, then switch to the new one's.
      flushPending(true);
      closeBucket();
      dirty = true;
      save();
      moduleId = m.id;
      const saved = loadSaved(m.id);
      bucket = null;
      prev = null;
      store.update((st) => ({
        ...st,
        latest: null,
        recent: [],
        hitAt: [],
        underflowAt: 0,
        seconds: saved.seconds,
        events: saved.events,
      }));
      if (connected) renew();
    });

    setInterval(renew, RENEW_MS);
    setInterval(() => {
      if (lastAt && Date.now() - lastAt > 3000 && get(store).receiving) {
        store.update((x) => ({ ...x, receiving: false }));
        if (connected) event("status", "stopped arriving");
        prev = null;
        lastAt = 0;
      }
      save();
    }, SAVE_MS / 5);
    window.addEventListener("beforeunload", () => {
      dirty = true;
      save();
    });
  }

  function setPanelOpen(open: boolean) {
    panelOpen = open;
    if (open) send(true);
    else if (!get(store).recording) send(false);
    else send(true); // back to the background rate
  }

  function setRecording(on: boolean) {
    try {
      localStorage.setItem(RECORD_KEY, on ? "1" : "0");
    } catch {
      /* not persisted */
    }
    store.update((st) => ({ ...st, recording: on }));
    event("recording", on ? "on" : "off");
    if (on) send(true);
    else if (!panelOpen) send(false);
  }

  function clear() {
    bucket = null;
    prev = null;
    for (const k of Object.keys(pending)) delete pending[k];
    store.update((st) => ({ ...st, recent: [], seconds: [], events: [], latest: null }));
    dirty = true;
    save();
  }

  /** Metric columns present in any row, in first-seen order. */
  function metricKeys(rows: SecondRow[]): string[] {
    const keys: string[] = [];
    for (const r of rows) for (const k of Object.keys(r.metrics ?? {})) if (!keys.includes(k)) keys.push(k);
    return keys;
  }

  /** The whole record as text: header, summary, events, per-second CSV. */
  function buildReport(): string {
    const st = get(store);
    const m = get(midi);
    const mod = currentModule();
    const iso = (t: number) => new Date(t).toISOString().replace("T", " ").slice(0, 19);
    const L: string[] = [];
    L.push("# Alloy Controller debug report");
    L.push(`Generated:  ${iso(Date.now())} (UTC)`);
    L.push(`Module:     ${mod.name} (${mod.id})${m.moduleAnswered ? "" : " — not answering"}; history below is this module's only`);
    L.push(
      `Firmware:   ${m.firmware ? `${formatFirmwareVersion(m.firmware)}${m.firmware.wireless ? ", Pico 2 W" : ", Pico 2"}` : "unknown"}`,
    );
    L.push(`Transport:  ${m.transport}${m.bleDeviceName ? ` (${m.bleDeviceName})` : ""}; output ${m.selectedOutput ?? "none"}`);
    L.push(`Browser:    ${navigator.userAgent}`);
    L.push("");

    const s = st.latest?.s;
    L.push("## Latest status");
    if (s) {
      L.push(`At ${iso(st.latest!.t)}: audio ${s.audioOk ? "running" : "STOPPED"}, up ${s.uptimeS} s, last reset ${RESET_CAUSES[s.lastReset]}`);
      L.push(`Block ${s.blockUs} us, peak ${s.peakUs} us, budget ${s.budgetUs} us, latency ${s.latencyUs} us`);
      L.push(`Underflows ${s.underflows}, blocks over budget ${s.slowBlocks}, Bluetooth ${BLE_STATES[s.ble]}`);
      if (st.latest!.parts.length)
        L.push(`Parts peak us: ${st.latest!.parts.map((p, i) => `${i + 1}:${p.peakUs}`).join(" ")}`);
      if (st.latest!.driver)
        L.push(`Driver: longest render ${st.latest!.driver.renderUs} us, longest I2S write ${st.latest!.driver.writeUs} us`);
      for (const it of st.latest!.info) L.push(`${it.label}: ${it.value}`);
    } else L.push("No status received.");
    L.push("");

    const rows = st.seconds;
    L.push("## Summary of the recorded history");
    if (rows.length) {
      const worst = rows.reduce((a, r) => (r.peakMax > a.peakMax ? r : a), rows[0]);
      const budget = rows[rows.length - 1].budget || 1;
      L.push(`From ${iso(rows[0].t * 1000)} to ${iso(rows[rows.length - 1].t * 1000)}, ${rows.length} s recorded`);
      L.push(`Worst block ${worst.peakMax} us (${Math.round((100 * worst.peakMax) / budget)}% of ${budget}) at ${iso(worst.t * 1000)}`);
      L.push(`Average block ${Math.round(rows.reduce((a, r) => a + r.blockAvg, 0) / rows.length)} us`);
      L.push(`Underflows added ${rows.reduce((a, r) => a + r.underflows, 0)}, blocks over budget added ${rows.reduce((a, r) => a + r.slow, 0)}`);
      const nParts = rows[rows.length - 1].parts.length;
      if (nParts)
        L.push(`Worst per part, us: ${Array.from({ length: nParts }, (_, i) => `${i + 1}:${Math.max(...rows.map((r) => r.parts[i] ?? 0))}`).join(" ")}`);
      if (rows.some((r) => r.renderMax !== undefined))
        L.push(`Worst render ${Math.max(...rows.map((r) => r.renderMax ?? 0))} us, worst I2S write ${Math.max(...rows.map((r) => r.writeMax ?? 0))} us`);
      for (const k of metricKeys(rows))
        L.push(
          k.endsWith("_us") || k.includes("max")
            ? `Worst ${k}: ${Math.max(...rows.map((r) => r.metrics?.[k] ?? 0))}`
            : `Total ${k}: ${rows.reduce((a, r) => a + (r.metrics?.[k] ?? 0), 0)}`,
        );
    } else L.push("Nothing recorded.");
    L.push("");

    L.push(`## Events (${st.events.length})`);
    for (const e of st.events) L.push(`${iso(e.t)}  ${e.kind.padEnd(11)} ${e.detail}`);
    L.push("");

    L.push("## Per-second history (CSV)");
    const nParts = rows.length ? rows[rows.length - 1].parts.length : 0;
    const split = rows.some((r) => r.renderMax !== undefined);
    const mkeys = metricKeys(rows);
    L.push(
      ["time_utc", "n", "block_avg_us", "block_max_us", "peak_max_us", "budget_us", "latency_us", "underflows_added", "over_budget_added", "ble", "audio_ok"]
        .concat(split ? ["render_max_us", "write_max_us"] : [])
        .concat(mkeys)
        .concat(Array.from({ length: nParts }, (_, i) => `part${i + 1}_peak_us`))
        .join(","),
    );
    for (const r of rows)
      L.push(
        ([iso(r.t * 1000), r.n, r.blockAvg, r.blockMax, r.peakMax, r.budget, r.latency, r.underflows, r.slow, BLE_STATES[r.ble], r.audioOk ? 1 : 0] as (string | number)[])
          .concat(split ? [r.renderMax ?? "", r.writeMax ?? ""] : [])
          .concat(mkeys.map((k) => r.metrics?.[k] ?? ""))
          .concat(r.parts)
          .join(","),
      );
    return L.join("\n");
  }

  return {
    subscribe: store.subscribe,
    start,
    setPanelOpen,
    setRecording,
    clear,
    buildReport,
  };
}

export const telemetry = createTelemetry();
