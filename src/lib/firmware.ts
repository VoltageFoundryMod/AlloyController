/**
 * The firmware updater's catalogue and plumbing — everything but the USB
 * protocol (picoboot.ts) and the image format (uf2.ts).
 *
 * The catalogue is `firmware/manifest.json` on this page's own origin, written
 * at deploy time by `scripts/fetch-firmware.mjs` from the GitHub releases. It
 * is absent under `make web-dev` and in the app shells, and both are normal:
 * the updater then offers only a local file.
 */

import type { FirmwareIdentity } from "./patchSync";
import { activeDev, type SysExDev } from "./patchSync";
import { midi } from "./midi";

export type Board = "pico2w" | "pico2";

export const BOARD_LABEL: Record<Board, string> = {
  pico2w: "Pico 2 W (BLE MIDI)",
  pico2: "Pico 2",
};

export interface FirmwareImage {
  /** Relative to the manifest. */
  file: string;
  size: number;
}

export interface FirmwareRelease {
  version: string; // the tag, "v1.2.0" or "v1.3.0-rc1"
  date: string;
  prerelease: boolean;
  /** Markdown, from the tag's message (see release.yml); "" when none. */
  notes: string;
  /** Per module: `any` for a release with one image for both boards (M94
   *  on), or `pico2w`/`pico2` for one built per board (v0.1.0). */
  images: Partial<
    Record<string, Partial<Record<Board | "any", FirmwareImage>>>
  >;
}

/** The image to flash for a module on a board — the shared one if the release
 *  has it, else that board's own. */
export function imageFor(
  release: FirmwareRelease | null,
  moduleId: string | undefined,
  board: Board,
): FirmwareImage | null {
  if (!release || !moduleId) return null;
  const imgs = release.images[moduleId];
  return imgs?.any ?? imgs?.[board] ?? null;
}

/** True when the release still ships a separate image per board, so the board
 *  has to be chosen — and chosen right: a Pico 2 W image of that era hangs at
 *  boot on a plain Pico 2. */
export function needsBoardChoice(
  release: FirmwareRelease | null,
  moduleId: string,
): boolean {
  const imgs = release?.images[moduleId];
  return !!imgs && !imgs.any;
}

export interface FirmwareCatalogue {
  generated: string;
  releases: FirmwareRelease[];
}

const BASE = `${import.meta.env.BASE_URL}firmware/`;

/** Null when this site carries no catalogue (dev server, native shell). */
export async function fetchCatalogue(): Promise<FirmwareCatalogue | null> {
  try {
    // no-store: the service worker and the HTTP cache must not hand back
    // yesterday's list — the whole point is noticing a release.
    const r = await fetch(`${BASE}manifest.json`, { cache: "no-store" });
    if (!r.ok) return null;
    const c = (await r.json()) as FirmwareCatalogue;
    return Array.isArray(c.releases) ? c : null;
  } catch {
    return null;
  }
}

export async function downloadImage(img: FirmwareImage): Promise<ArrayBuffer> {
  const r = await fetch(imageUrl(img));
  if (!r.ok) throw new Error(`Download failed: HTTP ${r.status}`);
  return r.arrayBuffer();
}

export function imageUrl(img: FirmwareImage): string {
  return `${BASE}${img.file}`;
}

// ── Versions ─────────────────────────────────────────────────────────────────

interface Semver {
  n: [number, number, number];
  pre: boolean;
}

export function parseVersion(tag: string): Semver | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(tag);
  return m ? { n: [+m[1], +m[2], +m[3]], pre: !!m[4] } : null;
}

/**
 * Is `release` newer than what the module runs? Null when it cannot be said —
 * a dev build carries no real version. The Identity Reply has no pre-release
 * flag, so a module on v1.3.0-rc1 reads as v1.3.0: a final v1.3.0 is then
 * not offered as an update, and the dropdown still lists it for the asking.
 */
export function isNewer(
  release: FirmwareRelease,
  fw: FirmwareIdentity | null,
): boolean | null {
  const v = parseVersion(release.version);
  if (!v || !fw || !fw.release) return null;
  const have = [fw.major, fw.minor, fw.patch];
  for (let i = 0; i < 3; i++) if (v.n[i] !== have[i]) return v.n[i] > have[i];
  return false;
}

export function isSameVersion(
  release: FirmwareRelease,
  fw: FirmwareIdentity | null,
): boolean {
  const v = parseVersion(release.version);
  return (
    !!v &&
    !!fw?.release &&
    v.n[0] === fw.major &&
    v.n[1] === fw.minor &&
    v.n[2] === fw.patch
  );
}

// ── Remembered choices ───────────────────────────────────────────────────────
//
// Only a convenience: the board is read from the module's Identity Reply
// whenever there is one. The memory matters for a module that is already in
// its bootloader, which cannot say which board it is.

const BOARD_KEY = "alloy-fw-board";

export function rememberedBoard(): Board | null {
  try {
    const b = localStorage.getItem(BOARD_KEY);
    return b === "pico2w" || b === "pico2" ? b : null;
  } catch {
    return null;
  }
}

export function rememberBoard(b: Board): void {
  try {
    localStorage.setItem(BOARD_KEY, b);
  } catch {
    /* storage blocked — just not remembered */
  }
}

// ── Into the bootloader ──────────────────────────────────────────────────────

const CMD_ENTER_BOOTLOADER = 0x08;
const BOOT = [0x42, 0x4f, 0x4f, 0x54]; // "BOOT" — see midi_core.cpp

/**
 * Ask the connected module to reboot into its USB bootloader. Addressed to the
 * module that answered the identity request, not the one on screen, since they
 * differ for a moment after connecting to a module the page did not expect.
 * The module saves its live patch first; nothing answers.
 */
export function enterBootloader(fw: FirmwareIdentity | null): void {
  const dev: SysExDev = fw?.module?.sysexDev ?? activeDev();
  midi.sendSysEx(CMD_ENTER_BOOTLOADER, BOOT, dev);
}
