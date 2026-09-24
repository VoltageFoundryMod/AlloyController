# Alloy Controller — VST3 plugin

The Alloy Controller as a DAW control surface: the same panel the web app
shows, with host automation and patch recall with the session, driving a
hardware module over MIDI.

**It renders no audio and contains no `SynthEngine`.** The engine stays in the
firmware and in VCV. This is a control surface, and porting the DSP to VST3 is
explicitly not in scope — see
[the design doc](../references/AlloyFlux-VST-Controller.md).

## Status

⚠️ **Skeleton.** It builds, opens a window and shows the embedded controller.
What is not there yet:

- the generated parameter list and the automation bridge,
- the native MIDI backend and the process-wide port registry,
- the WebView↔native transport bridge (the page still uses Web MIDI),
- session state in the shipping format, presets, `.syx` parity,
- packaging, signing and notarisation.

The design doc tracks all of it, including the multi-instance work that lets one
session drive two modules on different MIDI channels.

## Building

```sh
make web        # required first — the plugin embeds dist/, it never builds it
make vst
make vst-install
```

Requirements and how to install them are in [DEVELOPING.md](../DEVELOPING.md).
The short version: CMake 3.22+ and a C++20 compiler, which on Windows means
**MSVC, not the msys2 toolchain the Rack plugin uses**. JUCE is fetched by CMake
and is not vendored.

If you would rather not install a compiler, the Release workflow builds the
plugin for all three platforms — on every `v*` tag, or by hand from the Actions
tab — and uploads it as an artifact.

## How the GUI gets here

```
web-configurator/src/   →   make web   →   web-configurator/dist/   →   embedded
```

`make vst` embeds the exact bundle `make web` produced. It does not rebuild it,
and it does not have its own copy of the UI — the same discipline the firmware
and the web build follow with `params.json`. A panel change lands in the
browser, the phone apps and the plugin at once.

⚠️ **If the panel looks stale in the plugin, you forgot `make web`.**

The one rule that keeps this working: **no component may know which shell it is
in.** No `isPlugin` prop, no `#if` in a `.svelte` file. Shell differences are
decided by what the transport reports it supports.

## Why an instrument, and why it opens its own MIDI port

Registered as `kInstrument` with a silent stereo output, because that is what
lands it on a MIDI track in every host and lets it receive host note events to
forward to the module.

The plugin opens the module's MIDI port itself; the DAW is not in the MIDI path.
VST3's CC output is a legacy facility several hosts never implemented, and SysEx
output does not reliably survive the wrapper — and our entire patch protocol is
SysEx. Both reasons are laid out in the design doc, along with what that costs
on legacy Windows, where a MIDI port has a single owner.
