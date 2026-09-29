/**
 * PICOBOOT over WebUSB — the RP2350 bootrom's own flashing protocol, which is
 * what `picotool load` speaks. The firmware updater's USB half.
 *
 * In BOOTSEL mode an RP2350 enumerates as 2E8A:000F with two interfaces: the
 * RPI-RP2350 drive (mass storage, which WebUSB may not touch) and a vendor
 * interface (class FF, two bulk endpoints), which is this. Every command is a
 * 32-byte packet on the OUT endpoint, then an optional data phase, then a
 * zero-length packet the *other* way as the acknowledgement:
 *
 *   ┌ magic u32 ┬ token u32 ┬ cmd u8 ┬ argLen u8 ┬ 0 u16 ┬ xferLen u32 ┬ args[16] ┐
 *
 * A command whose id has bit 7 set moves data device→host and is acked by the
 * host sending the ZLP; the rest are acked by the host reading one. A failed
 * command stalls the endpoint, and the reason is a vendor control request away.
 * See the RP2350 datasheet, §5.6 "USB PICOBOOT interface".
 *
 * Deliberately small: exclusive access, erase, write, read, reboot. The
 * updater builds the rest (what to write, verifying it) on top.
 */

import { SECTOR, type FlashImage } from "./uf2";

export const RP_VENDOR_ID = 0x2e8a;
export const RP2350_BOOT_PID = 0x000f;

const MAGIC = 0x431fd10b;

const CMD_EXCLUSIVE_ACCESS = 0x01;
const CMD_FLASH_ERASE = 0x03;
const CMD_READ = 0x84;
const CMD_WRITE = 0x05;
const CMD_EXIT_XIP = 0x06;
const CMD_REBOOT2 = 0x0a;

const REQ_INTERFACE_RESET = 0x41;
const REQ_GET_COMMAND_STATUS = 0x42;

/** Status codes from the bootrom's command-status reply. */
const STATUS: Record<number, string> = {
  1: "unknown command",
  2: "invalid command length",
  3: "invalid transfer length",
  4: "invalid address",
  5: "bad alignment",
  6: "interleaved write",
  7: "rebooting",
  8: "unknown error",
  9: "invalid state",
  10: "not permitted",
  11: "invalid argument",
  12: "buffer too small",
  13: "precondition not met",
  14: "modified data",
  15: "invalid data",
  16: "not found",
  17: "unsupported modification",
};

/** Long enough for a 64 KB erase on a slow part; a hung transfer otherwise
 *  hangs the page, since WebUSB transfers have no timeout of their own. */
const TIMEOUT_MS = 10_000;

export class PicobootError extends Error {}

/** The vendor interface is not listed — yet, usually; see Picoboot.open(). */
class NoVendorInterface extends PicobootError {
  constructor() {
    super(
      "The bootloader's PICOBOOT interface did not appear. Unplug the " +
        "module, hold BOOTSEL, plug it back in and flash again.",
    );
  }
}

/** WebUSB is present — Chrome and Edge on desktop and Android. */
export function webUsbSupported(): boolean {
  return typeof navigator !== "undefined" && "usb" in navigator;
}

function usb(): USB {
  return (navigator as any).usb as USB;
}

const FILTER = { vendorId: RP_VENDOR_ID, productId: RP2350_BOOT_PID };

/** A bootloader this origin already has permission for, if one is attached —
 *  the one with `serial`, when given (the chip id, so the same board). */
export async function findBootloader(
  serial?: string,
): Promise<USBDevice | null> {
  if (!webUsbSupported()) return null;
  const devs = await usb().getDevices();
  return (
    devs.find(
      (d) =>
        d.vendorId === RP_VENDOR_ID &&
        d.productId === RP2350_BOOT_PID &&
        (serial === undefined || d.serialNumber === serial),
    ) ?? null
  );
}

/**
 * Open Chrome's device chooser, filtered to RP2350 bootloaders. Must run off a
 * user gesture. The chooser updates live, so it can be opened *before* the
 * module has finished rebooting and the device simply appears in it — that is
 * how the updater gets a first-time permission without a second click.
 */
export async function requestBootloader(): Promise<USBDevice> {
  return usb().requestDevice({ filters: [FILTER] });
}

/**
 * Resolve with a permitted bootloader as soon as one is attached, or null
 * after `timeoutMs`. Listens for `connect` and polls as well: a device that
 * was granted in a chooser opened moments ago may already be there.
 */
export function waitForBootloader(
  timeoutMs: number,
): Promise<USBDevice | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (d: USBDevice | null) => {
      if (done) return;
      done = true;
      clearInterval(poll);
      clearTimeout(timer);
      usb().removeEventListener("connect", onConnect);
      resolve(d);
    };
    const onConnect = (e: Event) => {
      const d = (e as USBConnectionEvent).device;
      if (d.vendorId === RP_VENDOR_ID && d.productId === RP2350_BOOT_PID)
        finish(d);
    };
    usb().addEventListener("connect", onConnect);
    const poll = setInterval(async () => {
      const d = await findBootloader().catch(() => null);
      if (d) finish(d);
    }, 400);
    const timer = setTimeout(() => finish(null), timeoutMs);
  });
}

function withTimeout<T>(p: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(new PicobootError(`${what}: no response from the module`)),
      TIMEOUT_MS,
    );
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

export type FlashPhase = "erase" | "write" | "verify";
export type ProgressFn = (
  phase: FlashPhase,
  done: number,
  total: number,
) => void;

export class Picoboot {
  private token = 1;
  private constructor(
    private dev: USBDevice,
    private iface: number,
    private epOut: number,
    private epIn: number,
  ) {}

  /**
   * Open the device and claim its PICOBOOT interface, allowing for Windows
   * being slow to finish with it.
   *
   * The bootloader is a composite device, and Windows binds its two interfaces
   * one after the other — the RPI-RP2350 drive and the PICOBOOT interface's
   * WinUSB driver. A device Chrome hands over in between opens fine but lists
   * no vendor interface yet, which read as "PICOBOOT disabled" on some flashes
   * and not others. So a missing interface is retried, with the device looked
   * up afresh each time, for a few seconds before it counts as real.
   */
  static async open(dev: USBDevice): Promise<Picoboot> {
    const serial = dev.serialNumber;
    for (let attempt = 0; ; attempt++) {
      try {
        return await Picoboot.openOnce(dev);
      } catch (e) {
        if (!(e instanceof NoVendorInterface) || attempt >= 12) throw e;
        try {
          await dev.close();
        } catch {
          /* not open */
        }
        await new Promise((r) => setTimeout(r, 300));
        const fresh = await findBootloader(serial).catch(() => null);
        if (fresh) dev = fresh;
      }
    }
  }

  private static async openOnce(dev: USBDevice): Promise<Picoboot> {
    try {
      if (!dev.opened) await dev.open();
    } catch (e) {
      // On Windows this is what an interface without the WinUSB driver looks
      // like. The RP2350 bootrom supplies MS OS 2.0 descriptors so Windows
      // binds it by itself; a board that was once given another driver (Zadig,
      // an old picotool install) keeps that one.
      throw new PicobootError(
        `Could not open the bootloader (${
          (e as Error).message
        }). On Windows, ` +
          "the RP2350 Boot device's PICOBOOT interface needs the WinUSB driver.",
      );
    }
    if (!dev.configuration) await dev.selectConfiguration(1);
    const intf = dev.configuration!.interfaces.find(
      (i) =>
        i.alternate.interfaceClass === 0xff &&
        i.alternate.endpoints.filter((e) => e.type === "bulk").length === 2,
    );
    if (!intf) throw new NoVendorInterface();
    await dev.claimInterface(intf.interfaceNumber);
    const eps = intf.alternate.endpoints;
    const pb = new Picoboot(
      dev,
      intf.interfaceNumber,
      eps.find((e) => e.direction === "out")!.endpointNumber,
      eps.find((e) => e.direction === "in")!.endpointNumber,
    );
    await pb.reset();
    return pb;
  }

  async close(): Promise<void> {
    try {
      await this.dev.releaseInterface(this.iface);
    } catch {
      /* already gone — the reboot takes the device with it */
    }
    try {
      await this.dev.close();
    } catch {
      /* same */
    }
  }

  /** Clear a stalled command so the next one starts clean. */
  private async reset(): Promise<void> {
    await this.dev.controlTransferOut({
      requestType: "vendor",
      recipient: "interface",
      request: REQ_INTERFACE_RESET,
      value: 0,
      index: this.iface,
    });
    try {
      await this.dev.clearHalt("in", this.epIn);
      await this.dev.clearHalt("out", this.epOut);
    } catch {
      /* not halted */
    }
  }

  /** Why the last command failed, in words. */
  private async statusText(): Promise<string> {
    try {
      const r = await this.dev.controlTransferIn(
        {
          requestType: "vendor",
          recipient: "interface",
          request: REQ_GET_COMMAND_STATUS,
          value: 0,
          index: this.iface,
        },
        16,
      );
      const code = r.data ? r.data.getUint32(4, true) : 8;
      return STATUS[code] ?? `status ${code}`;
    } catch {
      return "unknown error";
    }
  }

  private async cmd(
    id: number,
    args: number[], // u32 words
    argBytes: number,
    xferLen = 0,
    out?: Uint8Array,
  ): Promise<Uint8Array | null> {
    const pkt = new Uint8Array(32);
    const v = new DataView(pkt.buffer);
    v.setUint32(0, MAGIC, true);
    v.setUint32(4, this.token++, true);
    v.setUint8(8, id);
    v.setUint8(9, argBytes);
    v.setUint32(12, xferLen, true);
    args.forEach((a, i) => v.setUint32(16 + i * 4, a >>> 0, true));

    const what = `command 0x${id.toString(16)}`;
    try {
      await withTimeout(this.dev.transferOut(this.epOut, pkt), what);
      if (id & 0x80) {
        const r = await withTimeout(
          this.dev.transferIn(this.epIn, xferLen),
          what,
        );
        if (r.status !== "ok" || !r.data) throw new Error("stall");
        await withTimeout(
          this.dev.transferOut(this.epOut, new Uint8Array(0)),
          what,
        );
        return new Uint8Array(
          r.data.buffer,
          r.data.byteOffset,
          r.data.byteLength,
        );
      }
      if (xferLen && out) {
        const w = await withTimeout(
          this.dev.transferOut(this.epOut, out),
          what,
        );
        if (w.status !== "ok") throw new Error("stall");
      }
      const ack = await withTimeout(this.dev.transferIn(this.epIn, 1), what);
      if (ack.status !== "ok") throw new Error("stall");
      return null;
    } catch (e) {
      if (e instanceof PicobootError) throw e;
      const why = await this.statusText();
      await this.reset().catch(() => {});
      throw new PicobootError(`${what} failed: ${why}`);
    }
  }

  /** Lock the RPI-RP2350 drive out while we write, so the OS cannot race us. */
  exclusive(): Promise<unknown> {
    return this.cmd(CMD_EXCLUSIVE_ACCESS, [1], 1);
  }

  /** Harmless where it is not needed (the RP2350 bootrom manages XIP itself). */
  async exitXip(): Promise<void> {
    await this.cmd(CMD_EXIT_XIP, [], 0).catch(() => {});
  }

  erase(addr: number, size: number): Promise<unknown> {
    return this.cmd(CMD_FLASH_ERASE, [addr, size], 8);
  }

  write(addr: number, data: Uint8Array): Promise<unknown> {
    return this.cmd(CMD_WRITE, [addr, data.length], 8, data.length, data);
  }

  async read(addr: number, size: number): Promise<Uint8Array> {
    return (await this.cmd(CMD_READ, [addr, size], 8, size))!;
  }

  /** Boot the application. The delay lets the ack reach us first. */
  reboot(delayMs = 500): Promise<unknown> {
    return this.cmd(CMD_REBOOT2, [0 /* NORMAL */, delayMs, 0, 0], 16);
  }

  /**
   * Erase, program and read back an image. Erases run over contiguous spans
   * so the bootrom can use 64 KB block erases; writes and the verify go a
   * sector at a time, which is what makes the progress bar move.
   */
  async flash(img: FlashImage, progress: ProgressFn): Promise<void> {
    await this.exclusive();
    await this.exitXip();

    const spans: { addr: number; size: number }[] = [];
    for (const s of img.sectors) {
      const last = spans[spans.length - 1];
      if (last && last.addr + last.size === s.addr) last.size += SECTOR;
      else spans.push({ addr: s.addr, size: SECTOR });
    }
    const n = img.sectors.length;

    let erased = 0;
    progress("erase", 0, n);
    for (const span of spans) {
      await this.erase(span.addr, span.size);
      erased += span.size / SECTOR;
      progress("erase", erased, n);
    }

    for (let i = 0; i < n; i++) {
      await this.write(img.sectors[i].addr, img.sectors[i].data);
      progress("write", i + 1, n);
    }

    for (let i = 0; i < n; i++) {
      const s = img.sectors[i];
      const back = await this.read(s.addr, SECTOR);
      for (let j = 0; j < SECTOR; j++)
        if (back[j] !== s.data[j])
          throw new PicobootError(
            `Verify failed at 0x${(s.addr + j).toString(16)}. The module is ` +
              "still in its bootloader — flash again.",
          );
      progress("verify", i + 1, n);
    }
  }
}
