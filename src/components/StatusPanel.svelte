<script lang="ts">
  /**
   * StatusPanel — the module's live health, from the telemetry recorder
   * (lib/telemetry.ts, fed by the monitor's STATUS messages): audio CPU
   * against the block budget, underflows, latency, BLE and the last reset's
   * cause, and for Alloy Strike per-part CPU and hit activity. Plus the
   * recorder's controls: recording on/off, a debug report to copy or
   * download, and the latest events.
   *
   * The recorder keeps running with this panel closed; opening it only raises
   * the rate to ten a second, for the live view.
   */
  import { onDestroy } from "svelte";
  import { midi } from "../lib/midi";
  import { telemetry, BLE_STATES, RESET_CAUSES } from "../lib/telemetry";

  const LIVE_MS = 12_000; // the sparkline's window
  const FLASH_MS = 160;
  const SILENT_MS = 3500;
  const SHOW_EVENTS = 6;

  telemetry.setPanelOpen(true);
  onDestroy(() => telemetry.setPanelOpen(false));

  // A clock for the flashes, the sparkline's window and the "no status" note.
  let now = $state(Date.now());
  const openedAt = Date.now();
  const tick = setInterval(() => (now = Date.now()), 50);
  onDestroy(() => clearInterval(tick));

  const connected = $derived($midi.connected);
  const latest = $derived($telemetry.latest);
  const s = $derived(latest?.s ?? null);
  const fresh = $derived(latest !== null && now - latest.t < SILENT_MS);

  const pct = (us: number) => (s && s.budgetUs ? (100 * us) / s.budgetUs : 0);
  const clampPct = (v: number) => Math.min(100, Math.max(0, v));

  function uptime(sec: number): string {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return h ? `${h}h ${m}m` : m ? `${m}m ${sec % 60}s` : `${sec}s`;
  }

  // Peak block over the last LIVE_MS, 0 at the bottom and the budget at the top.
  const spark = $derived.by(() => {
    if (!s) return "";
    const b = s.budgetUs || 1;
    const pts = $telemetry.recent.filter((r) => now - r.t < LIVE_MS);
    if (pts.length < 2) return "";
    return pts
      .map((r) => {
        const x = 100 - ((now - r.t) / LIVE_MS) * 100;
        const y = 30 - Math.min(1, r.s.peakUs / b) * 30;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  });

  const recentUnderflow = $derived(now - $telemetry.underflowAt < 5000);
  const lastEvents = $derived($telemetry.events.slice(-SHOW_EVENTS).reverse());

  let copied = $state<"" | "ok" | "fail">("");
  async function copyReport() {
    const text = telemetry.buildReport();
    try {
      await navigator.clipboard.writeText(text);
      copied = "ok";
    } catch {
      copied = "fail";
    }
    setTimeout(() => (copied = ""), 2000);
  }

  function downloadReport() {
    const blob = new Blob([telemetry.buildReport()], { type: "text/plain" });
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    a.href = URL.createObjectURL(blob);
    a.download = `alloy-debug-${stamp}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  let confirmClear = $state(false);
  function clearHistory() {
    if (!confirmClear) {
      confirmClear = true;
      setTimeout(() => (confirmClear = false), 3000);
      return;
    }
    confirmClear = false;
    telemetry.clear();
  }

  const timeOf = (t: number) => new Date(t).toLocaleTimeString();
  const recordedMin = $derived(Math.round($telemetry.seconds.length / 60));
</script>

<div class="status-panel">
  {#if !connected}
    <p class="note">Connect a module over MIDI (USB or Bluetooth) to see its status.</p>
  {:else if !s || !fresh}
    <p class="note">
      {#if now - openedAt > SILENT_MS || s}
        No status from this module. Its firmware predates the monitor: update it
        (Settings → Firmware) to see live status here.
      {:else}
        Waiting for the module…
      {/if}
    </p>
  {:else}
    <div class="row head">
      <span class="pill" class:ok={s.audioOk} class:err={!s.audioOk}>
        {s.audioOk ? "Audio running" : "Audio stopped"}
      </span>
      <span class="dim">up {uptime(s.uptimeS)}</span>
    </div>

    <div class="group">
      <div class="row">
        <span class="label">Audio CPU</span>
        <span class="num">
          {Math.round(pct(s.blockUs))}% <span class="dim">peak</span>
          {Math.round(pct(s.peakUs))}%
        </span>
      </div>
      <div class="bar" title="Last block and the longest since the previous update, against the block budget">
        <div class="fill peak" style:width="{clampPct(pct(s.peakUs))}%"></div>
        <div class="fill now" style:width="{clampPct(pct(s.blockUs))}%"></div>
      </div>
      <svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={spark} />
      </svg>
      <div class="row small dim">
        <span>{s.blockUs} / {s.peakUs} µs of {s.budgetUs}</span>
        <span>last {LIVE_MS / 1000} s</span>
      </div>
      {#if latest?.driver}
        <div
          class="row small dim"
          title="Longest render (the engine) and longest hand-off to the I2S library (the driver) since the last update: which of the two a slow block was"
        >
          <span>render ≤ {latest.driver.renderUs} µs</span>
          <span>I2S write ≤ {latest.driver.writeUs} µs</span>
        </div>
      {/if}
    </div>

    <dl class="facts">
      <dt>Underflows</dt>
      <dd class:err={s.underflows > 0} class:flash={recentUnderflow}>{s.underflows}</dd>
      <dt>Blocks over budget</dt>
      <dd class:warn={s.slowBlocks > 0}>{s.slowBlocks}</dd>
      <dt>Output latency</dt>
      <dd>{(s.latencyUs / 1000).toFixed(1)} ms</dd>
      <dt>Bluetooth</dt>
      <dd>{BLE_STATES[s.ble]}</dd>
      <dt>Last reset</dt>
      <dd class:warn={s.lastReset !== 0}>{RESET_CAUSES[s.lastReset]}</dd>
      {#each latest?.info ?? [] as it (it.label)}
        <dt>{it.label}</dt>
        <dd class:warn={it.warn}>{it.value}</dd>
      {/each}
    </dl>

    {#if latest && latest.parts.length}
      <div class="group">
        <div class="row">
          <span class="label">Parts</span>
          <span class="dim small">peak µs per block</span>
        </div>
        {#each latest.parts as p, i (i)}
          <div class="part" style:--part="var(--led-{i + 1})">
            <span
              class="dot"
              class:lit={now - ($telemetry.hitAt[i] ?? 0) < FLASH_MS}
              class:sounding={p.sounding}
            ></span>
            <span class="pname">{i + 1}</span>
            <div class="bar thin">
              <div class="fill partfill" style:width="{clampPct(pct(p.peakUs))}%"></div>
            </div>
            <span class="num pnum">{p.peakUs}</span>
          </div>
        {/each}
      </div>
    {/if}
  {/if}

  <div class="group recorder">
    <div class="row">
      <span class="label">History</span>
      <label class="small toggle">
        <input
          type="checkbox"
          checked={$telemetry.recording}
          onchange={(e) => telemetry.setRecording(e.currentTarget.checked)}
        />
        Record
      </label>
    </div>
    <p class="small dim hint">
      {#if $telemetry.recording}
        Kept in this browser: the last hour, a summary per second, and the events
        below. {recordedMin ? `${recordedMin} min recorded.` : ""}
      {:else}
        Not recording. The live view still works while this panel is open.
      {/if}
    </p>
    <div class="actions">
      <button class="btn" onclick={copyReport} title="Copy a text report: module, firmware, summary, events and the per-second history as CSV">
        {copied === "ok" ? "Copied" : copied === "fail" ? "Copy failed" : "Copy debug report"}
      </button>
      <button class="btn" onclick={downloadReport}>Download</button>
      <button class="btn" class:danger={confirmClear} onclick={clearHistory}>
        {confirmClear ? "Clear all?" : "Clear"}
      </button>
    </div>
    {#if lastEvents.length}
      <ul class="events">
        {#each lastEvents as e (e.t + e.kind + e.detail)}
          <li>
            <span class="etime">{timeOf(e.t)}</span>
            <span class="ekind" class:err={e.kind === "underflow" || e.kind === "restart"}>{e.kind}</span>
            <span class="edetail">{e.detail}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<style>
  .status-panel {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    border: 1px solid var(--hairline);
    border-radius: 8px;
    padding: 0.75rem;
    min-width: 0;
  }
  .note {
    margin: 0;
    font-size: 0.8rem;
    color: var(--text-dim);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  .head {
    align-items: center;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .label {
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-dim);
  }
  .num {
    font-family: var(--font-num);
    color: var(--text);
  }
  .dim {
    color: var(--text-dim);
  }
  .small {
    font-size: 0.7rem;
  }
  .pill {
    font-size: 0.75rem;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    border: 1px solid currentColor;
  }
  .pill.ok {
    color: var(--ok);
  }
  .pill.err {
    color: var(--err);
  }
  .bar {
    position: relative;
    height: 10px;
    border-radius: 3px;
    background: var(--bg-sunken);
    overflow: hidden;
  }
  .bar.thin {
    height: 6px;
    flex: 1;
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
  }
  .fill.peak {
    background: var(--copper-dim);
  }
  .fill.now {
    background: var(--copper-bright);
  }
  .fill.partfill {
    background: var(--part);
  }
  .spark {
    width: 100%;
    height: 34px;
    background: var(--bg-sunken);
    border-radius: 3px;
  }
  .spark polyline {
    fill: none;
    stroke: var(--copper);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .facts {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.25rem 0.75rem;
    margin: 0;
    font-size: 0.8rem;
  }
  .facts dt {
    color: var(--text-dim);
  }
  .facts dd {
    margin: 0;
    text-align: right;
    font-family: var(--font-num);
    color: var(--text);
  }
  .warn,
  .facts dd.warn {
    color: var(--warn);
  }
  .err,
  .facts dd.err {
    color: var(--err);
  }
  .facts dd.flash {
    font-weight: 700;
  }
  .part {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8rem;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 1px solid var(--part);
    flex: none;
    transition: background 80ms;
  }
  .dot.sounding {
    background: color-mix(in srgb, var(--part) 35%, transparent);
  }
  .dot.lit {
    background: var(--part);
    box-shadow: 0 0 6px var(--part);
  }
  .pname {
    width: 1ch;
    color: var(--text-dim);
    font-family: var(--font-num);
  }
  .pnum {
    width: 3.5ch;
    text-align: right;
    font-size: 0.75rem;
  }
  .recorder {
    border-top: 1px solid var(--hairline);
    padding-top: 0.6rem;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--text-dim);
  }
  .hint {
    margin: 0;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .btn {
    font: inherit;
    font-size: 0.75rem;
    padding: 0.25rem 0.6rem;
    border-radius: var(--radius);
    border: 1px solid var(--hairline-strong);
    background: var(--bg-raised);
    color: var(--text);
    cursor: pointer;
  }
  .btn:hover {
    border-color: var(--copper);
  }
  .btn.danger {
    border-color: var(--err);
    color: var(--err);
  }
  .events {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.7rem;
  }
  .events li {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 0.4rem;
    align-items: baseline;
  }
  .etime {
    color: var(--text-faint);
    font-family: var(--font-num);
  }
  .ekind {
    color: var(--text-dim);
  }
  .edetail {
    color: var(--text);
    overflow-wrap: anywhere;
  }
</style>
