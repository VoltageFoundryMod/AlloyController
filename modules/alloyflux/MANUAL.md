# Alloy Flux — User Manual

## Dual Relation Oscillator · Stereo Voice · Eurorack

---

## What Is Alloy Flux?

Alloy Flux is a stereo oscillator that sounds rich and full with very little
patching. Plug the outputs into your mixer and you hear stereo movement,
harmonic warmth and gentle drift straight away. Add a V/OCT cable and a gate and
you have a complete, playable voice — envelope and VCA included.

The module is built around one idea: **two voices in a relationship.** Instead of
two independent oscillators, Alloy Flux gives you a **ROOT** and a **RELATION** —
the second voice is always defined relative to the first. What that relationship
means depends on the voice **mode**. It can be a simple interval, a supersaw, a
chord, an FM pair, a string ensemble, a pair of coupled oscillators, or six-voice
polyphony.

Every parameter is also a MIDI CC, over USB, TRS MIDI and — on wireless models —
Bluetooth. The **Alloy Controller** ([alloy.vfmod.com](https://alloy.vfmod.com))
gives you a visual editor, presets and firmware updates in the browser, with
nothing to install.

---

## Specs at a Glance

|             |                                                                                   |
| ----------- | --------------------------------------------------------------------------------- |
| Format      | Eurorack, 14 HP                                                                   |
| Power       | ~100 mA +12 V, ~5 mA −12 V                                                        |
| Voice modes | PAIR / CLOUD / CHORD / CASCADE / STRING / PLASMA / POLY                           |
| Knobs       | 9 — ROOT, RELATION, COLOR / SHAPE, CURVE, MOTION / DELAY, SPACE, REVERB           |
| Jacks       | 10 — V/OCT, GATE, MIDI, RELATION, COLOR / FM IN, SHAPE, MOTION, L OUT, R OUT      |
| Buttons     | 2 — MODE, SHIFT                                                                   |
| LEDs        | 7 × RGB                                                                           |
| Audio       | Stereo, 16-bit, 48 kHz                                                            |
| Effects     | Filter, chorus, delay (up to 500 ms), plate reverb                                |
| MIDI        | USB, TRS in (Type A and B), Bluetooth on wireless models. TRS out on the expander |
| Expander    | Optional 4 HP — 2 CV outputs, 2 CV inputs, MIDI out                               |

---

## Quick Start

1. Connect **L OUT** and **R OUT** to your mixer. You will hear the module
   straight away: with no gate patched it **drones**.
2. Now explore:
   - **RELATION** sets the relationship between the two voices — try a fifth
   - **MOTION** brings in drift and chorus movement
   - **SHAPE** morphs the waveform from sine to saw to pulse
   - **CURVE** shapes each note, from a pluck to a slow swell
   - **MODE** steps through the seven voice characters
3. If desired, patch a pitch CV into **V/OCT** to steer the notes and optionally
   a gate into **GATE** — or send MIDI notes.
   The first gate takes the module out of drone and it starts playing notes.

To go back to droning, hold **SHIFT** and tap **MODE**.

---

## Panel Overview

### Knobs

Nine knobs in three rows:

```txt
  ROOT      RELATION  COLOR         ← pitch and the relationship between voices
  SHAPE     CURVE     MOTION        ← timbre, envelope, animation
  DELAY     SPACE     REVERB        ← space and effects
```

RELATION is the main knob — it is the module's signature control. Every knob
has a second function under **SHIFT**. See [SHIFT
Functions](#shift-functions).

### Jacks

```txt
  V/OCT   GATE    MIDI     RELATION   COLOR
  FM IN   SHAPE   MOTION   L OUT      R OUT
```

| Jack     | Type   | Function                                                          |
| -------- | ------ | ----------------------------------------------------------------- |
| V/OCT    | Input  | Pitch, 1 V/octave                                                 |
| GATE     | Input  | Starts and releases notes                                         |
| MIDI     | Input  | TRS MIDI, Type A or B (automatic)                                 |
| RELATION | Input  | Modulates RELATION                                                |
| COLOR    | Input  | Modulates COLOR                                                   |
| FM IN    | Input  | Pitch modulation and audio-rate FM — see [FM IN](#fm-in)          |
| SHAPE    | Input  | Modulates SHAPE                                                   |
| MOTION   | Input  | Modulates MOTION                                                  |
| L OUT    | Output | Left — carries a mono mix of both sides when R OUT is not patched |
| R OUT    | Output | Right                                                             |

The modulation jacks take **±5 V**, and each one **adds to its knob**. The knob
sets where the parameter sits. The CV moves it up (positive voltage) or down
(negative) from there, and stops at the ends of the parameter's range. 5 V spans
the whole range. A +5 V envelope takes a knob at its minimum all the way up, and
a ±5 V LFO around a centred knob sweeps end to end. RELATION moves 4.8 semitones
per volt. With nothing patched the knob works on its own, and a preset or the
Alloy Controller sets it exactly as before.

To scale or invert a CV, patch it through an attenuator, or use the expander's
CV IN jacks. They reach any destination through the [modulation
matrix](#modulation-matrix), each with its own depth and polarity.

SPACE has no jack of its own. It is still a knob, a MIDI CC and a destination in
the [modulation matrix](#modulation-matrix).

### FM IN

One jack, two behaviours, split automatically at 20 Hz — you never have to
choose a mode:

- **Below 20 Hz — pitch.** Vibrato, sirens and envelope sweeps. The response is
  exponential at 0.2 octave per volt, so a ±5 V LFO bends the pitch ±1 octave. A
  chord bends as a whole without going out of tune with itself.
- **Above 20 Hz — FM.** Patch another oscillator in and you get sidebands, not a
  warble: linear FM on every voice, up to an index of about 6. Because it is
  linear, chords turn clangorous under it — which is the sound worth reaching
  for.

A steady voltage is a plain pitch offset, and an audio-rate cable is safe to
leave patched. FM IN works on MIDI notes too, and is not snapped to the scale
quantizer.

**Depth is SHIFT + ROOT (FM AMOUNT)**, which scales both halves together. It
starts at full, so the jack works as soon as you patch it. Fully anticlockwise
mutes it.

Vibrato faster than a couple of hertz comes out slightly shallower than the
0.2 V/oct figure suggests — about 6 % less at 5 Hz.

FM IN adds to the modes' own FM. COLOR is the FM depth between the module's own
oscillators in PAIR and CASCADE, and PLASMA is built on cross-modulation.
Stacking FM IN on top of CASCADE or PLASMA is where the module gets properly
wild.

### Buttons

**MODE** — tap to step to the next voice mode: PAIR → CLOUD → CHORD → CASCADE →
STRING → PLASMA → POLY → PAIR. The mode changes when you let go, so MODE can be
part of a combination without changing the mode.

**MODE, held 1 second** — opens the [presets](#presets-from-the-panel):

- Turn SPACE to choose a slot.
- Tap MODE to load it.
- Hold MODE to save to it (or for five seconds to delete it).
- Tap SHIFT to leave.



**SHIFT** — hold it and turn a knob to reach that knob's second function. See
[SHIFT Functions](#shift-functions).

**SHIFT, tapped three times** — [randomizes](#randomize-and-reset) everything
the knobs cannot show. Tap twice and hold the third tap for two seconds to
reset it all to the factory settings instead.

**SHIFT + MODE, tap** — back to [drone](#drone-mode): hold SHIFT and tap MODE.
The module drones until the next gate or MIDI note.

**SHIFT + MODE, held 3 seconds** _(wireless models)_ — makes the module
discoverable over Bluetooth for 60 seconds. Holding them this long does not also
return to drone.

| Gesture                       | Result                                                                    |
| ----------------------------- | ------------------------------------------------------------------------- |
| Tap MODE                      | Next voice mode                                                           |
| Hold MODE for 1 s             | [Presets](#presets-from-the-panel): SPACE picks, MODE loads or saves      |
| Hold SHIFT, turn a knob       | That knob's second function                                               |
| Tap SHIFT three times         | [Randomize](#randomize-and-reset) what the knobs cannot show              |
| Tap SHIFT twice, hold 2 s     | [Reset](#randomize-and-reset) to the factory settings                     |
| Hold SHIFT, tap MODE          | Back to drone                                                             |
| Hold SHIFT, hold MODE for 3 s | Bluetooth pairing for 60 s _(wireless models)_                            |
| Hold MODE at power-on         | [V/Oct calibration](#voct-calibration): tap MODE to accept, SHIFT to quit |
| Hold SHIFT at power-on        | Show the [firmware version](#firmware-version) until a button is pressed  |

---

## Voice Modes

Tap **MODE** to step through seven voice characters. The **MODE LED**, beside the
button, shows the current mode's colour, and every change is also counted out on
the LEDs (see [LED Guide](#led-guide)).

The first six modes **drone** when nothing is played, so stepping through them is
six ways of voicing a sustained sound. **POLY** comes last because it is silent
until you play a note.

RELATION and COLOR are the two mode controls. Broadly, **RELATION sets how the
voices are tuned and COLOR sets what they are made of**. The tables below say
exactly what each does in each mode.

---

### PAIR — Dual Oscillator _(default)_

![Pair Mode](images/manual/pairmode.png)

**Sound:** clean, direct and full. Two oscillators in a defined relationship.

The best starting point for most patches. Notes are monophonic: a new note takes
over from the one playing.

| Control  | Effect in PAIR                                                                  |
| -------- | ------------------------------------------------------------------------------- |
| RELATION | Interval of the second voice, in semitones (0 = unison, 7 = fifth, 12 = octave) |
| COLOR    | FM depth — low values warm the tone, high values turn it metallic               |
| MOTION   | Gentle drift between the two voices                                             |
| SPACE    | How far apart the two voices sit in the stereo field                            |

**Tips:**

- A fifth (7) is the classic starting point
- A little MOTION makes the tone breathe
- Low COLOR adds warmth without turning metallic

---

### CLOUD — Supersaw

![Cloud Mode](images/manual/cloudmode.png)

**Sound:** the big one. A seven-oscillator supersaw — huge, bright and wide,
from a barely-thickened single voice to a wall of sound.

Seven oscillators are tuned around the note and spread apart. Two knobs run it,
and they do different things: **RELATION detunes, COLOR balances.**

- **RELATION** sets the detune. Its first third is fine and subtle, where gentle
  chorusing lives. Beyond that it opens out quickly to about ±1.8 semitones.
- **COLOR** sets the level of the six outer oscillators against the centre one.
  Fully anticlockwise the centre voice carries the sound. Fully clockwise the
  outer six dominate and the stack is at its widest. It changes the character
  without moving any pitch, so set the detune you want, then decide how much of
  it to hear.

With both fully anticlockwise you get a single clean saw. Every note starts the
oscillators at random phases, so no two stabs sound quite alike.

| Control  | Effect in CLOUD                                                           |
| -------- | ------------------------------------------------------------------------- |
| RELATION | **Detune** — from unison to ±1.8 semitones                                |
| COLOR    | **Mix** — the six outer oscillators against the centre one                |
| SHAPE    | The waveform of all seven — saw is the classic, but every shape works     |
| CURVE    | The envelope of each played note                                          |
| MOTION   | Slow drift on top — keep it low, the detune already provides the movement |
| SPACE    | Stereo width, from mono to extra-wide                                     |
| FATNESS  | One sub oscillator, tuned to the lowest note held                         |

**SHAPE is not limited to saw:** a super-sine is a shimmering pad and a
super-pulse is enormous and hollow. A high-pass filter follows the played note
to keep the low end from turning muddy.

#### Playing chords in CLOUD

CLOUD plays **up to four notes at once**, and still drones when nothing is
played. Send a gate or a MIDI note and the drone steps aside for your notes.
Bring the drone back with **SHIFT + MODE** (or MIDI CC 119).

The seven oscillators are shared between the notes you hold, so each note's
stack gets narrower as you add notes:

| Notes held | Oscillators per note |
| ---------- | -------------------- |
| Drone or 1 | 7                    |
| 2          | 5                    |
| 3 or 4     | 3                    |

A single note always gets the full stack, and in a chord the chord itself
supplies the density. Every change is a smooth fade — you hear the stack
breathe, never a click. A chord is louder than one note, as on any polysynth.
The output saturates gently rather than clipping, so dense chords just round
off.

CURVE shapes each played note. The drone has no note to shape, so CURVE does
nothing to it. At long CURVE settings, released notes keep their oscillators
while they fade, so the next notes may start with a narrower stack.

> **Advanced:** the pool of oscillators and the maximum number of notes can be
> changed from the Serial Console (`cloud pool`, `cloud notes`) or, in VCV Rack,
> the right-click menu. A larger pool costs processing headroom — check `stats`
> afterwards.

**Tips:**

- The classic: saw, RELATION about a third of the way up, COLOR high
- COLOR is the expressive control — put an envelope or CV on it to open the
  stack without any pitch movement
- Keep MOTION low so the beating of the detune stays clear
- Pads: slow CURVE and some reverb. Stabs: fast CURVE, and let the random phases
  give each hit its own character

---

### CHORD — Harmonic Stack

**Sound:** a four-voice chord from a single note.

RELATION chooses the chord from eleven shapes. COLOR chooses how it is spaced.

| Control  | Effect in CHORD                                                |
| -------- | -------------------------------------------------------------- |
| RELATION | Chooses the chord (see table below)                            |
| COLOR    | **Voicing** — how the chord is spaced, from close to wide open |
| MOTION   | Each voice of the chord drifts on its own                      |
| SPACE    | Spreads the chord's voices across the stereo field             |

**Chords:**

| RELATION position | Chord      | Intervals     |
| ----------------- | ---------- | ------------- |
| 0                 | Unison     | 0, 0, 0, 0    |
| 1                 | Power      | 0, 7, 12, 19  |
| 2                 | Minor      | 0, 3, 7, 12   |
| 3                 | Major      | 0, 4, 7, 12   |
| 4                 | Sus2       | 0, 2, 7, 12   |
| 5                 | Sus4       | 0, 5, 7, 12   |
| 6                 | Major 7    | 0, 4, 7, 11   |
| 7                 | Minor 7    | 0, 3, 7, 10   |
| 8                 | Dominant 7 | 0, 4, 7, 10   |
| 9                 | Diminished | 0, 3, 6, 9    |
| 10                | Octaves    | 0, 12, 24, 36 |

**Voicings.** COLOR lifts the upper voices away from the root in whole octaves,
in six steps. Because it moves in octaves, the chord stays in tune at every
position, and turning COLOR up always opens the chord further:

| COLOR   | Voicing | Octaves added per voice | What moves                          |
| ------- | ------- | ----------------------- | ----------------------------------- |
| 0–10%   | Close   | 0, 0, 0, 0              | the chord as written                |
| 10–30%  | Lift    | 0, 0, 0, +1             | top voice up an octave              |
| 30–50%  | Open    | 0, 0, +1, +1            | top two voices up                   |
| 50–70%  | Stack   | 0, 0, +1, +2            | top voice up two octaves            |
| 70–90%  | Spread  | 0, +1, +1, +2           | everything above the root lifts     |
| 90–100% | Wide    | 0, +1, +2, +2           | the chord opens across the register |

**Tips:**

- A sample-and-hold into the RELATION jack gives random chord changes
- Hold one chord and walk COLOR through all six voicings — same harmony, six
  registers
- An envelope or slow LFO on COLOR opens and closes the chord as it plays

---

### CASCADE — FM Synthesis

**Sound:** bell-like to metallic-warm, harmonically rich, and wide.

RELATION chooses the ratio between modulator and carrier. COLOR sets how deep
the FM goes. The FM is deliberately tamed so it stays musical across the whole
range. CASCADE runs two FM voices, slightly detuned and placed left and right.
This gives it width and a gentle chorus of its own even with MOTION at zero.

| Control  | Effect in CASCADE                                                    |
| -------- | -------------------------------------------------------------------- |
| RELATION | FM ratio — steps through 1:1, 4:3, 3:2, 2:1, 5:2, 3:1                |
| COLOR    | FM depth — 0 is the plain carrier, fully clockwise is rich harmonics |
| MOTION   | Carrier and modulator drift independently                            |
| SPACE    | Width of the two FM voices                                           |

**Tips:**

- Keep MOTION above about 20 % so the FM never sounds static
- Low COLOR is subtle warmth. High COLOR is bells and metal
- Sweep RELATION slowly while playing for an evolving timbre

---

### STRING — Vintage Ensemble

**Sound:** warm, constantly moving and atmospheric, in the spirit of classic
string machines. The ensemble movement never fully stops, even at zero MOTION.

| Control  | Effect in STRING                                                   |
| -------- | ------------------------------------------------------------------ |
| RELATION | Fine detune across the four voices — from tight to a wide shimmer  |
| COLOR    | **Timbre spread** — gives each voice a slightly different waveform |
| MOTION   | Deepens the ensemble movement                                      |
| SPACE    | Width of the ensemble — very wide fully clockwise                  |

**COLOR spreads timbre, not pitch.** Each voice sits at a slightly different
point on the SHAPE morph, so the section thickens without getting wider. This
is much closer to how a real string section sounds. RELATION controls pitch
width, MOTION controls movement, and COLOR controls timbre.

**Tips:**

- Wide SPACE and a slow CURVE swell make a big string entrance
- MOTION at 30–50 % is the sweet spot for vintage character
- A touch of reverb completes the sound

---

### PLASMA — Coupled Oscillators

**Sound:** unstable. Bell-like and hollow when handled gently, clangorous in the
middle, and violent at the top — the one mode that can be made to break up.

Two oscillators modulate each other and themselves, and are combined through a
ring modulator. Because each one feeds the other, the pair behaves like one
coupled system: it rings, beats and, pushed far enough, tears itself apart. Small
moves can make big changes — that is what the mode is for.

| Control  | Effect in PLASMA                                                 |
| -------- | ---------------------------------------------------------------- |
| RELATION | **Ratio** between the two oscillators, continuous from ÷2 to ×8  |
| COLOR    | **Cross-modulation** — how hard each oscillator drives the other |
| MOTION   | **Feedback** — how hard each oscillator drives itself            |
| SHAPE    | Waveform of both — sine is the classic, saw and pulse are savage |
| SPACE    | Width of the two pairs                                           |
| FATNESS  | One sub oscillator at the root                                   |

RELATION sweeps smoothly rather than in steps — the interesting sounds live
between the tidy ratios CASCADE offers. Low COLOR with high MOTION gives a
bright, reedy tone. High COLOR with low MOTION gives ringing metallic intervals.
Both high is where it comes apart. Like CASCADE it runs two slightly detuned
pairs, left and right, and the wilder the sound gets, the wider it gets.

**Tips:**

- Start with COLOR and MOTION at zero and raise COLOR slowly — the first third
  holds the musical bell tones
- Sweep RELATION slowly with both depths at about half: the signature move
- Short CURVE plucks turn the harshest settings into percussion
- Use the filter: a resonant low-pass turns the noise back into a tone
- High MOTION produces some digital grit (aliasing), which suits the mode. For a
  cleaner sound, keep MOTION below about half

---

### POLY — True Polyphony

**Sound:** six independent voices, each with its own envelope, drift and
velocity. Each one is a pair of oscillators, so every note can carry an
interval of its own.

Each new note takes the next of six voices. A seventh note replaces the oldest.
The six voices are spread left to right across the stereo field, so a chord opens
out across the image. Every voice is equally loud wherever it sits.

**POLY plays from CV as well as MIDI.** Each gate on **GATE** starts a new voice
at the pitch on **V/OCT**. A run of gates therefore builds up a chord instead of
retriggering one voice. A released voice keeps sounding through its tail and is
only reused once it has faded, or when all six are busy. MIDI and CV share the
same six voices, so you can play both together.

| Control  | Effect in POLY                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------- |
| RELATION | The interval of each note's second oscillator, in semitones: 0 unison, 7 a fifth, 12 an octave, up to 24 |
| COLOR    | **Level** of that second oscillator — 0 is off, fully clockwise an even blend with the note              |
| MOTION   | Drift, which grows as you hold more notes                                                                |
| CURVE    | The envelope of each note                                                                                |
| SPACE    | Width of the voice spread                                                                                |
| SHAPE    | The waveform of both oscillators                                                                         |

With COLOR at zero — the default — every note is a single oscillator. Turn
COLOR up and each note you play gains a second one RELATION semitones above it.
A fifth turns every chord into a stacked-fifth chord. An octave doubles it like
a 4′ stop. Unison thickens it. The second oscillator sits a few cents sharp and
drifts on its own, so even at unison it beats rather than simply getting
louder. The overall level stays about the same as COLOR moves. MOTION stays
subtle on a single note — so you can play a line — and reaches full depth on a
six-note chord.

**Tips:**

- Sequence GATE and V/OCT and let CURVE's tail do the work: an arpeggio becomes
  a chord
- Using short triggers? Set [Gate Length](#gate-length) so each note holds for
  a fixed time
- RELATION at 7 or 12 with COLOR up: one finger plays a power chord, three
  play a cathedral
- RELATION at zero with a little COLOR gives each note a slow chorus of its own
- Play a wide chord and turn SPACE up to fan the voices out

---

## Controls Reference

### ROOT

The pitch of the whole module. V/OCT and MIDI notes add to it. At the centre, a
note plays at its own pitch. Turning ROOT transposes every note up or down by up
to four octaves, in every mode. Held POLY and CLOUD notes follow the knob as you
turn it.

**SHIFT + ROOT — FM AMOUNT:** the depth of the FM IN jack. See [FM IN](#fm-in).

### RELATION

The module's signature control. What it does depends on the mode: interval,
detune, chord, FM ratio or oscillator ratio. In POLY, it is the interval each
note carries. See each [voice mode](#voice-modes).

**SHIFT + RELATION — FILTER CUTOFF.** Fully clockwise switches the filter off.
See [Filter](#filter).

### COLOR

RELATION's partner: where RELATION sets how the voices are **tuned**, COLOR sets
what they are **made of**.

| Mode    | COLOR does                                                 |
| ------- | ---------------------------------------------------------- |
| PAIR    | **FM depth** — warmth, then bell, then metal               |
| CLOUD   | **Mix** — the six outer oscillators against the centre one |
| CHORD   | **Voicing** — six positions, close to wide                 |
| CASCADE | **FM depth**                                               |
| STRING  | **Timbre spread** across the voices                        |
| PLASMA  | **Cross-modulation** between the two oscillators           |
| POLY    | **Level** of each note's second oscillator                 |

At zero every mode is at its plainest: no FM, centre voice only, close voicing,
every voice on the same waveform, one oscillator per note.

**SHIFT + COLOR — RESONANCE** of the filter.

### SHAPE

A continuous waveform morph:

```txt
Fully anticlockwise ─────────────────────────── Fully clockwise
  Sine    Triangle     Saw     Pulse    Hollow Pulse
```

**SHIFT + SHAPE — FATNESS:** a square-wave sub oscillator, one or two octaves
below (choose which in the Alloy Controller). It is balanced across the modes,
so the same setting adds the same weight whether one or six voices are playing.

### CURVE

The envelope and VCA — no external envelope is needed:

- **Fully anticlockwise to about 20 %:** pluck — a short, fixed-length blip
  that does not depend on how long the gate is held
- **About 20 % to 40 %:** the note decays partway, then holds while the gate is
  high
- **Centre:** natural attack, medium decay, holds while the gate is high
- **Fully clockwise:** swell — slow attack and long sustain, for pads

**SHIFT + CURVE — CURVE TIME:** stretches or compresses the whole envelope.

For a classic four-stage envelope, switch the envelope type to **ADSR** in the
Alloy Controller (or CC 81). Attack, Decay, Sustain and Release then replace
CURVE.

### MOTION

All of the module's animation at once: drift, ensemble movement and stereo
motion. At zero the sound is steady. Fully clockwise it breathes and moves.

**SHIFT + MOTION — DRIFT SPEED:** how quickly the drift wanders.

### SPACE

Stereo width. Fully anticlockwise is mono. Fully clockwise spreads the voices as
wide as they go. Every mode responds. STRING responds the most.

**SHIFT + SPACE — VOLUME:** the output level.

### DELAY

How much delay you hear. **Fully clockwise freezes the delay** — see
[Delay](#delay).

**SHIFT + DELAY — DELAY TIME.**

### REVERB

How much reverb you hear.

**SHIFT + REVERB — REVERB SIZE.** Fully clockwise freezes the reverb — see
[Reverb](#reverb).

---

## SHIFT Functions

Hold **SHIFT** and turn a knob to reach its second function. The SHIFT LED lights
white while you hold it.

| Knob     | Knob alone                           | SHIFT + knob                              |
| -------- | ------------------------------------ | ----------------------------------------- |
| ROOT     | Pitch                                | **FM AMOUNT** — FM IN depth               |
| RELATION | Interval / detune / chord / ratio    | **FILTER CUTOFF** — fully up = filter off |
| COLOR    | Timbre, per mode                     | **RESONANCE**                             |
| SHAPE    | Waveform                             | **FATNESS** — sub oscillator              |
| CURVE    | Envelope shape                       | **CURVE TIME** — envelope time scale      |
| MOTION   | Drift and movement                   | **DRIFT SPEED**                           |
| DELAY    | Delay amount — fully up = **freeze** | **DELAY TIME**                            |
| SPACE    | Stereo width                         | **VOLUME**                                |
| REVERB   | Reverb amount                        | **REVERB SIZE** — fully up = **freeze**   |

### The end of the knob

Three controls do one extra thing in the last few degrees of their travel, so
the moves you make in the moment need no menu:

- **SHIFT + RELATION fully up** switches the filter off — which is how the module
  starts. Turn it down and the filter comes on.
- **DELAY fully up** freezes the delay.
- **SHIFT + REVERB fully up** freezes the reverb.

Everywhere else on those knobs, the full range is still there.

---

## Effects

The effects run in this order:

```txt
voices → envelope → filter → chorus → delay → reverb → output
```

In the Alloy Controller's **FX Chain** section you can move the filter after the
chorus, and the delay after the reverb.

### Filter

A multimode filter: **low-pass, high-pass, band-pass or notch**, with two
characters — a clean state-variable filter (**SVF**) or a warmer 4-pole
**Ladder**.

- **Cutoff** is SHIFT + RELATION, **Resonance** is SHIFT + COLOR.
- The filter starts **off**. Turn SHIFT + RELATION down from the top and it
  switches on — in low-pass the first time, and afterwards in whichever mode you
  used last. Turn it back up to the top to bypass it.
- Choose the mode and character in the Alloy Controller (Filter section) or by
  MIDI (CC 76 and CC 77).

### Chorus

A classic ensemble chorus with three settings — **I**, **II** and **I+II** — or
off. It is on (I+II) by default. Choose it in the Alloy Controller (Animation
section) or with CC 93.

### Delay

A stereo delay of up to 500 ms.

- **DELAY** sets how much you hear. **SHIFT + DELAY** sets the time.
- **Feedback** is in the Alloy Controller (Delay section) or CC 87.
- **Sync** locks the time to the tempo — see [Clock](#clock).
- **Freeze:** turn DELAY fully clockwise and whatever is in the delay repeats
  forever at full level while new sound stays dry. Turn it back down to release
  it. Freeze is also a button in the Alloy Controller and CC 36.

### Reverb

A lush plate reverb.

- **REVERB** sets how much you hear. **SHIFT + REVERB** sets the size.
- **Damping** and the tail's gentle modulation (**Mod Rate**, **Mod Depth**)
  are in the Alloy Controller's Reverb section.
- **Freeze:** turn SHIFT + REVERB fully clockwise and the tail holds
  indefinitely. Also CC 114.

A freeze set from MIDI or the Alloy Controller shows on the knob as "fully up".
The knob waits until you move it, then takes over again.

---

## Playing the Module

### Drone Mode

In drone mode the voices sound continuously, with no gate needed — ideal for
ambient playing and held textures. The module **starts in drone mode** and leaves
it when the first gate or MIDI note arrives.

- **Back to drone:** hold SHIFT and tap MODE. The SHIFT LED breathes a warm
  white while droning.
- In drone mode, V/OCT and MIDI notes change the pitch without restarting the
  envelope.
- MIDI CC 119 also returns the module to drone.

### Glide

Glide makes each new note slide from the previous one — the classic lead and
bass effect. Turn it on and set its time (up to 2 seconds) in the Alloy
Controller's Animation section. You can also use CC 65 (on/off) and CC 5
(time).

Glide works in PAIR, CHORD, CASCADE, STRING and on CLOUD's drone. In POLY and on
CLOUD's played notes, each voice has its own pitch and glide does not apply.

### Gate Length

Normally a note lasts as long as the gate is high. Set **Gate Length** above
zero and every gate becomes a trigger: each note then lasts that fixed time,
however short or long the gate was. Range 0–2000 ms. 0 (the default) follows the
gate.

This is made for POLY: feed it a sequence of short triggers with a slow CURVE and
an arpeggio builds itself into a sustained chord. In the other modes there is
only one voice to hold, so it makes no difference.

Set it in the Alloy Controller (Envelope → Gate) or with CC 85.

### Scale Quantizer and Transpose

The quantizer snaps incoming MIDI notes to a scale: notes outside the scale move
to the nearest note in it (ties go up). Choose one of these scales, or Chromatic
to turn it off:

- Major, Natural Minor, Harmonic Minor, Melodic Minor
- Pentatonic Major, Pentatonic Minor, Blues
- Dorian, Phrygian, Lydian, Mixolydian, Locrian
- Whole Tone and Diminished



**Transpose** shifts incoming MIDI notes by up to ±24 semitones. It is applied
before quantizing, so the transposed notes still land in the scale.

Both are in the Alloy Controller's Voice section (**Quantize**). You can
also use CC 103 (scale) and CC 104 (transpose). For CC 104, the CC value is
the offset + 24, so 24 is no transposition.

The scale also applies to the modulation matrix's **Pitch** destination.

### Velocity

MIDI velocity sets each note's level. To play every note at the same level, turn
velocity response off in the Alloy Controller (Envelope → Velocity) or send
CC 102 below 64.

---

## Knob Takeover

You can play Alloy Flux from its panel and from the Alloy Controller, a DAW or a
MIDI controller at the same time. Whatever changes a parameter, the Alloy
Controller shows it.

Only a panel knob can be out of step, because it cannot move itself. If the
Alloy Controller sets SHAPE to 80 % while the knob sits at 20 %, the knob is no
longer telling the truth. What happens when you then turn it is selectable:

- **Scale** _(default)_ — the value moves as soon as the knob does, in the same
  direction. It meets the knob exactly at either end of its travel. No jump and
  no dead zone.
- **Pickup** — the knob does nothing until it passes the current value, then
  takes over. No jump, but it can feel dead for a while.
- **Jump** — the value jumps to the knob as soon as it moves.

A knob has to move a little to count as touched, so vibration never steals
control. Choose the mode in the Alloy Controller under **Settings → Panel →
Knob takeover**, or in the Serial Console with `pot takeover scale`,
`pot takeover pickup` or `pot takeover jump`. It is saved on the module, not in
presets, so loading a preset never changes how the knobs behave.

**The centre LED shows it.** While you turn a knob that is out of step with
its value, the bottom-centre LED glows amber. When the knob catches up and
takes over, it flashes green.

At power-on the module comes back the way you left it, and the panel wins.
Every knob's main function starts from where the knob sits. Everything the
knobs cannot show comes back from before: the voice mode, every SHIFT function,
and anything you set from the Alloy Controller or over MIDI. See
[Presets](#presets).

---

## LED Guide

### LED Positions

Seven RGB LEDs, in four tiers:

```txt
 VOICE L  ·  ·  ·  VOICE R     ← voice activity
MOD L  ·  ·  ·  ·  ·  MOD R    ← MOTION and COLOR
     MODE   ·   SHIFT          ← mode colour / SHIFT and drone
         ·  CENTRE  ·          ← heartbeat
```

The MODE LED sits beside the MODE button and the SHIFT LED beside the SHIFT
button.

### MODE — the current mode

Always shows the current mode as a steady colour. When you change mode, a white
flash ripples out from the centre, and then the LEDs **count the mode out**.
They light one after another around the panel, and the number left lit is the
mode's position in the cycle.

```txt
      LED1  ·  ·  ·  LED7          the count runs LED1 → LED2 → LED3 → …
     LED2  ·  ·  ·  ·  LED6        anticlockwise from the upper left
        LED3  ·   LED5
            ·  LED4  ·
```

| Mode    | LEDs lit | Colour              |
| ------- | -------- | ------------------- |
| PAIR    | 1        | Soft white          |
| CLOUD   | 2        | Cyan                |
| CHORD   | 3        | Amber               |
| CASCADE | 4        | Magenta             |
| STRING  | 5        | Purple              |
| PLASMA  | 6        | Hot red             |
| POLY    | 7        | Lime / yellow-green |

So you can read the mode by its colour if you know it, or count the LEDs if you
don't. The count takes about a second, then the panel returns to normal.

### VOICE L and VOICE R — voice activity

The top pair breathes with the sound in every mode — bright on the attack,
fading on the release.

| Mode    | VOICE L                    | VOICE R                            |
| ------- | -------------------------- | ---------------------------------- |
| PAIR    | Warm red — envelope level  | Cool blue — relation depth         |
| CLOUD   | Cyan — centre voice        | Cyan/blue — detune spread          |
| CHORD   | Amber — root envelope      | Dimmer amber — interval spread     |
| CASCADE | Magenta — carrier activity | Brighter magenta — modulator depth |
| STRING  | Purple — slow drift        | Purple — offset phase              |
| PLASMA  | Hot red — first oscillator | Hot red — oscillator ratio         |
| POLY    | Warm red — voices sounding | Cool blue — RELATION's interval    |

### MOD L and MOD R — movement

The upper-middle pair, in the mode's colour: **MOD L follows MOTION, MOD R
follows COLOR.** Brighter means more. With MOTION at zero and nothing
modulating, both are dark.

### SHIFT — SHIFT and drone

| State              | Colour     | Pattern           |
| ------------------ | ---------- | ----------------- |
| Normal             | Off        | Dark              |
| SHIFT held         | White      | Steady while held |
| Drone mode         | Warm white | Slow breathe      |
| Drone + SHIFT held | White      | Brighter          |
| Calibration        | White      | Slow pulse        |

### CENTRE — heartbeat

The bottom LED is the module's pulse. If you learn only one LED, learn this one:
it tells you whether the module is doing something.

| State                | Colour      | Pattern                                |
| -------------------- | ----------- | -------------------------------------- |
| MOTION at 0, silent  | Off         | Dark                                   |
| MOTION above 0       | Green       | Pulses at the drift rate               |
| Note playing         | White       | Bright on the attack, fades with CURVE |
| Drone, no MOTION     | Dim green   | Very slow breathe                      |
| CASCADE              | Dim magenta | Pulses with the FM depth               |
| STRING, heavy chorus | Dim purple  | Slow movement                          |

The LEDs run dimmer when the module is powered from USB instead of the Eurorack
bus.

---

## The Expander

An optional 4 HP companion, connected with a 20-pin ribbon cable.

| Jack             | What it does                                                      |
| ---------------- | ----------------------------------------------------------------- |
| **CV OUT 1 / 2** | 0–5 V, following what the voice is doing                          |
| **CV IN 1 / 2**  | Sources for the modulation matrix, ±5 V                           |
| **MIDI OUT**     | TRS MIDI, Type A                                                  |
| **USB**          | USB-C on the front panel — the same connection as the Pico's port |
| **CLOCK IN**     | A clock from the rack — the module follows its tempo              |
| **CLOCK OUT**    | 0–5 V clock at the module's tempo, a beat by default              |

There is nothing to set up: the module notices the expander as soon as it is
connected, and notices when it is removed.

The **USB** port gives you the module's USB connection without reaching behind
the rack. USB MIDI, the Alloy Controller, the Serial Console and firmware
updates all work through it. It carries data only — the module is still powered
by the rack, and nothing is drawn from the computer. The module does not provide
power to external devices like MIDI controllers or devices.

> ⚠️ **Use one USB port at a time.** The panel USB and the Pico's own USB port
> are the same connection. Never plug a cable into both at once.

### Clock In and Clock Out

**CLOCK IN** takes a clock from the rest of your rack. The module follows its
tempo the way it follows MIDI clock: everything synced to the tempo locks to it.
By default each pulse is one beat (1 PPQN). Choose 2, 4 or 24 pulses per beat to
match your clock. While MIDI clock is arriving it takes precedence, and CLOCK IN
is ignored until it stops — two clocks are never mixed.

**CLOCK OUT** sends the module's tempo to the rack as a 0–5 V clock. The tempo is
the clock arriving at CLOCK IN or over MIDI, or the **Tempo** setting when
neither is. The module can therefore be the master clock with nothing patched in.
By default it ticks once a beat. You can also set any division from 4 bars to
1/32, triplet or dotted, or Off. It goes quiet when your DAW sends Stop and
restarts on Start or Continue.

Two Alloys chain out of the box: CLOCK OUT of one into CLOCK IN of the next,
both at their defaults.

Set both in the **Alloy Controller** (Settings → Expander clock) or the Serial
Console (`clock in 4`, `clock out 1/16`). They are saved on the module, not in
presets. In VCV Rack they are on the expander's right-click menu.

Each clock jack has an LED just above it. The one over CLOCK IN flashes white on
each pulse. The one over CLOCK OUT lights amber while the jack is high.

### CV Outputs

A voice already contains more movement than it lets out. Notes drift as you hold
them, the stereo image wanders, and the reverb keeps moving after you stop
playing. The expander CV outs can carry these parameteters:

Each output follows one source:

| Source       | What it follows                                                       |
| ------------ | --------------------------------------------------------------------- |
| **Envelope** | The envelope — rises with the attack, falls with the release          |
| **Drift**    | The pitch wander that keeps held notes alive. Needs MOTION above zero |
| **Follower** | The level of the actual output, delay and reverb tails included       |
| **Pan**      | The stereo balance as it moves                                        |
| **Gate**     | High while anything is sounding                                       |
| **Random**   | A new random value on every note                                      |
| **LFO**      | The internal [LFO](#lfo)                                              |
| **Flow**     | A blend of everything, always moving — see below                      |
| **Velocity** | How hard the last note was played                                     |
| **Pressure** | Channel pressure (aftertouch)                                         |
| **MIDI CC**  | A CC you choose — the mod wheel by default                            |
| **Off**      | 0 V                                                                   |

By default CV OUT 1 is **Follower** and CV OUT 2 is **Flow**. One reacts to what
you play, and one moves whether you play or not.

Choose the sources in the Alloy Controller, with CC 20 and CC 23, in the Serial
Console (`cvout 1 follow`), or in VCV Rack's right-click menu. They are saved
with the preset.

**Flow** is movement you did not have to design. It blends three slow waves,
whose speeds come from SHAPE, COLOR and RELATION, with what the voice is doing.
They run at unrelated speeds, so the result never quite repeats — and turning a
knob changes the _shape_ of the modulation, not only its depth. CURVE sets how
much it follows the sound, and DRIFT SPEED (SHIFT + MOTION) how smooth it is.

A cable from a CV OUT back into one of the module's own inputs is the simplest
patch. Follower into SHAPE opens the timbre as the sound blooms. Flow into
MOTION makes the drift breathe. The modulation matrix does the same without a
cable.

---

## Modulation Matrix

A 4 × 4 grid inside the module — **no expander needed.** Four **sources** (rows)
against four **destinations** (columns), with its own depth at every crossing.
One source can drive four destinations at four depths, and one destination can
take up to four sources.

**Destinations:** Shape, Color, Motion, Relation, Space, Curve, FM Amount, Delay
Mix, Reverb Mix, Cutoff, Resonance, Delay Feedback, Reverb Size and Pitch.

**Sources:** everything the CV outputs offer, plus **Offset** (a fixed value,
see the Macro below). With the expander, there are also **CV In 1** and **CV
In 2**.

Two destinations behave specially:

- **Cutoff** moves in octaves rather than in hertz. Full depth sweeps the
  filter's whole range from wherever the knob is, and a small depth sounds the
  same at any cutoff.
- **Pitch** moves in whole notes, snapped to the selected scale, up to two
  octaves either way. With a scale chosen, the modulation always lands in key.
  Choose Chromatic for plain semitones. In POLY and CLOUD every held note moves,
  each snapped into the scale on its own, so a chord stays in key as it moves.

**Depth** runs from −1 to +1. Negative inverts. Modulation is added to where the
knob is, and a column's cells add together, always staying within the
parameter's range.

**Where to set it:**

| Where            | How                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Alloy Controller | **Modulation** in the toolbar — drag a cell to set a depth, double-click to clear              |
| Serial Console   | `mod` shows the grid. Examples: `mod src 1 lfo`, `mod dst 1 pitch`, `mod 1 1 0.5`, `mod clear` |
| VCV Rack         | Right-click → **Modulation matrix**                                                            |
| MIDI             | CC 40–43 sources, CC 44–47 destinations, CC 48–63 the sixteen depths                           |

The whole matrix, the LFO and the CV output choices are saved with the preset.

### The Macro

One control over the whole grid: it scales every depth at once. Put **Offset**
on a row and send it to four destinations. The macro then becomes a single
performance control: one twist, four parameters, each at its own depth.

A row can opt out with the **padlock** beside its source: the macro then moves
everything else and leaves that row alone. The number in a cell is always the
depth you set. The bar under it shows what the macro is making of it. **1.00** is
neutral, and is the default.

In the Alloy Controller the macro is the dial in the grid's corner. It is also
CC 9, with CC 10–13 as the four row locks.

### MIDI as a Source

**Velocity**, **Pressure** and **MIDI CC** describe your playing rather than the
voice:

- **Velocity into Cutoff** — play harder, the filter opens
- **Pressure into Motion or FM Amount** — lean on a held key to push the sound
- **The mod wheel into three destinations** — a performance macro

**MIDI CC** follows one CC number you choose — the mod wheel (CC 1) by default.
Set it under the grid in the Alloy Controller, with `mod cc <number>`, or with
CC 21.

Two things to know:

- The chosen CC keeps its normal job too. CC 1 is also MOTION, so the mod wheel
  moves MOTION _and_ feeds the matrix. Pick an unused CC if you want it to do
  only one thing.
- The Velocity source is always the note's velocity, even when velocity response
  is turned off.

### LFO

One free-running LFO, for the matrix and the CV outputs.

| Setting      | Range                               |
| ------------ | ----------------------------------- |
| **Rate**     | 0.02–20 Hz                          |
| **Shape**    | Triangle, Saw ↑, Saw ↓, Square, S&H |
| **Mode**     | Free, Reset, Stall, One-Shot        |
| **Polarity** | Unipolar (0…1) or Bipolar (−1…+1)   |

**Mode** decides what a note does to it:

- **Free** ignores notes.
- **Reset** restarts the cycle on each note.
- **Stall** freezes the LFO while a note is held.
- **One-Shot** runs a single cycle per note, which makes a second envelope.

**Polarity** matters for the matrix. A unipolar LFO only ever adds to a knob. For
vibrato, or a filter wobble that does not also raise the cutoff, choose
**bipolar** so it swings either side of where the knob sits. Polarity affects the
matrix only. The CV output jacks are always 0–5 V.

The LFO can also lock to the tempo — see [Clock](#clock).

Set it in the Alloy Controller's **Modulation** overlay, in VCV Rack's
right-click menu, or in the Serial Console:

```txt
mod lfo                          show the settings
mod lfo 2.0 tri oneshot bi       rate, shape, mode and polarity
```

---

## MIDI

Alloy Flux responds to **USB MIDI**, **TRS MIDI** and, on wireless models,
**Bluetooth MIDI**, all at the same time. Over USB it appears as a standard MIDI
device — no driver needed. The TRS input accepts both Type A and Type B.

**Channel:** omni (all channels) by default. Set a channel in the Alloy
Controller's Settings, or with CC 110.

Every parameter sends its CC when it changes — from the panel too — so a DAW or
controller always follows the module.

### Bluetooth (wireless models)

Hold **SHIFT** and hold **MODE** for 3 seconds to make the module discoverable
for 60 seconds. There is no PIN. Then connect from the Alloy Controller (Chrome
or Edge, on a computer or an Android phone) or from any app that speaks Bluetooth
MIDI.

### Notes

| Message            | Action                                                                      |
| ------------------ | --------------------------------------------------------------------------- |
| Note On            | Sets the pitch and starts the envelope                                      |
| Note Off           | Releases the envelope                                                       |
| Pitch Bend         | ±2 semitones                                                                |
| Program Change 1–7 | Voice mode: 1 PAIR, 2 CLOUD, 3 CHORD, 4 CASCADE, 5 STRING, 6 PLASMA, 7 POLY |

### Clock

Alloy Flux follows **MIDI clock** from USB, TRS or Bluetooth — whichever is
sending it — or a clock patched into the expander's **CLOCK IN**. Three settings use it (Alloy Controller → Modulation and the Delay
section, VCV Rack's **Clock** menu, or CC):

| Setting        | CC    | What it does                                                                                           |
| -------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| **Tempo**      | CC 33 | 40–240 BPM, used when no clock (MIDI or CLOCK IN) is arriving — so sync works with nothing connected   |
| **LFO Sync**   | CC 34 | Off, or a note length: the LFO runs one cycle per division. In **Free** mode it also locks to the beat |
| **Delay Sync** | CC 35 | Off, or a note length: replaces the delay time with that division of the tempo                         |

Divisions: 4 bars, 2 bars, 1 bar, 1/2, 1/4, 1/8, 1/16, 1/32, and triplet (T) and
dotted (D) 1/4, 1/8 and 1/16.

- When MIDI clock stops, its **last tempo is held**, so stopping your DAW does not
  change your delay times. Moving the Tempo setting takes over again.
- **Start, Stop, Continue and Song Position** are followed, so a synced LFO
  starts on the downbeat. A clock that never sends Start still sets the tempo.
- In Reset, Stall and One-Shot modes the LFO runs at the synced rate but keeps
  its own behaviour on notes.
- The delay's maximum is 500 ms, which caps long divisions at slow tempos. A
  quarter note fits from 120 BPM up, an eighth from 60 BPM.
- **Clock out:** the expander's **CLOCK OUT** sends the tempo to the rack (see
  The Expander). For MIDI gear, use the Serial Console. `din clock on` sends
  clock arriving over USB or Bluetooth out of the TRS MIDI OUT. `din thru on`
  passes TRS MIDI IN straight through to it.

### MIDI CC Map

Every parameter, with its CC. **Value range** is the parameter in its own units.
**CC range** is what your controller sends.

<!-- BEGIN GENERATED: cc-map — `make params`, do not edit by hand -->

<!-- generated from modules/alloyflux/params.json -->

#### Voice

| CC     | Parameter          | Value range  | CC range                                                                                                                                                                                                                                                          | Description                                                                                          |
| ------ | ------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| CC 103 | Input Quantization | —            | 0 = Chromatic (off) · 1 = Major · 2 = Natural Minor · 3 = Harmonic Minor · 4 = Melodic Minor · 5 = Pentatonic Maj · 6 = Pentatonic Min · 7 = Blues · 8 = Dorian · 9 = Phrygian · 10 = Lydian · 11 = Mixolydian · 12 = Locrian · 13 = Whole Tone · 14 = Diminished | Quantize incoming pitch to a scale                                                                   |
| CC 104 | Transpose          | −24 … +24 st | 0–48                                                                                                                                                                                                                                                              | Semitone offset applied to incoming notes before they are quantized; the CC value is the offset + 24 |
| CC 115 | Voice Mode         | —            | 0–17 = Pair · 18–35 = Cloud · 36–53 = Chord · 54–71 = Cascade · 72–89 = String · 90–107 = Plasma · 108–127 = Poly                                                                                                                                                 | Switch voice mode                                                                                    |

#### Oscillator

| CC     | Parameter  | Value range  | CC range                        | Description                                                                                                                                                                                        |
| ------ | ---------- | ------------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CC 16  | Root       | −48 … +48 st | 0–127                           | Root pitch, in semitones relative to A4 (440 Hz)                                                                                                                                                   |
| CC 78  | Shape      | 0–1          | 0–127                           | Waveform morph, sine → hollow pulse                                                                                                                                                                |
| CC 84  | Fatness    | 0–1          | 0–127                           | Sub oscillator level                                                                                                                                                                               |
| CC 90  | Sub Octave | —            | 0–63 = −1 Oct · 64–127 = −2 Oct | Sub oscillator octave below root                                                                                                                                                                   |
| CC 92  | Color      | 0–1          | 0–127                           | Second mode control — FM depth in PAIR/CASCADE, supersaw mix in CLOUD, chord voicing in CHORD, timbre spread in STRING, cross-modulation in PLASMA, level of each note's second oscillator in POLY |
| CC 94  | Relation   | 0–24 st      | 0–127                           | Interval of the RELATION voice above ROOT                                                                                                                                                          |
| CC 105 | FM Amount  | 0–1          | 0–127                           | Depth of the FM IN jack — scales both its slow pitch half and its audio-rate phase-modulation half. Not the same control as COLOR, which is the internal FM index in PAIR and CASCADE              |

#### Animation

| CC    | Parameter   | Value range | CC range                 | Description                                 |
| ----- | ----------- | ----------- | ------------------------ | ------------------------------------------- |
| CC 1  | Motion      | 0–1         | 0–127                    | Drift and chorus depth together (mod wheel) |
| CC 5  | Glide Time  | 0–2 s       | 0–127                    | Portamento slide time                       |
| CC 65 | Glide       | —           | 0–63 = Off · 64–127 = On | Enable portamento between notes             |
| CC 89 | Drift Speed | 0.001–0.1   | 0–127                    | Rate at which drift glides between targets  |

#### Envelope

| CC     | Parameter              | Value range | CC range                                   | Description                                          |
| ------ | ---------------------- | ----------- | ------------------------------------------ | ---------------------------------------------------- |
| CC 71  | Curve                  | 0–1         | 0–127                                      | Envelope shape, pluck → swell (AR mode)              |
| CC 72  | Release                | 0.001–8 s   | 0–127                                      | ADSR release time                                    |
| CC 73  | Attack                 | 0.001–4 s   | 0–127                                      | ADSR attack time                                     |
| CC 81  | Type                   | —           | 0–63 = AR · 64–127 = ADSR                  | Envelope generator — two-stage AR or four-stage ADSR |
| CC 82  | Decay                  | 0.001–4 s   | 0–127                                      | ADSR decay time                                      |
| CC 83  | Sustain                | 0–1         | 0–127                                      | ADSR sustain level                                   |
| CC 85  | Gate Length            | 0–2000 ms   | 0–127                                      | GATE note length; 0 follows the incoming gate        |
| CC 88  | Time Scale             | 0.25–4×     | 0–127                                      | Scales the whole envelope's timing                   |
| CC 102 | MIDI Velocity Response | —           | 0–63 = Fixed · 64–127 = Velocity-sensitive | Whether MIDI velocity scales volume                  |

#### Filter

| CC    | Parameter | Value range      | CC range                                                             | Description                                         |
| ----- | --------- | ---------------- | -------------------------------------------------------------------- | --------------------------------------------------- |
| CC 74 | Cutoff    | 20–16000 Hz, log | 0–127                                                                | Filter cutoff frequency                             |
| CC 75 | Resonance | 0–1              | 0–127                                                                | Filter resonance                                    |
| CC 76 | Mode      | —                | 0–25 = Off · 26–50 = LP · 51–76 = HP · 77–101 = BP · 102–127 = Notch | Filter response, or Off to bypass the filter        |
| CC 77 | Algorithm | —                | 0–63 = SVF · 64–127 = Ladder                                         | Filter algorithm — Cytomic SVF or OTA 4-pole ladder |

#### FX Chain

| CC    | Parameter       | Value range | CC range                                 | Description                               |
| ----- | --------------- | ----------- | ---------------------------------------- | ----------------------------------------- |
| CC 79 | Filter Position | —           | 0–63 = Pre-Chorus · 64–127 = Post-Chorus | Where the filter sits in the effect chain |
| CC 80 | Delay Position  | —           | 0–63 = Pre-Reverb · 64–127 = Post-Reverb | Where the delay sits in the effect chain  |

#### Output

| CC   | Parameter            | Value range | CC range | Description                                      |
| ---- | -------------------- | ----------- | -------- | ------------------------------------------------ |
| CC 7 | Volume               | 0–1         | 0–127    | Master output level                              |
| CC 8 | Space (Stereo Width) | 0–2         | 0–127    | Stereo width — 0 is mono, 1 normal, 2 hyper-wide |

#### Chorus

| CC    | Parameter | Value range | CC range                                            | Description                 |
| ----- | --------- | ----------- | --------------------------------------------------- | --------------------------- |
| CC 93 | Mode      | —           | 0–31 = Off · 32–63 = I · 64–95 = II · 96–127 = I+II | Juno-style chorus character |

#### Reverb

| CC     | Parameter | Value range | CC range | Description                   |
| ------ | --------- | ----------- | -------- | ----------------------------- |
| CC 91  | Wet       | 0–1         | 0–127    | Reverb wet send level         |
| CC 112 | Mod Speed | 0.1–4       | 0–127    | Reverb LFO rate multiplier    |
| CC 113 | Mod Depth | 0–1         | 0–127    | Reverb LFO depth              |
| CC 117 | Size      | 0–1         | 0–127    | Plate size / decay time       |
| CC 118 | Damping   | 0–1         | 0–127    | Reverb high-frequency damping |

#### Delay

| CC    | Parameter    | Value range | CC range                                                                                                                                                                                                                                  | Description                                                  |
| ----- | ------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| CC 35 | Delay Sync   | —           | 0–7 = Off · 8–15 = 4 bars · 16–23 = 2 bars · 24–31 = 1 bar · 32–39 = 1/2 · 40–47 = 1/4 · 48–55 = 1/8 · 56–63 = 1/16 · 64–71 = 1/32 · 72–79 = 1/4 T · 80–87 = 1/8 T · 88–95 = 1/16 T · 96–103 = 1/4 D · 104–111 = 1/8 D · 112–127 = 1/16 D | Sets the delay time to a division of the tempo               |
| CC 36 | Delay Freeze | —           | 0–63 = Off · 64–127 = On                                                                                                                                                                                                                  | Holds what is in the delay forever; new input stops entering |
| CC 86 | Time         | 10–500 ms   | 0–127                                                                                                                                                                                                                                     | Delay time                                                   |
| CC 87 | Feedback     | 0–0.95      | 0–127                                                                                                                                                                                                                                     | Delay feedback amount                                        |
| CC 95 | Mix          | 0–1         | 0–127                                                                                                                                                                                                                                     | Delay wet level                                              |

#### Expander

| CC    | Parameter       | Value range | CC range                                                                                                                                                                                               | Description                                       |
| ----- | --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| CC 20 | CV Out 1 Source | —           | 0–9 = Off · 10–19 = Envelope · 20–29 = Drift · 30–39 = LFO · 40–49 = Follower · 50–59 = Pan · 60–69 = Gate · 70–79 = Random · 80–89 = Flow · 90–99 = Velocity · 100–109 = Pressure · 110–127 = MIDI CC | What the expander's first CV output jack follows  |
| CC 23 | CV Out 2 Source | —           | 0–9 = Off · 10–19 = Envelope · 20–29 = Drift · 30–39 = LFO · 40–49 = Follower · 50–59 = Pan · 60–69 = Gate · 70–79 = Random · 80–89 = Flow · 90–99 = Velocity · 100–109 = Pressure · 110–127 = MIDI CC | What the expander's second CV output jack follows |

#### Modulation

| CC    | Parameter             | Value range     | CC range                                                                                                                                                                                                                                                                            | Description                                                                          |
| ----- | --------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| CC 9  | Macro                 | 0–1             | 0–127                                                                                                                                                                                                                                                                               | Scales every modulation cell whose row is not locked                                 |
| CC 10 | Mod Row 1 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                     | Keeps the first row's depths clear of the macro knob                                 |
| CC 11 | Mod Row 2 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                     | Keeps the second row's depths clear of the macro knob                                |
| CC 12 | Mod Row 3 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                     | Keeps the third row's depths clear of the macro knob                                 |
| CC 13 | Mod Row 4 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                     | Keeps the fourth row's depths clear of the macro knob                                |
| CC 14 | LFO Mode              | —               | 0–31 = Free · 32–63 = Reset · 64–95 = Stall · 96–127 = One-Shot                                                                                                                                                                                                                     | What a note does to the LFO                                                          |
| CC 15 | LFO Polarity          | —               | 0–63 = Unipolar · 64–127 = Bipolar                                                                                                                                                                                                                                                  | Whether the LFO adds to a knob or swings about it                                    |
| CC 21 | MIDI CC Source        | 0–127           | 0–127                                                                                                                                                                                                                                                                               | Which incoming CC number the matrix's MIDI CC source follows                         |
| CC 33 | Tempo                 | 40–240 BPM      | 0–127                                                                                                                                                                                                                                                                               | Tempo for synced LFO and delay when no external clock (MIDI or CLOCK IN) is arriving |
| CC 34 | LFO Sync              | —               | 0–7 = Off · 8–15 = 4 bars · 16–23 = 2 bars · 24–31 = 1 bar · 32–39 = 1/2 · 40–47 = 1/4 · 48–55 = 1/8 · 56–63 = 1/16 · 64–71 = 1/32 · 72–79 = 1/4 T · 80–87 = 1/8 T · 88–95 = 1/16 T · 96–103 = 1/4 D · 104–111 = 1/8 D · 112–127 = 1/16 D                                           | Locks the LFO to the tempo, one cycle per division                                   |
| CC 38 | LFO Rate              | 0.02–20 Hz, log | 0–127                                                                                                                                                                                                                                                                               | Rate of the free-running LFO the matrix can use as a source                          |
| CC 39 | LFO Shape             | —               | 0–24 = Triangle · 25–49 = Saw ↑ · 50–74 = Saw ↓ · 75–99 = Square · 100–127 = S&H                                                                                                                                                                                                    | Waveform of the free-running LFO                                                     |
| CC 40 | Mod Row 1 Source      | —               | 0–8 = Off · 9–17 = Envelope · 18–26 = Drift · 27–35 = LFO · 36–44 = Follower · 45–53 = Pan · 54–62 = Gate · 63–71 = Random · 72–80 = Flow · 81–89 = Offset · 90–98 = Velocity · 99–107 = Pressure · 108–116 = MIDI CC · 117–122 = CV In 1 · 123–127 = CV In 2                       | What drives the first row of the matrix                                              |
| CC 41 | Mod Row 2 Source      | —               | 0–8 = Off · 9–17 = Envelope · 18–26 = Drift · 27–35 = LFO · 36–44 = Follower · 45–53 = Pan · 54–62 = Gate · 63–71 = Random · 72–80 = Flow · 81–89 = Offset · 90–98 = Velocity · 99–107 = Pressure · 108–116 = MIDI CC · 117–122 = CV In 1 · 123–127 = CV In 2                       | What drives the second row of the matrix                                             |
| CC 42 | Mod Row 3 Source      | —               | 0–8 = Off · 9–17 = Envelope · 18–26 = Drift · 27–35 = LFO · 36–44 = Follower · 45–53 = Pan · 54–62 = Gate · 63–71 = Random · 72–80 = Flow · 81–89 = Offset · 90–98 = Velocity · 99–107 = Pressure · 108–116 = MIDI CC · 117–122 = CV In 1 · 123–127 = CV In 2                       | What drives the third row of the matrix                                              |
| CC 43 | Mod Row 4 Source      | —               | 0–8 = Off · 9–17 = Envelope · 18–26 = Drift · 27–35 = LFO · 36–44 = Follower · 45–53 = Pan · 54–62 = Gate · 63–71 = Random · 72–80 = Flow · 81–89 = Offset · 90–98 = Velocity · 99–107 = Pressure · 108–116 = MIDI CC · 117–122 = CV In 1 · 123–127 = CV In 2                       | What drives the fourth row of the matrix                                             |
| CC 44 | Mod Col 1 Destination | —               | 0–7 = None · 8–15 = Shape · 16–23 = Color · 24–31 = Motion · 32–39 = Relation · 40–47 = Space · 48–55 = Curve · 56–63 = FM Amount · 64–71 = Delay Mix · 72–79 = Reverb Mix · 80–87 = Cutoff · 88–95 = Resonance · 96–103 = Delay Feedback · 104–111 = Reverb Size · 112–127 = Pitch | Parameter the first column of the matrix moves                                       |
| CC 45 | Mod Col 2 Destination | —               | 0–7 = None · 8–15 = Shape · 16–23 = Color · 24–31 = Motion · 32–39 = Relation · 40–47 = Space · 48–55 = Curve · 56–63 = FM Amount · 64–71 = Delay Mix · 72–79 = Reverb Mix · 80–87 = Cutoff · 88–95 = Resonance · 96–103 = Delay Feedback · 104–111 = Reverb Size · 112–127 = Pitch | Parameter the second column of the matrix moves                                      |
| CC 46 | Mod Col 3 Destination | —               | 0–7 = None · 8–15 = Shape · 16–23 = Color · 24–31 = Motion · 32–39 = Relation · 40–47 = Space · 48–55 = Curve · 56–63 = FM Amount · 64–71 = Delay Mix · 72–79 = Reverb Mix · 80–87 = Cutoff · 88–95 = Resonance · 96–103 = Delay Feedback · 104–111 = Reverb Size · 112–127 = Pitch | Parameter the third column of the matrix moves                                       |
| CC 47 | Mod Col 4 Destination | —               | 0–7 = None · 8–15 = Shape · 16–23 = Color · 24–31 = Motion · 32–39 = Relation · 40–47 = Space · 48–55 = Curve · 56–63 = FM Amount · 64–71 = Delay Mix · 72–79 = Reverb Mix · 80–87 = Cutoff · 88–95 = Resonance · 96–103 = Delay Feedback · 104–111 = Reverb Size · 112–127 = Pitch | Parameter the fourth column of the matrix moves                                      |
| CC 48 | Mod Depth 1×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 1 into column 1; negative inverts                                       |
| CC 49 | Mod Depth 1×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 1 into column 2; negative inverts                                       |
| CC 50 | Mod Depth 1×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 1 into column 3; negative inverts                                       |
| CC 51 | Mod Depth 1×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 1 into column 4; negative inverts                                       |
| CC 52 | Mod Depth 2×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 2 into column 1; negative inverts                                       |
| CC 53 | Mod Depth 2×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 2 into column 2; negative inverts                                       |
| CC 54 | Mod Depth 2×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 2 into column 3; negative inverts                                       |
| CC 55 | Mod Depth 2×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 2 into column 4; negative inverts                                       |
| CC 56 | Mod Depth 3×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 3 into column 1; negative inverts                                       |
| CC 57 | Mod Depth 3×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 3 into column 2; negative inverts                                       |
| CC 58 | Mod Depth 3×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 3 into column 3; negative inverts                                       |
| CC 59 | Mod Depth 3×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 3 into column 4; negative inverts                                       |
| CC 60 | Mod Depth 4×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 4 into column 1; negative inverts                                       |
| CC 61 | Mod Depth 4×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 4 into column 2; negative inverts                                       |
| CC 62 | Mod Depth 4×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 4 into column 3; negative inverts                                       |
| CC 63 | Mod Depth 4×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                               | Depth of row 4 into column 4; negative inverts                                       |

<!-- END GENERATED: cc-map -->

### Other MIDI Messages

| Message              | Value          | What it does                                      |
| -------------------- | -------------- | ------------------------------------------------- |
| CC 64 Sustain        | 64 and up = on | Standard sustain pedal: holds notes while pressed |
| CC 110 MIDI Channel  | 0 = omni, 1–16 | Sets the channel the module listens on            |
| CC 114 Reverb Freeze | 64 and up = on | Holds the reverb tail indefinitely                |
| CC 119 Drone         | any            | Returns the module to drone mode                  |
| CC 123 All Notes Off | any            | Panic — releases every voice                      |

Alloy Flux also supports **SysEx** for full patch backup and restore and for its
preset slots. The Alloy Controller uses it, so you never need to send it by hand.

---

## Randomize and Reset

The module has many parameters that can only be changed via the Alloy Controller, MIDI, or presets. For further exploration, you can randomize these parameters and discover new sounds.

**Tap SHIFT three times** to roll a new sound. This rolls the voice mode (all but
POLY), the SHIFT functions, the filter, the envelope, the effect settings, the
LFO and the modulation matrix. The knobs' own settings stay where the knobs are,
so the panel still tells the truth. The centre LED flashes magenta, cyan and
yellow. Some things are not rolled: the output level, MIDI settings and anything
that could leave the module silent or running away stay as they are. The module
keeps every value inside a range that still sounds. Tap three times again for
another one — there is no undo, so save a sound you like to a [preset](#presets)
first.

**Tap SHIFT twice, then hold it** to go back to the factory settings. After two
seconds the centre LED turns white: let go now to reset. It blinks white
twice, and each knob's own setting is read from where the knob is. The MIDI
channel is kept.

A tap is quick, and the three have to follow each other closely. Turning a
knob while SHIFT is down is not a tap, so using SHIFT for the second functions
never adds up to a reset by accident.

---

## Presets

The module has **twelve preset slots**, and it also remembers your current sound
by itself.

**Your current sound is kept automatically.** A few seconds after you change
something the knobs cannot show, the module notes it. Examples are the voice
mode, a SHIFT function, or a setting from the Alloy Controller or MIDI. There
is nothing to press and no gap in the audio when it does, so it is safe in the
middle of a set. At power-on it comes back, with each knob's main function
taken from where the knob sits.

### Presets from the Panel

Hold **MODE** for a second. The LEDs turn into a slot selector. The bottom LED
lights white to say you are choosing a preset, and the six around it show the
slots.

- **Turn SPACE** to choose a slot. It moves around the LEDs the same way the
  knob's pointer does. Slots 1–6 are in cyan, then slots 7–12 are in orange on
  the same six LEDs. A slot with a preset in it glows dimly. The chosen one is
  lit fully, and blinks if it is empty. SPACE does not change the sound while
  you do this.
- **Tap MODE** to load the chosen slot. Its LED blinks green once and the
  panel goes back to normal. The knobs take over again as described in
  [Knob Takeover](#knob-takeover). Loading an empty slot flashes it red and
  leaves you choosing.
- **Hold MODE** to save the current sound to the chosen slot. After a
  second its LED turns steady green: let go now to save. It then blinks green
  twice. Saving causes a very short gap in the audio, so do it between sounds
  rather than in the middle of one.
- **Keep holding MODE** to delete the preset in the chosen slot. After five
  seconds its LED turns red: let go now to delete. It then blinks red three
  times. An empty slot stays green, so holding on only saves.
- **Tap SHIFT while still holding MODE** to change your mind: nothing is
  saved or deleted, and you are still choosing.
- **Tap SHIFT**, or leave the panel alone for 15 seconds, to leave without
  doing anything.

### Presets in the Alloy Controller

Use the **Presets** panel in the Alloy Controller to:

- save the current sound to a slot, and load it back
- name your presets
- export a preset to a file and import it again — useful for backups and for
  sharing sounds
- reset a slot, or every slot, to the factory sound

Presets store everything: every knob and SHIFT setting, the voice mode, the
effects, the modulation matrix, the LFO and the CV output choices.

---

## The Alloy Controller

The Alloy Controller is a free editor for Alloy modules that runs in your browser
at **[alloy.vfmod.com](https://alloy.vfmod.com)**. Use **Chrome or Edge**: other
browsers do not support the ways it talks to the module. On a phone or tablet it
works in Chrome on Android, over Bluetooth with a wireless model. Browsers on
iPhone and iPad cannot connect to the module.

- **Connect** over USB (MIDI), or over Bluetooth on wireless models. It
  recognises which module is connected and shows the matching panel.
- **Every control on screen**, including the ones that have no knob on the
  panel.
- **Presets**, **Modulation** (the matrix and LFO), an on-screen **Keyboard**,
  and **Settings** (MIDI channel, knob takeover, firmware updates).
- **Serial Console** — the drawer at the bottom, for the few settings that live
  only in the console. It needs Chrome or Edge on a computer.
- It can be **installed** as an app from the browser, and then works offline.

### In Your DAW

The Alloy Controller also comes as a **VST3 plugin**, and as a standalone desktop
app. Put the plugin on a track and the module's panel becomes part of your DAW
project:

- **Automation** — every control is a plugin parameter, so you can record, draw
  and edit its movements like any other.
- **Recall** — the whole patch is saved with the project and comes back when you
  reopen it.
- **Notes** — in DAWs that send MIDI to plugins, the notes on the track play the
  module too.

The plugin connects to the module over USB by itself: choose the module in the
plugin's own MIDI settings, not as the track's MIDI output. It makes no sound —
the audio still comes from the module. To use it with Alloy Flux in VCV Rack,
connect the two through a virtual MIDI port. Examples are loopMIDI (Windows) or
the IAC Driver (macOS).

---

## Firmware Version

**Hold SHIFT while powering the module on** and the LEDs blink the firmware
version, repeating until you press either button:

1. a pause, then **white** blinks — the major version
2. a shorter pause, then **green** blinks — the minor version

A zero is one short, dim flash. **v0.3** is therefore a dim white tick followed
by three green blinks, and **v1.0** is one white blink followed by a dim green
tick. A **blue** pulse means a development build with no version number.

The button press that ends the display does nothing else, and the display ends
by itself after a minute. The Alloy Controller shows the full version, including
the last number, in its header.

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

## V/Oct Calibration

Alloy Flux is calibrated for accurate pitch tracking. You only need to repeat it
if the tuning drifts across octaves.

You need a source that produces exactly **+1.000 V** and **+3.000 V**. Use
a precision voltage source, or a MIDI-to-CV interface you have checked with
a meter. The result is only as accurate as those two voltages.

1. Hold **MODE** while powering the module on. The CENTRE LED pulses slowly and
   the MODE LED lights white.
2. Patch **+1.000 V** into V/OCT and tap **MODE**. The MODE LED blinks while the
   module measures, then the upper-left LED lights to confirm.
3. Patch **+3.000 V** into V/OCT and tap **MODE**.
4. Every LED blinks white for two seconds: the calibration is saved and the
   module starts normally.

**If the MODE LED turns red**, the module refused the measurement. Usually the
voltage moved during the measurement (a loose cable, or a source still
settling), or the wrong voltage was patched. The routine starts again from step
2.

**Tap SHIFT at any time** to leave without saving. The module keeps the
previous calibration.

Calibration is stored separately from your presets: resetting the presets or
updating the firmware does not erase it.

---

Voltage Foundry Modular — Alloy Flux
