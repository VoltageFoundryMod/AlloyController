# Licensing

| What                                         | Licence                                       |
| -------------------------------------------- | --------------------------------------------- |
| Everything in this repository                | **GPL-3.0-or-later**, see [`LICENSE`](LICENSE) |
| The VST3 / Standalone binaries (`vst-plugin/`) | **AGPL-3.0**, because they link JUCE (below)  |

`modules/<id>/params.json` and `modules/<id>/MANUAL.md` are copied from each
module's own repository, where they are written, and are published here under
the same licence as the rest of this repository.

## Third-party components

| Component                     | Licence                                  | How it is used                          |
| ----------------------------- | ---------------------------------------- | --------------------------------------- |
| Svelte, Vite, vite-plugin-pwa | MIT                                      | build-time and runtime (npm)            |
| Capacitor and its BLE plugin  | MIT                                      | iOS / Android shells (npm)              |
| marked                        | MIT                                      | renders the manuals at build time (npm) |
| JUCE 8                        | **AGPL-3.0**, or a paid / Personal tier  | VST3 plugin only; fetched by CMake      |
| VST3 SDK (via JUCE)           | per Steinberg's terms                    | VST3 plugin only; fetched by CMake      |

## The VST3 plugin, specifically

⚠ **JUCE's open-source option is AGPLv3, not GPLv3**, and this is the one place
where a dependency's licence reaches further than the code it sits next to.

No JUCE licence is held, so the plugin uses JUCE under the **AGPLv3**.
Combining it with this GPL-3.0-or-later code is permitted (GPLv3 §13 exists for
exactly this), and the distributed plugin binaries therefore carry AGPLv3
terms. Its source-offer obligations are met by this repository being public;
§13's network clause is inert here, because the plugin interacts with no one
over a network. It talks to a MIDI port.

The browser, PWA and phone builds link no JUCE and are not affected.
