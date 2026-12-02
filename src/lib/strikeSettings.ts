/**
 * Alloy Strike's settings — the note map, the per-trigger settings and the
 * Bluetooth switch, carried by SysEx SETTINGS (0x0E) rather than by CCs.
 *
 * The body is Strike's own; its layout is AlloyPlatform's docs/reference/midi.md
 * ("How REQUEST_SETTINGS and SETTINGS work") and `trigger_settings.h` in the
 * firmware. Format 2, 45 bytes after the header, all 7-bit:
 *
 *   [0]      2, the format
 *   [1..42]  seven runs of six bytes, one per part: note, velocity mode,
 *            fixed velocity, Vfull, curve, accent threshold, source
 *   [43]     the Auto hold time, 0.1 s
 *   [44]     Bluetooth off (0 or 1)
 *
 * Everything but the last byte is part of the preset (a kit carries its own
 * mapping); Bluetooth is the board's. The module answers a SETTINGS it accepted
 * with SETTINGS carrying the values it kept, and sends it again after a preset
 * recall or reset, so what this store holds is always what the module has.
 *
 * Velocity mode, curve, accent and source act on the trigger jacks, which the
 * module gets with its scanner (milestone S12). They are stored and edited
 * today; only the note map is heard.
 */

import { derived, get, writable } from "svelte/store";
import { activeModule } from "./activeModule";
import { midi } from "./midi";
import { SYSEX_MFR, SysexCmd } from "./patchSync";

export const STRIKE_SETTINGS_FORMAT = 2;
export const STRIKE_SETTINGS_BYTES = 45;
export const STRIKE_PARTS = 6;

export const VEL_MODES = ["Fixed", "Variable", "Accent"] as const;
export const SOURCES = ["Auto", "Jack", "MIDI", "Merge"] as const;
/** Volts at full scale in Variable, indexed by the wire value. */
export const VFULL_VOLTS = [5, 8, 10] as const;

export interface StrikeSettings {
  /** Per part, 0–127. */
  note: number[];
  /** Index into VEL_MODES. */
  velMode: number[];
  /** 1–127. */
  fixedVel: number[];
  /** Index into VFULL_VOLTS. */
  vfull: number[];
  /** 0 linear … 127 exponential. */
  curve: number[];
  /** Accent threshold in 0.1 V, 10–100. */
  accentTenths: number[];
  /** Index into SOURCES. */
  source: number[];
  /** How long a jack owns a part in Auto, in 0.1 s, 5–100. */
  holdTenths: number;
  bluetoothOff: boolean;
}

/** The module's own defaults — what a reset leaves. */
export const DEFAULT_NOTES = [36, 38, 42, 46, 45, 50] as const;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** Parse a SETTINGS body (bytes between F0 and F7), or null if it is not one
 *  from Alloy Strike in the format this build knows. */
export function parseStrikeSettings(body: Uint8Array): StrikeSettings | null {
  if (
    body.length < 4 + STRIKE_SETTINGS_BYTES ||
    body[0] !== SYSEX_MFR ||
    body[1] !== 0x41 ||
    body[2] !== 0x53 || // 'A' 'S'
    body[3] !== SysexCmd.SETTINGS
  )
    return null;
  const p = body.subarray(4);
  if (p[0] !== STRIKE_SETTINGS_FORMAT) return null;
  const run = (n: number) =>
    Array.from(p.subarray(1 + n * STRIKE_PARTS, 1 + (n + 1) * STRIKE_PARTS));
  return normalise({
    note: run(0),
    velMode: run(1),
    fixedVel: run(2),
    vfull: run(3),
    curve: run(4),
    accentTenths: run(5),
    source: run(6),
    holdTenths: p[43],
    bluetoothOff: p[44] !== 0,
  });
}

/** Clamp every field to what the firmware accepts. */
export function normalise(s: StrikeSettings): StrikeSettings {
  return {
    note: s.note.map((v) => clamp(v, 0, 127)),
    velMode: s.velMode.map((v) => clamp(v, 0, VEL_MODES.length - 1)),
    fixedVel: s.fixedVel.map((v) => clamp(v, 1, 127)),
    vfull: s.vfull.map((v) => clamp(v, 0, VFULL_VOLTS.length - 1)),
    curve: s.curve.map((v) => clamp(v, 0, 127)),
    accentTenths: s.accentTenths.map((v) => clamp(v, 10, 100)),
    source: s.source.map((v) => clamp(v, 0, SOURCES.length - 1)),
    holdTenths: clamp(s.holdTenths, 5, 100),
    bluetoothOff: s.bluetoothOff,
  };
}

/** The payload after the header, ready for `midi.sendSysEx(SETTINGS, …)`. */
export function encodeStrikeSettings(settings: StrikeSettings): number[] {
  const s = normalise(settings);
  return [
    STRIKE_SETTINGS_FORMAT,
    ...s.note,
    ...s.velMode,
    ...s.fixedVel,
    ...s.vfull,
    ...s.curve,
    ...s.accentTenths,
    ...s.source,
    s.holdTenths,
    s.bluetoothOff ? 1 : 0,
  ];
}

// "C-1" … "G9", the same names the MIDI monitor prints.
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (n: number) =>
  `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

function createStrikeSettings() {
  /** null until the module has answered. */
  const store = writable<StrikeSettings | null>(null);
  let started = false;
  let connected = false;
  let isStrike = false;

  function request() {
    midi.sendSysEx(SysexCmd.REQUEST_SETTINGS, []);
  }

  /** Send a change. The module's reply, with what it kept, replaces the value
   *  here; until it arrives the edit is shown as made, so a knob does not
   *  snap back while the message is in flight. */
  function send(next: StrikeSettings) {
    const s = normalise(next);
    store.set(s);
    if (get(midi).deviceConnected)
      midi.sendSysEx(SysexCmd.SETTINGS, encodeStrikeSettings(s));
  }

  /** Change one part's field (or the global hold) and send. */
  function setPart<K extends keyof StrikeSettings>(
    key: K,
    part: number,
    value: number,
  ) {
    const cur = get(store);
    if (!cur) return;
    const arr = cur[key];
    if (!Array.isArray(arr)) return;
    const copy = arr.slice();
    copy[part] = value;
    send({ ...cur, [key]: copy });
  }

  function patch(change: Partial<StrikeSettings>) {
    const cur = get(store);
    if (cur) send({ ...cur, ...change });
  }

  /** Start listening. Idempotent; App calls it once. */
  function start() {
    if (started) return;
    started = true;

    midi.onSysEx((body) => {
      const s = parseStrikeSettings(body);
      if (s) store.set(s);
    });

    const maybeRequest = () => {
      if (connected && isStrike) request();
    };
    midi.subscribe((m) => {
      const now = m.deviceConnected;
      if (now === connected) return;
      connected = now;
      if (!connected) store.set(null);
      else maybeRequest();
    });
    activeModule.subscribe((m) => {
      const now = m.id === "alloystrike";
      if (now === isStrike) return;
      isStrike = now;
      store.set(null);
      maybeRequest();
    });
  }

  return {
    subscribe: store.subscribe,
    start,
    request,
    send,
    setPart,
    patch,
  };
}

export const strikeSettings = createStrikeSettings();

/** True once the module has reported settings, i.e. the firmware has them. */
export const hasStrikeSettings = derived(strikeSettings, (s) => s !== null);
