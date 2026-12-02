/**
 * Preset store — manages 13 preset slots locally in the browser
 * and syncs to the device via serial `config save/load` commands
 * or, if only MIDI is connected, via Alloy Flux SysEx preset commands.
 *
 * Slot 0 = live auto-save state (device-side).
 * Slots 1-12 = user presets saved on the device; browser holds a name cache.
 */

import { writable, get } from "svelte/store";
import { serial } from "./serial";
import { midi } from "./midi";
import { activeModule, currentModule } from "./activeModule";
import { SysexCmd } from "./patchSync";

/**
 * Slot 0 plus twelve user presets — kMaxPresets in platform/include/ConfigSlot.h.
 * Twelve because the panel shows them as two banks of its six ring LEDs.
 */
export const SLOT_COUNT = 13;

export interface PresetSlot {
  slot: number; // 0-12
  name: string; // user-visible label (stored in localStorage)
  savedAt: number | null; // Date.now() timestamp when last saved
}

// Slot names are per module: the slots live in each module's own flash, so
// "Preset 3" on an Alloy Coil has nothing to do with "Preset 3" on an
// Alloy Flux.  A single shared key would show one module's names against the
// other's patches.
const storageKey = (moduleId: string) => `${moduleId}-preset-names`;

function loadNames(): Record<number, string> {
  try {
    return JSON.parse(
      localStorage.getItem(storageKey(currentModule().id)) ?? "{}",
    );
  } catch {
    return {};
  }
}

function saveNames(names: Record<number, string>) {
  try {
    localStorage.setItem(storageKey(currentModule().id), JSON.stringify(names));
  } catch {
    // Storage unavailable — the names stay for this session only.
  }
}

function defaultSlots(): PresetSlot[] {
  const names = loadNames();
  return Array.from({ length: SLOT_COUNT }, (_, i) => ({
    slot: i,
    name: names[i] ?? (i === 0 ? "Live State" : `Preset ${i}`),
    savedAt: null,
  }));
}

function createPresets() {
  const store = writable<PresetSlot[]>(defaultSlots());

  // Follow the detected module. savedAt is deliberately dropped along with the
  // names: it recorded a save to the *previous* module's flash and says nothing
  // about the slots now on screen.
  let currentId = currentModule().id;
  activeModule.subscribe((m) => {
    if (m.id === currentId) return;
    currentId = m.id;
    store.set(defaultSlots());
  });

  function rename(slot: number, name: string) {
    store.update((ps) => ps.map((p) => (p.slot === slot ? { ...p, name } : p)));
    const names = loadNames();
    names[slot] = name;
    saveNames(names);
  }

  async function save(slot: number) {
    if (get(serial).connected) {
      const cmd = slot === 0 ? "config save" : `config save ${slot}`;
      await serial.send(cmd);
    } else if (get(midi).deviceConnected) {
      midi.sendSysEx(SysexCmd.PRESET_SAVE, [slot & 0x7f]);
    }
    store.update((ps) =>
      ps.map((p) => (p.slot === slot ? { ...p, savedAt: Date.now() } : p)),
    );
  }

  async function load(slot: number) {
    if (get(serial).connected) {
      const cmd = slot === 0 ? "config load" : `config load ${slot}`;
      await serial.send(cmd);
      // Re-request dump so the UI reflects the newly loaded preset
      await serial.send("dump");
    } else if (get(midi).deviceConnected) {
      // PRESET_LOAD (0x05) triggers configStore_load on the device and
      // the firmware automatically responds with a PATCH_DUMP, so the
      // App.svelte onSysEx handler will apply the new state automatically.
      midi.sendSysEx(SysexCmd.PRESET_LOAD, [slot & 0x7f]);
    }
  }

  async function reset(slot: number | "all") {
    if (get(serial).connected) {
      const cmd =
        slot === "all"
          ? "config reset all"
          : slot === 0
          ? "config reset"
          : `config reset ${slot}`;
      await serial.send(cmd);
      // For live slot or full reset, re-request dump so the UI reflects defaults.
      if (slot === 0 || slot === "all") {
        await serial.send("dump");
      }
    } else if (get(midi).deviceConnected) {
      const arg = slot === "all" ? 0x7f : (slot as number) & 0x7f;
      midi.sendSysEx(SysexCmd.PRESET_RESET, [arg]);
      // Firmware may not auto-respond with PATCH_DUMP after a reset.
      // Send an explicit REQUEST after a short delay so the UI always reflects
      // the device state, regardless of firmware response behaviour.
      if (slot === 0 || slot === "all") {
        setTimeout(() => midi.sendSysEx(SysexCmd.REQUEST, []), 300);
      }
    }
    if (slot === "all") {
      store.update((ps) => ps.map((p) => ({ ...p, savedAt: null })));
    } else {
      store.update((ps) =>
        ps.map((p) => (p.slot === slot ? { ...p, savedAt: null } : p)),
      );
    }
  }

  return { subscribe: store.subscribe, rename, save, load, reset };
}

export const presets = createPresets();
