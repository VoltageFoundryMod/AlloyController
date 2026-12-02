<script lang="ts">
  /**
   * FirmwareUpdater — Settings → Firmware (M92).
   *
   * Pick a release (or a local .uf2), press Flash: the module is asked over
   * MIDI to reboot into its USB bootloader, and the image is written through
   * PICOBOOT over WebUSB, read back and booted. The same button switches a
   * module between Alloy Flux, Alloy Coil and Alloy Fathom, which share the
   * board.
   *
   * Three facts shape the flow:
   *
   *   • WebUSB permission is per device, and the bootloader is a different
   *     device from the running module. The first time, Chrome's chooser has
   *     to be opened off the click — so it is opened straight away, before the
   *     module has finished rebooting, and the bootloader appears in it a
   *     second later. After that the permission is remembered and a flash is
   *     one click.
   *   • The image is fetched *before* the module is sent away, so a network
   *     failure never strands it in the bootloader.
   *   • A module already in its bootloader (a blank board, a crashed one, one
   *     held on BOOTSEL) is flashed the same way — there is simply nobody to
   *     ask to reboot first.
   */
  import { onDestroy } from "svelte";
  import { midi } from "../lib/midi";
  import { activeModule, MODULE_LIST } from "../lib/activeModule";
  import { formatFirmwareVersion } from "../lib/patchSync";
  import { isHostShell, isNativeShell } from "../lib/platform";
  import {
    BOARD_LABEL,
    downloadImage,
    enterBootloader,
    fetchCatalogue,
    imageUrl,
    isNewer,
    isSameVersion,
    parseVersion,
    rememberBoard,
    imageFor,
    needsBoardChoice,
    rememberedBoard,
    type Board,
    type FirmwareCatalogue,
    type FirmwareRelease,
  } from "../lib/firmware";
  import { parseUf2, type FlashImage } from "../lib/uf2";
  import { miniMarkdown } from "../lib/miniMarkdown";
  import {
    Picoboot,
    findBootloader,
    requestBootloader,
    waitForBootloader,
    webUsbSupported,
    type FlashPhase,
  } from "../lib/picoboot";

  const usbOk = webUsbSupported();
  const shell = isNativeShell() || isHostShell();

  // ── Catalogue ──────────────────────────────────────────────────────────────
  let catalogue = $state<FirmwareCatalogue | null>(null);
  let catalogueLoaded = $state(false);
  let showPre = $state(false);

  async function loadCatalogue() {
    catalogueLoaded = false;
    catalogue = await fetchCatalogue();
    catalogueLoaded = true;
  }
  void loadCatalogue();

  // ── What is on the module ──────────────────────────────────────────────────
  const fw = $derived($midi.moduleAnswered ? $midi.firmware : null);
  const installedModule = $derived(fw?.module ?? null);

  // ── Selection ──────────────────────────────────────────────────────────────
  // The target module and board follow the connected module until the user
  // picks one themselves.
  let moduleChoice = $state<string | null>(null);
  let boardChoice = $state<Board | null>(null);
  const targetModule = $derived(
    moduleChoice ?? installedModule?.id ?? $activeModule.id,
  );
  const targetBoard = $derived<Board>(
    boardChoice ??
      (fw ? (fw.wireless ? "pico2w" : "pico2") : (rememberedBoard() ?? "pico2w")),
  );

  const releases = $derived(
    (catalogue?.releases ?? []).filter(
      (r) =>
        (showPre || !r.prerelease) && !!imageFor(r, targetModule, targetBoard),
    ),
  );
  const newestStable = $derived(
    (catalogue?.releases ?? []).find(
      (r) =>
        !r.prerelease && !!imageFor(r, installedModule?.id, targetBoard),
    ) ?? null,
  );
  const updateAvailable = $derived(
    newestStable ? isNewer(newestStable, fw) === true : false,
  );

  let versionChoice = $state<string | null>(null);
  const release = $derived<FirmwareRelease | null>(
    releases.find((r) => r.version === versionChoice) ?? releases[0] ?? null,
  );
  const image = $derived(imageFor(release, targetModule, targetBoard));
  const needsBoard = $derived(needsBoardChoice(release, targetModule));

  const switching = $derived(
    !!installedModule && installedModule.id !== targetModule,
  );
  const boardMismatch = $derived(
    needsBoard && !!fw && fw.wireless !== (targetBoard === "pico2w"),
  );
  const moduleName = (id: string) =>
    MODULE_LIST.find((m) => m.id === id)?.name ?? id;

  // ── Flashing ───────────────────────────────────────────────────────────────
  type Step =
    | "idle"
    | "download"
    | "bootloader"
    | "choose"
    | "flash"
    | "reboot"
    | "done"
    | "error";
  let step = $state<Step>("idle");
  let phase = $state<FlashPhase>("erase");
  let done = $state(0);
  let total = $state(1);
  let message = $state("");
  let log = $state<string[]>([]);
  let pending: { img: FlashImage; label: string; expect: string | null } | null =
    null;
  let localInput = $state<HTMLInputElement | null>(null);

  const busy = $derived(
    step !== "idle" && step !== "done" && step !== "error" && step !== "choose",
  );

  // Erase is fast, write and verify are the bulk of it.
  const percent = $derived(
    step === "flash"
      ? Math.round(
          ({ erase: 0, write: 15, verify: 60 }[phase] +
            (done / total) * { erase: 15, write: 45, verify: 40 }[phase]) as number,
        )
      : step === "reboot" || step === "done"
        ? 100
        : 0,
  );

  function note(line: string) {
    const t = new Date().toLocaleTimeString();
    log = [...log.slice(-40), `${t}  ${line}`];
  }

  // Only a proven-granted device skips the chooser; see the header comment.
  const GRANTED_KEY = "alloy-fw-usb-granted";
  function granted(): boolean {
    try {
      return localStorage.getItem(GRANTED_KEY) === "1";
    } catch {
      return false;
    }
  }
  function markGranted() {
    try {
      localStorage.setItem(GRANTED_KEY, "1");
    } catch {
      /* not remembered: the chooser opens again next time */
    }
  }

  // Leaving mid-write leaves a module that boots nothing until reflashed.
  function guardUnload(e: BeforeUnloadEvent) {
    if (busy) e.preventDefault();
  }
  window.addEventListener("beforeunload", guardUnload);
  onDestroy(() => window.removeEventListener("beforeunload", guardUnload));

  async function flashRelease() {
    if (!release || !image) return;
    const label =
      `${moduleName(targetModule)} ${release.version}` +
      (needsBoard ? ` (${targetBoard})` : "");
    if (
      switching &&
      !confirm(
        `Replace ${installedModule!.name} with ${moduleName(targetModule)}?\n\n` +
          `${installedModule!.name}'s saved presets stay in flash but ` +
          `${moduleName(targetModule)} will not load them. Export any you ` +
          "want to keep from Presets first.",
      )
    )
      return;
    if (
      boardMismatch &&
      targetBoard === "pico2w" &&
      !confirm(
        "This module reports a plain Pico 2, and the Pico 2 W image hangs at " +
          "boot on one. Flash it anyway?",
      )
    )
      return;
    if (needsBoard) rememberBoard(targetBoard);
    const parsed = parseVersion(release.version);
    await start(
      async () => {
        note(`Downloading ${image.file}`);
        return parseUf2(await downloadImage(image));
      },
      label,
      parsed ? parsed.n.join(".") : null,
    );
  }

  async function flashLocal(file: File) {
    if (!confirm(`Flash ${file.name} to the module?`)) return;
    await start(
      async () => parseUf2(await file.arrayBuffer()),
      file.name,
      null,
    );
  }

  async function start(
    load: () => Promise<FlashImage>,
    label: string,
    expect: string | null,
  ) {
    log = [];
    message = "";
    step = "download";
    let img: FlashImage;
    try {
      img = await load();
    } catch (e) {
      return fail(e);
    }
    note(`${label}: ${(img.bytes / 1024).toFixed(0)} KB, ${img.sectors.length} sectors`);
    pending = { img, label, expect };

    // Nobody to ask: already in the bootloader, or not connected at all.
    let dev = await findBootloader().catch(() => null);
    if (!dev && fw) {
      note(`Asking ${fw.module?.name ?? "the module"} to enter its bootloader`);
      enterBootloader(fw);
    }
    step = "bootloader";

    if (!dev && !granted()) {
      // First time: the chooser has to open while this click still counts.
      // It lists nothing until the module finishes rebooting, then the
      // bootloader appears in it.
      note("Opening the device chooser — pick “RP2350 Boot”");
      try {
        dev = await requestBootloader();
      } catch {
        // Cancelled, or the click's activation had expired (a slow download).
        step = "choose";
        return;
      }
    }
    if (!dev) dev = await waitForBootloader(fw ? 8000 : 2000);
    if (!dev) {
      step = "choose";
      return;
    }
    await program(dev);
  }

  /** The fallback button, when the chooser could not be opened for us. */
  async function chooseDevice() {
    try {
      const dev = await requestBootloader();
      await program(dev);
    } catch (e) {
      if ((e as Error).name !== "NotFoundError") fail(e);
    }
  }

  async function program(dev: USBDevice) {
    if (!pending) return;
    markGranted();
    step = "flash";
    let pb: Picoboot | null = null;
    try {
      note("Bootloader found — flashing");
      pb = await Picoboot.open(dev);
      await pb.flash(pending.img, (ph, d, t) => {
        if (ph !== phase) note(`${ph[0].toUpperCase()}${ph.slice(1)}…`);
        phase = ph;
        done = d;
        total = t;
      });
      note("Verified. Rebooting into the new firmware");
      await pb.reboot();
    } catch (e) {
      await pb?.close();
      return fail(e);
    }
    await pb.close();
    staleFw = fw;
    step = "reboot";
    rebootTimer = setTimeout(() => {
      if (step === "reboot") {
        step = "done";
        message =
          `${pending?.label} is flashed and verified. The Controller has not ` +
          "seen the module come back yet — press Rescan if it does not.";
      }
    }, 15000);
  }

  let rebootTimer: ReturnType<typeof setTimeout> | undefined;
  // The identity from before the flash. It stays in the store until the next
  // probe starts, so "the module answered" means a *different* reply object.
  let staleFw: typeof fw = null;
  onDestroy(() => clearTimeout(rebootTimer));

  // The module is back when it answers the identity request again.
  $effect(() => {
    if (step !== "reboot" || !fw || fw === staleFw) return;
    const now = `${fw.major}.${fw.minor}.${fw.patch}`;
    clearTimeout(rebootTimer);
    step = "done";
    message =
      pending?.expect && fw.release && now !== pending.expect
        ? `The module came back reporting ${formatFirmwareVersion(fw)}, not ` +
          `v${pending.expect}. Check the log.`
        : `Now running ${fw.module?.name ?? "the module"} ` +
          `${formatFirmwareVersion(fw)}.`;
    note(message);
    moduleChoice = null;
    versionChoice = null;
  });

  function fail(e: unknown) {
    step = "error";
    message = (e as Error).message ?? String(e);
    note(`Error: ${message}`);
  }

  function reset() {
    step = "idle";
    pending = null;
  }

  function releaseLabel(r: FirmwareRelease): string {
    const tags = [];
    // Per module: the catalogue mixes releases from every module repository,
    // so the newest stable release overall may not carry this module at all.
    const latest = catalogue?.releases.find(
      (x) => !x.prerelease && !!imageFor(x, targetModule, targetBoard),
    );
    if (r === latest) tags.push("latest");
    if (r.prerelease) tags.push("pre-release");
    if (targetModule === installedModule?.id && isSameVersion(r, fw))
      tags.push("installed");
    const date = r.date ? new Date(r.date).toLocaleDateString() : "";
    return `${r.version}${tags.length ? ` — ${tags.join(", ")}` : ""}${date ? `  (${date})` : ""}`;
  }
</script>

<div class="fw">
  {#if shell}
    <p class="hint">
      Firmware updates run from the Controller in Chrome or Edge on a computer —
      open <a href="https://alloy.vfmod.com" target="_blank" rel="noopener"
        >alloy.vfmod.com</a
      > with the module plugged in over USB.
    </p>
  {:else}
    <div class="installed">
      {#if fw}
        <span
          >Installed: <strong>{fw.module?.name ?? "Unknown"}</strong>
          {formatFirmwareVersion(fw)} · {fw.wireless ? "Pico 2 W" : "Pico 2"}</span
        >
        {#if updateAvailable}
          <span class="badge up">Update {newestStable?.version}</span>
        {:else if newestStable && fw.release}
          <span class="badge ok">Up to date</span>
        {/if}
      {:else}
        <span class="muted"
          >No module answering. A module in its bootloader (held on BOOTSEL, or
          blank) can still be flashed.</span
        >
      {/if}
    </div>

    {#if $midi.transport === "ble" && fw}
      <p class="warn">
        Connected over Bluetooth. The update itself needs the module's USB
        cable plugged into this computer.
      </p>
    {/if}

    <div class="grid">
      <label for="fw-module">Module</label>
      <select
        id="fw-module"
        disabled={busy}
        value={targetModule}
        onchange={(e) => {
          moduleChoice = e.currentTarget.value;
          versionChoice = null;
        }}
      >
        {#each MODULE_LIST as m (m.id)}
          <option value={m.id}>{m.name}</option>
        {/each}
      </select>

      <label for="fw-version">Version</label>
      <select
        id="fw-version"
        disabled={busy || releases.length === 0}
        value={release?.version ?? ""}
        onchange={(e) => (versionChoice = e.currentTarget.value)}
      >
        {#if !catalogueLoaded}
          <option value="">Checking…</option>
        {:else if releases.length === 0}
          <option value="">No releases available</option>
        {/if}
        {#each releases as r (r.version)}
          <option value={r.version}>{releaseLabel(r)}</option>
        {/each}
      </select>

      <!-- Only for releases that still ship one image per board (v0.1.0).
           From M94 on, one image serves both, and there is nothing to pick. -->
      {#if needsBoard}
        <label for="fw-board">Board</label>
        <select
          id="fw-board"
          disabled={busy}
          value={targetBoard}
          onchange={(e) => (boardChoice = e.currentTarget.value as Board)}
        >
          {#each Object.entries(BOARD_LABEL) as [b, l] (b)}
            <option value={b}>{l}</option>
          {/each}
        </select>
      {/if}
    </div>

    <label class="check">
      <input type="checkbox" bind:checked={showPre} disabled={busy} />
      Include pre-releases
    </label>

    {#if catalogueLoaded && !catalogue}
      <p class="muted">
        This copy of the Controller carries no firmware list (a dev server?).
        A local .uf2 can still be flashed below.
      </p>
    {/if}

    {#if switching}
      <p class="warn">
        Switches this module from {installedModule?.name} to {moduleName(
          targetModule,
        )}.
      </p>
    {/if}
    {#if boardMismatch}
      <p class="warn">
        {#if targetBoard === "pico2w"}
          This module reports a plain Pico 2 — the Pico 2 W image hangs at boot
          on one.
        {:else}
          This module is a Pico 2 W; the Pico 2 image runs but has no BLE MIDI.
        {/if}
      </p>
    {/if}

    {#if release}
      {#if release.notes}
        <details class="notes">
          <summary>What's new in {release.version}</summary>
          <!-- Escaped before any markup is added — see miniMarkdown.ts. -->
          <div class="notes-body">{@html miniMarkdown(release.notes)}</div>
        </details>
      {/if}
      {#if image}
        <div class="links">
          <a href={imageUrl(image)} download>Download .uf2</a>
        </div>
      {/if}
    {/if}

    {#if usbOk}
      <button
        class="flash"
        disabled={busy || !image}
        onclick={flashRelease}
      >
        {busy ? "Flashing…" : release ? `Flash ${release.version}` : "Flash"}
      </button>
    {:else}
      <p class="warn">
        This browser has no WebUSB. Use Chrome or Edge on a computer — or
        download the .uf2 above, reboot the module into its bootloader, and drag
        the file onto the RP2350 drive that appears.
      </p>
      {#if fw}
        <button class="secondary" onclick={() => enterBootloader(fw)}
          >Reboot module into bootloader</button
        >
      {/if}
    {/if}

    {#if step !== "idle"}
      <div class="status" class:error={step === "error"}>
        {#if step === "download"}
          Preparing the image…
        {:else if step === "bootloader"}
          Waiting for the bootloader…
        {:else if step === "choose"}
          <span
            >Pick the module's bootloader (“RP2350 Boot”) to continue. Not
            listed? Unplug it, hold BOOTSEL, plug it back in.</span
          >
          <button class="secondary" onclick={chooseDevice}>Select device…</button>
        {:else if step === "flash"}
          {phase === "erase" ? "Erasing" : phase === "write" ? "Writing" : "Verifying"}
          — {percent}%
        {:else if step === "reboot"}
          Rebooting — waiting for the module to answer…
        {:else}
          {message}
        {/if}
        {#if step === "flash" || step === "reboot" || step === "done"}
          <div class="bar"><div style:width="{percent}%"></div></div>
        {/if}
        {#if step === "error" || step === "done"}
          <button class="secondary" onclick={reset}>OK</button>
        {/if}
      </div>
    {/if}

    {#if usbOk}
      <details class="more">
        <summary>More</summary>
        <div class="more-body">
        <button
          class="secondary"
          disabled={busy}
          onclick={() => localInput?.click()}>Flash a local .uf2…</button
        >
        <input
          bind:this={localInput}
          type="file"
          accept=".uf2"
          hidden
          onchange={(e) => {
            const f = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (f) void flashLocal(f);
          }}
        />
        {#if fw}
          <button
            class="secondary"
            disabled={busy}
            onclick={() => enterBootloader(fw)}>Reboot into bootloader only</button
          >
        {/if}
        <button class="secondary" disabled={busy} onclick={loadCatalogue}
          >Check for new releases</button
        >
        {#if log.length}
          <pre class="log">{log.join("\n")}</pre>
        {/if}
        </div>
      </details>
    {/if}

    <p class="hint">
      Needs Chrome or Edge, and the module on this computer's USB. Your live
      patch is saved before the module reboots.
    </p>
  {/if}
</div>

<style>
  .fw {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    font-size: 0.8rem;
    color: var(--text);
  }
  .installed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .badge {
    padding: 0.05rem 0.4rem;
    border-radius: var(--radius);
    font-size: 0.68rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .badge.up {
    background: var(--copper-dim);
    color: var(--copper-bright);
  }
  .badge.ok {
    color: var(--ok);
    border: 1px solid var(--hairline-strong);
  }
  .grid {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.35rem 0.5rem;
    align-items: center;
  }
  .grid label {
    color: var(--text-dim);
    font-size: 0.75rem;
  }
  select {
    min-width: 0;
    background: var(--bg-sunken);
    color: var(--text);
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    padding: 0.2rem 0.3rem;
    font: inherit;
    font-size: 0.78rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.75rem;
    color: var(--text-dim);
  }
  .check input {
    accent-color: var(--copper);
    margin: 0;
  }
  .notes summary {
    cursor: pointer;
    color: var(--copper-bright);
    font-size: 0.75rem;
  }
  .notes-body {
    margin-top: 0.35rem;
    padding: 0.4rem 0.55rem;
    max-height: 14rem;
    overflow: auto;
    background: var(--bg-sunken);
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    font-size: 0.74rem;
    line-height: 1.4;
    color: var(--text-dim);
  }
  .notes-body :global(h5) {
    margin: 0.5rem 0 0.2rem;
    font-size: 0.72rem;
    color: var(--text);
  }
  .notes-body :global(h5:first-child),
  .notes-body :global(p:first-child) {
    margin-top: 0;
  }
  .notes-body :global(p) {
    margin: 0.35rem 0;
  }
  .notes-body :global(ul) {
    margin: 0.25rem 0;
    padding-left: 1.1rem;
  }
  .notes-body :global(code) {
    font-family: var(--font-num);
    color: var(--text);
  }
  .links {
    display: flex;
    gap: 0.8rem;
    font-size: 0.75rem;
  }
  a {
    color: var(--copper-bright);
  }
  button {
    font: inherit;
    border-radius: var(--radius);
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .flash {
    padding: 0.4rem 0.6rem;
    background: var(--copper);
    color: var(--bg);
    border: 1px solid var(--copper-bright);
    font-weight: 600;
  }
  .secondary {
    padding: 0.25rem 0.5rem;
    background: var(--bg-raised);
    color: var(--text);
    border: 1px solid var(--hairline-strong);
    font-size: 0.75rem;
    align-self: flex-start;
  }
  .status {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.45rem 0.55rem;
    background: var(--bg-sunken);
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    font-family: var(--font-num);
    font-size: 0.74rem;
  }
  .status.error {
    border-color: var(--err);
    color: var(--err);
  }
  .bar {
    height: 4px;
    background: var(--hairline);
    border-radius: 2px;
    overflow: hidden;
  }
  .bar > div {
    height: 100%;
    background: var(--copper);
    transition: width 0.15s linear;
  }
  .warn {
    margin: 0;
    color: var(--warn);
    font-size: 0.74rem;
    line-height: 1.35;
  }
  .muted,
  .hint {
    margin: 0;
    color: var(--text-faint);
    font-size: 0.72rem;
    line-height: 1.35;
  }
  .more-body {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin-top: 0.35rem;
  }
  .more summary {
    cursor: pointer;
    color: var(--text-dim);
    font-size: 0.74rem;
  }
  .log {
    max-height: 9rem;
    overflow: auto;
    margin: 0;
    padding: 0.4rem;
    background: var(--bg-sunken);
    border: 1px solid var(--hairline);
    border-radius: var(--radius);
    font-family: var(--font-num);
    font-size: 0.66rem;
    color: var(--text-dim);
    white-space: pre-wrap;
  }
</style>
