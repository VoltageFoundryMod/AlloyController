<script lang="ts">
  import {
    params,
    paramsFor,
    ccToFloat,
    floatToCC,
    type CCParam,
  } from "./lib/paramMap";
  import {
    activeModule,
    setActiveModule,
    type ModuleInfo,
  } from "./lib/activeModule";
  import { midi } from "./lib/midi";
  import { serial } from "./lib/serial";
  import {
    SysexCmd,
    parseSysExBody,
    parseIdentityReply,
    parseSerialDump,
    buildSyxBlob,
    downloadFile,
    SYSEX_DEV_BROADCAST,
    type CCPair,
  } from "./lib/patchSync";
  import ConnectionBar from "./components/ConnectionBar.svelte";
  import MidiKeyboard from "./components/MidiKeyboard.svelte";
  import DrumPads from "./components/DrumPads.svelte";
  import PresetManager from "./components/PresetManager.svelte";
  import StatusPanel from "./components/StatusPanel.svelte";
  import { telemetry } from "./lib/telemetry";
  import StrikeTriggers from "./components/StrikeTriggers.svelte";
  import { strikeSettings } from "./lib/strikeSettings";
  import EngineCatalog from "./components/EngineCatalog.svelte";
  import { engineCatalogPart, closeEngineCatalog } from "./lib/engineCatalog";
  import { paramId } from "./lib/activeModule";
  // Recording runs whenever a module is connected, with the Status panel open
  // or not: the history is for the dropout someone noticed ten minutes ago.
  telemetry.start();
  // Alloy Strike's note map and trigger settings: asks the module for them
  // when one connects, and follows every change and preset recall.
  strikeSettings.start();
  import FirmwareUpdater from "./components/FirmwareUpdater.svelte";
  import ManualOverlay from "./components/ManualOverlay.svelte";
  import MidiMonitor from "./components/MidiMonitor.svelte";
  import PanelView, { shouldStack } from "./components/PanelView.svelte";
  import { stageWidthFor } from "./lib/panelLayout";
  import DockPanel from "./components/panel/DockPanel.svelte";
  import ModMatrixOverlay from "./components/ModMatrixOverlay.svelte";
  import PwaStatus from "./components/PwaStatus.svelte";
  import { setWakeLock, wakeLockSupported } from "./lib/wakeLock";
  import { hostShell } from "./lib/hostShell";
  import { hasBrowserTransports } from "./lib/platform";
  import { STRIKE_MACROS, STRIKE_MACRO_LABELS } from "../modules/alloystrike/engines";

  // Whether the browser's own transports are part of this shell's story. False
  // in the plugin, where the serial console below is tooling for an API the
  // WebView does not have.
  const browserTransports = hasBrowserTransports();

  // The parameter table of whichever module is on the port, following it as
  // the discovery probe identifies one. Everything below reads this rather
  // than a build-time import.
  const PARAM_MAP = $derived($params.PARAM_MAP);

  function seedSliders(map: CCParam[]): Record<number, number> {
    return Object.fromEntries(
      map
        .filter((p) => !p.type || p.type === "slider")
        .map((p) => [p.cc, p.default]),
    );
  }

  function seedSelects(map: CCParam[]): Record<number, number> {
    return Object.fromEntries(
      map.filter((p) => p.type === "select").map((p) => [p.cc, p.default ?? 0]),
    );
  }

  // Float values, keyed by CC — only meaningful for slider-type params
  let paramValues = $state(seedSliders($params.PARAM_MAP));

  // Raw CC values for select params (needed for derived computations like chord name)
  let selectValues = $state(seedSelects($params.PARAM_MAP));

  // Signature of a module this build has no map for — see the SysEx handler.
  let unknownDev = $state<string | null>(null);

  // Utility panels in the right-hand rail. Any number can be open at once —
  // so this is a flag each rather than a single selection. The rail covers a
  // strip of the panel rather than taking width out of it, so opening one
  // costs the control surface no room and nothing re-zooms.
  //
  // `matrix` is in this record for the toolbar's sake — one row of buttons,
  // one flag each — but it is not a rail panel: it has its own full overlay.
  // See ModMatrixOverlay.svelte, and `railOpen` below, which deliberately
  // does not count it.
  let utility = $state({
    presets: false,
    keyboard: false,
    settings: false,
    status: false,
    triggers: false,
    matrix: false,
  });

  type Utility = keyof typeof utility;

  /**
   * The utilities that share the rail, and therefore share one strip of screen.
   *
   * While the rail took its width out of the panel these could stack: two
   * panels in a column simply made the column taller, and the panel re-zoomed
   * around both. Covering the panel removes that — a second panel would either
   * halve the first or push it off the bottom of the rail, and neither is
   * something anyone asked for by pressing Settings.
   */
  const RAIL_PANELS = [
    "presets",
    "settings",
    "status",
    "triggers",
  ] as const satisfies readonly Utility[];

  const isRailPanel = (u: Utility): u is (typeof RAIL_PANELS)[number] =>
    (RAIL_PANELS as readonly Utility[]).includes(u);

  const toggleUtility = (u: Utility) => {
    // One selection, not a set of flags: opening one rail panel closes the
    // other, and pressing the open one closes it. The keyboard and the matrix
    // have their own surfaces and are untouched by this.
    if (isRailPanel(u)) {
      const wasOpen = utility[u];
      for (const p of RAIL_PANELS) utility[p] = false;
      utility[u] = !wasOpen;
      return;
    }
    utility[u] = !utility[u];
  };

  // Whether this module has a matrix at all. Both do today; reading the map
  // rather than assuming means a module without one simply has no button,
  // instead of a button that opens an empty card.
  //
  // `modsrc1` is the first row's source — the same name ModMatrixOverlay looks
  // up, so the button and the grid cannot disagree about whether one exists.
  const hasMatrix = $derived(PARAM_MAP.some((p) => p.name === "modsrc1"));

  // The keyboard is deliberately not in this list. It is the one utility whose
  // natural shape is landscape — fourteen white keys and a toolbar — and in a
  // 400px rail it got 26px keys and a toolbar three rows deep. It lives in the
  // bottom dock instead, where it has the width it wants; `utility.keyboard`
  // still toggles it, so the toolbar button works either way.
  const railOpen = $derived(
    utility.presets || utility.settings || utility.status || utility.triggers,
  );

  // ── Keep screen awake (M80) ────────────────────────────────────────────────
  // Defaults ON, because the case for it is the case for the app: a Controller
  // on a stand is looked at far more than it is touched, and every gap between
  // knob moves is long enough for a phone to dim, lock, and drop the BLE link.
  // It is a preference rather than a fixed behaviour only because holding
  // someone's screen on is the kind of thing they are entitled to refuse.
  //
  // The lock itself is scoped twice over — see lib/wakeLock.ts: it is taken
  // only while a module is connected, and the browser drops it whenever the
  // page is hidden. So it can never hold a screen on in the background.
  const KEEP_AWAKE_KEY = "keep-screen-awake";
  let keepAwake = $state(
    (() => {
      try {
        return localStorage.getItem(KEEP_AWAKE_KEY) !== "0";
      } catch {
        return true; // storage blocked; the default is still the useful one
      }
    })(),
  );

  $effect(() => {
    try {
      localStorage.setItem(KEEP_AWAKE_KEY, keepAwake ? "1" : "0");
    } catch {
      // Not worth reporting — the toggle still works for this session.
    }
    setWakeLock(keepAwake && $midi.deviceConnected);
  });

  // MIDI receive channel (0=omni, 1-16). Set by CC 110 in patch dump; sent via SysEx 0x07.
  let midiChannel = $state(0);

  function sendMidiChannel(ch: number) {
    midiChannel = ch;
    if ($midi.deviceConnected)
      midi.sendSysEx(SysexCmd.SET_MIDI_CHANNEL, [ch & 0x7f]);
  }

  // Knob takeover (M62): 0 jump, 1 pickup, 2 scale. The board's setting, not
  // the patch's — reported as CC 111 in every patch dump, set by SysEx 0x09,
  // and never part of a preset or a .syx file. null = the last dump did not
  // carry it (VCV Rack, whose knobs are virtual, or older firmware), and the
  // row is hidden rather than showing a value nobody reported.
  let potTakeover = $state<number | null>(null);

  function sendPotTakeover(mode: number) {
    potTakeover = mode;
    if ($midi.deviceConnected)
      midi.sendSysEx(SysexCmd.SET_POT_TAKEOVER, [mode & 0x7f]);
  }

  // The expander's clock jacks (M96) — board settings like knob takeover:
  // reported as CC 106 (CLOCK IN pulses per quarter note) and CC 107 (CLOCK OUT
  // division, a ClockDiv index from platform/include/io/MidiClock.h) in every
  // dump, set together by SysEx 0x0A. null = the dump did not carry them
  // (VCV Rack keeps them on the expander's context menu, or older firmware).
  const CLOCK_PPQN = [1, 2, 4, 24] as const;
  // Mirrors ClockDiv::kBeats' order — index 0 is "off".
  const CLOCK_DIVISIONS = [
    "Off",
    "4 bars",
    "2 bars",
    "1 bar",
    "1/2",
    "1/4",
    "1/8",
    "1/16",
    "1/32",
    "1/4 triplet",
    "1/8 triplet",
    "1/16 triplet",
    "1/4 dotted",
    "1/8 dotted",
    "1/16 dotted",
  ] as const;
  let clockInPpqn = $state<number | null>(null);
  let clockOutDiv = $state<number | null>(null);

  // The tempo the module is actually following (M96), CC 108/109 — see
  // ClockJacks::tempoReport() in platform/include/io/ClockJacks.h. 0 means
  // TEMPO is in force and the dial is already right; otherwise BPM × 10, with
  // flags for "from CLOCK IN" and "held after the clock stopped". The two
  // halves arrive as separate CCs, so the last of each is kept here.
  let tempoMsb = 0;
  let tempoLsb = 0;
  let externalTempo = $state<{
    bpm: number;
    jack: boolean;
    held: boolean;
  } | null>(null);

  function decodeTempo() {
    const v = ((tempoMsb & 0x1f) << 7) | (tempoLsb & 0x7f);
    externalTempo =
      v === 0
        ? null
        : {
            bpm: v / 10,
            jack: (tempoMsb & 0x40) !== 0,
            held: (tempoMsb & 0x20) !== 0,
          };
  }

  function sendClockJacks(ppqn: number, div: number) {
    clockInPpqn = ppqn;
    clockOutDiv = div;
    if ($midi.deviceConnected)
      midi.sendSysEx(SysexCmd.SET_CLOCK_JACKS, [ppqn & 0x7f, div & 0x7f]);
  }

  // Refs for pushing incoming MIDI-in to the right component. Deliberately not
  // $state: nothing renders from them, they are only called imperatively, and
  // the reassignment on a module switch is a cleanup rather than an update
  // anything needs to react to.
  // svelte-ignore non_reactive_update
  let sliderRefs: Record<number, { applyCC: (v: number) => void }> = {};
  // svelte-ignore non_reactive_update
  let selectRefs: Record<number, { applyCC: (v: number) => void }> = {};

  // ---------------------------------------------------------------------------
  // Narrow reactive keys for the MIDI effects below.
  //
  // The traffic counters (txBytes / rxBytes) live in the same store as the
  // connection state, and reading *any* field of a Svelte store subscribes to
  // the whole thing. An effect that both reads $midi and sends MIDI therefore
  // retriggers itself on its own traffic — which turned the one-shot dump
  // request into a ~345 ms poll loop, re-requesting forever. Depending on a
  // derived value instead means these only re-run when the value they actually
  // care about changes.
  // ---------------------------------------------------------------------------
  // ⚠️ Or running in the plugin, whether or not a module answered. Inbound CC
  // there carries two things, and only one of them comes off a wire: the
  // native side synthesises a CC for every parameter an automation lane moves,
  // so this listener is what makes the panel follow automation. Gating it on a
  // hardware connection left the panel dead to automation whenever the plugin
  // was opened away from the module — which is most of the time in a DAW.
  const ccStreamOn = $derived($midi.connected || midi.isNative());
  const syncKey = $derived($midi.deviceConnected ? $midi.syncNonce : -1);
  const serialOn = $derived($serial.connected);
  // M78c. A derived rather than a direct `$midi` read inside the effect, for
  // the reason the block above gives: this only changes when the transport
  // actually flips, and a flip is a moment the probe should restart anyway.
  const onBluetooth = $derived($midi.transport === "ble");

  // ── The plugin's binding (M48) ─────────────────────────────────────────────
  // Which module this instance drives and on which channel. The native side
  // cannot work either out for itself: the two modules reuse CC numbers, so a
  // CC is ambiguous without the module, and the channel is the page's to know.
  //
  // ⚠️ Not read from localStorage on the native side the way the browser build
  // reads it. A session with two plugin instances needs each one bound to its
  // own module, and a single shared browser key cannot express that — so the
  // page tells the plugin, and the plugin saves it with the project.
  $effect(() => {
    midi.bindModule($activeModule.paramNs, midiChannel === 0 ? 1 : midiChannel);
  });

  // ── Stacked layout (M78d) ──────────────────────────────────────────────────
  // One decision, taken here, used by the panel, the utility rail and the
  // connection bar. It has to be one: a rail still claiming a third of the
  // width while the panel below it has already stacked is worse than either
  // layout on its own.
  //
  // Viewport, not any element's width — see shouldStack() for why measuring an
  // element makes this oscillate. The threshold comes from the module's own
  // stage, so "can the panel be shown whole?" is answered per module rather
  // than by a breakpoint that has to be wrong for one of them.
  let viewportW = $state(
    typeof window === "undefined" ? 1920 : window.innerWidth,
  );
  $effect(() => {
    const onResize = () => (viewportW = window.innerWidth);
    window.addEventListener("resize", onResize);
    // Rotating a phone fires resize, but not always with the new size on the
    // first tick in every browser; orientationchange is the reliable edge.
    window.addEventListener("orientationchange", onResize);
    onResize();
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  });
  const stacked = $derived(
    shouldStack(viewportW, stageWidthFor($activeModule.id)),
  );

  // Subscribe to incoming MIDI CC messages and route to the right component.
  // This is the live feedback path: the module emits a CC whenever a parameter
  // changes on its side — a panel knob being turned, a button combo, a preset
  // recall — so the UI follows the hardware within one feedback tick (250 ms).
  $effect(() => {
    if (!ccStreamOn) return;
    const unsubscribe = midi.onCC((cc: number, value: number) => {
      // Drop our own echo, and anything arriving mid-gesture for a control the
      // user is currently working. Full syncs go through applyPatch() instead.
      if (midi.shouldIgnoreInbound(cc)) return;
      // M96 — the live tempo report, not a parameter.
      if (cc === 108 || cc === 109) {
        if (cc === 108) tempoMsb = value;
        else tempoLsb = value;
        decodeTempo();
        return;
      }
      const param = PARAM_MAP.find((p) => p.cc === cc);
      if (!param) return;
      if (param.type === "select") {
        selectValues[cc] = value;
        selectRefs[cc]?.applyCC(value);
      } else {
        paramValues[cc] = ccToFloat(param, value);
        sliderRefs[cc]?.applyCC(value);
      }
    });
    return unsubscribe;
  });

  // ---------------------------------------------------------------------------
  // Patch apply — shared by all sync sources (MIDI SysEx, serial dump, file import)
  // ---------------------------------------------------------------------------

  /**
   * Switch the UI to another module and return its tables.
   *
   * Returns even when nothing changed, so the caller can decode against the
   * tables it asked for rather than re-reading a `$derived` that has not
   * recomputed yet.
   */
  function switchModule(info: ModuleInfo) {
    const tables = paramsFor(info.id);
    if (setActiveModule(info)) {
      // Values are keyed by CC, and the same CC means something different on
      // another module — carrying them across would show one module's settings
      // under the other's labels. Refs go too: the {#key} block in the template
      // destroys every slider and select, and stale entries would otherwise be
      // written to components that no longer exist.
      paramValues = seedSliders(tables.PARAM_MAP);
      selectValues = seedSelects(tables.PARAM_MAP);
      sliderRefs = {};
      selectRefs = {};
      unknownDev = null;
    }
    return tables;
  }

  /**
   * Apply a batch of CC pairs to the UI.
   * Pass sendToDevice=true to also replay each CC to the connected MIDI output.
   * `map` defaults to the active module's, and is passed explicitly by the
   * discovery path, which decodes a dump against the map of the module that
   * just identified itself.
   */
  function applyPatch(
    pairs: CCPair[],
    sendToDevice = false,
    map: CCParam[] = PARAM_MAP,
  ) {
    for (const { cc, value } of pairs) {
      // CC 110 is the MIDI receive channel — not in PARAM_MAP, handled separately.
      if (cc === 110) {
        midiChannel = value; // 0=omni, 1-16
        continue;
      }
      // CC 111 reports knob takeover, CC 106/107 the clock jacks; the dump
      // handler reads them. Never replayed to the device — the module only
      // takes them over SysEx.
      if (cc === 111 || (cc >= 106 && cc <= 109)) continue;
      const param = map.find((p) => p.cc === cc);
      if (!param) continue;
      if (param.type === "select") {
        selectValues[cc] = value;
        selectRefs[cc]?.applyCC(value);
      } else {
        paramValues[cc] = ccToFloat(param, value);
        sliderRefs[cc]?.applyCC(value);
      }
      if (sendToDevice) midi.sendCC(cc, value);
    }
  }

  /**
   * Snapshot the current UI state as CC pairs (for file export or SysEx send).
   */
  function getPatchSnapshot(): CCPair[] {
    const pairs: CCPair[] = [];
    for (const param of PARAM_MAP) {
      if (!param.type || param.type === "slider") {
        const val = paramValues[param.cc] ?? param.default;
        pairs.push({ cc: param.cc, value: floatToCC(param, val) });
      } else if (param.type === "select") {
        pairs.push({
          cc: param.cc,
          value: selectValues[param.cc] ?? param.default ?? 0,
        });
      }
    }
    return pairs;
  }

  /**
   * Apply factory defaults to the web UI (no device send).
   * Called immediately after the web sends PRESET_RESET so the UI syncs
   * without needing a PATCH_DUMP reply from the device (which VCV may not
   * send if midiOutput isn't configured).
   * Hardware will follow up with a real PATCH_DUMP that confirms the same
   * values; it arrives later and overwrites cleanly.
   */
  function applyDefaults() {
    const defaultPairs: CCPair[] = PARAM_MAP.map((p) => ({
      cc: p.cc,
      value:
        !p.type || p.type === "slider"
          ? floatToCC(p, p.default ?? 0)
          : (p.default ?? 0),
    }));
    applyPatch(defaultPairs, false);
  }

  /**
   * Import a patch from a file: update the UI and send APPLY_PATCH to the
   * device via MIDI SysEx (if MIDI is connected).
   */
  function applyFromFile(pairs: CCPair[]) {
    applyPatch(pairs, false); // update UI
    if ($midi.deviceConnected) {
      // Send all pairs in one APPLY_PATCH SysEx message
      const payload = pairs.flatMap(({ cc, value }) => [
        cc & 0x7f,
        value & 0x7f,
      ]);
      midi.sendSysEx(SysexCmd.APPLY, payload);
    }
  }

  // ---------------------------------------------------------------------------
  // Auto-sync on MIDI connect — broadcast REQUEST_DUMP, identify the module
  // from the PATCH_DUMP that answers, then apply it.
  //
  // The probe is addressed to the wildcard signature 7F 7F, which every Alloy
  // module answers, so the page does not have to know what is on the port
  // beforehand — the reply's header says which module it is and the payload is
  // the patch. Detection and sync are the same round trip.
  // ---------------------------------------------------------------------------
  $effect(() => {
    // syncKey folds deviceConnected and syncNonce into one number: the store
    // bumps the nonce on every connection, reconnection and output-port switch,
    // so this still re-runs when the connected flag itself never observably
    // changed — but not on unrelated store traffic.
    if (syncKey < 0) return;

    // Retry until the module answers.  Its MIDI port enumerates as soon as USB
    // comes up, but the firmware does not service MIDI until setup() has
    // finished loading flash config and generating wavetables and the main loop
    // is running.  A single request fired into that window is simply dropped,
    // and nothing ever asks again — which is why a freshly flashed module
    // needed a page reload before the UI would populate.
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    let done = false;
    // The module that answered the probe. A broadcast reaches everything on the
    // port, so two modules behind a merger both reply — the first to answer owns
    // the session and the other is ignored, rather than the two taking turns
    // rebuilding the page. Its own later dumps (a preset load) still apply.
    let ownerId: string | null = null;

    const FAST_ATTEMPTS = 8;
    const FAST_INTERVAL_MS = 800;
    const SLOW_INTERVAL_MS = 5000;

    midi.probeStarted();

    const request = () => {
      if (done) return;
      // The fast phase asks the selected port and nothing else.  Widening the
      // search is for when that port turns out to be the wrong guess, and it
      // must not happen before then: only the first answer owns the session, so
      // asking two ports at once hands the page to whichever is quicker rather
      // than to the one it is aimed at.  See broadcastSysExWide().
      if (attempts < FAST_ATTEMPTS)
        midi.sendSysEx(SysexCmd.REQUEST, [], SYSEX_DEV_BROADCAST);
      else midi.broadcastSysExWide(SysexCmd.REQUEST, [], SYSEX_DEV_BROADCAST);

      if (++attempts <= FAST_ATTEMPTS) {
        timer = setTimeout(request, FAST_INTERVAL_MS);
        return;
      }

      // Past the fast phase nothing has answered, and the UI says so out loud
      // — a "Connected" badge would only mean "a port exists".
      midi.probeUnanswered();

      // Nothing has answered, and there are two different reasons that
      // happens — the port is wrong, or the module is not listening yet. Both
      // need asking again, so from here every slow cycle does both.

      // Re-enumerate. No answer usually means a stale port Chrome kept after a
      // re-flash, which still reports as connected — so the store's auto-rescan
      // never fires, because that only runs when no port is present at all, and
      // nothing else here would ever go looking for the returning port.
      //
      // Every slow cycle, not once: the module re-enumerates a few seconds
      // after a flash, and a single look routinely misses that window, leaving
      // the page sending into a dead port. It only runs while nothing is
      // answering, and if it turns up a different port the store bumps
      // syncNonce and this effect restarts.
      //
      // The permission is already granted so nothing is prompted, but this is
      // not free: most calls re-enumerate the access the store already holds,
      // and only occasionally does one ask the browser for a fresh MIDIAccess.
      // midi.ts owns that rate limit — see the note on kFreshAccessMinMs for
      // what asking too often does to the link.
      //
      // Not over Bluetooth: there is one peer, chosen by hand in the browser's
      // own chooser, and no port to go stale or come back under a new name. A
      // rescan there would only churn the Web MIDI selection — and bumping
      // syncNonce off the back of it would restart this very loop.
      // Nor in the plugin: there is no Web MIDI access to refresh there, and
      // the native side enumerates on demand when the picker asks.
      if (!onBluetooth && !midi.isNative()) void midi.scan();

      // Keep asking, slowly, for as long as the port is there. This is what
      // makes starting Rack, or flashing the module, recover on its own
      // without a page reload.
      timer = setTimeout(request, SLOW_INTERVAL_MS);
    };
    timer = setTimeout(request, 300);

    const unsubSysEx = midi.onSysEx((body: Uint8Array, portName: string) => {
      // The Identity Reply to the request sent below, once the probe has an
      // owner. Only the owner's counts: a second module behind a merger hears
      // the request too, and its version is not the one on screen.
      const fw = parseIdentityReply(body);
      if (fw) {
        if (fw.module && fw.module.id === ownerId) midi.firmwareIdentified(fw);
        return;
      }

      const patch = parseSysExBody(body);
      if (!patch || patch.pairs.length === 0) return;
      // Only a PATCH_DUMP is evidence of a device. On a loopback port every
      // APPLY_PATCH this page sends arrives back as input, and treating that as
      // a reply would have the page confirming a module that is not there.
      if (patch.cmd !== SysexCmd.DUMP) return;
      if (!patch.module) {
        // An Alloy patch dump from something this build has no map for. Keep
        // probing — a second module on the same port may still answer — but
        // say so, because the alternative is a page that silently shows the
        // wrong module's controls.
        unknownDev = patch.dev
          .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
          .join(" ");
        return;
      }
      // While the probe is running, the first answer owns the session: a
      // broadcast reaches every module on the port, so two behind a merger both
      // reply and would otherwise take turns rebuilding the page.
      //
      // Once it has settled that rule has to lift, because nothing is asking
      // any more — a dump arriving now is unsolicited, which makes it a
      // deliberate act: "Sync to web" from a module's context menu, or a preset
      // recall on the module itself. Refusing it would marry the page to
      // whichever module happened to answer first — with a rack holding both an
      // Alloy Flux and an Alloy Coil, a coin toss the user could not overrule,
      // and the other module's CC feedback decoded against the wrong map.
      if (!done && ownerId && patch.module.id !== ownerId) return;
      ownerId = patch.module.id;
      done = true;
      clearTimeout(timer);
      // The reply names the cable the module is on, which beats any guess made
      // from port names — everything the page sends from here goes back the way
      // the answer came.
      midi.adoptAnsweringPort(portName);
      midi.probeAnswered(patch.module.name);
      // Which firmware, for the header. Only while unknown for this module —
      // later dumps (a preset recall) pass through here too and need not ask
      // again. Firmware that predates the reply never answers, and the header
      // then shows nothing rather than a guess.
      if ($midi.firmware?.module?.id !== patch.module.id)
        midi.requestIdentity();
      // Switch first, then decode against the map we just switched to: the
      // `$derived` tables have not recomputed at this point in the tick.
      const tables = switchModule(patch.module);
      // A dump is the whole state, so a missing CC 111 means this module does
      // not have the setting, not that it is unchanged.
      potTakeover = patch.pairs.find((p) => p.cc === 111)?.value ?? null;
      clockInPpqn = patch.pairs.find((p) => p.cc === 106)?.value ?? null;
      clockOutDiv = patch.pairs.find((p) => p.cc === 107)?.value ?? null;
      tempoMsb = patch.pairs.find((p) => p.cc === 108)?.value ?? 0;
      tempoLsb = patch.pairs.find((p) => p.cc === 109)?.value ?? 0;
      decodeTempo();
      applyPatch(patch.pairs, false, tables.PARAM_MAP);
    });
    return () => {
      done = true;
      clearTimeout(timer);
      unsubSysEx();
    };
  });

  // ---------------------------------------------------------------------------
  // Auto-sync on serial connect — send "dump", parse cc:N=V lines
  // ---------------------------------------------------------------------------
  $effect(() => {
    if (!serialOn) return;
    let dumpLines: string[] = [];
    let inDump = false;
    // Small delay mirrors the MIDI path (300 ms): hardware USB CDC needs a
    // moment after port.open() before it reliably receives commands.
    const dumpTimer = setTimeout(() => serial.send("dump"), 400);
    const unsubLine = serial.onLine((line: string) => {
      if (line === "dump_begin") {
        inDump = true;
        dumpLines = [];
        return;
      }
      if (line === "dump_end" && inDump) {
        inDump = false;
        const pairs = parseSerialDump(dumpLines);
        if (pairs.length > 0) applyPatch(pairs, false);
        dumpLines = [];
        return;
      }
      if (inDump) dumpLines.push(line);
    });
    return () => {
      clearTimeout(dumpTimer);
      unsubLine();
    };
  });

  // ── Relation slider — mode-contextual display ──────────────────────────────
  // CC 115 bands, seven modes ~18 wide — track params.json's `mode` options:
  // 0-17 PAIR · 18-35 CLOUD · 36-53 CHORD · 54-71 CASCADE · 72-89 STRING ·
  // 90-107 PLASMA · 108-127 POLY
  const CHORD_NAMES = [
    "Unison",
    "Power",
    "Minor",
    "Major",
    "Sus2",
    "Sus4",
    "Maj 7",
    "Min 7",
    "Dom 7",
    "Dim",
    "Octaves",
  ];
  // PAIR / POLY mode: integer-semitone interval names, 0–24 st.
  const INTERVAL_NAMES = [
    "Unison",
    "Min 2nd",
    "Maj 2nd",
    "Min 3rd",
    "Maj 3rd",
    "P 4th",
    "Tritone",
    "P 5th",
    "Min 6th",
    "Maj 6th",
    "Min 7th",
    "Maj 7th",
    "Octave",
    "m9",
    "M9",
    "m10",
    "M10",
    "P11",
    "#11",
    "P12",
    "m13",
    "M13",
    "m14",
    "M14",
    "+Oct",
  ];

  type RelMode =
    | "pair"
    | "cloud"
    | "chord"
    | "cascade"
    | "string"
    | "plasma"
    | "poly";
  let relMode = $derived.by((): RelMode => {
    const m = selectValues[115] ?? 0;
    if (m < 18) return "pair";
    if (m < 36) return "cloud";
    if (m < 54) return "chord";
    if (m < 72) return "cascade";
    if (m < 90) return "string";
    if (m < 108) return "plasma";
    return "poly";
  });

  // PLASMA's C:M ratio law, mirrored from SynthEngine::control().
  const plasmaRatio = (rel: number) => 0.5 * Math.pow(2, (rel / 24) * 4);

  let relHint = $derived(
    (() => {
      const rel = paramValues[94] ?? 0;
      if (relMode === "chord") {
        const idx = Math.min(10, Math.round((rel / 24) * 10));
        return CHORD_NAMES[idx];
      }
      if (relMode === "cloud") {
        const cents = Math.round((rel / 24) * 50);
        return `±${(cents / 2).toFixed(0)} ¢ / voice`;
      }
      if (relMode === "cascade") {
        const zones = ["1:1", "4:3", "3:2", "2:1", "5:2", "3:1"];
        const zoneIdx = Math.min(5, Math.floor((rel / 24) * 6));
        return `ratio ${zones[zoneIdx]}`;
      }
      if (relMode === "string") {
        const cents = Math.round((rel / 24) * 30);
        return `±${(cents / 2).toFixed(0)} ¢ / voice`;
      }
      if (relMode === "plasma") {
        // C:M, continuous ÷2 … ×8 — matches SynthEngine's PLASMA branch.
        return `C:M ×${plasmaRatio(rel).toFixed(2)}`;
      }
      if (relMode === "poly") return "sub oct";
      // PAIR — show interval name
      const st = Math.min(24, Math.max(0, Math.round(rel)));
      return INTERVAL_NAMES[st];
    })(),
  );

  let relDisplayOverride = $derived(
    (() => {
      const rel = paramValues[94] ?? 0;
      if (relMode === "chord") {
        // Show the chord-table index as "shape X / 11"
        const idx = Math.min(10, Math.round((rel / 24) * 10));
        return `${idx} / 10`;
      }
      if (relMode === "cloud") {
        // Total spread in cents: rel/24 * 50
        const cents = Math.round((rel / 24) * 50);
        return `${cents} ¢`;
      }
      if (relMode === "cascade") {
        // Show FM ratio zone
        const zones = ["1:1", "4:3", "3:2", "2:1", "5:2", "3:1"];
        const zoneIdx = Math.min(5, Math.floor((rel / 24) * 6));
        return zones[zoneIdx];
      }
      if (relMode === "string") {
        // Total spread in cents: rel/24 * 30
        const cents = Math.round((rel / 24) * 30);
        return `${cents} ¢`;
      }
      if (relMode === "plasma") return `×${plasmaRatio(rel).toFixed(2)}`;
      if (relMode === "poly") return undefined;
      // PAIR: semitones (integer)
      const st = Math.min(24, Math.max(0, Math.round(rel)));
      return `${st} st`;
    })(),
  );

  // COLOR (CC 92): hint and display vary by mode.
  //   PAIR/CASCADE → FM depth (0–100%)
  //   ensemble     → Hz fine spread (± up to 25 Hz outer voices)
  let colorHint = $derived(
    relMode === "pair" || relMode === "cascade" ? "FM depth" : "fine detune",
  );
  let colorDisplayOverride = $derived(
    (() => {
      const v = paramValues[92] ?? 0;
      if (relMode === "pair" || relMode === "cascade") {
        return `${Math.round(v * 100)}%`;
      }
      return `±${Math.round(v * 25)} Hz`;
    })(),
  );

  // ── Per-slider overrides ─────────────────────────────────────────────────
  // Both of the above encode Alloy Flux's voice-mode semantics, which mean
  // nothing on another module. Keyed by param *name*, which params.json calls
  // out as the stable API, and gated on the module too: keyed by CC number,
  // Alloy Coil's revdecay (also CC 92) would show COLOR's "FM depth" hint.
  const isAlloyFlux = $derived($activeModule.id === "alloyflux");
  // Alloy Strike's bottom drawer holds drum pads instead of the keyboard.
  const isDrumModule = $derived($activeModule.id === "alloystrike");

  let sliderHints = $derived<Record<string, string | undefined>>(
    isAlloyFlux ? { rel: relHint, color: colorHint } : {},
  );
  let sliderDisplays = $derived<Record<string, string | undefined>>(
    isAlloyFlux ? { rel: relDisplayOverride, color: colorDisplayOverride } : {},
  );

  // Alloy Strike: each part's five macro knobs, named by the engine the part
  // runs (a hat's SNAP is its noise blend). The engine is read from the
  // part's own select, so the legends follow a patch load or a CC too.
  let sliderLabels = $derived.by<Record<string, string | undefined>>(() => {
    if (!isDrumModule) return {};
    const out: Record<string, string | undefined> = {};
    for (let n = 1; n <= 6; n++) {
      const p = PARAM_MAP.find((x) => x.name === `engine${n}`);
      if (!p?.options) continue;
      const v = selectValues[p.cc] ?? p.default;
      const labels = STRIKE_MACRO_LABELS[p.options.findIndex((o) => v >= o.ccMin && v <= o.ccMax)];
      if (!labels) continue;
      STRIKE_MACROS.forEach((m, k) => (out[`${m}${n}`] = labels[k]));
    }
    return out;
  });

  // Alloy Strike: the sound each part runs, as the sublabel under its number on
  // the mixer, so nobody has to remember which part is the snare.
  let sliderSubs = $derived.by<Record<string, string | undefined>>(() => {
    if (!isDrumModule) return {};
    const out: Record<string, string | undefined> = {};
    for (let n = 1; n <= 6; n++) {
      const p = PARAM_MAP.find((x) => x.name === `engine${n}`);
      if (!p?.options) continue;
      const v = selectValues[p.cc] ?? p.default ?? 0;
      out[`level${n}`] = p.options.find((o) => v >= o.ccMin && v <= o.ccMax)?.label;
    }
    return out;
  });

  // The engine catalogue picked a sound: send it like the select would have,
  // and move the select on screen without it sending a second time.
  function pickEngine(part: number, index: number) {
    const p = PARAM_MAP.find((x) => x.name === `engine${part}`);
    const opt = p?.options?.[index];
    if (!p || !opt) return;
    const id = paramId(p.name);
    midi.gesture(id, true);
    midi.sendCC(p.cc, opt.ccMin);
    midi.gesture(id, false);
    selectRefs[p.cc]?.applyCC(opt.ccMin);
  }

  // ── Controls the current mode ignores ─────────────────────────────────────
  // The envelope type picks which set of timing controls is live, and the
  // other set does nothing at all — mirrors CurveEngine.h:
  //   AR   — times come from CURVE and TIME SCALE; the four ADSR knobs are
  //          not read.
  //   ADSR — the four ADSR knobs are the times, and CURVE is reinterpreted as
  //          a multiplier over them, which leaves TIME SCALE unused.
  // Greying the inactive set is the difference between a panel that documents
  // the engine and one that just exposes every CC it has.
  const ccByName = $derived(new Map(PARAM_MAP.map((p) => [p.name, p.cc])));
  const envIsAdsr = $derived(
    (selectValues[ccByName.get("envtype") ?? -1] ?? 0) >= 64,
  );

  const ADSR_ONLY = ["adsrattack", "adsrdecay", "adsrsustain", "adsrrelease"];

  let disabledParams = $derived(
    isAlloyFlux
      ? new Set(envIsAdsr ? ["curvetime"] : ADSR_ONLY)
      : new Set<string>(),
  );
  // ── Bottom dock sizing ───────────────────────────────────────────────────
  // The drawers' current height: published to CSS as --dock-h (the stacked
  // layout's bottom sheet sits above it) and used for the growth below.
  let dockEl = $state<HTMLElement | null>(null);
  let dockHeight = $state(0);

  $effect(() => {
    if (!dockEl) return;
    const ro = new ResizeObserver((entries) => {
      dockHeight = entries[0].contentRect.height;
    });
    ro.observe(dockEl);
    return () => ro.disconnect();
  });

  /**
   * How much taller than its collapsed self the dock currently stands.
   *
   * The bottom drawers extend the interface downward rather than taking their
   * height out of the panel's — shrinking every knob each time the keyboard
   * opens would be worse — so something else has to give, and what gives
   * depends on the shell:
   *
   *   • **Plugin / standalone** — the window grows by this much and shrinks
   *     back when the drawer closes. Nothing scales and nothing scrolls.
   *   • **Browser and the phone apps** — a page may not resize its own window,
   *     so the shell scrolls to reach the drawer instead. The panel still
   *     keeps its size, which is the half that was actually asked for.
   */
  /**
   * The dock's height with every drawer shut, learned rather than assumed.
   *
   * The smallest height it has ever been observed at, which is by definition
   * the one where nothing is open. Derived this way rather than from the
   * drawer flags because the MIDI monitor owns its own open state inside its
   * component — asking each drawer whether it is open would mean lifting that
   * state out for no other reason, and would still have to be kept in step
   * with any drawer added later. The measurement cannot fall out of step.
   */
  let collapsedDockH = $state(Number.POSITIVE_INFINITY);
  $effect(() => {
    if (dockHeight > 0 && dockHeight < collapsedDockH) {
      collapsedDockH = dockHeight;
    }
  });

  const dockOverflow = $derived(
    Number.isFinite(collapsedDockH)
      ? Math.max(0, dockHeight - collapsedDockH)
      : 0,
  );

  // Ask the native shell to grow by that much. A no-op in a browser, where
  // there is no shell to ask — see lib/hostShell.ts.
  $effect(() => {
    hostShell.requestExtraHeight(dockOverflow);
  });

  // ── Manual ───────────────────────────────────────────────────────────────
  // The module's manual, over everything (see ManualOverlay). Not one of the
  // docked utilities: it is read full-screen, and nothing else needs to be
  // visible beside it.
  let manualOpen = $state(false);

  // ── Serial console drawer ────────────────────────────────────────────────
  let serialLines = $state<string[]>([]);
  let consoleOpen = $state(false);
  let monitorOpen = $state(false);

  /**
   * The two *reading* drawers are one selection.
   *
   * Both are scrolling text panes of the same height, opened to watch
   * something rather than to play it, and stacking them costs the control
   * surface twice over while nobody reads two logs at once. The keyboard is
   * deliberately not in this group: it is played *alongside* the panel, so it
   * has every right to be open at the same time as either.
   */
  function toggleConsole() {
    const wasOpen = consoleOpen;
    monitorOpen = false;
    consoleOpen = !wasOpen;
  }

  // The other half of the same rule. The monitor's tab button lives inside
  // MidiMonitor — it has always owned its own header — so rather than route
  // that through a handler here, the exclusivity is expressed as a reaction to
  // it opening. Not a cycle: this reads `monitorOpen` and writes `consoleOpen`,
  // and nothing anywhere writes `monitorOpen` in response to `consoleOpen`.
  $effect(() => {
    if (monitorOpen) consoleOpen = false;
  });
  let consoleBodyEl = $state<HTMLElement | null>(null);
  let consoleInput = $state("");
  let cmdHistory = $state<string[]>([]);
  let historyIdx = $state(-1); // -1 = current (not browsing history)

  function handleConsoleKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      sendConsoleCommand();
      historyIdx = -1;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cmdHistory.length === 0) return;
      const next =
        historyIdx === -1 ? 0 : Math.min(historyIdx + 1, cmdHistory.length - 1);
      historyIdx = next;
      consoleInput = cmdHistory[cmdHistory.length - 1 - next];
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIdx <= 0) {
        historyIdx = -1;
        consoleInput = "";
      } else {
        historyIdx -= 1;
        consoleInput = cmdHistory[cmdHistory.length - 1 - historyIdx];
      }
    }
  }

  /* Follow new output only while the view is already parked at the bottom.
     Once the user scrolls up to read something, a `perf` report landing every
     5 s must not yank them back down. The slack absorbs fractional line
     heights and the browser's sub-pixel scroll rounding. */
  const kStickSlackPx = 24;
  function consoleAtBottom(el: HTMLElement) {
    return el.scrollHeight - el.scrollTop - el.clientHeight <= kStickSlackPx;
  }
  function scrollConsoleToBottom() {
    if (consoleBodyEl) consoleBodyEl.scrollTop = consoleBodyEl.scrollHeight;
  }

  // Opening the drawer starts pinned to the newest line.
  $effect(() => {
    if (consoleOpen && consoleBodyEl) setTimeout(scrollConsoleToBottom, 0);
  });

  $effect(() => {
    return serial.onLine((line: string) => {
      // Decide before the line lands — afterwards the grown scrollHeight makes
      // every position look scrolled up.
      const follow = !consoleBodyEl || consoleAtBottom(consoleBodyEl);
      serialLines = [...serialLines.slice(-499), line];
      if (follow) setTimeout(scrollConsoleToBottom, 0);
    });
  });

  function sendConsoleCommand() {
    const cmd = consoleInput.trim();
    if (!cmd || !$serial.connected) return;
    serial.send(cmd);
    // Push to history (dedupe consecutive identical)
    if (cmdHistory.length === 0 || cmdHistory[cmdHistory.length - 1] !== cmd) {
      cmdHistory = [...cmdHistory.slice(-99), cmd];
    }
    historyIdx = -1;
    consoleInput = "";
    // Sending is a deliberate act: re-pin so the reply is visible even if the
    // user had scrolled up to type.
    setTimeout(scrollConsoleToBottom, 0);
  }
</script>

<!-- One definition, rendered by both views: the list keeps it in the right-hand
     column, the panel opens it from the toolbar. -->
{#snippet midiChannelRow()}
  <div class="midi-channel-row">
    <label class="midi-channel-label" for="midi-channel-select"
      >Receive Channel</label
    >
    <select
      id="midi-channel-select"
      class="midi-channel-select"
      value={midiChannel}
      onchange={(e) =>
        sendMidiChannel(parseInt((e.target as HTMLSelectElement).value, 10))}
      disabled={!$midi.deviceConnected}
    >
      <option value={0}>Omni (All)</option>
      {#each Array.from({ length: 16 }, (_, i) => i + 1) as ch}
        <option value={ch}>{ch}</option>
      {/each}
    </select>
  </div>
{/snippet}

<!-- --dock-h publishes the bottom drawers' current height to CSS, so the
     phone-width rail sheet can sit above them instead of underneath. That is
     the one place it is still needed: on a phone the dock goes back to being
     pinned, and a fixed sheet has no layout relationship to it to inherit.
     Measured anyway for the window-growth request, so publishing it is free,
     and a media query cannot see a JS value. -->
<div class="app-shell" class:stacked style:--dock-h={`${dockHeight}px`}>
  <!-- Top connection bar. Its module badge is a preview switch while nothing
       has answered on the port, and switching is the same operation the
       discovery probe performs — hence the same function. -->
  <ConnectionBar onPreviewModule={switchModule} />

  {#if unknownDev}
    <div class="module-warning">
      A module answered with SysEx signature <code>{unknownDev}</code>, which
      this build has no parameter map for. Showing {$activeModule.name} controls
      — they will not match. Update the Alloy Controller.
    </div>
  {/if}

  <!-- Panel toolbar — opens the utilities, which dock to the right on demand
       rather than holding a permanent column; that is most of what buys the
       panel its single screen. -->
  <div class="panel-bar">
    <span class="bar-module">{$activeModule.name}</span>
    <span class="bar-spacer"></span>

    <div class="bar-group">
      {#if hasMatrix}
        <button
          class="bar-btn"
          class:on={utility.matrix}
          aria-pressed={utility.matrix}
          onclick={() => toggleUtility("matrix")}>Modulation</button
        >
      {/if}
      <button
        class="bar-btn"
        class:on={utility.keyboard}
        aria-pressed={utility.keyboard}
        onclick={() => toggleUtility("keyboard")}
        >{isDrumModule ? "Pads" : "Keyboard"}</button
      >
      {#if isDrumModule}
        <button
          class="bar-btn"
          class:on={utility.triggers}
          aria-pressed={utility.triggers}
          title="Each part's MIDI note, velocity and trigger source"
          onclick={() => toggleUtility("triggers")}>Triggers</button
        >
      {/if}
      <button
        class="bar-btn"
        class:on={utility.presets}
        aria-pressed={utility.presets}
        onclick={() => toggleUtility("presets")}>Presets</button
      >
      <button
        class="bar-btn"
        class:on={utility.settings}
        aria-pressed={utility.settings}
        onclick={() => toggleUtility("settings")}>Settings</button
      >
      <button
        class="bar-btn"
        class:on={utility.status}
        aria-pressed={utility.status}
        title="Live audio CPU, dropouts, latency and Bluetooth, from the module"
        onclick={() => toggleUtility("status")}>Status</button
      >
      <button class="bar-btn" onclick={() => (manualOpen = true)}>Manual</button
      >
    </div>
  </div>

  {#if manualOpen}
    <ManualOverlay
      moduleId={$activeModule.id}
      moduleName={$activeModule.name}
      onclose={() => (manualOpen = false)}
    />
  {/if}

  <!-- Keyed on the module for the same reason the list view is: a Knob's
         curve geometry and a PanelSelect's option bands are read from their
         param at construction, and neither can be re-pointed at a different
         parameter in place. -->
  <!-- The row the panel is fitted into: everything the shell has left after
         the bars above and the dock below. The utility rail is positioned
         against this row, so it covers the panel and only the panel. -->
  <div class="panel-row">
    <div class="panel-col">
      {#key $activeModule.id}
        <PanelView
          moduleId={$activeModule.id}
          map={PARAM_MAP}
          bind:paramValues
          bind:selectValues
          {stacked}
          {sliderRefs}
          {selectRefs}
          {sliderHints}
          {sliderDisplays}
          {sliderLabels}
          {sliderSubs}
          {disabledParams}
        />
      {/key}
    </div>

    {#if railOpen}
      <!-- Click-catcher. The rail now covers the panel instead of taking width
           from it, and anything that covers the controls must be dismissible
           without hunting for the ✕ — the same bargain ModMatrixOverlay makes.
           Transparent rather than dimmed: the panel behind it is still the
           subject, and a scrim over it reads as "this is busy". -->
      <div
        class="rail-scrim"
        role="presentation"
        onclick={() => {
          utility.presets = false;
          utility.settings = false;
          utility.status = false;
          utility.triggers = false;
        }}
      ></div>
      <aside class="dock-rail">
        {#if utility.presets}
          <DockPanel title="Presets" onclose={() => (utility.presets = false)}>
            <PresetManager {getPatchSnapshot} {applyFromFile} {applyDefaults} />
          </DockPanel>
        {/if}

        {#if utility.settings}
          <DockPanel
            title="Settings"
            onclose={() => (utility.settings = false)}
          >
            <div class="settings-body">
              <h4 class="settings-group">MIDI</h4>
              {@render midiChannelRow()}
              {#if potTakeover !== null}
                <h4 class="settings-group">Panel</h4>
                <div class="midi-channel-row">
                  <label class="midi-channel-label" for="pot-takeover-select"
                    >Knob takeover</label
                  >
                  <select
                    id="pot-takeover-select"
                    class="midi-channel-select"
                    value={potTakeover}
                    onchange={(e) =>
                      sendPotTakeover(
                        parseInt((e.target as HTMLSelectElement).value, 10),
                      )}
                    disabled={!$midi.deviceConnected}
                  >
                    <option value={2}>Scale</option>
                    <option value={1}>Pickup</option>
                    <option value={0}>Jump</option>
                  </select>
                </div>
                <small class="setting-hint">
                  What a panel knob does after the controller, MIDI or a preset
                  has moved its value. <b>Scale</b> steers smoothly from where
                  the value is; <b>Pickup</b> waits until the knob passes it;
                  <b>Jump</b> takes over at once. Saved on the module, not in presets.
                </small>
              {/if}
              {#if clockInPpqn !== null && clockOutDiv !== null}
                <h4 class="settings-group">Expander clock</h4>
                <div class="midi-channel-row">
                  <label class="midi-channel-label" for="clock-in-select"
                    >Clock in</label
                  >
                  <select
                    id="clock-in-select"
                    class="midi-channel-select"
                    value={clockInPpqn}
                    onchange={(e) =>
                      sendClockJacks(
                        parseInt((e.target as HTMLSelectElement).value, 10),
                        clockOutDiv ?? 5,
                      )}
                    disabled={!$midi.deviceConnected}
                  >
                    {#each CLOCK_PPQN as p (p)}
                      <option value={p}>{p} PPQN</option>
                    {/each}
                  </select>
                </div>
                <div class="midi-channel-row">
                  <label class="midi-channel-label" for="clock-out-select"
                    >Clock out</label
                  >
                  <select
                    id="clock-out-select"
                    class="midi-channel-select"
                    value={clockOutDiv}
                    onchange={(e) =>
                      sendClockJacks(
                        clockInPpqn ?? 1,
                        parseInt((e.target as HTMLSelectElement).value, 10),
                      )}
                    disabled={!$midi.deviceConnected}
                  >
                    {#each CLOCK_DIVISIONS as name, i (i)}
                      <option value={i}>{name}</option>
                    {/each}
                  </select>
                </div>
                <small class="setting-hint">
                  <b>Clock in</b> is how many pulses the expander's CLOCK IN
                  counts as one beat; it becomes the module's tempo, as MIDI
                  clock does. <b>Clock out</b> sends that tempo — or TEMPO, with
                  no clock arriving — at the chosen division. Saved on the module,
                  not in presets.
                </small>
              {/if}
              {#if $strikeSettings}
                <h4 class="settings-group">Wireless</h4>
                <label class="setting-toggle">
                  <input
                    type="checkbox"
                    checked={!$strikeSettings.bluetoothOff}
                    disabled={!$midi.deviceConnected}
                    onchange={(e) =>
                      strikeSettings.patch({
                        bluetoothOff: !(e.currentTarget as HTMLInputElement)
                          .checked,
                      })}
                  />
                  <span>
                    Bluetooth MIDI
                    <small>
                      Off keeps the radio unstarted, which frees a little audio
                      time and silences it in a crowded rack; USB and TRS MIDI
                      are unaffected. Takes effect after the module restarts.
                      Saved on the module, not in presets. A board without a
                      radio has none to switch.
                    </small>
                  </span>
                </label>
              {/if}
              {#if wakeLockSupported}
                <h4 class="settings-group">Display</h4>
                <label class="setting-toggle">
                  <input type="checkbox" bind:checked={keepAwake} />
                  <span>
                    Keep screen awake while connected
                    <small>
                      Stops a phone or tablet dimming mid-set. Applies only
                      while a module is connected and this page is in front.
                    </small>
                  </span>
                </label>
              {/if}
              <h4 class="settings-group">Firmware</h4>
              <FirmwareUpdater />
            </div>
          </DockPanel>
        {/if}
        {#if utility.triggers}
          <DockPanel title="Triggers" onclose={() => (utility.triggers = false)}>
            <StrikeTriggers />
          </DockPanel>
        {/if}
        {#if utility.status}
          <DockPanel title="Status" onclose={() => (utility.status = false)}>
            <StatusPanel />
          </DockPanel>
        {/if}
      </aside>
    {/if}
  </div>
  <!-- Modulation matrix. A sibling of the panel column, never a child of it:
       PanelView transform-scales its stage as low as 0.62, and a card inside
       that would render at a fraction of its size with every <select> popup
       landing offset from the control that opened it. Both of its own elements
       are position:fixed, so where it sits in this tree costs nothing.

       Keyed on the module for the reason the panel is: the slots, sources and
       destinations are all read from PARAM_MAP at construction. -->
  {#if $engineCatalogPart !== null && isDrumModule}
    <EngineCatalog
      part={$engineCatalogPart}
      map={PARAM_MAP}
      {selectValues}
      onpick={pickEngine}
      onclose={closeEngineCatalog}
    />
  {/if}
  {#if utility.matrix}
    {#key $activeModule.id}
      <ModMatrixOverlay
        map={PARAM_MAP}
        {externalTempo}
        bind:paramValues
        bind:selectValues
        onclose={() => (utility.matrix = false)}
      />
    {/key}
  {/if}

  <div class="footer cat-section">
    <small class="footer-label"
      >Alloy Controller — Voltage Foundry Modular - ©2026</small
    >
  </div>

  <!-- Bottom dock — in normal flow at the end of the shell, not pinned.
       Pinning it meant it floated over the content and needed a spacer of
       equal height reserved behind it, and that spacer is what made the page
       taller than the viewport even when everything fitted. In flow it simply
       is the last row of a column the shell bounds, and there is nothing to
       reserve. On a phone it goes back to being fixed — see the stacked rules
       in the stylesheet, where the page scrolls by design. -->
  <div class="drawer-dock" bind:this={dockEl}>
    <!-- Topmost of the three, as the one you play rather than read. Toggled by
         `utility.keyboard`, which the panel toolbar's Keyboard button also
         drives — the tab and the button are two handles on one flag. -->
    <div class="kbd-drawer">
      <button class="kbd-tab" onclick={() => toggleUtility("keyboard")}>
        {isDrumModule ? "Pads" : "Keyboard"}
        {utility.keyboard ? "▼" : "▲"}
      </button>
      {#if utility.keyboard}
        <div class="kbd-body">
          <!-- A drum module plays parts, not pitches: pads in place of keys. -->
          {#if isDrumModule}
            <DrumPads />
          {:else}
            <MidiKeyboard />
          {/if}
        </div>
      {/if}
    </div>

    <MidiMonitor bind:open={monitorOpen} />

    <!-- Serial console drawer.
         Hidden where the browser's own transports are not on offer — the
         plugin and the standalone app. It is development tooling that needs a
         Web Serial port the WebView cannot open, so there it is a drawer that
         can only ever report being disconnected. -->
    {#if browserTransports}
      <div class="console-drawer" class:open={consoleOpen}>
        <button class="console-tab" onclick={toggleConsole}>
          <span class="console-conn-dot" class:connected={$serial.connected}
          ></span>
          Serial Console {consoleOpen ? "▼" : "▲"}
        </button>
        {#if consoleOpen}
          <div class="console-body" bind:this={consoleBodyEl}>
            {#each serialLines as line}
              <div class="console-line">{line}</div>
            {/each}
            {#if serialLines.length === 0}
              <div class="console-empty">No output yet.</div>
            {/if}
          </div>
          <div class="console-input-row">
            <input
              class="console-input"
              type="text"
              placeholder={$serial.connected
                ? "Type a command…"
                : "Not connected"}
              disabled={!$serial.connected}
              bind:value={consoleInput}
              onkeydown={handleConsoleKeydown}
            />
            <button
              class="console-send"
              disabled={!$serial.connected}
              onclick={sendConsoleCommand}>Send</button
            >
            <button
              class="console-send"
              disabled={!$serial.connected}
              onclick={() => {
                serial.send("help");
              }}>Help</button
            >
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<!-- Outside .app-shell deliberately: it is position:fixed and owns its own
     stacking, so nesting it inside the flex layout only risks a clipped
     ancestor. Renders nothing in the native shells. -->
<PwaStatus />

<style>
  .app-shell {
    display: flex;
    flex-direction: column;
    /* Bounded by the viewport, so the panel row below can be given "whatever
       is left" as a real measurement rather than one computed from
       window.innerHeight minus a list of constants. dvh, not vh: on mobile
       browsers vh is the height with the address bar *hidden*, which is taller
       than the window actually is for most of a session.
       `min-height` as well, so the column still fills a short viewport. */
    height: 100dvh;
    min-height: 100dvh;
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-ui);
  }

  /* ⚠ The shell does not scroll, and must not: the panel row inside it is
     sized from what is left over, and a scrolling ancestor has no "left over"
     to give. Anything that needs more room than the window either scrolls
     inside its own box (the panel frame, at a manual zoom) or asks the host
     window to grow (the bottom dock, in the plugin — see lib/hostShell.ts).
     The phone layout below is the deliberate exception. */
  .app-shell:not(.stacked) {
    overflow: hidden;
  }

  /* ── Panel toolbar ───────────────────────────────────────────────────────
     A thin rule between the connection bar and the control surface. Kept
     visually quiet: it is chrome, and the panel below it is the subject. */
  /* Wraps, because the row grew past what a phone holds. Four buttons plus the
     module badge come to ~455px against a 390px viewport, and without this the
     whole page scrolled sideways — the toolbar is the widest thing in the
     document, so its overflow is the body's. */
  .panel-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 10px;
    padding: 6px 20px;
    border-bottom: 1px solid var(--hairline);
  }
  .bar-module {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--copper);
  }
  .bar-spacer {
    flex: 1;
  }
  /* Wraps within itself as well as onto its own line: at 390px even the four
     buttons alone are wider than the viewport, so letting only .panel-bar wrap
     would move the overflow rather than remove it. */
  .bar-group {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    min-width: 0;
  }
  .bar-btn {
    font: inherit;
    font-size: 0.66rem;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    padding: 3px 11px;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    background: transparent;
    color: var(--text-faint);
    cursor: pointer;
    transition:
      color 90ms,
      border-color 90ms,
      background 90ms;
  }
  .bar-btn:hover {
    color: var(--text);
  }
  .bar-btn.on {
    color: var(--copper-bright);
    border-color: var(--copper-deep);
    background: rgba(192, 137, 74, 0.12);
  }

  /* Panel + utility rail. The panel column is `min-width: 0` so it can actually
     give ground — a flex item defaults to min-content, which would have let the
     stage refuse to shrink and pushed the rail off screen instead. */
  .panel-row {
    display: flex;
    align-items: stretch;
    min-width: 0;
    /* Takes every pixel the shell has left after the bars above and the dock
       below, and hands it to the panel. This is the measurement PanelView's
       fit is computed from. */
    flex: 1;
    min-height: 0;
    /* The utility rail is positioned against this, so it covers the panel and
       nothing else — not the connection bar, not the dock. */
    position: relative;
  }
  .panel-col {
    flex: 1;
    min-width: 0;
    min-height: 0;
  }

  /* ── Utility rail ────────────────────────────────────────────────────────
     Presets and Settings, as a drawer over the right-hand side of the panel.

     ⚠ This reverses the original docking decision, deliberately. Docking took
     the rail's width out of the panel's and let PanelView re-zoom into what
     was left, on the reasoning that giving ground beats being covered. That
     holds when there is ground to give. It stops holding once the panel is
     already fitted to the window — opening Presets then shrinks every knob on
     screen to make room for a list of ten names, and in a plugin window, where
     the user has sized the thing deliberately, that is plainly the wrong
     trade. ModMatrixOverlay reached the same conclusion for the same reason.

     What survives is the part that mattered: nothing has to be dragged out of
     the way. It covers a strip on the right, the panel keeps its size, and
     clicking anywhere else dismisses it. */
  .rail-scrim {
    position: absolute;
    inset: 0;
    z-index: 30;
  }

  /* Wide enough for a preset row (index, name, Save, Load, ✕) without an inner
     horizontal scrollbar, but a share of the viewport so a narrow window does
     not hand most of itself to the rail. */
  .dock-rail {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 31;
    width: clamp(300px, 24vw, 400px);
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 10px 12px 12px 0;
    min-width: 0;
    /* The rail does not scroll — the panel inside it does. Both scrolling is
       what produced two vertical scrollbars side by side in the drawer. */
    overflow: hidden;
    border-left: 1px solid var(--hairline);
    /* Opaque: it sits over live controls, and a translucent panel with knobs
       showing through is unreadable at exactly the moment it is being used. */
    background: var(--bg);
    box-shadow: -14px 0 30px rgba(0, 0, 0, 0.45);
    animation: rail-in 140ms ease-out;
  }

  @keyframes rail-in {
    from {
      transform: translateX(100%);
    }
    to {
      transform: translateX(0);
    }
  }

  /* Honour a reduced-motion preference: the slide is decoration, and the
     drawer is equally usable arriving instantly. */
  @media (prefers-reduced-motion: reduce) {
    .dock-rail {
      animation: none;
    }
  }

  /* ── Phone layout (M78d) ──────────────────────────────────────────────────
     The rail stops taking width out of the panel and becomes a sheet across the
     bottom of it.

     That reverses the desktop rule on purpose. "The rail shrinks the control
     surface instead of covering it" is the right trade wherever there is width
     to give — and on a 390 px screen the rail's own minimum is most of the
     viewport, so giving ground would leave nothing to give it to. Covering part
     of a panel you can scroll is cheaper than shrinking one you cannot read.

     Driven by the same `stacked` flag PanelView gets, not by a media query of
     its own: the two have to switch on the same tick, or the panel stacks into
     a column while the rail is still taking a third of it. */
  /* The phone is the exception: the panel is at native size in one column and
     the page scrolls, so the shell must be free to grow and the dock must
     float over what is scrolling under it. Everything below is the
     bounded-column layout being switched off. */
  .app-shell.stacked {
    height: auto;
    overflow: visible;
    /* Clears the collapsed drawer tabs pinned at the bottom. */
    padding-bottom: 3.6rem;
  }
  .app-shell.stacked .panel-row {
    display: block;
    flex: none;
    min-height: 0;
  }
  .app-shell.stacked .drawer-dock {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
  }
  .app-shell.stacked .dock-rail {
    position: fixed;
    left: 0;
    right: 0;
    bottom: var(--dock-h, 0px);
    width: auto;
    max-height: 60vh;
    overflow-y: auto;
    z-index: 40;
    padding: 10px 12px 14px;
    background: var(--bg);
    border-left: none;
    border-top: 1px solid var(--hairline);
    box-shadow: 0 -14px 30px rgba(0, 0, 0, 0.45);
  }
  /* Its 230px floor is a desktop comfort; here it is wider than the screen. */
  .app-shell.stacked .settings-body {
    min-width: 0;
  }

  /* Settings window contents. Grouped with headings so the other settings
     that will land here have somewhere obvious to go. */
  .settings-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 230px;
  }
  /* Checkbox and its label share a baseline; the explanatory line sits under
     the label rather than beside it, so the row stays one column wide in the
     rail and does not force the panel wider. */
  .setting-toggle {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.15rem 0;
    font-size: 0.82rem;
    color: var(--text);
    cursor: pointer;
  }
  .setting-toggle input {
    margin: 0.15rem 0 0;
    accent-color: var(--copper);
    cursor: pointer;
    flex: none;
  }
  .setting-toggle small {
    display: block;
    margin-top: 0.15rem;
    color: var(--text-faint);
    font-size: 0.74rem;
    line-height: 1.35;
  }
  .setting-toggle input:focus-visible {
    outline: 2px solid var(--copper);
    outline-offset: 2px;
  }
  .settings-group {
    margin: 0;
    font-size: 0.6rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--text-faint);
  }
  .module-warning {
    padding: 0.5rem 1rem;
    background: rgba(224, 168, 58, 0.12);
    border-bottom: 1px solid var(--copper-deep);
    color: var(--copper-bright);
    font-size: 0.8rem;
  }
  .module-warning code {
    font-family: monospace;
    color: var(--warn);
  }
  /* The last row of the shell's column, in normal flow — not position:fixed,
     whose reserved spacer would push the document past the viewport even
     when everything fits (a stray vertical scrollbar). In flow the dock is
     simply as tall as it is and the panel row above gets the rest, so opening
     a drawer extends the interface downward rather than shrinking the
     controls. */
  .drawer-dock {
    flex: none;
    z-index: 100;
    display: flex;
    flex-direction: column;
  }
  .midi-channel-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .midi-channel-label {
    font-size: 0.75rem;
    color: var(--text-dim);
    white-space: nowrap;
  }
  .midi-channel-select {
    background: var(--bg-raised);
    color: var(--text);
    border: 1px solid var(--hairline-strong);
    border-radius: 4px;
    padding: 0.2rem 0.4rem;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .midi-channel-select:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .setting-hint {
    display: block;
    color: var(--text-faint);
    font-size: 0.74rem;
    line-height: 1.35;
  }
  .footer-label {
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    padding: 0.5rem;
    color: var(--text-dim);
    min-width: 3rem;
  }
  /* Keyboard drawer — same shell as the console and monitor drawers, so the
     three tabs read as one stack. */
  .kbd-drawer {
    background: var(--bg-panel);
    border-top: 1px solid var(--hairline);
  }
  .kbd-body {
    padding: 0.6rem 1rem 0.75rem;
  }
  /* Indented past where the other two tabs put their connection dot, so all
     three labels start on the same column. A keyboard has nothing to be
     connected to, so it gets the space rather than a dot.

     Qualified by the drawer to outrank the `padding` shorthand in the shared
     .kbd-tab/.console-tab rule below, which would otherwise reset this. */
  .kbd-drawer .kbd-tab {
    padding-left: calc(1rem + 0.55rem + 0.5rem);
  }

  .console-drawer {
    background: var(--bg-panel);
    border-top: 1px solid var(--hairline);
  }
  .kbd-tab,
  .console-tab {
    width: 100%;
    padding: 0.35rem 1rem;
    background: var(--bg-raised);
    border: none;
    border-bottom: 1px solid var(--hairline);
    color: var(--text-dim);
    font-size: 0.65rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    cursor: pointer;
    text-align: left;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .console-conn-dot {
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: var(--hairline-strong);
    flex-shrink: 0;
    transition: background 0.3s;
  }
  .console-conn-dot.connected {
    background: var(--ok);
    box-shadow: 0 0 5px var(--ok);
  }
  .kbd-tab:hover,
  .console-tab:hover {
    background: rgba(192, 137, 74, 0.1);
    color: var(--text-dim);
  }
  .console-body {
    /* Matches the MIDI monitor.

       ⚠ Was `min(180px, 28vh)`. Capping against the viewport made sense while
       the dock competed with the panel for a fixed window — but the dock now
       makes the *window* taller, so a vh-relative drawer grows when it opens,
       which asks for more window, which grows the drawer again. On a desktop
       window the 180px arm wins and the loop never starts; on a short one it
       does. A flat height cannot feed back, and at 180px it is within a dozen
       pixels of what the cap produced on any phone anyway. */
    height: 180px;
    overflow-y: auto;
    padding: 0.4rem 0.75rem;
    font-family: monospace;
    font-size: 0.75rem;
    color: var(--led-4);
    background: var(--bg-sunken);
  }
  .console-line {
    white-space: pre-wrap;
    word-break: break-all;
    line-height: 1.4;
  }
  .console-empty {
    color: var(--text-faint);
    font-style: italic;
  }
  .console-input-row {
    display: flex;
    gap: 0.4rem;
    padding: 0.4rem 0.75rem;
    background: var(--bg-panel);
    border-top: 1px solid var(--hairline);
  }
  .console-input {
    flex: 1;
    background: var(--bg-sunken);
    border: 1px solid var(--hairline-strong);
    border-radius: 4px;
    color: var(--text);
    font-family: monospace;
    font-size: 0.8rem;
    padding: 0.25rem 0.5rem;
  }
  .console-input:disabled {
    opacity: 0.4;
  }
  .console-send {
    padding: 0.25rem 0.75rem;
    font-size: 0.8rem;
    background: var(--bg-sunken);
    color: var(--text-dim);
    border: 1px solid var(--hairline-strong);
    border-radius: 4px;
    cursor: pointer;
  }
  .console-send:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .console-send:not(:disabled):hover {
    background: rgba(192, 137, 74, 0.14);
  }
</style>
