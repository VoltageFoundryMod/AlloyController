<script lang="ts">
  /**
   * Drum pads — the bottom drawer's playing surface for Alloy Strike, in place
   * of the keyboard: one pad per part, sending that part's note.
   *
   * The notes are the module's note map (strikeSettings, edited in the Triggers
   * panel); until it has reported one, the firmware's defaults.
   *
   * Keys 1-6 play the pads (the keyboard uses the digit row for velocity, but
   * the two never share the drawer). Drums are one-shots, so a pad sends its
   * Note Off straight away; the firmware ignores it anyway.
   */
  import { midi } from "../lib/midi";
  import { DEFAULT_NOTES, strikeSettings } from "../lib/strikeSettings";

  // Names only; the notes are the module's own map when it has reported one
  // (strikeSettings, from the Triggers panel), its defaults until then.
  const NAMES = ["Kick", "Snare", "Hat", "Open hat", "Tom", "Rim"] as const;
  const PARTS = $derived(
    NAMES.map((name, i) => ({
      name,
      note: $strikeSettings?.note[i] ?? DEFAULT_NOTES[i],
    })),
  );

  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  // C3 = 60, the convention most DAWs use, so 36 reads "C1" as it does there.
  const noteName = (n: number) => `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) - 2}`;

  let velocity = $state(110);
  let lit = $state<number | null>(null);
  let litTimer: ReturnType<typeof setTimeout> | undefined;

  function hit(i: number) {
    const { note } = PARTS[i];
    midi.sendNoteOn(note, velocity);
    midi.sendNoteOff(note);
    lit = i;
    clearTimeout(litTimer);
    litTimer = setTimeout(() => (lit = null), 120);
  }

  function isTyping(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    return (
      t.tagName === "INPUT" ||
      t.tagName === "TEXTAREA" ||
      t.tagName === "SELECT" ||
      t.isContentEditable
    );
  }

  $effect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const m = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
      if (!m) return;
      e.preventDefault();
      hit(Number(m[1]) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
</script>

<div class="pads-wrap">
  <div class="pads-toolbar">
    <div class="vel-ctrl">
      <span class="lbl">Velocity</span>
      <input type="range" min="1" max="127" bind:value={velocity} />
      <span class="val">{velocity}</span>
    </div>
  </div>
  <div class="pads">
    {#each PARTS as p, i (p.note)}
      <button
        class="pad"
        class:lit={lit === i}
        onpointerdown={(e) => {
          e.preventDefault();
          hit(i);
        }}
        title={`Part ${i + 1}: note ${p.note} (${noteName(p.note)}), key ${i + 1}`}
      >
        <span class="pad-num">{i + 1}</span>
        <span class="pad-name">{p.name}</span>
        <span class="pad-note">{noteName(p.note)}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .pads-wrap {
    display: flex;
    flex-flow: row wrap;
    align-items: center;
    justify-content: center;
    gap: 0.5rem 1.75rem;
    width: 100%;
    margin: 0 auto;
  }
  .pads-toolbar {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    flex: none;
  }
  .vel-ctrl {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .vel-ctrl input[type="range"] {
    width: 90px;
    accent-color: var(--copper);
  }
  .lbl {
    font-size: 0.7rem;
    color: var(--text-faint);
  }
  .val {
    min-width: 2rem;
    font-size: 0.8rem;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }

  .pads {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 0.5rem;
    flex: 1 1 420px;
    max-width: 760px;
  }
  .pad {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.1rem;
    height: 64px;
    padding: 0.25rem;
    border-radius: 6px;
    border: 1px solid var(--hairline-strong);
    background: var(--bg-sunken);
    color: var(--text);
    cursor: pointer;
    user-select: none;
    touch-action: none;
    transition: background 60ms linear;
  }
  .pad:hover {
    background: var(--bg-raised);
  }
  .pad.lit {
    background: rgba(192, 137, 74, 0.32);
    border-color: var(--copper-deep);
  }
  .pad-num {
    font-size: 1rem;
    font-weight: 700;
    color: var(--copper-bright);
  }
  .pad-name {
    font-size: 0.72rem;
  }
  .pad-note {
    font-size: 0.65rem;
    color: var(--text-faint);
    font-variant-numeric: tabular-nums;
  }
</style>
