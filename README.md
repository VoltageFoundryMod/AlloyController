# Alloy Controller

An editor for the **Alloy Platform** Eurorack modules by Voltage Foundry Modular.  
It connects over **USB MIDI**, **serial** or **Bluetooth LE**, with no drivers required. You can read and write all parameters in real time, manage presets, and monitor the serial console.

**Live at <https://alloy.vfmod.com/>** — published from `main` automatically.

One build ships four ways:

- a browser page that installs as a **PWA** and works offline
- native **iOS** and **Android** apps that reach the module over Bluetooth
- a **VST3 plugin / standalone app** for DAWs
  ([vst-plugin/](vst-plugin/README.md))

See **[BUILDING.md](BUILDING.md)** for how to build and publish each.

One build serves every module. The page detects which module answers on the
port from its SysEx signature and loads that module's panel.

## Modules

Each module's firmware lives in a module repository (today all four are in
[AlloyPlatform](https://github.com/VoltageFoundryMod/AlloyPlatform)). This one holds what the
Controller needs to drive it, one folder per module:

```txt
modules.json              which repository each module comes from, and its order
modules/<id>/
  params.json             the parameter contract   ┐ synced from the module's
  MANUAL.md               the user manual          ┘ repository, never edited here
  module.json             name, SysEx signature, VST namespace, firmware name
  layout.ts               where each parameter sits on the panel
```

`params.json` is the single description of a module's parameters (CC, range,
curve, default, labels). The module's own repository generates its C++ tables
from it. This repository generates the web panel's map and the VST plugin's
parameter list (`tools/gen-params.mjs`, run before every build).

**Syncing.** `npm run sync` (or `make sync`) copies each module's `params.json`
and `MANUAL.md` into `modules/<id>/`: from a sibling checkout
(`../AlloyPlatform`) when one exists, otherwise from GitHub with your `gh` login.
In CI, [`sync.yml`](.github/workflows/sync.yml) does the same daily and opens a
pull request with whatever changed, after checking the new contracts build. The
module repositories do nothing: no workflow, no token, no step to remember.

**Firmware.** The same workflow copies each module repository's release
firmware (`.uf2`) into this repository's releases, tagged `<source>-<tag>`
(`alloy-v0.2.0`). The deployed site mirrors those for the
Controller's firmware updater.

**Adding a module.** To add one:

1. Add its repository (or the module, to an existing source) to
   `modules.json`, at the end.
2. Write `modules/<id>/module.json` and `modules/<id>/layout.ts`.
3. Run `npm run sync`.

A parameter the layout does not place still appears, in a catch-all section,
so a first layout can be empty.

⚠️ **Released interfaces.** The plugin hashes a module's `paramNs` and its
parameters' `name`s into VST3 parameter ids. Module order is the plugin's
parameter order. Renaming either, or inserting a module before another,
detaches users' saved automation. `vst-plugin/src/Parameters.generated.h` is
committed so that such a change shows up in review. CI fails if it is stale.

## Features

- **Single-screen panel** — the whole module at once, rather than a page of sliders you scroll. It has rotary knobs, segmented switches and LED ladders drawn in the hardware panel's own visual language. Drag a knob to set it, hold <kbd>Shift</kbd> for fine adjustment, and double-click to return it to its default. Wheel and arrow keys work too.
  - **Zooms to fit** — the panel has a fixed design size and scales to the window. It keeps its proportions instead of reflowing into a different layout at every width
  - Controls the current mode ignores are **greyed and inert** (in AR the four ADSR knobs, and in ADSR Time Scale)
  - Waveform glyphs under a morphing control light the shape nearest the knob's position
  - Readouts show only the precision a 7-bit CC actually carries. A value that is one CC step from zero reads as zero rather than as a module that is slightly out of tune
- **Utility rail** — Presets, Keyboard and Settings dock to the right. Any number can be open at once, and the panel re-zooms to the space left, so the rail does not cover it
- **Modulation overlay** — the 4 × 4 modulation matrix over the panel rather than beside it. It has:
  - four source rows against four destination columns
  - a draggable depth at every intersection (double-click clears)
  - a macro dial in the grid's corner that scales every unlocked row
  - a per-row padlock that opts out of it

  Alongside it are:
  - the internal LFO: rate, shape, gate mode and polarity, with a live trace of the shape the module is running
  - the MIDI CC the grid's **MIDI CC** source follows (velocity and aftertouch are sources too)
  - the expander's two CV-out sources

  Opens from **Modulation** in the toolbar on any module whose `params.json` declares a matrix
- **Quantizer indicator** — a one-octave strip showing which semitones the selected scale lets through (read-only, see below)
- Real-time parameter control via MIDI CC (CC map generated from each module's `params.json`)
- Full patch dump / restore over SysEx (`7D <module signature> ...`)
- Preset save/load/reset (12 slots, stored in module flash)
- Firmware updater: flashes a module over WebUSB from the published releases
- Module manuals, offline, from the toolbar
- Log-scale filter cutoff slider, and per-parameter unit display
- FX chain signal-flow visualiser
- Interactive MIDI keyboard (QWERTY mapping + velocity presets)
- Web Serial console drawer — send commands, view output, command history (↑/↓)
- MIDI monitor drawer — decoded traffic both directions, with port names, TX/RX byte counters, hex view, pause and per-type filters
- Live mirroring of the module — knob moves, button combos and preset recalls on the device appear in the UI via CC feedback
- Import / export patches as `.syx` SysEx files

## Stack

| Layer        | Technology                                        |
| ------------ | ------------------------------------------------- |
| UI framework | [Svelte 5](https://svelte.dev) (runes API)        |
| Language     | TypeScript                                        |
| Build tool   | [Vite 8](https://vite.dev)                        |
| Device I/O   | Web MIDI API + Web Serial API (Chrome / Edge 89+) |

No backend, no server-side code — the built output is a fully static site.

## Requirements

- **Node.js** 22 (Vite 8 needs 20.19+ / 22.12+)
- **npm** 10 or later
- A Chromium-based browser (Chrome, Edge, Opera) for Web MIDI, Web Serial and Web Bluetooth  
  — Firefox supports none of the three
- **iOS**: the app, not the browser. WebKit ships none of those APIs, every iOS
  browser is WebKit underneath, and an installed PWA there is still WebKit. No
  browser on an iPhone can therefore reach a module. See
  [BUILDING.md](BUILDING.md).

Building the native apps additionally needs a JDK and the Android SDK, or a Mac
with Xcode. Full toolchain setup is in **[BUILDING.md](BUILDING.md)**.

## Development

```bash
npm install        # install dependencies
npm run sync       # optional: refresh modules/ from the module repositories
npm run dev        # start Vite dev server with HMR at http://localhost:5173
```

`make help` lists the same steps as Makefile targets, plus the native apps and
the VST plugin.

## Build

```bash
npm run build      # production build → dist/
npm run preview    # serve the dist/ folder locally to verify before deploy
```

The `dist/` folder is a self-contained static site, so you can serve it from any web server. Web Serial, Web MIDI and Web Bluetooth all require a secure context, so `file://` won't work and neither will a plain-HTTP LAN address. Use `npm run preview`, or `make web-host` for HTTPS on the LAN.

The same `dist/` is what Capacitor wraps for the iOS and Android apps:

```bash
npm run cap:sync       # copy the current dist/ into both native projects
npm run open:android   # open in Android Studio
npm run open:ios       # open in Xcode (macOS only)
```

⚠️ `cap:sync` copies, it does not build — run `npm run build` first, or use the
`make app-*` targets, which depend on it. Full
instructions: **[BUILDING.md](BUILDING.md)**.

## Type-check

```bash
npm run check      # svelte-check + tsc — reports TS/Svelte errors without building
```

## Project layout

```txt
modules/                  per-module contract, identity and layout (above)
tools/
  gen-params.mjs          params.json → web maps + VST parameter table
  sync-modules.mjs        module repositories → modules/
  mirror-firmware.mjs     module releases → this repository's releases
scripts/
  build-manuals.mjs       modules/*/MANUAL.md → public/manual/
  fetch-firmware.mjs      this repository's releases → the site, for the updater
vst-plugin/               JUCE VST3 + Standalone shell that embeds dist/
src/
  app.css                 — global reset + the panel palette, as CSS custom
                            properties; components reference these, never hex
  App.svelte              — root component; patch state, utility rail, serial
                            console drawer
  components/
    ConnectionBar.svelte  — MIDI + Serial connect/disconnect controls
    PanelView.svelte      — panel view: the layout, drawn
    panel/
      Knob.svelte         — rotary control
      PanelSelect.svelte  — enum as segmented switch, LED ladder or dropdown
      PanelSection.svelte — one outlined functional group
      Glyph.svelte        — silkscreen glyphs (waveforms, filter responses,
                            unison spread, stereo width, …)
      DockPanel.svelte    — one panel in the right-hand utility rail
      ScaleKeys.svelte    — quantizer scale indicator
    MidiKeyboard.svelte   — QWERTY piano keyboard
    MidiMonitor.svelte    — MIDI traffic drawer (both directions, decoded)
    FxChainVisual.svelte  — signal-flow diagram
    EnvelopeGraph.svelte  — envelope shape on a log time axis
    FilterResponse.svelte — filter magnitude response on a log frequency axis
    PresetManager.svelte  — preset save/load/reset/import/export
  lib/
    scales.ts             — scale masks, mirrored from scale_quantizer.h
    panelLayout.ts        — panel layout rules and types; each module's layout is
                            modules/<id>/layout.ts
    paramMap.ts           — the active module's CC map + ccToFloat/floatToCC
    activeModule.ts       — which module is connected, from its SysEx signature
    generated/            — written by tools/gen-params.mjs (git-ignored)
    midi.ts               — Web MIDI store + connect/disconnect/send helpers
    midiDecode.ts         — raw MIDI bytes → readable text for the monitor
    serial.ts             — Web Serial store + connect/disconnect/send/onLine helpers
    patchSync.ts          — SysEx protocol encode/decode, .syx file I/O
    presets.ts            — preset SysEx commands + serial fallback
```

## Recommended IDE

[VS Code](https://code.visualstudio.com/) with the [Svelte extension](https://marketplace.visualstudio.com/items?itemName=svelte.svelte-vscode).

## License

GPL-3.0-or-later. See [LICENSE](LICENSE). The VST3/Standalone builds link
[JUCE](https://juce.com) under its AGPLv3 option, so those binaries are
AGPLv3. Details in [LICENSING.md](LICENSING.md).
