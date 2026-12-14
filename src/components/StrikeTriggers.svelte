<script lang="ts">
  /**
   * StrikeTriggers — Alloy Strike's note map and per-trigger settings, one card
   * per part, over SysEx SETTINGS (lib/strikeSettings.ts).
   *
   * What each part answers to: the MIDI note that starts it, and — for the
   * trigger jack — how the jack's voltage becomes a velocity (fixed, variable
   * or accent) and which source owns the part (the jack, MIDI, both, or
   * whichever played last). The module reports its settings when it connects
   * and after every preset recall; until it has, nothing here is editable.
   *
   * Only the notes are heard today: the jacks arrive with the module's scanner
   * (milestone S12), and the panel says so rather than letting a velocity
   * setting look broken.
   */
  import { midi } from "../lib/midi";
  import {
    DEFAULT_NOTES,
    SOURCES,
    STRIKE_PARTS,
    VEL_MODES,
    VFULL_VOLTS,
    noteName,
    strikeSettings,
  } from "../lib/strikeSettings";

  const s = $derived($strikeSettings);
  const live = $derived(s !== null && $midi.deviceConnected);
  const parts = Array.from({ length: STRIKE_PARTS }, (_, i) => i);

  // One slider for every part's velocity. It shows the common value, or the
  // average while the parts differ, and moving it sets them all. It writes the
  // fixed velocity (the level Fixed uses and Accent's normal hit); a part's
  // mode is left alone.
  const allVel = $derived(
    s ? Math.round(s.fixedVel.reduce((a, b) => a + b, 0) / s.fixedVel.length) : 0,
  );
  const velMixed = $derived(!!s && s.fixedVel.some((v) => v !== s.fixedVel[0]));

  const num = (e: Event) =>
    parseInt((e.currentTarget as HTMLInputElement | HTMLSelectElement).value, 10);
</script>

{#if !s}
  <p class="empty">
    {$midi.deviceConnected
      ? "Waiting for the module's settings. Firmware older than this page does not report them: update it from Settings → Firmware."
      : "Connect a module to edit its notes and triggers."}
  </p>
{:else}
  <div class="hold">
    <label for="trig-hold">Jack hold (Auto source)</label>
    <input
      id="trig-hold"
      type="range"
      min="5"
      max="100"
      step="1"
      value={s.holdTenths}
      disabled={!live}
      oninput={(e) => strikeSettings.patch({ holdTenths: num(e) })}
    />
    <output>{(s.holdTenths / 10).toFixed(1)} s</output>
  </div>
  <small class="hint">
    After a trigger on a part's jack, MIDI notes for that part are ignored for
    this long (each jack hit renews it). Auto only.
  </small>

  <div class="hold allvel">
    <label for="trig-allvel">All parts velocity</label>
    <input
      id="trig-allvel"
      type="range"
      min="1"
      max="127"
      value={allVel}
      disabled={!live}
      oninput={(e) => {
        const v = num(e);
        strikeSettings.patch({ fixedVel: Array(STRIKE_PARTS).fill(v) });
      }}
    />
    <output>{velMixed ? "~" : ""}{allVel}</output>
  </div>
  <small class="hint">
    Sets every part's fixed velocity at once; a part set to Variable keeps
    reading the jack's voltage. Each part can still be set below.
  </small>
  <small class="hint note-only">
    The note map works now. Velocity and source act on the trigger jacks, which
    come with the module's own board; they are saved with the preset in the
    meantime.
  </small>

  {#each parts as i (i)}
    <section class="part" aria-label={`Part ${i + 1}`}>
      <header>
        <span class="n">Part {i + 1}</span>
        <span class="note-name">{noteName(s.note[i])}</span>
      </header>

      <div class="row">
        <label for={`note-${i}`}>MIDI note</label>
        <input
          id={`note-${i}`}
          type="number"
          min="0"
          max="127"
          value={s.note[i]}
          disabled={!live}
          onchange={(e) => strikeSettings.setPart("note", i, num(e))}
        />
        <button
          class="mini"
          title={`Back to ${noteName(DEFAULT_NOTES[i])}`}
          disabled={!live || s.note[i] === DEFAULT_NOTES[i]}
          onclick={() => strikeSettings.setPart("note", i, DEFAULT_NOTES[i])}
          >↺</button
        >
      </div>

      <div class="row">
        <label for={`src-${i}`}>Source</label>
        <select
          id={`src-${i}`}
          value={s.source[i]}
          disabled={!live}
          onchange={(e) => strikeSettings.setPart("source", i, num(e))}
        >
          {#each SOURCES as name, k (k)}
            <option value={k}>{name}</option>
          {/each}
        </select>
      </div>

      <div class="row">
        <label for={`vel-${i}`}>Velocity</label>
        <select
          id={`vel-${i}`}
          value={s.velMode[i]}
          disabled={!live}
          onchange={(e) => strikeSettings.setPart("velMode", i, num(e))}
        >
          {#each VEL_MODES as name, k (k)}
            <option value={k}>{name}</option>
          {/each}
        </select>
      </div>

      {#if s.velMode[i] === 1}
        <div class="row">
          <label for={`vfull-${i}`}>Full scale</label>
          <select
            id={`vfull-${i}`}
            value={s.vfull[i]}
            disabled={!live}
            onchange={(e) => strikeSettings.setPart("vfull", i, num(e))}
          >
            {#each VFULL_VOLTS as v, k (k)}
              <option value={k}>{v} V</option>
            {/each}
          </select>
        </div>
        <div class="row">
          <label for={`curve-${i}`}>Curve</label>
          <input
            id={`curve-${i}`}
            type="range"
            min="0"
            max="127"
            value={s.curve[i]}
            disabled={!live}
            oninput={(e) => strikeSettings.setPart("curve", i, num(e))}
          />
          <output>{Math.round((s.curve[i] / 127) * 100)}%</output>
        </div>
      {:else}
        <div class="row">
          <label for={`fixed-${i}`}
            >{s.velMode[i] === 2 ? "Normal hit" : "Velocity"}</label
          >
          <input
            id={`fixed-${i}`}
            type="range"
            min="1"
            max="127"
            value={s.fixedVel[i]}
            disabled={!live}
            oninput={(e) => strikeSettings.setPart("fixedVel", i, num(e))}
          />
          <output>{s.fixedVel[i]}</output>
        </div>
        {#if s.velMode[i] === 2}
          <div class="row">
            <label for={`acc-${i}`}>Accent above</label>
            <input
              id={`acc-${i}`}
              type="range"
              min="10"
              max="100"
              value={s.accentTenths[i]}
              disabled={!live}
              oninput={(e) =>
                strikeSettings.setPart("accentTenths", i, num(e))}
            />
            <output>{(s.accentTenths[i] / 10).toFixed(1)} V</output>
          </div>
        {/if}
      {/if}
    </section>
  {/each}
{/if}

<style>
  .empty {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.5;
    color: var(--text-dim);
  }

  .hint {
    display: block;
    margin: 4px 0 8px;
    font-size: 0.7rem;
    line-height: 1.45;
    color: var(--text-faint);
  }
  .allvel {
    margin-top: 10px;
  }
  .note-only {
    margin-bottom: 12px;
  }

  .hold {
    display: grid;
    grid-template-columns: 1fr 90px 44px;
    align-items: center;
    gap: 8px;
    font-size: 0.78rem;
    color: var(--text-dim);
  }

  .part {
    margin-top: 10px;
    padding: 8px 10px 10px;
    border: 1px solid var(--hairline);
    border-radius: 6px;
    background: var(--bg-raised);
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 6px;
  }
  .n {
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--copper);
  }
  .note-name {
    font-family: var(--font-num);
    font-size: 0.78rem;
    color: var(--text);
  }

  .row {
    display: grid;
    grid-template-columns: 84px 1fr auto;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    font-size: 0.76rem;
    color: var(--text-dim);
  }
  /* A select or a number box fills its cell; a range leaves the readout the
     last column. */
  .row select,
  .row input[type="number"] {
    grid-column: 2;
    min-width: 0;
    font: inherit;
    padding: 3px 6px;
    color: var(--text);
    background: var(--bg-sunken);
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
  }
  .row input[type="range"] {
    min-width: 0;
    accent-color: var(--copper);
  }
  output {
    min-width: 40px;
    text-align: right;
    font-family: var(--font-num);
    font-size: 0.74rem;
    color: var(--text);
  }
  .mini {
    font: inherit;
    padding: 2px 7px;
    color: var(--text-dim);
    background: transparent;
    border: 1px solid var(--hairline-strong);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .mini:disabled {
    opacity: 0.35;
    cursor: default;
  }
  :disabled {
    opacity: 0.55;
  }
</style>
