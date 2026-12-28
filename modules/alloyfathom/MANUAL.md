# Alloy Fathom — User Manual

## A 21-Voice Tidal Choir · Stereo Drone · Eurorack

---

## What Is Alloy Fathom?

Alloy Fathom is a **drone instrument**: twenty-one oscillators sounding at once,
tuned to each other in **just intonation**, each drifting on its own LFO. You do
not play the voices one by one. You steer the whole choir with a handful of
**macro controls**:

- **X** chooses the chord the voices sing — from plain octaves to the overtone
  and undertone series — and glides smoothly between chords.
- **Y** chooses where each voice sits: one tight octave, three registers, or
  spread wide.
- **Z** and **INDEX** choose the waveform every voice uses.
- **ANIMATE** sets how alive it is: still and centred at the bottom, a slowly
  heaving, wide, detuned tide at the top.

Every voice is a whole-number ratio of the base pitch — 3/2, 5/4, 7/4 — so the
choir rings as one tone rather than a cluster. Some of the chords are not ones
equal temperament can play at all, and they can sound strange in the best way.

Alloy Fathom is digital and does not hide it. The waveforms are not
anti-aliased and the CV inputs are not smoothed. Push the pitch to the top and
the sound turns to glittering aliasing. A CV moves the choir the instant it
changes.

It is part of the Alloy family. It shares its hardware with Alloy Flux and Alloy
Coil, and works with the same Alloy Controller editor and expander. It is also
available as a VCV Rack module.

### Inspiration

Alloy Fathom is inspired by a well-known, secret module. A multi-oscillator drone
module that was announced and never released (til this day). Its published manual
described a drone of twenty-one oscillators and twenty-three LFOs, tuned in just
intonation and steered by X, Y and Z macros. Everything else here — the chords,
the wavetables, the tide, the panel and the code — is Alloy Fathom's own.

---

## Specs at a Glance

|          |                                                                                     |
| -------- | ----------------------------------------------------------------------------------- |
| Format   | Eurorack, 14 HP                                                                     |
| Voices   | 21 oscillators, just intonation, each with its own LFO, plus 2 global LFOs          |
| Knobs    | 9, three with a SHIFT function                                                      |
| Jacks    | 10 — V/OCT, RESET, MIDI IN, X, Y, Z, INDEX, PMOD, OUT L, OUT R                      |
| Buttons  | 2 — NEAREST, SHIFT                                                                  |
| LEDs     | 7 × RGB                                                                             |
| Audio    | Stereo, 16-bit, 48 kHz                                                              |
| MIDI     | USB, TRS in (Type A and B), Bluetooth on wireless models. TRS out on the expander   |
| Expander | Optional 4 HP — 2 CV out (LFO1, LFO2 by default), ANIMATE and LFO RATE in, MIDI out |

---

## Quick Start

1. The initial patch is X and Index at fully left, Y and Z, Pitch and Animate at noon.
2. Connect **OUT L** and **OUT R** to your mixer.
3. It starts on octaves (**X** fully left) with the Choir wavetable (**INDEX**
   fully left) and every other knob at noon. That is already a full sound.
4. Turn **X** slowly clockwise. The voices move through the chords — fifths,
   major, minor, the harmonic seventh, the overtone series — and glide between
   them.
5. Turn **Y** to spread the voices across octaves, and **Z** to change their
   timbre.
6. Turn **ANIMATE** up for movement and stereo width. Turn it down for a still,
   centred tone.

To play it from a keyboard, send MIDI notes over USB or TRS: a note moves the
whole choir, relative to C3. Releasing a key does not stop the drone.

---

## The Panel

Three rows of three:

|                         | left             | centre            | right                  |
| ----------------------- | ---------------- | ----------------- | ---------------------- |
| **top** — the macros    | **X**            | **Y**             | **Z**                  |
| **middle** — the choir  | **PITCH** ⇧ FINE | **INDEX**         | **ANIMATE** ⇧ LFO RATE |
| **bottom** — CV amounts | **X CV**         | **Y CV** ⇧ VOLUME | **Z CV**               |

⇧ means hold **SHIFT** and turn that knob.

Read it in columns, too: each CV-amount knob sits two rows under the macro its
jack moves.

| Knob           | Range        | What it does                                                                                                          |
| -------------- | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| **X**          | 10 chords    | **The main control.** Which chord the voices sing, gliding smoothly between neighbours. See [X — Chords](#x--chords). |
| **Y**          | 7 voicings   | Where each voice sits in octaves. See [Y — Octaves](#y--octaves).                                                     |
| **Z**          | 8 frames     | The waveform, within the wavetable INDEX selects.                                                                     |
| **PITCH**      | −24…+24 st   | The base pitch of the whole choir, in semitones from C3 — 0 st, at noon. V/OCT and MIDI notes add to it.              |
| ⇧ **FINE**     | ±50 cents    | Fine tune.                                                                                                            |
| **INDEX**      | 8 wavetables | Which wavetable every voice uses — and the shape of LFO1 and LFO2. See [Z and INDEX — Timbre](#z-and-index--timbre).  |
| **ANIMATE**    | 0–1          | Detune, stereo width and the speed of every LFO, together. See [ANIMATE — The Tide](#animate--the-tide).              |
| ⇧ **LFO RATE** | ×0.125–×8    | Speed of every LFO, as a multiplier on top of ANIMATE.                                                                |
| **X CV**       | −1…+1        | How far, and which way, the X jack moves X.                                                                           |
| **Y CV**       | −1…+1        | The same for Y. With nothing patched, Y's jack carries **LFO1**.                                                      |
| ⇧ **VOLUME**   | 0–1          | Output level.                                                                                                         |
| **Z CV**       | −1…+1        | The same for Z. With nothing patched, Z's jack carries **LFO2**.                                                      |

The three CV-amount knobs are **off at noon**. There is a small dead zone
there, so you do not have to hunt for the exact centre. Turn one clockwise and
its jack pushes the macro up. Anticlockwise inverts it.

### Buttons

**NEAREST** — tap it, and X, Y and Z stop gliding between their tables and snap
to the nearest one. Tap again to let them glide. Turn it on while X sweeps
under CV and the chords step instead of morph. While it is on, the NEAREST
button stays lit and the centre LED turns white.

**NEAREST, held 1 second** — opens the [presets](#presets-from-the-panel):

- Turn Y CV to choose a slot.
- Tap NEAREST to load it.
- Hold NEAREST to save to it (or for five seconds to delete it).
- Tap SHIFT to leave.

Holding NEAREST this long does not toggle it.

**SHIFT** — hold it and turn a knob to reach the ⇧ functions above.

**SHIFT, tapped three times** — [randomizes](#randomize-and-reset) everything
the knobs cannot show. Tap twice and hold the third tap for two seconds to
reset it all to the factory settings instead.

**SHIFT + NEAREST, tap** — **pitch lock**. The PITCH knob stops changing the
pitch, so a knob bumped in performance does nothing. The padlock beside PITCH on
the panel marks it. The centre LED dims while the pitch is locked. Tap again to
unlock — the knob then has to pass the locked pitch before it takes over, so the
drone does not jump. MIDI notes, V/OCT and MIDI CC still move the pitch while it
is locked.

**SHIFT + NEAREST, held 3 seconds** _(wireless models)_ — makes the module
discoverable over Bluetooth for 60 seconds, without toggling pitch lock. It is
the same gesture on every Alloy module: SHIFT plus the other button, held.

| Gesture                          | Result                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Tap NEAREST                      | X, Y and Z snap to their nearest table, on / off                             |
| Hold NEAREST for 1 s             | [Presets](#presets-from-the-panel): Y CV picks, NEAREST loads or saves       |
| Hold SHIFT, turn a knob          | That knob's ⇧ function                                                       |
| Tap SHIFT three times            | [Randomize](#randomize-and-reset) what the knobs cannot show                 |
| Tap SHIFT twice, hold 2 s        | [Reset](#randomize-and-reset) to the factory settings                        |
| Hold SHIFT, tap NEAREST          | Pitch lock on / off                                                          |
| Hold SHIFT, hold NEAREST for 3 s | Bluetooth pairing for 60 s _(wireless models)_                               |
| Hold NEAREST at power-on         | [V/Oct calibration](#voct-calibration): tap NEAREST to accept, SHIFT to quit |
| Hold SHIFT at power-on           | Show the [firmware version](#firmware-version) until a button is pressed     |

### LEDs

|                 | Meaning                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| **top pair**    | Output level, left and right — green, warming to amber near full scale                                            |
| **side pair**   | The tide: how much of the choir sits on each side of the stereo field (cyan)                                      |
| **lower left**  | LFO1 (amber)                                                                                                      |
| **lower right** | LFO2 (violet)                                                                                                     |
| **centre**      | The chord. Its colour walks the colour wheel as X turns. White while NEAREST is on. Dim while the pitch is locked |

The NEAREST and SHIFT buttons glow with LFO1 and LFO2, and light fully while
held. NEAREST also stays fully lit while it is on.

The LEDs run dimmer when the module is powered from USB instead of the Eurorack
bus.

---

## Jacks

```txt
  V/OCT    RESET    MIDI IN   X        Y
  PMOD     Z        INDEX     OUT L    OUT R
```

| Jack        | Range                        | What it does                                                                                                 |
| ----------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **V/OCT**   | −3…+7 V                      | 1 V/octave, added to PITCH.                                                                                  |
| **RESET**   | trigger, ≥ 1.5 V             | A rising edge restarts every oscillator and LFO at once — all 21 voices land in phase, with a bright attack. |
| **MIDI IN** | TRS, Type A or B (automatic) | See [MIDI](#midi).                                                                                           |
| **X**       | ±5 V                         | Moves X, scaled by X CV.                                                                                     |
| **Y**       | ±5 V                         | Moves Y, scaled by Y CV. **Normalled to LFO1** when nothing is patched.                                      |
| **Z**       | ±5 V                         | Moves Z, scaled by Z CV. **Normalled to LFO2** when nothing is patched.                                      |
| **INDEX**   | ±5 V                         | Added to INDEX, 0.1 of its travel per volt.                                                                  |
| **PMOD**    | ±5 V, audio rate             | Phase modulation of the whole choir at once — up to one cycle at ±5 V. AC-coupled.                           |
| **OUT L/R** | 10 Vpp                       | The stereo output.                                                                                           |

**X, Y and Z are clipped to ±5 V before their CV amount is applied**, so a
hotter signal saturates whatever the knob says. At full CV amount, ±5 V moves the
macro half its travel either way.

**PMOD** is the one audio-rate input: try an oscillator tuned to the choir's
pitch, or a multiple of it. It is cleanest with X on octaves, and grows noisy
fast on the denser chords — which can be exactly what you want.

---

## X — Chords

X moves through ten chords. Each is a set of just-intonation ratios dealt out
across the 21 voices. Between two chords every voice glides from one to the
next, so the in-between positions are chords of their own. Turn **NEAREST** on
to land exactly on one.

| Position    | Chord        | Ratios                                    |
| ----------- | ------------ | ----------------------------------------- |
| fully left  | Octaves      | 1                                         |
|             | Fifths       | 1 · 3/2                                   |
|             | Open         | 1 · 9/8 · 3/2                             |
|             | Major        | 1 · 5/4 · 3/2 — 4:5:6                     |
|             | Minor        | 1 · 6/5 · 3/2 — 10:12:15                  |
|             | Harmonic 7th | 1 · 5/4 · 3/2 · 7/4 — 4:5:6:7             |
|             | Ninth        | 1 · 9/8 · 5/4 · 3/2 · 7/4                 |
|             | Utonal       | 1 · 7/6 · 7/5 · 7/4                       |
|             | Overtones    | harmonics 8 to 15 — the overtone series   |
| fully right | Undertones   | 16/16 down to 16/9 — the undertone series |

Fully left is the place to tune from: every voice is an octave of the base pitch.

## Y — Octaves

Y decides each voice's octave — in effect, the chord's inversion and spread.

| Position    | Voicing     | Where the voices sit                        |
| ----------- | ----------- | ------------------------------------------- |
| fully left  | Sub         | at and below the base pitch, down 3 octaves |
|             | Unison      | all in one octave — a dense cluster         |
|             | Close       | two octaves                                 |
| noon        | Open        | three octaves, seven voices each            |
|             | Wide        | from an octave below to three above         |
|             | Interleaved | voices hop between registers                |
| fully right | Inverted    | Open, upside down — the low notes on top    |

The overall level stays the same whichever voicing you choose. Y changes the
shape of the choir, not its volume.

## Z and INDEX — Timbre

**INDEX** chooses one of eight wavetables. **Z** moves through the waveforms in
it. INDEX morphs smoothly from one wavetable to the next, easing onto each. All
21 voices play the same waveform, so Z and INDEX colour the whole choir at once.

| INDEX       | Wavetable | Z sweeps from…                                           |
| ----------- | --------- | -------------------------------------------------------- |
| fully left  | Choir     | a sine, gathering harmonics into a bright saw            |
|             | Hollow    | a sine to a square — odd harmonics only                  |
|             | Pulse     | a square to a narrow pulse                               |
|             | Formant   | vocal-like bursts, rising in formant                     |
|             | Fold      | a sine folded harder and harder                          |
|             | Crush     | a sine reduced to fewer and fewer steps                  |
|             | Grain     | irregular, rougher waves, with more harmonics as Z rises |
| fully right | Swell     | silence to a sine — **Z becomes a level control**        |

The level holds steady across Z on every wavetable but the last.

**Pseudo-VCA:** with INDEX fully clockwise, Z is the choir's volume — fully down
is silent. Patch an envelope into Z, turn Z CV up and Z down, and the envelope
opens and closes the drone.

**LFO glitch:** INDEX also shapes LFO1 and LFO2. Patch LFO1 (from the expander)
into INDEX and the LFO reshapes itself as it runs.

## ANIMATE — The Tide

Each of the 21 voices has its own LFO, at rates spaced so that no two ever fall
into step. Each LFO moves its voice's pitch a little, its place in the stereo
field, and its level. The voices therefore swell as they drift and travel
across the field. **ANIMATE** sets all of it at once:

- **fully down** — no detune, no movement, everything centred: a still, pure,
  perfectly tuned chord.
- **noon** — a gentle tide.
- **fully up** — up to about ±16 cents of detune, the full stereo width, and
  every LFO about three times as fast as at noon.

**LFO RATE** (SHIFT + ANIMATE) scales the speed of every LFO on top of that, from
an eighth to eight times. One end gives very slow, deep changes, and the other a
shimmer.

**LFO1 and LFO2** are the two global LFOs. Their shape comes from the current
INDEX wavetable. Their speed comes from ANIMATE and LFO RATE. They are normalled
to the Y and Z jacks and come out of the expander.

---

## The Expander

Place the optional **Alloy Expander** beside the module:

| Expander jack | On Alloy Fathom                                         |
| ------------- | ------------------------------------------------------- |
| **CV OUT 1**  | LFO1 by default, 0–5 V — see below                      |
| **CV OUT 2**  | LFO2 by default, 0–5 V — see below                      |
| **CV IN 1**   | ANIMATE — added to the knob, 0.1 of its travel per volt |
| **CV IN 2**   | LFO RATE — 1 V/octave on the rate                       |
| **MIDI OUT**  | TRS MIDI out                                            |
| **CLOCK IN**  | Sets the tempo CLOCK OUT follows                        |
| **CLOCK OUT** | 0–5 V clock — see below                                 |

Without an expander, ANIMATE and LFO RATE are still reachable by MIDI CC.

You can select **what the CV outputs carry** for each jack. Use the Alloy
Controller (under **Modulation**), VCV Rack's right-click menu, or MIDI (CC
28 and 29):

| Source   | Output, 0–5 V                                                   |
| -------- | --------------------------------------------------------------- |
| LFO 1    | The LFO normalled to Y — CV OUT 1's default                     |
| LFO 2    | The LFO normalled to Z — CV OUT 2's default                     |
| Level    | How loud the choir is, after VOLUME                             |
| Chord    | Where X sits in the chord list: 0 V at octaves, 5 V at the last |
| Tide     | The stereo drift: 0 V left, 2.5 V centre, 5 V right             |
| Velocity | The last MIDI note's velocity, held until the next              |
| Pressure | MIDI channel aftertouch                                         |
| MIDI CC  | The CC the modulation matrix follows — the mod wheel by default |
| Off      | 0 V                                                             |

The choice is stored in presets.

Alloy Fathom has no tempo of its own and syncs nothing to a clock, but the expander's
clock jacks still work beside it. **CLOCK OUT** sends the clock arriving at **CLOCK
IN** or over MIDI, or 120 BPM when neither is. You choose the division, so it can
clock the rest of the rack. Set the pulses per beat and the division in the Alloy
Controller (Settings → Expander clock) or the Serial Console (`clock in 4`,
`clock out 1/16`). The defaults are one pulse per beat in and out. Each clock jack
has an LED just above it, flashing with CLOCK IN and lighting with CLOCK OUT.

---

## MIDI

Alloy Fathom responds to **USB MIDI**, **TRS MIDI** and, on wireless models,
**Bluetooth MIDI**, all at the same time. Over USB it appears as **Alloy Fathom
MIDI** — no driver needed. The TRS input accepts both Type A and Type B.

Every parameter sends its CC when it changes — from the panel too — so a
controller or DAW always follows the module.

### Notes

**Note On** moves the whole choir, **relative to C3**: with PITCH at noon, a
key plays its own pitch. It adds to PITCH and V/OCT, so PITCH still sets where
the keyboard sits.

**Note Off does nothing**, on purpose: lifting a key must not stop the drone.

### MIDI CC Map

Every parameter, with its CC. **Value range** is the parameter in its own units.
**CC range** is what your controller sends. CC 16 (pitch) and CC 7 (volume) match
the other Alloy modules.

<!-- BEGIN GENERATED: cc-map — `make params`, do not edit by hand -->

<!-- generated from modules/alloyfathom/params.json -->

#### Pitch

| CC    | Parameter | Value range  | CC range | Description                                                         |
| ----- | --------- | ------------ | -------- | ------------------------------------------------------------------- |
| CC 16 | Pitch     | −24 … +24 st | 0–127    | Base pitch of the whole choir, in semitones from C3 (0 st, at noon) |
| CC 25 | Fine Tune | −50 … +50 ct | 0–127    | Fine tune, ±50 cents (SHIFT + PITCH)                                |

#### Voices

| CC    | Parameter  | Value range | CC range | Description                                                                |
| ----- | ---------- | ----------- | -------- | -------------------------------------------------------------------------- |
| CC 17 | X (Chord)  | 0–1         | 0–127    | The chord the voices sing — a continuous selector, octaves at the left end |
| CC 18 | Y (Octave) | 0–1         | 0–127    | Each voice's octave register — the inversion of the chord X picks          |
| CC 19 | Z (Timbre) | 0–1         | 0–127    | Waveform morph within the wavetable INDEX selects                          |
| CC 20 | Index      | 0–1         | 0–127    | Wavetable for every voice, and the waveshape of LFO1 and LFO2              |
| CC 21 | Animate    | 0–1         | 0–127    | Detunes the choir, widens the stereo field and speeds up every LFO         |

#### CV & LFO

| CC    | Parameter   | Value range    | CC range | Description                                           |
| ----- | ----------- | -------------- | -------- | ----------------------------------------------------- |
| CC 22 | X CV Amount | −1 … +1        | 0–127    | Attenuverter on the X CV input                        |
| CC 23 | Y CV Amount | −1 … +1        | 0–127    | Attenuverter on the Y CV input (LFO1 when unpatched)  |
| CC 24 | Z CV Amount | −1 … +1        | 0–127    | Attenuverter on the Z CV input (LFO2 when unpatched)  |
| CC 26 | LFO Rate    | 0.125–8 x, log | 0–127    | Speed of every LFO, as a multiplier (SHIFT + ANIMATE) |

#### Output

| CC   | Parameter | Value range | CC range | Description                 |
| ---- | --------- | ----------- | -------- | --------------------------- |
| CC 7 | Volume    | 0–1         | 0–127    | Output level (SHIFT + Y CV) |

#### Expander

| CC    | Parameter       | Value range | CC range                                                                                                                                             | Description                                 |
| ----- | --------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| CC 28 | CV Out 1 Source | —           | 0–13 = Off · 14–27 = LFO 1 · 28–41 = LFO 2 · 42–55 = Level · 56–70 = Chord · 71–84 = Tide · 85–98 = Velocity · 99–112 = Pressure · 113–127 = MIDI CC | What the expander's CV OUT 1 carries, 0–5 V |
| CC 29 | CV Out 2 Source | —           | 0–13 = Off · 14–27 = LFO 1 · 28–41 = LFO 2 · 42–55 = Level · 56–70 = Chord · 71–84 = Tide · 85–98 = Velocity · 99–112 = Pressure · 113–127 = MIDI CC | What the expander's CV OUT 2 carries, 0–5 V |

#### Modulation

| CC    | Parameter             | Value range | CC range                                                                                                               | Description                                                  |
| ----- | --------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| CC 9  | Macro                 | 0–1         | 0–127                                                                                                                  | Scales every modulation cell whose row is not locked         |
| CC 10 | Mod Row 1 Lock        | —           | 0–63 = Follow · 64–127 = Locked                                                                                        | Keeps row 1's depths clear of the macro knob                 |
| CC 11 | Mod Row 2 Lock        | —           | 0–63 = Follow · 64–127 = Locked                                                                                        | Keeps row 2's depths clear of the macro knob                 |
| CC 12 | Mod Row 3 Lock        | —           | 0–63 = Follow · 64–127 = Locked                                                                                        | Keeps row 3's depths clear of the macro knob                 |
| CC 13 | Mod Row 4 Lock        | —           | 0–63 = Follow · 64–127 = Locked                                                                                        | Keeps row 4's depths clear of the macro knob                 |
| CC 27 | MIDI CC Source        | 0–127       | 0–127                                                                                                                  | Which incoming CC number the matrix's MIDI CC source follows |
| CC 40 | Mod Row 1 Source      | —           | 0–17 = Off · 18–35 = LFO 1 · 36–53 = LFO 2 · 54–72 = Velocity · 73–90 = Pressure · 91–108 = MIDI CC · 109–127 = Offset | What drives row 1 of the matrix                              |
| CC 41 | Mod Row 2 Source      | —           | 0–17 = Off · 18–35 = LFO 1 · 36–53 = LFO 2 · 54–72 = Velocity · 73–90 = Pressure · 91–108 = MIDI CC · 109–127 = Offset | What drives row 2 of the matrix                              |
| CC 42 | Mod Row 3 Source      | —           | 0–17 = Off · 18–35 = LFO 1 · 36–53 = LFO 2 · 54–72 = Velocity · 73–90 = Pressure · 91–108 = MIDI CC · 109–127 = Offset | What drives row 3 of the matrix                              |
| CC 43 | Mod Row 4 Source      | —           | 0–17 = Off · 18–35 = LFO 1 · 36–53 = LFO 2 · 54–72 = Velocity · 73–90 = Pressure · 91–108 = MIDI CC · 109–127 = Offset | What drives row 4 of the matrix                              |
| CC 44 | Mod Col 1 Destination | —           | 0–15 = None · 16–31 = X · 32–47 = Y · 48–63 = Z · 64–79 = Index · 80–95 = Animate · 96–111 = Pitch · 112–127 = Volume  | Parameter column 1 of the matrix moves                       |
| CC 45 | Mod Col 2 Destination | —           | 0–15 = None · 16–31 = X · 32–47 = Y · 48–63 = Z · 64–79 = Index · 80–95 = Animate · 96–111 = Pitch · 112–127 = Volume  | Parameter column 2 of the matrix moves                       |
| CC 46 | Mod Col 3 Destination | —           | 0–15 = None · 16–31 = X · 32–47 = Y · 48–63 = Z · 64–79 = Index · 80–95 = Animate · 96–111 = Pitch · 112–127 = Volume  | Parameter column 3 of the matrix moves                       |
| CC 47 | Mod Col 4 Destination | —           | 0–15 = None · 16–31 = X · 32–47 = Y · 48–63 = Z · 64–79 = Index · 80–95 = Animate · 96–111 = Pitch · 112–127 = Volume  | Parameter column 4 of the matrix moves                       |
| CC 48 | Mod Depth 1×1         | −1 … +1     | 0–127                                                                                                                  | Depth of row 1 into column 1; negative inverts               |
| CC 49 | Mod Depth 1×2         | −1 … +1     | 0–127                                                                                                                  | Depth of row 1 into column 2; negative inverts               |
| CC 50 | Mod Depth 1×3         | −1 … +1     | 0–127                                                                                                                  | Depth of row 1 into column 3; negative inverts               |
| CC 51 | Mod Depth 1×4         | −1 … +1     | 0–127                                                                                                                  | Depth of row 1 into column 4; negative inverts               |
| CC 52 | Mod Depth 2×1         | −1 … +1     | 0–127                                                                                                                  | Depth of row 2 into column 1; negative inverts               |
| CC 53 | Mod Depth 2×2         | −1 … +1     | 0–127                                                                                                                  | Depth of row 2 into column 2; negative inverts               |
| CC 54 | Mod Depth 2×3         | −1 … +1     | 0–127                                                                                                                  | Depth of row 2 into column 3; negative inverts               |
| CC 55 | Mod Depth 2×4         | −1 … +1     | 0–127                                                                                                                  | Depth of row 2 into column 4; negative inverts               |
| CC 56 | Mod Depth 3×1         | −1 … +1     | 0–127                                                                                                                  | Depth of row 3 into column 1; negative inverts               |
| CC 57 | Mod Depth 3×2         | −1 … +1     | 0–127                                                                                                                  | Depth of row 3 into column 2; negative inverts               |
| CC 58 | Mod Depth 3×3         | −1 … +1     | 0–127                                                                                                                  | Depth of row 3 into column 3; negative inverts               |
| CC 59 | Mod Depth 3×4         | −1 … +1     | 0–127                                                                                                                  | Depth of row 3 into column 4; negative inverts               |
| CC 60 | Mod Depth 4×1         | −1 … +1     | 0–127                                                                                                                  | Depth of row 4 into column 1; negative inverts               |
| CC 61 | Mod Depth 4×2         | −1 … +1     | 0–127                                                                                                                  | Depth of row 4 into column 2; negative inverts               |
| CC 62 | Mod Depth 4×3         | −1 … +1     | 0–127                                                                                                                  | Depth of row 4 into column 3; negative inverts               |
| CC 63 | Mod Depth 4×4         | −1 … +1     | 0–127                                                                                                                  | Depth of row 4 into column 4; negative inverts               |

<!-- END GENERATED: cc-map -->

### Other MIDI Messages

| Message      | What it does                                                       |
| ------------ | ------------------------------------------------------------------ |
| CC 123 Panic | Forgets the last MIDI note, so PITCH and V/OCT alone set the pitch |

Alloy Fathom also supports **SysEx** for full patch backup and restore and for
its preset slots. The Alloy Controller uses it, so you never need to send it by
hand.

---

## Knob Takeover

If the Alloy Controller, MIDI or a preset changes a parameter, its panel knob
is left pointing somewhere else. **Settings → Panel → Knob takeover** in the
Alloy Controller chooses what happens when you next turn it:

- **Scale** _(default)_ moves the value smoothly from where it is and meets the
  knob at the end of its travel.
- **Pickup** waits until the knob passes the value.
- **Jump** takes over at once.

It is saved on the module, not in presets. The Alloy Flux manual describes the
three modes in more detail.

**The centre LED shows it.** While you turn a knob that is out of step with
its value, the bottom-centre LED glows amber. When the knob catches up and
takes over, it flashes green.

---

## Modulation Matrix

The matrix connects four **sources** (rows) to four **destinations** (columns), with
its own depth at every crossing. One source can move up to four destinations, and up
to four sources can move one destination. It is mostly for playing Fathom from a
keyboard, because velocity, aftertouch and the mod wheel have no other way to reach
the macros. It is also for sending the two LFOs somewhere besides Y and Z. Open it
with **Modulation** in the Alloy Controller, or in VCV Rack from the module's
right-click menu.

**Sources:**

- LFO 1 and LFO 2
- Velocity
- Pressure (channel aftertouch)
- MIDI CC (the mod wheel unless you choose another CC)
- Offset (a fixed value, see the macro below)

The two LFOs are the ones normalled to Y and Z. In the matrix they swing both
ways about the knob, as they do on Y and Z.

**Destinations:** X, Y, Z, INDEX, ANIMATE, Pitch and Volume. At full depth a
source moves a destination across its whole range — Pitch by 24 semitones. The
modulation adds to the knob, the X/Y/Z CV jacks add on top of that, and the
result stays inside the parameter's range.

**Depth** runs from −1 to +1. Negative inverts. **Macro** scales every row at
once, and each row can be locked so the macro leaves it alone. An Offset row
with the macro makes a single control that moves up to four destinations by
different amounts.

A few patches to start from:

- **Velocity → X:** harder notes reach further up the chord list.
- **Mod wheel → ANIMATE and Volume:** the wheel opens the tide and swells the
  choir together.
- **Pressure → Z:** leaning on the keys morphs the timbre.
- **LFO 1 → INDEX** at a small depth: the wavetable bank drifts with the tide.

The matrix is part of every preset. Its MIDI CCs are 9–13 and 27, and 40–63 for
the grid — see the CC map above.

---

## Randomize and Reset

The module has many parameters that can only be changed via the Alloy Controller, MIDI, or presets. For further exploration, you can randomize these parameters and discover new sounds.

**Tap SHIFT three times** to roll a new sound: the LFO rate and the modulation
matrix, which never touches the pitch or the volume. The knobs' own settings stay
where the knobs are, so the panel still tells the truth. The centre LED flashes
magenta, cyan and yellow. Some things are not rolled: the output level, MIDI settings
and anything that could leave the module silent or running away stay as they are. The
module keeps every value inside a range that still sounds. Tap three times again for
another one — there is no undo, so save a sound you like to a [preset](#presets)
first.

**Tap SHIFT twice, then hold it** to go back to the factory settings. After two
seconds the centre LED turns white: let go now to reset. It blinks white
twice, and each knob's own setting is read from where the knob is. The MIDI
channel is kept.

A tap is quick, and the three have to follow each other closely. Turning a knob
while SHIFT is down is not a tap, so using SHIFT for the ⇧ functions never adds
up to a reset by accident.

---

## Presets

The module has **twelve preset slots**, and it also remembers your current sound
by itself.

**Your current sound is kept automatically.** A few seconds after you change
something the knobs cannot show, the module notes it. Examples are a SHIFT
function, or a setting from the Alloy Controller or MIDI. There is nothing to
press and no gap in the audio when it does. At power-on it comes back, with
each knob's main function taken from where the knob sits.

### Presets from the Panel

Hold **NEAREST** for a second. The LEDs turn into a slot selector. The bottom LED
lights white to say you are choosing a preset, and the six around it show the
slots.

- **Turn Y CV** to choose a slot. It moves around the LEDs the same way the
  knob's pointer does. Slots 1–6 are in cyan, then slots 7–12 are in orange on
  the same six LEDs. A slot with a preset in it glows dimly. The chosen one is
  lit fully, and blinks if it is empty. Y CV does not change the sound while
  you do this.
- **Tap NEAREST** to load the chosen slot. Its LED blinks green once and the
  panel goes back to normal. Each knob takes over again as you move it.
  Loading an empty slot flashes it red and leaves you choosing.
- **Hold NEAREST** to save the current sound to the chosen slot. After a
  second its LED turns steady green: let go now to save. It then blinks green
  twice. Saving causes a very short gap in the audio, so do it between sounds
  rather than in the middle of one.
- **Keep holding NEAREST** to delete the preset in the chosen slot. After five
  seconds its LED turns red: let go now to delete. It then blinks red three
  times. An empty slot stays green, so holding on only saves.
- **Tap SHIFT while still holding NEAREST** to change your mind: nothing is
  saved or deleted, and you are still choosing.
- **Tap SHIFT**, or leave the panel alone for 15 seconds, to leave without
  doing anything.

### Presets in the Alloy Controller

Use the **Presets** panel in the Alloy Controller to save and load slots and to name
them. You can also export them to files, import them again, and reset them to the
factory sound. Presets store every knob and SHIFT setting, the modulation matrix and
the MIDI channel. Pitch lock, NEAREST and the last MIDI note are performance states
and are not stored.

---

## The Alloy Controller

The Alloy Controller is a free editor for Alloy modules that runs in your browser at
**[alloy.vfmod.com](https://alloy.vfmod.com)**. Use **Chrome or Edge**. Connect over
USB, or over Bluetooth on wireless models, and it shows Alloy Fathom's panel
automatically. It has every control, presets, the modulation matrix, an on-screen
keyboard, firmware updates and the Serial Console. It can be installed as an app from
the browser and then works offline. On a phone or tablet it works in Chrome on
Android, over Bluetooth with a wireless model. Browsers on iPhone and iPad cannot
connect to the module.

It also comes as a **VST3 plugin** and a standalone desktop app. In a DAW the
plugin makes every control automatable and saves the whole patch with your
project. In DAWs that send MIDI to plugins, it also plays the module from the
track's notes. It connects to the module over USB by itself, so choose the
module in the plugin rather than as the track's MIDI output. The audio still
comes from the module.

See the Alloy Flux manual for a fuller tour. Everything there applies here.

---

## A Few Things Worth Knowing

**It is digital on purpose.** The waveforms are not anti-aliased, so very high
pitches alias into glittering, inharmonic noise — patch +5 V into V/OCT with
PITCH up to hear it. In the normal range the wavetables are band-limited and
clean.

**The CV inputs are not smoothed.** A step into X is a step in the chord. If
you want a glide, slew the CV before it reaches the module — or let X's own
glide between chords do the work.

**Everything is in tune with everything.** With ANIMATE fully down, every voice
is an exact whole-number ratio of the base pitch. ANIMATE's detune is the only
thing that pulls them apart.

**RESET is a sound as well as a sync.** All 21 voices restarting in phase sum to
a bright attack — a trigger into RESET is a strike on the choir.

---

## Firmware Version

To update:

1. Connect the module by USB.
2. Open the Alloy Controller at [alloy.vfmod.com](https://alloy.vfmod.com) in
   **Chrome or Edge on a computer**.
3. Go to **Settings → Firmware**, choose a version and press **Flash**.

The first time, Chrome asks for a device — choose **RP2350 Boot** when it
appears. The update saves your current settings first, and never touches
presets and calibration.

The same page can turn the module into other **Alloy Platform** modules, and back.
Choose it in the **Module** list. Each module keeps its own presets and ignores
the other's, so export any you want to keep first.

The same firmware runs on modules built on a **Pico 2 W** and on a plain
**Pico 2**. Bluetooth MIDI switches on by itself when the board has it.

**Without Chrome or Edge:**

1. Remove the module from the rack.
2. Download the `.uf2` file from the same page.
3. Hold **BOOTSEL** on the Pico while you plug in the Pico's USB port.
4. Drag the file onto the **RP2350** drive that appears.

This also recovers a module that will not start.

---

## Updating the Firmware

To update:

1. Connect the module by USB.
2. Open the Alloy Controller at [alloy.vfmod.com](https://alloy.vfmod.com) in
   **Chrome or Edge on a computer**.
3. Go to **Settings → Firmware**, choose a version and press **Flash**.

The first time, Chrome asks for a device — choose **RP2350 Boot** when it
appears. The update saves your current settings first, and never touches
presets and calibration.

The same page can turn the module into **Alloy Flux** or **Alloy Coil**, and
back: choose it in the **Module** list. Each module keeps its own presets and
ignores the others', so export any you want to keep first.

The same firmware runs on modules built on a **Pico 2 W** and on a plain
**Pico 2**. Bluetooth MIDI switches on by itself when the board has it.

**Without Chrome or Edge:**

1. Download the `.uf2` file from the same page.
2. Hold **BOOTSEL** on the Pico while you plug in USB.
3. Drag the file onto the **RP2350** drive that appears.

This also recovers a module that will not start.

---

## V/Oct Calibration

The same two-point routine as the other Alloy modules. You need a source that
produces exactly **+1.000 V** and **+3.000 V**.

1. Hold **NEAREST** while powering the module on. The bottom-centre LED pulses
   white and the LED beside NEAREST lights white.
2. Patch **+1.000 V** into V/OCT and tap **NEAREST**. The LED beside NEAREST
   blinks while it measures, then the upper-left LED lights.
3. Patch **+3.000 V** and tap **NEAREST**. Every LED blinks white: saved.

A **red** LED beside NEAREST means the module refused the measurement, and the
routine starts again from step 2. Either the voltage moved during the
measurement, or the wrong voltage was patched. Tap **SHIFT** to leave without
saving.

Calibration belongs to the module, not the firmware: it survives resetting the
presets, a firmware update, and even switching to another Alloy module and back.

---

Voltage Foundry Modular — Alloy Fathom
