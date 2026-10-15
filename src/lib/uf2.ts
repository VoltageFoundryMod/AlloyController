/**
 * UF2 → flash image, for the firmware updater.
 *
 * A UF2 is a stream of 512-byte blocks, each carrying up to 476 bytes of
 * payload and the address it belongs at. Parsing it is easy; what this file is
 * really for is *refusing* things. The updater writes flash through the
 * bootloader, which will write wherever it is told, and everything above the
 * firmware region on an Alloy module is user data — a UF2 that strayed there
 * would erase the presets. So:
 *
 *   • only RP2350 Arm images (the family the arduino-pico build stamps),
 *   • only blocks addressed inside the firmware region, [0x10000000,
 *     0x101D0000) — the live-state journal, LittleFS and the EEPROM sector
 *     above it are `platform/include/FlashLayout.h`'s, and a block there is
 *     an error, not something to skip,
 *   • blocks of the ABSOLUTE family (the RP2350-E10 errata workaround picotool
 *     prepends) are dropped: they are addressed far outside the region and
 *     exist for the drag-and-drop path only.
 */

const MAGIC_START0 = 0x0a324655;
const MAGIC_START1 = 0x9e5d5157;
const MAGIC_END = 0x0ab16f30;
const FLAG_NOT_MAIN_FLASH = 0x00000001;
const FLAG_FAMILY_ID_PRESENT = 0x00002000;

export const FAMILY_RP2350_ARM_S = 0xe48bff59;
const FAMILY_ABSOLUTE = 0xe48bff57;
/** Families the bootrom will boot on an Alloy module (Arm, secure). */
const ACCEPTED_FAMILIES = new Set([FAMILY_RP2350_ARM_S]);

/** Start of XIP flash, where the image lives. */
export const FLASH_BASE = 0x10000000;
/**
 * First byte the updater may not touch: the live-state journal starts here
 * (`kJournalBase` in FlashLayout.h), with LittleFS and the EEPROM sector above.
 */
export const FLASH_LIMIT = 0x101d0000;

export const SECTOR = 4096;

/** One 4 KB flash sector's worth of image, ready to erase and program. */
export interface FlashSector {
  addr: number;
  data: Uint8Array; // exactly SECTOR bytes, 0xFF where the UF2 left gaps
}

export interface FlashImage {
  sectors: FlashSector[];
  /** Payload bytes the UF2 actually carried. */
  bytes: number;
  /** Highest address written, exclusive — for "uses N KB of flash". */
  end: number;
}

export class Uf2Error extends Error {}

export function parseUf2(buf: ArrayBuffer): FlashImage {
  if (buf.byteLength === 0 || buf.byteLength % 512 !== 0)
    throw new Uf2Error("Not a UF2 file (its size is not a multiple of 512).");

  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const sectors = new Map<number, Uint8Array>();
  let payload = 0;
  let end = 0;
  let wrongFamily = 0;

  for (let off = 0; off < buf.byteLength; off += 512) {
    const u32 = (i: number) => view.getUint32(off + i, true);
    if (
      u32(0) !== MAGIC_START0 ||
      u32(4) !== MAGIC_START1 ||
      u32(508) !== MAGIC_END
    )
      throw new Uf2Error(`Corrupt UF2: bad block at byte ${off}.`);

    const flags = u32(8);
    const addr = u32(12);
    const size = u32(16);
    const family = flags & FLAG_FAMILY_ID_PRESENT ? u32(28) : 0;

    if (flags & FLAG_NOT_MAIN_FLASH) continue;
    if (family === FAMILY_ABSOLUTE) continue;
    if (!ACCEPTED_FAMILIES.has(family)) {
      wrongFamily++;
      continue;
    }
    if (size === 0 || size > 476)
      throw new Uf2Error(`Corrupt UF2: block at byte ${off} claims ${size} B.`);
    if (addr < FLASH_BASE || addr + size > FLASH_LIMIT)
      throw new Uf2Error(
        `This image writes to 0x${addr.toString(16)}, outside the firmware ` +
          `area — flashing it would erase the module's presets. Refused.`,
      );

    // A block may straddle a sector boundary (payloads are usually 256 B and
    // page-aligned, but the format does not promise it).
    for (let i = 0; i < size; ) {
      const a = addr + i;
      const base = a - (a % SECTOR);
      let sec = sectors.get(base);
      if (!sec) {
        sec = new Uint8Array(SECTOR).fill(0xff);
        sectors.set(base, sec);
      }
      const n = Math.min(size - i, base + SECTOR - a);
      sec.set(bytes.subarray(off + 32 + i, off + 32 + i + n), a - base);
      i += n;
    }
    payload += size;
    end = Math.max(end, addr + size);
  }

  if (sectors.size === 0)
    throw new Uf2Error(
      wrongFamily
        ? "This UF2 is not for the RP2350 (wrong family) — is it an RP2040 build?"
        : "This UF2 holds no firmware.",
    );

  return {
    sectors: [...sectors.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([addr, data]) => ({ addr, data })),
    bytes: payload,
    end,
  };
}
