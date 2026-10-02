# Alloy Controller as a Plugin

Design notes for **M48** — shipping the existing [Alloy Controller](../../web-configurator/README.md)
as a VST3 plugin so the module can be driven, automated and recalled from a DAW
session.

Reference documents:

- [Development Milestones](../milestones.md)
- [MIDI Reference](../reference/midi.md) — the CC map and SysEx protocol the plugin speaks
- [Desktop Version](./desktop.md) — supersedes its two software bullets; the standalone
  build described here is what removes the need for an Electron wrapper

---

## Scope

**In.** One plugin that is a _control surface_ for an Alloy module, doing what the
web controller already does — CC in both directions, SysEx patch dump/apply,
preset slots, live panel mirroring — plus the two things only a DAW can add:
**parameter automation** and **patch recall with the session**.

**Several instances per session**, each bound to one module on its own MIDI
channel and its own track. A rack with more than one Alloy module in it is the
expected case, so this is a requirement rather than a later concern — see
[Several instances in one session](#several-instances-in-one-session).

Two things it talks to, and they are the same conversation:

| Target                | Transport                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| **Hardware module**   | its USB MIDI port, opened directly by the plugin                                                        |
| **VCV Rack instance** | a virtual MIDI port (loopMIDI / IAC), which Rack's `rack::midi::InputQueue` already consumes — see M37i |

**Out.**

- ⚠️ **Porting the DSP to VST3 is not in discussion.** The engine stays where it is:
  firmware and VCV. This plugin renders no audio and contains no `SynthEngine`.
  (It remains the obvious later move — `AlloyFlux.cpp` already runs the real engine
  through `IHardwareIO`/`IOBridge`, so a third implementation is all it would take —
  but it is a different product and it is not this one.)
- **The serial transport is dropped.** [`lib/serial.ts`](../../web-configurator/src/lib/serial.ts)
  and the console drawer are development tooling; they do not follow into the
  plugin. The web build keeps them — they are gated off, not deleted, since the
  drawer lives inline in `App.svelte`. See
  [What the shell must gate rather than delete](#what-the-shell-must-gate-rather-than-delete).
- Audio from the module never enters the DAW through this plugin.

---

## The constraint that shapes everything: VST3 will not carry the protocol

This has to be settled first because it decides the whole architecture.

- **VST3 deliberately does not pass raw MIDI.** Plugin CC output exists only as
  `kLegacyMIDICCOutEvent` (added in 3.6.12, December 2018) and Steinberg marked it
  _legacy_ on arrival — which is why several DAW vendors never implemented it.
  Hosts that silently never call it are common enough that it cannot be relied on.
- **SysEx output is effectively broken.** The `F0`/`F7` framing does not reliably
  survive the wrapper's output event list in any host. Our entire patch sync —
  `REQUEST` / `DUMP` / `APPLY` / `PRESET_*` / `SET_MIDI_CHANNEL`, see
  [`patchSync.ts`](../../web-configurator/src/lib/patchSync.ts) — is SysEx. This is
  disqualifying, not inconvenient.

**So the plugin opens the MIDI port itself** and the DAW is not in the MIDI path at
all. This is what every hardware editor plugin does (AURA's Access Virus Editor is
the reference case: its own MIDI in/out pickers in its own preferences). It costs
nothing we want and buys identical behaviour in every host — no support matrix, no
"works in Cubase, silent in Live".

### The Windows port-exclusivity trap, and its resolution

⚠️ The legacy Windows MIDI stack is **one application per port**. If the DAW holds
the module's port open as a track output, the plugin cannot open it, and vice
versa. macOS CoreMIDI has always been multi-client, and Windows MIDI Services
(Windows 11, 2026) makes every endpoint multi-client and retires this — but users
below that will hit it, and the failure is silent unless we name it.

The resolution is a design decision, not a workaround: **the plugin is the sole
owner of the port, and forwards the host's MIDI to it.**

- Note events arriving from the track go in as ordinary VST3 note events —
  _input_ MIDI is the half of VST3 that works properly.
- The plugin merges them with its own CC/SysEx stream and writes both to the port.
- The user gets a normal MIDI track that plays the module, with the panel GUI and
  automation on the same track. Nobody needs loopMIDI for the hardware case.

Rack is a separate process, so the **VCV case still needs a virtual port** — that
one is unavoidable and belongs in the docs rather than in the code.

⚠️ "The plugin owns the port" is a claim about the _plugin_, not about one
instance of it. Two instances in one session may want the same port, and on
Windows the second one would be refused by its own sibling. See
[Several instances in one session](#several-instances-in-one-session).

---

## Architecture: one GUI, three shells

This is the requirement the design exists to serve. A change to a knob, a readout
or a panel section must land in the web app and the plugin at once, with no step
that can be forgotten.

The mechanism is the one `params.json` already uses: **not two copies kept in
step, but one artifact consumed twice.** M80 has since made it three — the plugin
is not the first shell to embed the bundle, and that is the point.

```
web-configurator/src/          ← the only GUI source that exists
        │
   make web  (vite build)
        │
        ▼
web-configurator/dist/         ← the only GUI build that exists
        │              │                  │
  deployed as a site   make app-sync      embedded as a binary resource
        │              │                  │
        ▼              ▼                  ▼
    browser       iOS / Android       plugin (WebView)
                   (Capacitor)
```

`make vst` does not build the UI. It **embeds the exact `dist/` that `make web`
produced**, the way `make app-sync` already does and the way the firmware and the
web build both consume `param_manifest.generated.h` and `paramMapAlloyFlux.ts`
from one `params.json`. Two Svelte trees would drift within a month; one bundle
cannot drift at all.

⚠️ **The one rule that keeps this true: no component may know which shell it is
in.** No `isPlugin` prop threaded through `PanelView`, no `#if` in a `.svelte`
file. Everything shell-specific lives behind the transport interface below, and
the two features that differ (the serial drawer; the port picker) are decided by
what the transport reports it supports, not by asking where we are.

### The transport seam — mostly already built

There is no transport interface to extract from
[`lib/midi.ts`](../../web-configurator/src/lib/midi.ts): M78c and M80 built both
halves for Bluetooth's sake, and the plugin inherits them:

- **One outbound funnel.** All twenty `midi.send*` call sites across seven files
  reach the wire through `sendRaw()`, which already switches on
  `MidiTransport` — `"webmidi" | "ble"`. The plugin adds `"host"` as a third
  branch in one function, not a third file.
- **One inbound funnel.** `handleMidiBytes()` was split out of the Web MIDI event
  handler precisely so BLE could feed it, and everything above it — the traffic
  tap, the byte counters, the liveness clock, the SysEx listeners driving the
  discovery probe, the CC listeners moving the panel — has exactly one copy. The
  native side hands it byte arrays and nothing below that line can tell where
  they came from.
- **Shell detection is a solved idiom.** [`isNativeShell()`](../../web-configurator/src/lib/bleLink.ts)
  reads a global the shell injects before any app code runs, and `bleLink()`
  memoises the choice once. The plugin does the same with its own global. No
  component asks.

So the remaining UI-side work is the `"host"` branch and the marshalling across
the WebView bridge — byte arrays and port lists out, byte arrays and port lists
back — with the native side doing the actual `MidiOutput` work. The surface it has
to cover is already small and already stable:

| Group     | Members                                                                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Ports     | `scan`, `connect`, `selectOutput`, `selectInput`, `adoptAnsweringPort`                                                                       |
| Send      | `sendCC`, `sendNoteOn`, `sendNoteOff`, `sendProgramChange`, `sendSustain`, `sendSysEx`, `broadcastSysExWide`, `sendPanic`, `sendDroneReturn` |
| Receive   | `onCC`, `onSysEx`, `onTraffic`, `shouldIgnoreInbound`                                                                                        |
| Discovery | `probeStarted`, `probeAnswered`, `probeUnanswered`, `resync`                                                                                 |
| State     | the `MidiStore` shape, via `subscribe`                                                                                                       |

Note what is _not_ in that list: nothing above is Web MIDI-specific. The store's
`probing` / `moduleAnswered` / `probeFailed` discovery state and the whole
[`patchSync.ts`](../../web-configurator/src/lib/patchSync.ts) protocol layer are
transport-agnostic already and move across untouched. So does
[`midiDecode.ts`](../../web-configurator/src/lib/midiDecode.ts) and the MIDI monitor.

### What the shell must gate rather than delete

⚠️ The "serial is dropped" line above is right about intent and wrong about where
the code lives. `lib/serial.ts` is only the driver — roughly three hundred lines
of console drawer sit inline in [`App.svelte`](../../web-configurator/src/App.svelte),
along with the wake lock and the 357-line `PwaStatus` with its install tip and
persistent-storage request. None of that can be deleted, because the web build
still wants all of it.

They are gated the way the rule above demands: the transport reports what it
supports, and the app renders accordingly. `supportsSerial` is false in the
plugin and the drawer does not exist; the install tip and wake lock go the same
way. Nothing anywhere asks whether it is in a plugin.

---

## The native shell

### Parameters and automation

Each entry in `params.json` becomes one host-automatable parameter.
`gen_params.py` gains a further emitter alongside the C++, TypeScript and
Markdown ones, so the plugin's parameter list is generated from the same source
as the firmware's CC table and cannot fall out of step.

**The list is the union of every module, declared statically.** A VST3
parameter list is fixed at instantiation — hosts tolerate a title change, but
adding or removing parameters at runtime is not something to rely on, so "one
plugin that follows the answering module" cannot mean a list that changes when
it does. Nor can the modules share parameters by CC number: the same CC is a
different control in AlloyFlux than in Alloy Coil. So the plugin declares all of
them up front, namespaced by module — `flux.<name>`, `coil.<name>` and
`fathom.<name>`, 80 + 56 + 12 = 148 as of M95 — and the inactive modules' rows
are inert. The cost is a longer parameter list in the host's browser; the gain
is that a saved project's automation lanes stay bound to the same controls
forever, which is the only property that actually matters here.

Adding a module **appends** its rows: the existing ones keep their ids, so no
lane saved against them detaches (M95 checked this by diffing the generated
table — only the banner changed above Fathom's rows).

The mapping is unusually clean, and it is worth noticing why: **a VST3 parameter is
normalised 0–1, which is exactly our "control position".** `ParamDescriptor::fromPos()`
/ `posToValue()` — the curve a knob, a CC and a slider all already share — is
precisely the denormalisation a host parameter needs. So:

```
host automation value (0–1) ──► floatToCC()/toCC() ──► CC out
CC feedback from module ─────► ccToFloat()/fromPos() ──► host parameter value
```

Skew, log scaling, `ccRange` sub-ranges and the display transform all come along
for free, and a knob on the module, a slider in the panel and an automation lane in
the DAW land on the same value by construction — the property the `skew` work in
M63d existed to protect.

**Who generates CC, and who hears about it.** There are now three producers of a
parameter change — the hardware knob, the plugin's own GUI, and the host's
automation lane — and the clean arrangement is that **the native side owns the
parameters and the WebView stays a view.** On an automation-driven change the
native side synthesises the CC _inbound_ to the WebView, exactly as if the module
had reported it; the existing `onCC` listeners then move the panel with no new UI
code at all, and `shouldIgnoreInbound` already guards the return trip.

⚠️ **`setValueNotifyingHost()` is a claim about the user, not about a value.**
To a host it means _the user just grabbed this control_, and a host that hears it
while a lane is playing treats the lane as overridden and stops applying it. So
module feedback must not use it during playback: the module echoes its state
every 250 ms, which overrides the lane four times a second, and the symptom is a
panel that sits frozen for the whole transport pass and then jumps to the correct
value the moment you stop and restart — because stopping clears the override.

The rule that falls out of it: **while the transport rolls, the lane owns every
parameter it covers and nothing else may write one.** The plugin samples
`AudioPlayHead::getPosition()->getIsPlaying()` in `processBlock()` for exactly
this. Inbound bytes still reach the WebView, so the panel keeps mirroring a
hardware knob turned mid-playback; only the host parameter is left alone.

⚠️ **The panel's automation mirror must not depend on the MIDI port.** The scan
loop does two jobs — CC onto the wire, and the synthesised CC that moves the
on-screen panel — and only the first needs a port. Gating the whole loop on
`isOutputOpen()` leaves a session opened away from the hardware showing a frozen
panel while its lanes play, which is the common case in a DAW. The page side has
the same trap: its CC listener was gated on `midi.connected`, which is false when
no module answered.

⚠️ **The WebView bridge is a JSON round trip, so the scan delivers a batch.** At
128 Hz, one event per changed parameter puts thousands of round trips a second
through the IPC boundary on a multi-lane pass and starves the page's own main
thread — the panel stops repainting exactly when it has the most to show. One
tick is one event, carrying every message that tick produced.

⚠️ **The echo hazard, three-sided.** Inbound CC feedback (a hardware knob being
turned) must update the host parameter _without_ re-emitting CC to the module and
without writing an automation point. The web app already carries
`shouldIgnoreInbound` for the first half; the automation half is new and is the
likeliest source of a feedback loop that manifests as a knob crawling on its own.

⚠️ **Automation must be thinned, or it will drown the module.** The firmware
samples at `kControlRate = 128` Hz and a CC is seven bits, so an automation lane
drawn as a smooth ramp produces a new float every block of which almost all are
bytes the module discards. The bridge keeps a last-sent CC byte per parameter and
emits only on a change, capped at roughly one message per parameter per 8 ms.
Cheap to write, and the difference between working and choking on a twenty-lane
automation pass.

**Automation write needs gesture boundaries across the bridge.** Writing
automation only on the plugin's own GUI touch (see the open questions) means
JUCE's `beginChangeGesture` / `endChangeGesture`, which means the WebView has to
say when a drag starts and ends. [`Knob.svelte`](../../web-configurator/src/components/panel/Knob.svelte)
already tracks `dragging` for its own styling — the state exists, it is simply not
published. Emit begin/end on the transport unconditionally and let the web
transport drop them on the floor; that keeps the rule above intact, since the
component still does not know which shell it is in.

⚠️ **Gestures are not a refinement of automation — they are the whole of it,
from the user's point of view.** A DAW's "click Automate, then click a control"
flow latches onto the parameter that reports a _gesture_; a parameter whose value
merely changed is not offered. So a plugin with a complete, correct, fully
host-visible parameter list still appears to have nothing automatable until the
begin/end pair crosses the bridge. This is the single most misdiagnosable part of
the feature, because every visible symptom points at the parameter list.

Controls with no natural drag — a selector, a wheel notch, an arrow key, a
double-click reset — synthesise a pair around the single change. Without that,
every input path except dragging is invisible to the automation flow, which reads
to a user as "some controls can be automated and some cannot" with no pattern
they can see.

Recording automation from the hardware would in any case be poor: module feedback
is a diff emitted every 250 ms, so a knob sweep arrives as four steps a second.
That is ample for mirroring a panel and wrong for an automation lane, which is
the second reason the answer to that question is the cheap one.

### Session state

`getState()`/`setState()` serialises the same CC-pair payload as a `PATCH_DUMP`.
That makes session recall and the existing `.syx` export the same format, and gives
DAW project recall of the whole patch for a few lines of code. The plugin must load
and show its UI with **no device connected** — a session opened away from the
hardware cannot fail to instantiate.

Alongside the patch, the state carries **the instance's binding**: which module it
is for, which channel, and which port it last used. That is what lets a session
with two instances reopen with each one still pointing at its own module, and it
is why the active module cannot be read from `localStorage` here the way the web
build reads it — see [Several instances in one session](#several-instances-in-one-session).

### Threading

MIDI is written from a dedicated sender thread fed by a lock-free FIFO from the
audio thread — the same discipline as the firmware's control→audio publishing, and
for the same reason: **no blocking I/O on the audio thread, ever.** Host-forwarded
notes are therefore quantised to the block boundary (±1 buffer). That is inherent
to the arrangement and is fine for a control surface; it is not fine for a hard-timed
sequencer, and we should say so rather than let someone discover it.

### Plugin category

Register as an **effect** (`kFx`, `VST3_CATEGORIES "Fx" "Tools"`) with a stereo
in/out pass-through, so the plugin drops onto an ordinary audio track as an
insert.

⚠️ **This reverses the original decision, and the original reasoning is kept
below because it is the argument someone will make again.** The plugin was first
registered as `kInstrument` with a silent stereo output, on the grounds that it
would land on a MIDI track in every host, could receive host note events for
forwarding, and was automatable — and that "an effect-category build would sit on
an audio track, where MIDI cannot reach it."

Three things were wrong with that:

- **The note path it bought was never built.** `processBlock()` ignored its MIDI
  buffer entirely. The instrument category was paying for a feature that did not
  exist, against a placement cost that did.
- **"MIDI cannot reach an effect" is too strong.** A VST3 effect may declare an
  event input, and JUCE will give it one from `NEEDS_MIDI_INPUT`. Hosts differ on
  whether they will route MIDI to an insert — some will, some will not — so this
  is a degraded path in some hosts rather than an absent one everywhere.
- **Automatability was never the category's to give.** Both categories are
  automatable. What made the plugin unautomatable was a parameter list with one
  entry in it called `placeholder`, and the absence of gesture reporting from the
  WebView — see [Parameters and automation](#parameters-and-automation). Pinning
  that property on the category confused the two and hid the real defect.

What the effect category costs: in hosts that will not route MIDI to an insert,
host-forwarded notes do not arrive. The plugin still plays the module from its
own on-screen keyboard and still drives every parameter, because none of that
goes through the DAW. `NEEDS_MIDI_INPUT` stays `TRUE` so the hosts that will
route MIDI still can.

⚠️ **The buffer must be passed through, not cleared.** An instrument that clears
its output is correct — it owns the track. An insert that clears its output mutes
the track it was dropped on. `processBlock()` therefore leaves the buffer alone,
and clears only channels beyond the input count (none, for a matched layout).
This is the one-line change that looks right for "a plugin that makes no sound"
and is not.

---

## Several instances in one session

A session with an AlloyFlux and an Alloy Coil in the rack wants two instances of
the plugin, each bound to one module, each on its own MIDI channel and its own
track. This is the normal case, not an edge case, and it has to work.

### What already works, and why

**Per-instance state is free.** Each instance gets its own WebView with its own
JavaScript context, so `midi`, `activeModule` and every other module-level
singleton in the bundle are already per-instance. Nothing needs to be made
re-entrant. Parameters, session state and preset selection are per-instance for
the same reason.

**Outbound channel stamping is already there.** `setChannel()` holds a channel per
`midi` instance and `sendCC` / `sendNoteOn` / `sendNoteOff` / `sendProgramChange`
all OR it into the status byte. Give each instance its channel and its sends are
correctly addressed with no change.

### What breaks, and what it costs

⚠️ **The port must become a process-wide, refcounted resource.** Two instances
pointed at the same port would have the second refused by the first on legacy
Windows — the plugin colliding with itself, which is a far worse failure than
colliding with the DAW. So the native side owns **one registry of open ports for
the whole plugin binary**, keyed by port id: opening is refcounted, inbound bytes
fan out to every instance subscribed to that port, and the port closes when the
last instance lets go. Two modules on two USB ports then work without the
registry doing anything interesting, and two modules sharing one port (a DIN
chain, or one virtual port into Rack) work too.

**The picker stays per-instance on top of it.** Each instance chooses its own
port and channel, and two instances may land on the same port — the registry is
what makes that legal rather than a collision. A single global picker would be
less code and would quietly make "this instance is that module" inexpressible,
which is the whole thing being built here.

⚠️ **Inbound is channel-blind today.** `handleMidiBytes()` takes
`status & 0xf0` and discards the channel nibble entirely, which is correct for
one page talking to one module and wrong the moment two instances share a port:
Coil's feedback would move Flux's panel. Inbound CC has to be filtered against
the instance's channel. This is a small change in one function, but it is a
change to code that currently has no concept of channel at all.

⚠️ **`shouldIgnoreInbound` is keyed by CC number alone.** With a shared port,
instance A sending CC 21 opens a 400 ms window in which a genuine CC 21 from
module B is discarded as an echo — a hardware knob that intermittently does not
move the panel, which is about as unpleasant a bug as this project can produce.
The key becomes `(channel, cc)`.

⚠️ **`localStorage` is shared between instances.** All instances live in one host
process and will share one WebView2 user-data folder, so they share an origin and
therefore a `localStorage`. `activeModule` persists the last-seen module under
`alloy-active-module` — with two instances that is a single slot two modules
fight over, and the module identity must instead come from the instance's own
session state. Presets are the opposite case: a shared preset library across
instances is right, and needs nothing done to it.

### The addressing gap — inbound is solved, outbound is not

**Half of this is already built, and it was built for the web app.** A patch dump
carries the module's receive channel as **CC 110** — `sBuildPatchPairs()` adds it
with the comment "MIDI channel is the platform's own, not a module parameter",
and `applyPatch()` reads it straight back out, skipping the `PARAM_MAP` lookup
because it is not a parameter. So a dump _does_ say who sent it: type from the
signature, instance from CC 110. Two same-type modules on one port are
distinguishable today, with no firmware change and no protocol change.

That leaves the other direction, and it is the direction that matters more.

⚠️ **Every state-changing command is addressed by type alone.** A broadcast is
refused for anything but `REQUEST_DUMP`, so commands must carry a real signature
— and the signature says `'A','F'`, not _which_ AlloyFlux. On a shared port with
two same-type modules, `APPLY_PATCH`, `PRESET_SAVE`, `PRESET_LOAD`,
`PRESET_RESET` and `SET_MIDI_CHANNEL` all reach both. Recalling a preset in one
instance recalls it on the other module too; setting one instance's channel sets
both, and the second one lands on a channel nothing is addressing any more.

This is broader than a discovery problem, and it does
not go away by reading CC 110, because by the time the module can be identified
the command has already been obeyed.

#### The change

**A channel qualifier as the last payload byte of every state-changing command.**
`0x7F` means "any module of this type", which is exactly today's behaviour; `0`–`16`
means "only the module whose receive channel is this". `SET_MIDI_CHANNEL`
therefore carries `[newCh, curCh]` — the module it is aimed at, and what to
become.

Backward compatibility falls out of how the existing parser is written, which is
worth checking rather than assuming:

- `midiCore_handleSysEx()` reads `arg0 = body[4]` and never looks at `body[5]`, so
  an old module ignores a qualifier appended to a preset command and behaves as it
  does now.
- `APPLY_PATCH` walks pairs under `i + 1 < bodyLen`, so a lone trailing byte on an
  odd-length payload is dropped — again, today's behaviour.
- `REQUEST_DUMP` ignores its payload entirely, so the optional channel filter
  degrades to "everyone answers", which CC 110 then sorts out on arrival. The
  filter is politeness — two full patches per probe instead of one — not
  correctness.

⚠️ **Graceful degradation is not the same as safety here.** An old module silently
obeying a command aimed at its neighbour is precisely the bug being fixed, so the
controller must be able to tell. Add a **protocol-version pseudo-CC to the dump**,
the same mechanism CC 110 already uses; its absence marks a module that predates
qualified commands, and the plugin then refuses to share a port between two
modules of that type and says why.

Decide the pseudo-CC number and write it into the
[MIDI reference](../reference/midi.md) as part of this, not after.

## Framework choice — settled: JUCE 8

|                                                                                                       | Implementation cost | Licence                   | Notes                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------- | ------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **JUCE 8**                                                                                            | **lowest**          | ⚠️ AGPLv3, or paid tier   | `WebBrowserComponent` with `WebSliderRelay`/`WebSliderParameterAttachment` is built for exactly this; ships a `WebViewPluginDemo`. VST3 + AU + standalone from one target. `MidiOutput` included.                |
| **VST3 SDK + [choc](https://github.com/Tracktion/choc) + [RtMidi](https://github.com/thestk/rtmidi)** | high                | GPLv3 / ISC / MIT — clean | No framework, but the VST3 COM-style boilerplate and the JS↔C++ bridge are hand-written.                                                                                                                         |
| **CLAP + [clap-wrapper](https://github.com/free-audio/clap-wrapper) + choc + RtMidi**                 | medium              | MIT / ISC — clean         | CLAP's API is far less boilerplate than VST3's; the wrapper emits VST3, AU and standalone. Also the only format with working `CLAP_EVENT_MIDI_SYSEX` in _and_ out, if host-routed MIDI ever becomes interesting. |

**Recommendation: JUCE 8**, on implementation cost — the WebView parameter-relay
machinery is the single largest piece of this project and JUCE has it written,
documented and demoed. Take CLAP + clap-wrapper instead if the licence below is
judged unacceptable.

⚠️ **JUCE 8's open-source option is AGPLv3, not GPLv3.** Combining with our
GPL-3.0-or-later tree is permitted (GPLv3 §13), but the distributed plugin then
carries AGPL obligations. For a desktop plugin with no network interaction those
obligations are practically inert — but it is a licence change on one build target
and it must be recorded in [LICENSING.md](../../LICENSING.md) if we go that way.
JUCE Personal (free, revenue-capped) sidesteps AGPL entirely; the CLAP route
avoids the question.

The VST3 SDK itself is dual GPLv3/proprietary and its GPLv3 side fits us either way.

Both rows are now recorded in [LICENSING.md](../../LICENSING.md); the AGPLv3 vs
JUCE Personal choice is still open and must be closed before the first release.

⚠️ **JUCE is fetched by CMake, not vendored.** It is ~100 MB against daisysp's
few hundred kilobytes, and unlike daisysp it carries no local patches — there is
nothing to record and nothing to re-apply, so a pinned tag is the whole story.
The version is pinned deliberately: the `WebBrowserComponent` relay API is new
enough that a floating tag would move under us.

### ⚠️ Windows means MSVC — measured, not assumed

The msys2 toolchain the Rack plugin uses **cannot build this target**, and the
failure is not the WebView2 one anticipated below. A MinGW build was attempted
and JUCE 8 fails to compile its own `juce_gui_basics`:

```text
juce_RelativeCoordinatePositioner.cpp:73:37: error: cast from 'void*' to
    'juce::pointer_sized_int' {aka 'int'} loses precision
```

— i.e. it breaks while building `juceaide`, long before WebView2's MSVC-oriented
COM/WRL headers come into it. Since this Makefile puts msys2 on `PATH` for every
recipe, CMake would find mingw-w64 first and configure that broken build by
default, so `make vst` requires MSVC explicitly and names the generator. The two
toolchains coexist; they build different targets and never meet.

### WebView notes

- Windows uses WebView2 (present on all Windows 11, most Windows 10 since 2022) —
  ⚠️ plugin builds **must** set a non-default user-data folder (e.g. the temp
  directory) or WebView2 misbehaves on being denied its default location.
- Windows also needs the **WebView2 SDK**, which JUCE neither ships nor fetches —
  its `FindWebView2.cmake` expects a NuGet package in the developer's profile.
  `vst-plugin/CMakeLists.txt` fetches it instead and points
  `JUCE_WEBVIEW2_PACKAGE_LOCATION` at it, so the build depends on nothing
  machine-local. Pair `NEEDS_WEBVIEW2 TRUE` with
  `JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1` — setting the derived
  `JUCE_USE_WIN_WEBVIEW2` alone compiles the code path without linking the
  library.
- macOS uses WKWebView, no runtime dependency.
- Linux falls back to WebKitGTK and is the flakiest of the three. Rack already
  serves Linux users; a Linux plugin build is best-effort.

⚠️ **The page's origin inside the WebView is `juce.backend`, and it cannot be
renamed.** The string is hardcoded in `juce_WebBrowserComponent_windows.cpp`,
the Android backend, `getResourceProviderRoot()` and JUCE's injected JavaScript;
no `Options` setter exposes it, and `withResourceProvider`'s `allowedOrigin`
parameter is for admitting an _external_ dev-server origin, not for renaming our
own.

This surfaces to users as a permission prompt reading **"juce.backend wants to
control and reprogram your MIDI devices"**, which looks like something else's
software asking. Do not patch JUCE for it — the tree is pinned and deliberately
unpatched, and the prompt is a symptom rather than the problem: it appears only
because the skeleton still runs the **Web MIDI** transport inside the WebView.
Once the `"host"` transport lands, the page never calls `requestMIDIAccess()`,
the native side owns the port, and the prompt has nothing to ask about. It
disappears with the bridge, so it is one more reason to build that next.

---

## Build integration

| Target     | Command            | Notes                                                                                                                        |
| ---------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Plugin     | `make vst`         | ⚠️ requires `make web` to have run — embeds `web-configurator/dist/`, never rebuilds it, and errors clearly if it is missing |
|            | `make vst-install` | into the system VST3 folder                                                                                                  |
|            | `make vst-dist`    | packaged, signed/notarised — **not implemented**                                                                             |
|            | `make vst-clean`   | remove the CMake build tree                                                                                                  |
| Everything | `make everything`  | ⚠️ **does not** include `vst` — see below                                                                                    |

Standalone falls out of the same build, which is what closes the "Desktop Alloy
Controller (Electron)" line in [desktop.md](./desktop.md) — one
binary, no second stack.

### Why `everything` does not build the plugin

This reverses the original intent, and the reason is the toolchain. `make
everything` is the gate run before committing a shared change, and the other
four targets need only PlatformIO, msys2 and Node. The plugin needs CMake and —
on Windows — MSVC, which nothing else does. Folding it in would turn that gate
into a failure for a contributor whose toolchain is otherwise complete.

**CI builds the plugin instead**, for Windows, macOS and Linux — on every `v*`
tag as part of the release, or by hand from the Actions tab. That is also what makes a local C++ toolchain
optional for GUI work: the panel is the web build, and the native shell changes
rarely. Fold `vst` into `everything` once the toolchain is a stated requirement
rather than an optional extra.

Requirements and installation for all of it are in
[DEVELOPING.md](../../DEVELOPING.md).

---

## Effort, honestly

The instinct that this is not a big implementation is right about the interesting
part and wrong about the tail.

| Piece                                                                                                           | Estimate                              |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Plugin skeleton + `dist/` embedding + WebView bring-up                                                          | 2–3 days                              |
| `"host"` transport branch + capability gating for serial / PWA / wake lock                                      | 1 day                                 |
| The WebView bridge itself                                                                                       | 3–4 days                              |
| Native MIDI backend: port registry, enumeration, hot-plug, exclusivity, host-MIDI forwarding                    | 5–7 days                              |
| `gen_params.py` parameter emitter + automation bridge + thinning + gestures + echo suppression                  | 4–6 days                              |
| Channel-aware inbound: filtering, `(channel, cc)` echo key, per-instance identity                               | 1–2 days                              |
| Protocol: channel qualifier on the five state-changing commands + version pseudo-CC, both firmwares + reference | 2–3 days                              |
| Per-instance port picker over the shared registry                                                               | 1–2 days                              |
| Session state, presets, `.syx` parity                                                                           | 1–2 days                              |
| ⚠️ Cross-platform packaging, WebView2 redistributable, code signing and notarisation                            | **the long tail — budget generously** |

There is no transport-extraction row: M78c and M80 already paid for it.

Nothing above is research. The only unknown is the last row, and it is unknown in
the same way it is unknown for everyone shipping a plugin.

---

## Open questions

1. **Framework** — JUCE 8 and the AGPL question, or CLAP and the extra work. Decide before anything else; it is the only choice here that is expensive to reverse.
   A: We can go with JUCE as it's a no-brainer
2. **Both modules, one plugin?** The web app already switches on the answering module via [`activeModule.ts`](../../web-configurator/src/lib/activeModule.ts) and the SysEx signature. One plugin that follows the port, as Rack ships one binary with every module in it, is the consistent answer — confirm it.
   A: Yes, one plugin for both modules is the preferred approach, following the model of Rack and leveraging the existing web app's module switching logic.
3. **Automation write behaviour** — does turning a knob on the hardware write automation when the track is armed, or only when the user touches the plugin's own GUI? Cheapest correct answer is the latter.
   A: Only when the user interacts with the plugin's own GUI.
4. **Port sharing on legacy Windows** — is "the plugin owns the port, the web controller must be closed" an acceptable stated limitation, or do we need a detection-and-message path? It is worth one clear error string either way.
   A: Yes, the plugin will display a clear error message if the web controller is open while it owns the port.
5. **MIDI channel** — the plugin has both the module's configured receive channel (`SET_MIDI_CHANNEL`) and the host's track channel to reconcile. Follow the module, ignore the host's.
   A: Yes, follow the module's configured receive channel and ignore the host's track channel.
   ⚠️ **With multiple instances** the channel is more than a setting: it is how an
   instance is _bound_ to a module — so it is per-instance, part of the session
   state, and it filters inbound as well as stamping outbound. "Follow the module"
   holds; with two modules the user says which instance follows which, and
   `SET_MIDI_CHANNEL` sent from an instance must not reach the other module on the
   same port.

6. **Same-type modules on one port** — take the stated restriction, or put the channel in `PATCH_DUMP` / `REQUEST_DUMP`? See [the addressing gap](#the-addressing-gap--inbound-is-solved-outbound-is-not). Decide before the discovery path is written.
   A: Ah, if the user has two instances of the plugin on the same port, each instance must have its own channel to avoid conflicts. The channel information should be included in `PATCH_DUMP` and `REQUEST_DUMP` to ensure proper routing and instance identification.
   ✅ **Settled — extend the protocol, and the question was posed wrongly.**
   `PATCH_DUMP` already carries the channel as CC 110, so the half this question
   asked about costs nothing. The work is the half it missed: a channel qualifier
   on the five _state-changing_ commands, plus a protocol-version pseudo-CC so the
   plugin can detect firmware that predates them. Same decision, different
   implementation.

7. **Does an instance own a port or subscribe to one?** The registry makes subscription possible, so the port picker could either be per-instance (two instances, two pickers, possibly the same port) or global. Per-instance is more code and the only one that expresses "this instance is that module".
   A: Each instance owns its port. The port picker is per-instance, allowing two instances to select the same or different ports. This approach clearly expresses the relationship between an instance and its module, even though it requires more code to manage multiple pickers and potential port conflicts.
