# Alloy Coil — User Manual

## Feedback Resonator · Stereo Voice · Eurorack

---

## What Is Alloy Coil?

Alloy Coil is a **feedback instrument**. At its heart is a plucked-string
resonator whose output is fed back into its own input, through a waveshaper and
a pair of filters. Turn the feedback up, and the string stops decaying and
starts to sustain. Turn it up further, and it blooms into saturation and keeps
going.

There is no envelope and no "note off". A note sets the pitch and the string
stays where you put it. What you play is the _loop_ — how much energy is in it,
how bright it is, and how long it takes to come back around.

You can also **strike** it: a gate into **STRIKE**, or a MIDI note, plucks the
string. With the feedback low, that is a plucked note that dies away. With it
high, the same strike blooms and sustains. See [Strike](#strike).

Left alone with the feedback up, the string starts ringing on its own. Patch
audio into **EXC IN** and you drive it instead — that is where much of the sound
design lives.

Alloy Coil is part of the Alloy family. It shares its hardware with Alloy Flux,
and works with the same Alloy Controller editor and expander. It is also
available as a VCV Rack module.

### Credits

Alloy Coil's engine is the work of Nick Donaldson (concept and firmware) and
Roey Tsemah (original visual and hardware design). They made it at [Synthux
Academy](https://github.com/Synthux-Academy/Audrey-II), where it powers their
module **Audrey II**. It is used here under the MIT licence, with its credits
intact.

**Alloy Coil is not Audrey II.** The original author gave their blessing to
it, and it carries its own name at their request. Questions and bug reports
therefore reach the right people. Anything about _this_ module — its panel,
firmware, VCV version or this manual — belongs to Voltage Foundry Modular.
Anything about Audrey II itself belongs
[upstream](https://github.com/Synthux-Academy/Audrey-II).

---

## Specs at a Glance

|          |                                                                                   |
| -------- | --------------------------------------------------------------------------------- |
| Format   | Eurorack, 14 HP                                                                   |
| Knobs    | 9, seven with a SHIFT function                                                    |
| Jacks    | 10 — V/OCT, STRIKE, MIDI IN, 4 × CV, EXC IN, OUT L, OUT R                         |
| Buttons  | 2 — WARP, SHIFT                                                                   |
| LEDs     | 7 × RGB                                                                           |
| Audio    | Stereo, 16-bit, 48 kHz                                                            |
| Echo     | Stereo, up to 4 s                                                                 |
| MIDI     | USB, TRS in (Type A and B), Bluetooth on wireless models. TRS out on the expander |
| Expander | Optional 4 HP — 2 CV outputs, 2 CV inputs, MIDI out                               |

---

## Quick Start

1. Connect **OUT L** and **OUT R** to your mixer.
2. Turn **FB GAIN** to about halfway. The string starts ringing on its own.
3. Set where it sits with **PITCH**.
4. Turn **FB LPF** down to darken it, and **BODY** to change its character from
   a tight metallic ping to a longer, hollow tube.
5. Bring up **REV DRY/WET** and **ECHO SEND** to taste.

To play it from a keyboard, connect USB or TRS MIDI and send notes. MIDI notes
16 to 72 set the pitch and pluck the string. Releasing a key does not stop a
sustaining string, so you can play it like a drone.

---

## The Panel

Three rows of three — each row is a section:

|                             | left                      | centre                   | right               |
| --------------------------- | ------------------------- | ------------------------ | ------------------- |
| **top** — the resonator     | **PITCH** ⇧ STRIKE TONE   | **FB GAIN** ⇧ RING       | **BODY** ⇧ EXCITER  |
| **middle** — the echo       | **ECHO TIME** ⇧ ECHO SYNC | **ECHO SEND** ⇧ LFO RATE | **ECHO FBK**        |
| **bottom** — space and tone | **REV DECAY**             | **REV DRY/WET** ⇧ VOLUME | **FB LPF** ⇧ FB HPF |

⇧ means hold **SHIFT** and turn that knob.

Read it in columns, too:

- The **left** column is time (pitch, echo time, reverb decay).
- The **centre** column is how much of that row you hear.
- The **right** column shapes the loop.

| Knob              | Range          | What it does                                                                                                             |
| ----------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **PITCH**         | −24…+32 st     | The string's pitch, in semitones from E2 — 0 st, just left of noon. V/OCT adds to it.                                    |
| ⇧ **STRIKE TONE** | 0–1            | What a strike sounds like, from a soft thump to a hard pick. See [Strike](#strike).                                      |
| **FB GAIN**       | −30…+12 dB     | **The main control.** Below about −15 dB the string decays. Around 0 dB it sustains. Above that it builds and saturates. |
| ⇧ **RING**        | 0–1            | How long the string rings on its own. Turn it up for longer plucks — where the loop sustains and blooms stays the same.  |
| **BODY**          | 1–100 ms       | The length of the feedback loop. Short is a tight metallic ping. Long is a hollow, tube-like resonance.                  |
| ⇧ **EXCITER**     | −∞…+6 dB       | How hard EXC IN (and a strike) drives the string. 0 dB is the normal level.                                              |
| **ECHO TIME**     | 0.05–4 s       | The echo's delay time.                                                                                                   |
| ⇧ **ECHO SYNC**   | Off, divisions | Locks the echo time to the tempo. Fully down is off. The rest steps from 4 bars to a dotted 1/16. See [Clock](#clock).   |
| **ECHO SEND**     | 0–1            | How much goes into the echo.                                                                                             |
| ⇧ **LFO RATE**    | 0.02–20 Hz     | The rate of the [LFO](#lfo). Ignored while LFO Sync is on.                                                               |
| **ECHO FBK**      | 0–1.2          | Echo repeats. **Goes past unity on purpose**: above about 83 % of the knob the repeats build instead of fading.          |
| **REV DECAY**     | 0.2–1.0        | Reverb tail, from a short room to almost frozen at the top.                                                              |
| **REV DRY/WET**   | 0–1            | Balance between the dry resonator and the reverb.                                                                        |
| ⇧ **VOLUME**      | 0–1            | Output level.                                                                                                            |
| **FB LPF**        | 100 Hz–18 kHz  | Low-pass filter _inside_ the feedback loop. Turning it down darkens the ring as it circulates.                           |
| ⇧ **FB HPF**      | 10 Hz–4 kHz    | High-pass filter in the same loop. Together, the two set the band the feedback lives in.                                 |

### Buttons

**SHIFT** — hold it and turn a knob to reach the ⇧ functions above.

**SHIFT, tapped three times** — [randomizes](#randomize-and-reset) everything
the knobs cannot show. Tap twice and hold the third tap for two seconds to
reset it all to the factory settings instead.

**WARP** — tap to halve the echo time. Tap again to restore it. Warp changes when
you let go. The echo is already full when you tap, so the module replays
everything in it faster. The whole tail pitches up over about half a second and
settles, then falls back the same way when you tap again. It is the module's
signature performance move, and it is at its best with ECHO FBK high and ECHO
SEND up. Warp is also CC 26 and a switch in the Alloy Controller. All of them
share one setting.

**WARP, held 1 second** — opens the [presets](#presets-from-the-panel):

- Turn REV DRY/WET to choose a slot.
- Tap WARP to load it.
- Hold WARP to save to it (or for five seconds to delete it).
- Tap SHIFT to leave.

Holding WARP this long does not toggle warp.

**SHIFT + WARP, held 3 seconds** _(wireless models)_ — makes the module
discoverable over Bluetooth for 60 seconds. There is no PIN, and no LED for
pairing: the module simply appears in the Alloy Controller's or your device's
Bluetooth list. Holding them this long does not toggle warp. A quick SHIFT +
WARP tap toggles it as usual.

| Gesture                       | Result                                                                    |
| ----------------------------- | ------------------------------------------------------------------------- |
| Tap WARP                      | Warp on / off                                                             |
| Hold WARP for 1 s             | [Presets](#presets-from-the-panel): REV DRY/WET picks the slot            |
| Hold SHIFT, turn a knob       | That knob's ⇧ function                                                    |
| Tap SHIFT three times         | [Randomize](#randomize-and-reset) what the knobs cannot show              |
| Tap SHIFT twice, hold 2 s     | [Reset](#randomize-and-reset) to the factory settings                     |
| Hold SHIFT, hold WARP for 3 s | Bluetooth pairing for 60 s _(wireless models)_                            |
| Hold WARP at power-on         | [V/Oct calibration](#voct-calibration): tap WARP to accept, SHIFT to quit |
| Hold SHIFT at power-on        | Show the [firmware version](#firmware-version) until a button is pressed  |

### LEDs

|                 | Meaning                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **top pair**    | Output level, left and right                                                                                                 |
| **side pair**   | **Loop danger** — green while the string decays, amber as it nears sustain, red once it is building. Breathes above sustain. |
| **lower left**  | The echo. Flashes once per repeat, so you can _see_ the echo time while you set it — twice as fast while WARP is on.         |
| **lower right** | Reverb amount. White while SHIFT is held.                                                                                    |
| **centre**      | The string is alive. Brightens with the exciter input.                                                                       |

The side pair is the one to watch. A slowly building drone sounds fine right up
until it doesn't, and those LEDs turn red before you can hear it.

The LEDs run dimmer when the module is powered from USB instead of the Eurorack
bus.

---

## Jacks

```txt
  V/OCT    STRIKE   MIDI IN   CV 1       CV 2
  EXC IN   CV 3     CV 4      OUT L      OUT R
```

| Jack          | Range     | What it does                                            |
| ------------- | --------- | ------------------------------------------------------- |
| **V/OCT**     | −3…+7 V   | Pitch, 1 V/octave, added to the PITCH knob              |
| **STRIKE**    | −0.8…+8 V | A rising edge plucks the string — see [Strike](#strike) |
| **MIDI IN**   | TRS       | MIDI, Type A or B (automatic)                           |
| **CV 1**      | ±5 V      | Modulates FB GAIN                                       |
| **CV 2**      | ±5 V      | Modulates BODY                                          |
| **EXC IN**    | ±8 V      | Audio into the string                                   |
| **CV 3**      | ±5 V      | Modulates ECHO SEND                                     |
| **CV 4**      | ±5 V      | Modulates REV DRY/WET                                   |
| **OUT L / R** |           | Stereo output                                           |

The four CV inputs add to wherever the knob is set. ±5 V covers the whole range.
ECHO FBK and REV DECAY have no jack, because they are the two controls that can
run away. You can still modulate them with the [modulation
matrix](#modulation-matrix) or MIDI (CC 87 and CC 92).

**EXC IN** takes audio, not control voltage. Whatever you patch there enters the
string and goes round the loop with it. The resonator filters it and reshapes it
on every pass:

- **noise** gives a bowed, breathy attack
- **an oscillator** at a harmonic of the string adds overtones for it to ring on
- **drums and percussion** give you something to play

Set how hard it hits with ⇧ **EXCITER** (SHIFT + BODY). With nothing patched,
EXCITER only affects strikes. The jack accepts up to ±8 V, so a hot modular
signal will not clip it. With a typical ±5 V source, turn EXCITER up above 0 dB
to drive the string fully.

---

## Strike

The string is a Karplus–Strong resonator, and a strike plays it the classic way:
a short burst of noise dropped into the loop. From there the loop does what it
always does. FB GAIN decides whether it is a short pluck or a swelling,
sustaining tone. BODY and the filters shape it, and the echo and reverb carry
it.

- **What strikes it** — the **Strike** setting (Alloy Controller, CC 27, or VCV
  Rack's right-click menu):
  - **Off**.
  - **Jack**: a rising edge on STRIKE.
  - **Jack + MIDI**: the jack, and every MIDI note.

  The default is **Jack + MIDI**.
- **How it sounds** — **STRIKE TONE** (SHIFT + PITCH, or CC 28), from a soft
  thump to a hard pick. Darker strikes are just as loud as bright ones.
- **How hard** — MIDI velocity, or the voltage on STRIKE: **5 V and above is a
  full strike**, lower voltages strike softer. An accent sequencer or an envelope
  into STRIKE plays dynamics.
- **Dynamics** (CC 29, on by default) — a softer strike is also darker, the way a
  string struck gently sounds duller. A full strike uses STRIKE TONE exactly.
  Softer ones shade down from it. Turn Dynamics off and only the loudness
  changes.
- **Level** — **EXCITER** (SHIFT + BODY) scales strikes the same way it scales
  EXC IN.
- **How long it rings** — **RING** (SHIFT + FB GAIN, or CC 30). At the default FB
  GAIN, a strike rings about ½ second with RING at zero, 2½ seconds halfway and 6
  seconds fully up. That is a harp rather than a pluck, without bringing the loop
  any closer to blooming. At the very top of FB GAIN, high RING also makes the
  saturated drone a little quieter and cleaner.
- **Pitch** — a strike lands exactly on its note. The string normally glides
  between pitches, so a strike jumps straight to the new one. V/OCT and STRIKE
  from a sequencer play clean notes.

For a deeper thump, lower PITCH.

**Try this:** feedback low, a sequencer into V/OCT and STRIKE — a plucked bass
or a harp. Bring FB GAIN up while it plays and the plucks start ringing into
each other. Add echo and switch WARP on, and a single strike becomes a falling
cascade.

---

## The Expander

The same 4 HP expander Alloy Flux uses, connected with a 20-pin ribbon cable.
It can sit on either side.

| Jack             | Direction | What it does                                                      |
| ---------------- | --------- | ----------------------------------------------------------------- |
| **CV OUT 1 / 2** | out       | 0–5 V, following what the loop is doing                           |
| **CV IN 1 / 2**  | in        | Sources for the modulation matrix, ±5 V                           |
| **MIDI OUT**     | out       | TRS MIDI, Type A                                                  |
| **USB**          | —         | USB-C on the front panel — the same connection as the Pico's port |
| **CLOCK IN**     | in        | A clock from the rack — the module follows its tempo              |
| **CLOCK OUT**    | out       | 0–5 V clock at the module's tempo, a beat by default              |

There is nothing to set up: the module notices the expander as soon as it is
connected, and notices when it is removed.

The **USB** port gives you the module's USB connection without reaching behind
the rack. USB MIDI, the Alloy Controller, the Serial Console and firmware
updates all work through it. It carries data only — the module is still powered
by the rack, and nothing is drawn from the computer. The module does not provide
power to external devices like MIDI controllers.

> ⚠️ **Use one USB port at a time.** The panel USB and the Pico's own USB port
> are the same connection. Never plug a cable into both at once.

### Clock In and Clock Out

**CLOCK IN** takes a clock from the rest of your rack. The module follows its
tempo the way it follows MIDI clock: everything synced to the tempo locks to it.
By default each pulse is one beat (1 PPQN). Choose 2, 4 or 24 pulses per beat to
match your clock. While MIDI clock is arriving it takes precedence, and the
module ignores CLOCK IN until it stops. The module never mixes two clocks.

**CLOCK OUT** sends the module's tempo to the rack as a 0–5 V clock. The tempo is
the clock arriving at CLOCK IN or over MIDI, or the **Tempo** setting when neither
is. The module can therefore be the master clock with nothing patched in. By
default it ticks once a beat. You can also set any division from 4 bars to 1/32,
triplet or dotted, or Off. It goes quiet when your DAW sends Stop and restarts on
Start or Continue.

Two Alloys chain out of the box: CLOCK OUT of one into CLOCK IN of the next,
both at their defaults.

Set both in the **Alloy Controller** (Settings → Expander clock) or the Serial
Console (`clock in 4`, `clock out 1/16`). They are saved on the module, not in
presets. In VCV Rack they are on the expander's right-click menu.

Each clock jack has an LED just above it. The one over CLOCK IN flashes white on
each pulse. The one over CLOCK OUT lights amber while the jack is high.

The CV inputs are **bipolar**: ±5 V swings a destination both ways, and 0 V
leaves it alone. The obvious first patch gives back what the panel had to leave
out. Patch one input into **Echo Feedback** and the other into **Reverb Decay**,
the two controls with no jack. They are also the two that can run away, so patch
them with care.

### CV Outputs

Alloy Coil contains more movement than it lets out: how hot the ring is, where
the echo is in its cycle, how much reverb is in the air. The expander CV outs can
carry these parameteters:

| Source       | What it gives you                                                  |
| ------------ | ------------------------------------------------------------------ |
| **Bloom**    | How close the loop is to running away — the red LEDs, as a voltage |
| **Echo**     | A ramp, once per repeat, at the echo time — WARP included          |
| **Follower** | The output level, tails included                                   |
| **Exciter**  | What is arriving at EXC IN                                         |
| **Space**    | How much reverb is in the air right now — the sound, not the knob  |
| **Pan**      | The stereo balance, which wanders on its own                       |
| **Random**   | A new random value on each hit — see below                         |
| **LFO**      | The internal [LFO](#lfo)                                           |
| **Flow**     | Everything at once, slowly. Never quite repeats                    |
| **Velocity** | How hard the last note was played                                  |
| **Pressure** | Channel pressure (aftertouch)                                      |
| **MIDI CC**  | A CC you choose — the mod wheel by default                         |
| **Off**      | 0 V                                                                |

By default, they are set on **Bloom** and **Echo**. These answer the two questions
you arrive with: what is this loop doing, and is it about to get away from me?

**Bloom** is the one to reach for first. It is not the FB GAIN knob repeated
back at you. It follows the _sound_, so a loop building at a knob position that
looks safe still reads high. Patch it into a VCA on something else and the rest
of your rack ducks when the ring takes off.

**Echo** gives you a pulse from a module with no clock input. It follows ECHO
SEND, so turning the send down silences the repeats and the CV together. It
doubles in speed under WARP along with everything else.

A **hit** steps Random and drives the LFO's note modes. It is the signal at
EXC IN rising past a threshold, or, with nothing patched there, the output
swelling. Strikes and self-excited swells both count.

Choose the sources in the Alloy Controller, with CC 20 and CC 23, in the Serial
Console (`cvout 1 bloom`), or in VCV Rack's right-click menu. They are saved
with the preset.

---

## Modulation Matrix

A 4 × 4 grid inside the module — **no expander needed.** Four **sources** (rows)
against four **destinations** (columns), with its own depth at every crossing.
It lets a module with nothing else patched animate itself.

**Destinations:** Pitch, Feedback Gain, Body, Feedback LPF, Feedback HPF, Echo
Send, Echo Time, Echo Feedback, Reverb Mix, Reverb Decay, Exciter Level and Ring.
Ring is safe to modulate hard: the loop compensates, so it changes how long the
string rings without tipping it into runaway.

**Sources:** everything the CV outputs offer, plus **Offset** (a fixed value,
see the Macro below). With the expander, there are also **CV In 1** and **CV
In 2**.

**Depth** runs from −1 to +1. Negative inverts. Modulation adds to where the
knob is, and a column's cells add together, always staying within the
parameter's range.

**Where to set it:**

| Where            | How                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------- |
| Alloy Controller | **Modulation** in the toolbar — drag a cell to set a depth, double-click to clear     |
| Serial Console   | `mod` shows the grid. Examples: `mod src 1 bloom`, `mod dst 1 fbgain`, `mod 1 1 -0.5` |
| VCV Rack         | Right-click → **Modulation matrix**                                                   |
| MIDI             | CC 40–43 sources, CC 44–47 destinations, CC 48–63 the sixteen depths                  |

Two patches worth knowing:

- **Bloom → Feedback Gain at a negative depth** is a compressor for the loop.
  The ring pulls its own gain down as it builds, so it hangs at the edge of
  self-oscillation instead of going over. At a positive depth it is a faster
  runaway. That is a sound too, and the side LEDs will tell you it is
  happening. At a positive depth it is a faster runaway — which is a sound
  too, and the side LEDs will tell you it is happening.
- **Flow → Body** slowly wanders the resonator — the closest thing this module
  has to a patch that plays itself.

The slow sources (Bloom, Flow, Space) suit the matrix best. The module
smooths modulation here like a knob turn, so fast sources such as Echo come
out softened. For crisp, fast modulation, use a CV OUT jack into a CV input.

The whole matrix, the LFO and the CV output choices are saved with the preset.

### The Macro

One control over the whole grid: it scales every depth at once. Put **Offset**
on a row and send it to four destinations. The macro then becomes a single
performance control: one twist, four parameters, each at its own depth.

A row can opt out with the **padlock** beside its source. The macro then moves
everything else and leaves that row alone, for example a Bloom → Feedback Gain
safety row. The number in a cell is always the depth you set. The bar under it
shows what the macro is making of it. **1.00** is neutral, and is the default.

In the Alloy Controller the macro is the dial in the grid's corner. It is also
CC 9, with CC 10–13 as the four row locks.

### MIDI as a Source

**Velocity**, **Pressure** and **MIDI CC** describe your playing rather than the
loop. Strikes already follow velocity. Routing Velocity into **Ring** as well
makes harder hits ring longer. Pressure into **Feedback Gain** lets you lean on
a held key to push the ring toward the edge.

**MIDI CC** follows one CC number you choose — the mod wheel (CC 1) by default.
Set it under the grid in the Alloy Controller, with `mod cc <number>`, or with
CC 21. The chosen CC keeps its normal job too.

### LFO

One free-running LFO, for the matrix and the CV outputs.

| Setting      | Range                               |
| ------------ | ----------------------------------- |
| **Rate**     | 0.02–20 Hz — also SHIFT + ECHO SEND |
| **Shape**    | Triangle, Saw ↑, Saw ↓, Square, S&H |
| **Mode**     | Free, Reset, Stall, One-Shot        |
| **Polarity** | Unipolar (0…1) or Bipolar (−1…+1)   |

**Mode** decides what a hit does to it:

- **Free** ignores hits.
- **Reset** restarts the cycle on each one.
- **Stall** freezes the LFO while the hit lasts.
- **One-Shot** runs a single cycle per hit, which makes a second envelope.

**Polarity** matters for the matrix. A unipolar LFO only ever adds to a knob.
Choose **bipolar** for a swing either side of where the knob sits, such as a
body wobble that does not also raise the pitch. Polarity affects the matrix
only. The CV output jacks are always 0–5 V.

The LFO can also lock to the tempo — see [Clock](#clock).

Set it in the Alloy Controller's **Modulation** overlay, in VCV Rack's
right-click menu, or in the Serial Console (`mod lfo 2.0 tri oneshot bi`: rate,
shape, mode and polarity).

---

## MIDI

Alloy Coil responds to **USB MIDI**, **TRS MIDI** and, on wireless models,
**Bluetooth MIDI**, all at the same time. Over USB it appears as **Alloy Coil
MIDI** — no driver needed. The TRS input accepts both Type A and Type B.

Every parameter sends its CC when it changes — from the panel too — so a
controller or DAW always follows the module.

### Notes

**Note On** sets the string's pitch, from notes 16 to 72. The module ignores
other notes. With Strike on **Jack + MIDI** (the default), it also plucks the
string as hard as you played the key.

**Note Off does nothing**, on purpose: releasing a key must not stop a string
that is sustaining on its own feedback.

### Clock

Alloy Coil follows **MIDI clock** from USB, TRS or Bluetooth — whichever is
sending it — or a clock patched into the expander's **CLOCK IN**. Three settings use it (Alloy Controller → Modulation and the Echo
section, VCV Rack's **Clock** menu, or CC):

| Setting       | CC    | What it does                                                                                           |
| ------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| **Tempo**     | CC 33 | 40–240 BPM, used when no clock (MIDI or CLOCK IN) is arriving — so sync works with nothing connected   |
| **LFO Sync**  | CC 34 | Off, or a note length: the LFO runs one cycle per division. In **Free** mode it also locks to the beat |
| **Echo Sync** | CC 35 | Off, or a note length: replaces the echo time with that division of the tempo. Also SHIFT + ECHO TIME  |

Divisions: 4 bars, 2 bars, 1 bar, 1/2, 1/4, 1/8, 1/16, 1/32, and triplet (T) and
dotted (D) 1/4, 1/8 and 1/16.

- When MIDI clock stops, its **last tempo is held**, so stopping your DAW does not
  change your echo time. Moving the Tempo setting takes over again.
- **Start, Stop, Continue and Song Position** are followed, so a synced LFO
  starts on the downbeat. A clock that never sends Start still sets the tempo.
- A synced echo works up to its 4-second maximum, glides to a new division like a
  turn of ECHO TIME, and **WARP still halves it**. With strikes on a sequencer, a
  synced echo turns every pluck into a rhythm.
- **Clock out:** the expander's **CLOCK OUT** sends the tempo to the rack (see
  The Expander). For MIDI gear, use the Serial Console. `din clock on` sends
  clock arriving over USB or Bluetooth out of the TRS MIDI OUT. `din thru on`
  passes TRS MIDI IN straight through to it.

### MIDI CC Map

Every parameter, with its CC. **Value range** is the parameter in its own units.
**CC range** is what your controller sends. CC numbers match Alloy Flux wherever
the meaning matches (7 volume, 91 reverb mix, 93 echo send, 74/75 filters). A
controller setup therefore carries over between the two.

<!-- BEGIN GENERATED: cc-map — `make params`, do not edit by hand -->

<!-- generated from modules/alloycoil/params.json -->

#### Resonator

| CC    | Parameter       | Value range  | CC range                                         | Description                                                                           |
| ----- | --------------- | ------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| CC 16 | String Pitch    | −24 … +32 st | 0–127                                            | Resonator pitch, in semitones from E2 (0 st, the default)                             |
| CC 19 | Exciter Level   | −∞ … +6 dB   | 0–127                                            | Level of the external exciter input into the resonator                                |
| CC 27 | Strike          | —            | 0–42 = Off · 43–85 = Jack · 86–127 = Jack + MIDI | What plucks the string: a rising edge on the STRIKE jack, and MIDI notes too          |
| CC 28 | Strike Tone     | 0–1          | 0–127                                            | Colour of the strike, from a soft thump to a hard pick                                |
| CC 29 | Strike Dynamics | —            | 0–63 = Off · 64–127 = On                         | Softer strikes are darker as well as quieter, like a real string                      |
| CC 30 | Ring            | 0–1          | 0–127                                            | How long the string itself rings — longer plucks without moving where the loop blooms |

#### Feedback

| CC    | Parameter     | Value range       | CC range | Description                                                          |
| ----- | ------------- | ----------------- | -------- | -------------------------------------------------------------------- |
| CC 17 | Feedback Gain | −30 … +12 dB      | 0–127    | Feedback loop gain — the main control over how much the string rings |
| CC 18 | Body          | 1–100 ms          | 0–127    | Resonator body size — the delay length of the feedback loop          |
| CC 74 | Feedback LPF  | 100–18000 Hz, log | 0–127    | Low-pass filter in the feedback loop; tames the top end as it rings  |
| CC 75 | Feedback HPF  | 10–4000 Hz, log   | 0–127    | High-pass filter in the feedback loop; removes rumble from the tail  |

#### Echo

| CC    | Parameter | Value range | CC range                                                                                                                                                                                                                                  | Description                                                             |
| ----- | --------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| CC 26 | Warp      | —           | 0–63 = Off · 64–127 = On                                                                                                                                                                                                                  | Doppler warp — halves the echo time, pitching the tail up as it settles |
| CC 35 | Echo Sync | —           | 0–7 = Off · 8–15 = 4 bars · 16–23 = 2 bars · 24–31 = 1 bar · 32–39 = 1/2 · 40–47 = 1/4 · 48–55 = 1/8 · 56–63 = 1/16 · 64–71 = 1/32 · 72–79 = 1/4 T · 80–87 = 1/8 T · 88–95 = 1/16 T · 96–103 = 1/4 D · 104–111 = 1/8 D · 112–127 = 1/16 D | Sets the echo time to a division of the tempo                           |
| CC 86 | Time      | 0.05–4 s    | 0–127                                                                                                                                                                                                                                     | Echo delay time                                                         |
| CC 87 | Feedback  | 0–1.2       | 0–127                                                                                                                                                                                                                                     | Echo feedback; above unity it blooms into the soft-clip ceiling         |
| CC 93 | Send      | 0–1         | 0–127                                                                                                                                                                                                                                     | How much of the resonator is sent into the echo                         |

#### Reverb

| CC    | Parameter | Value range | CC range | Description       |
| ----- | --------- | ----------- | -------- | ----------------- |
| CC 91 | Dry/Wet   | 0–1         | 0–127    | Reverb dry/wet    |
| CC 92 | Decay     | 0.2–1       | 0–127    | Reverb decay time |

#### Output

| CC   | Parameter | Value range | CC range | Description         |
| ---- | --------- | ----------- | -------- | ------------------- |
| CC 7 | Volume    | 0–1         | 0–127    | Master output level |

#### Expander

| CC    | Parameter       | Value range | CC range                                                                                                                                                                                                            | Description                                       |
| ----- | --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| CC 20 | CV Out 1 Source | —           | 0–8 = Off · 9–17 = Follower · 18–26 = Exciter · 27–35 = Bloom · 36–44 = Echo · 45–53 = Space · 54–62 = Pan · 63–71 = Random · 72–80 = LFO · 81–89 = Flow · 90–98 = Velocity · 99–107 = Pressure · 108–127 = MIDI CC | What the expander's first CV output jack follows  |
| CC 23 | CV Out 2 Source | —           | 0–8 = Off · 9–17 = Follower · 18–26 = Exciter · 27–35 = Bloom · 36–44 = Echo · 45–53 = Space · 54–62 = Pan · 63–71 = Random · 72–80 = LFO · 81–89 = Flow · 90–98 = Velocity · 99–107 = Pressure · 108–127 = MIDI CC | What the expander's second CV output jack follows |

#### Modulation

| CC    | Parameter             | Value range     | CC range                                                                                                                                                                                                                                                                       | Description                                                                          |
| ----- | --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| CC 9  | Macro                 | 0–1             | 0–127                                                                                                                                                                                                                                                                          | Scales every modulation cell whose row is not locked                                 |
| CC 10 | Mod Row 1 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                | Keeps the first row's depths clear of the macro knob                                 |
| CC 11 | Mod Row 2 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                | Keeps the second row's depths clear of the macro knob                                |
| CC 12 | Mod Row 3 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                | Keeps the third row's depths clear of the macro knob                                 |
| CC 13 | Mod Row 4 Lock        | —               | 0–63 = Follow · 64–127 = Locked                                                                                                                                                                                                                                                | Keeps the fourth row's depths clear of the macro knob                                |
| CC 14 | LFO Mode              | —               | 0–31 = Free · 32–63 = Reset · 64–95 = Stall · 96–127 = One-Shot                                                                                                                                                                                                                | What a hit on the exciter (or a swell in the output) does to the LFO                 |
| CC 15 | LFO Polarity          | —               | 0–63 = Unipolar · 64–127 = Bipolar                                                                                                                                                                                                                                             | Whether the LFO adds to a knob or swings about it                                    |
| CC 21 | MIDI CC Source        | 0–127           | 0–127                                                                                                                                                                                                                                                                          | Which incoming CC number the matrix's MIDI CC source follows                         |
| CC 33 | Tempo                 | 40–240 BPM      | 0–127                                                                                                                                                                                                                                                                          | Tempo for synced LFO and delay when no external clock (MIDI or CLOCK IN) is arriving |
| CC 34 | LFO Sync              | —               | 0–7 = Off · 8–15 = 4 bars · 16–23 = 2 bars · 24–31 = 1 bar · 32–39 = 1/2 · 40–47 = 1/4 · 48–55 = 1/8 · 56–63 = 1/16 · 64–71 = 1/32 · 72–79 = 1/4 T · 80–87 = 1/8 T · 88–95 = 1/16 T · 96–103 = 1/4 D · 104–111 = 1/8 D · 112–127 = 1/16 D                                      | Locks the LFO to the tempo, one cycle per division                                   |
| CC 38 | LFO Rate              | 0.02–20 Hz, log | 0–127                                                                                                                                                                                                                                                                          | Rate of the free-running LFO the matrix can use as a source                          |
| CC 39 | LFO Shape             | —               | 0–24 = Triangle · 25–49 = Saw ↑ · 50–74 = Saw ↓ · 75–99 = Square · 100–127 = S&H                                                                                                                                                                                               | Waveform of the free-running LFO                                                     |
| CC 40 | Mod Row 1 Source      | —               | 0–8 = Off · 9–17 = Follower · 18–26 = Exciter · 27–35 = Bloom · 36–44 = Echo · 45–53 = Space · 54–62 = Pan · 63–71 = Random · 72–80 = LFO · 81–89 = Flow · 90–98 = Offset · 99–107 = Velocity · 108–116 = Pressure · 117–121 = MIDI CC · 122–124 = CV In 1 · 125–127 = CV In 2 | What drives the first row of the matrix                                              |
| CC 41 | Mod Row 2 Source      | —               | 0–8 = Off · 9–17 = Follower · 18–26 = Exciter · 27–35 = Bloom · 36–44 = Echo · 45–53 = Space · 54–62 = Pan · 63–71 = Random · 72–80 = LFO · 81–89 = Flow · 90–98 = Offset · 99–107 = Velocity · 108–116 = Pressure · 117–121 = MIDI CC · 122–124 = CV In 1 · 125–127 = CV In 2 | What drives the second row of the matrix                                             |
| CC 42 | Mod Row 3 Source      | —               | 0–8 = Off · 9–17 = Follower · 18–26 = Exciter · 27–35 = Bloom · 36–44 = Echo · 45–53 = Space · 54–62 = Pan · 63–71 = Random · 72–80 = LFO · 81–89 = Flow · 90–98 = Offset · 99–107 = Velocity · 108–116 = Pressure · 117–121 = MIDI CC · 122–124 = CV In 1 · 125–127 = CV In 2 | What drives the third row of the matrix                                              |
| CC 43 | Mod Row 4 Source      | —               | 0–8 = Off · 9–17 = Follower · 18–26 = Exciter · 27–35 = Bloom · 36–44 = Echo · 45–53 = Space · 54–62 = Pan · 63–71 = Random · 72–80 = LFO · 81–89 = Flow · 90–98 = Offset · 99–107 = Velocity · 108–116 = Pressure · 117–121 = MIDI CC · 122–124 = CV In 1 · 125–127 = CV In 2 | What drives the fourth row of the matrix                                             |
| CC 44 | Mod Col 1 Destination | —               | 0–9 = None · 10–19 = Pitch · 20–29 = Feedback Gain · 30–39 = Body · 40–49 = Feedback LPF · 50–59 = Feedback HPF · 60–69 = Echo Send · 70–79 = Echo Time · 80–89 = Echo Feedback · 90–99 = Reverb Mix · 100–109 = Reverb Decay · 110–119 = Exciter Level · 120–127 = Ring       | Parameter the first column of the matrix moves                                       |
| CC 45 | Mod Col 2 Destination | —               | 0–9 = None · 10–19 = Pitch · 20–29 = Feedback Gain · 30–39 = Body · 40–49 = Feedback LPF · 50–59 = Feedback HPF · 60–69 = Echo Send · 70–79 = Echo Time · 80–89 = Echo Feedback · 90–99 = Reverb Mix · 100–109 = Reverb Decay · 110–119 = Exciter Level · 120–127 = Ring       | Parameter the second column of the matrix moves                                      |
| CC 46 | Mod Col 3 Destination | —               | 0–9 = None · 10–19 = Pitch · 20–29 = Feedback Gain · 30–39 = Body · 40–49 = Feedback LPF · 50–59 = Feedback HPF · 60–69 = Echo Send · 70–79 = Echo Time · 80–89 = Echo Feedback · 90–99 = Reverb Mix · 100–109 = Reverb Decay · 110–119 = Exciter Level · 120–127 = Ring       | Parameter the third column of the matrix moves                                       |
| CC 47 | Mod Col 4 Destination | —               | 0–9 = None · 10–19 = Pitch · 20–29 = Feedback Gain · 30–39 = Body · 40–49 = Feedback LPF · 50–59 = Feedback HPF · 60–69 = Echo Send · 70–79 = Echo Time · 80–89 = Echo Feedback · 90–99 = Reverb Mix · 100–109 = Reverb Decay · 110–119 = Exciter Level · 120–127 = Ring       | Parameter the fourth column of the matrix moves                                      |
| CC 48 | Mod Depth 1×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 1 into column 1; negative inverts                                       |
| CC 49 | Mod Depth 1×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 1 into column 2; negative inverts                                       |
| CC 50 | Mod Depth 1×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 1 into column 3; negative inverts                                       |
| CC 51 | Mod Depth 1×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 1 into column 4; negative inverts                                       |
| CC 52 | Mod Depth 2×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 2 into column 1; negative inverts                                       |
| CC 53 | Mod Depth 2×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 2 into column 2; negative inverts                                       |
| CC 54 | Mod Depth 2×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 2 into column 3; negative inverts                                       |
| CC 55 | Mod Depth 2×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 2 into column 4; negative inverts                                       |
| CC 56 | Mod Depth 3×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 3 into column 1; negative inverts                                       |
| CC 57 | Mod Depth 3×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 3 into column 2; negative inverts                                       |
| CC 58 | Mod Depth 3×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 3 into column 3; negative inverts                                       |
| CC 59 | Mod Depth 3×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 3 into column 4; negative inverts                                       |
| CC 60 | Mod Depth 4×1         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 4 into column 1; negative inverts                                       |
| CC 61 | Mod Depth 4×2         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 4 into column 2; negative inverts                                       |
| CC 62 | Mod Depth 4×3         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 4 into column 3; negative inverts                                       |
| CC 63 | Mod Depth 4×4         | −1 … +1         | 0–127                                                                                                                                                                                                                                                                          | Depth of row 4 into column 4; negative inverts                                       |

<!-- END GENERATED: cc-map -->

### Other MIDI Messages

| Message      | What it does                                                                    |
| ------------ | ------------------------------------------------------------------------------- |
| CC 123 Panic | Turns feedback gain and echo feedback down to zero — for when a patch gets away |

Alloy Coil also supports **SysEx** for full patch backup and restore and for its
preset slots. The Alloy Controller uses it, so you never need to send it by hand.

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

## Randomize and Reset

The module has many parameters that can only be changed via the Alloy Controller, MIDI, or presets. For further exploration, you can randomize these parameters and discover new sounds.

**Tap SHIFT three times** to roll a new sound: the exciter and strike settings,
the feedback high-pass, the LFO and the modulation matrix. The knobs' own settings
stay where the knobs are, so the panel still tells the truth. The centre LED
flashes magenta, cyan and yellow. Some things are not rolled: the output level,
MIDI settings and anything that could leave the module silent or running away stay
as they are. The module keeps every value inside a range that still sounds. Tap
three times again for another one — there is no undo, so save a sound you like to
a [preset](#presets) first.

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

Hold **WARP** for a second. The LEDs turn into a slot selector. The bottom LED
lights white to say you are choosing a preset, and the six around it show the
slots.

- **Turn REV DRY/WET** to choose a slot. It moves around the LEDs the same way
  the knob's pointer does. Slots 1–6 are in cyan, then slots 7–12 are in
  orange on the same six LEDs. A slot with a preset in it glows dimly. The
  chosen one is lit fully, and blinks if it is empty. REV DRY/WET does not
  change the sound while you do this.
- **Tap WARP** to load the chosen slot. Its LED blinks green once and the
  panel goes back to normal. Each knob takes over again as you move it.
  Loading an empty slot flashes it red and leaves you choosing.
- **Hold WARP** to save the current sound to the chosen slot. After a
  second its LED turns steady green: let go now to save. It then blinks green
  twice. Saving causes a very short gap in the audio, so do it between sounds
  rather than in the middle of one.
- **Keep holding WARP** to delete the preset in the chosen slot. After five
  seconds its LED turns red: let go now to delete. It then blinks red three
  times. An empty slot stays green, so holding on only saves.
- **Tap SHIFT while still holding WARP** to change your mind: nothing is
  saved or deleted, and you are still choosing.
- **Tap SHIFT**, or leave the panel alone for 15 seconds, to leave without
  doing anything.

### Presets in the Alloy Controller

Use the **Presets** panel in the Alloy Controller to save and load slots and
to name them. You can also export them to files, import them again, and reset
them to the factory sound. Presets store every knob and SHIFT setting, the
strike settings, the modulation matrix, the LFO and the CV output choices.
WARP is a performance control and is not stored in presets. Presets can be
exported from the module and imported on VCVRack plugin and vice-versa.

---

## The Alloy Controller

The Alloy Controller is a free editor for Alloy modules that runs in your browser
at **[alloy.vfmod.com](https://alloy.vfmod.com)**. Use **Chrome or Edge**. Connect
over USB, or over Bluetooth on wireless models, and it shows Alloy Coil's panel
automatically. It has every control, presets, the modulation matrix, an on-screen
keyboard, firmware updates and the Serial Console. It can be installed as an app
from the browser and then works offline. On a phone or tablet it works in Chrome
on Android, over Bluetooth with a wireless model. Browsers on iPhone and iPad
cannot connect to the module.

It also comes as a **VST3 plugin** and a standalone desktop app. In a DAW the
plugin makes every control automatable and saves the whole patch with your
project. In DAWs that send MIDI to plugins, it also plays the module from the
track's notes. It connects to the module over USB by itself, so choose the
module in the plugin rather than as the track's MIDI output. The audio still
comes from the module.

See the Alloy Flux manual for a fuller tour. Everything there applies here.

---

## A Few Things Worth Knowing

**It is meant to be loud, and it is meant to build.** Echo feedback goes past
unity on purpose, and so does the resonator — that is the instrument, not a
fault. The output is soft-clipped so it never hard-clips, and CC 123 is there
when a patch gets away from you.

**FB LPF and FB HPF are inside the loop**, not on the output. They set the band
the feedback is allowed to live in. This is why sweeping the LPF sounds like
the sound decaying rather than a filter closing.

**Several knobs are tapered** so the useful range is spread across the travel —
reverb decay, volume, echo send and exciter level in particular.

---

## Firmware Version

**Hold SHIFT while powering the module on** and the LEDs blink the firmware
version until you press either button. First there is a pause, then **white**
blinks for the major version. Then there is a shorter pause, then **green**
blinks for the minor version. A zero is one short, dim flash, so **v0.3** is a
dim white tick then three green blinks. A **blue** pulse means a development
build with no version number. The press that ends the display does not toggle
WARP.

The Alloy Controller shows the full version, including the last number, in its
header.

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

The same two-point routine as Alloy Flux. You need a source that produces
exactly **+1.000 V** and **+3.000 V**.

1. Hold **WARP** while powering the module on. The bottom-centre LED pulses
   white and the LED beside WARP lights white.
2. Patch **+1.000 V** into V/OCT and tap **WARP**. The LED beside WARP blinks
   while it measures, then the upper-left LED lights.
3. Patch **+3.000 V** and tap **WARP**. Every LED blinks white: saved.

A **red** LED beside WARP means the module refused the measurement, and the
routine starts again from step 2. Either the voltage moved during the
measurement, or the wrong voltage was patched. Tap **SHIFT** to leave without
saving.

Calibration belongs to the module, not the firmware. It survives resetting the
presets, a firmware update, and even switching the module to Alloy Flux and back.

---

Voltage Foundry Modular — Alloy Coil
