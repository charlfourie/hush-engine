# Hush Engine

Generative ambient music for the browser and for games. **Nothing is pre-recorded and it never loops**, yet every place always sounds like itself. When the place changes, the music follows the way a musician would: **key and mode change one note at a time, tempo eases in, nothing jumps.**

**[Try the playground →](https://hush-engine.vercel.app)**

- One file, no dependencies, about 40 KB unminified. Web Audio API only.
- Drops into a game: plays inside your own `AudioContext` and mixer, and can be driven from your game loop.
- Seeded: the same seed and the same calls give the same music, so a saved game sounds the same when it loads.
- Built on music theory, not random notes: scales and keys, chords on scale degrees, motifs in question-and-answer phrases, bars and beats, and a rondo form.
- Events for every chord, bell, phrase, section and key change, so visuals can move with the music.
- TypeScript types included. MIT licence.

It started as the soundtrack for [The Charted Dark](https://charl.space/games/), a slow space-trading game, where each faction's space has its own key and crossing a border should feel like a change in light, not a new track.

## Install

```sh
npm install hush-engine
```

```js
import { create } from 'hush-engine';
```

Or without a build step:

```html
<script src="https://cdn.jsdelivr.net/npm/hush-engine/dist/hush.js"></script>
<script> const hush = HushEngine.create(); </script>
```

## Quick start

```js
import { create } from 'hush-engine';

const hush = create({
  seed: 1234,
  places: {
    harbour: { name: 'Harbour', root: 'D', mode: 'dorian',  bright: 0.45, density: 0.3 },
    deepsea: { name: 'Deep sea', root: 'E', mode: 'aeolian', bright: 0.3,  density: 0.2, tempo: 42 },
  },
});

playButton.onclick = () => hush.start();   // browsers only allow audio after a user gesture

// wherever the player is; cheap to call every frame
hush.setScene({ place: 'deepsea', tint: -0.3, motion: true, near: false });
```

## Concepts

**Places** are the moods of your world: a key, a mode and a character. Give the places that sit next to each other in your world roots a fifth apart (G, D, A, E, B…) and moving between them is a single one-note step.

| Field | Range | Default | What it does |
|---|---|---|---|
| `name` | text | the id | Shown by `describe()` |
| `root` | `'C'`…`'B'` (with `#`/`b`), or 0–11 | `'D'` | The key: the home note |
| `mode` | see below, or an array of semitones | `'dorian'` | The scale |
| `bright` | 0–1 | 0.45 | Muffled to glassy |
| `density` | 0–1 | 0.25 | How busy the melody is |
| `noise` | 0–1 | 0.35 | How much wind |
| `space` | 0–1 | 0.85 | How much reverb |
| `tempo` | 30–120 bpm | 50 | The beat; the echoes follow it |

Modes, brightest to darkest: `lydian`, `ionian` (major), `mixolydian`, `dorian`, `aeolian` (natural minor), plus `majpenta` and `minpenta`. Or your own: `mode: [0, 2, 3, 7, 8]`.

**The scene** is where the listener is right now: `{ place, tint, motion, near }`. `tint` (-1 to 1) darkens or brightens the place (a red dwarf, a sunny afternoon), `motion` brings in a low hum while something travels, `near` brings in faint beacons up close. A new scene must hold for `settle` seconds (2.5) before the music follows, so a camera panning quickly across three borders produces one gentle change at the end.

**The mood** is direct control, for sliders, menus and story beats: `setMood({ key, mode, tempo, bright, density, noise, space })` overrides the current place, field by field. Pass `null` to hand a field back.

## How it changes key

Key and mode changes take the gentlest route there is. The engine searches the 84 combinations of 12 keys and 7 modes for the shortest path where **every step changes one note** (or adds or drops one) and the home note only moves by a fifth or a fourth, or to a relative key with the same notes. Then it walks the path one step every `keyStep` seconds (3):

```
D Dorian → F♯ Dorian:   D Dorian → A Dorian → E Dorian → B Dorian → F♯ Dorian
G Lydian → E Aeolian:   G Lydian → C Lydian (C♯ becomes C) → E Aeolian (same notes, new home)
```

At each step the drone glides to the nearest new voicing, pad notes that no longer belong fade out instead of clashing, and on arrival the new key is confirmed with its home chord. `modulationPath(from, to)` is exported if you want to show the route.

**Tempo** eases towards its target by at most 4% a beat. The two ping-pong delays are timed to the beat; when the tempo moves, the idle one is retimed and the signal cross-fades to it while the old echoes ring out, so there's never a pitch warble.

## The music theory inside

| | |
|---|---|
| **Scales & keys** | Every note comes from the current scale, built on a home note. |
| **Chords & harmony** | Pad chords are stacked thirds on a scale degree. Home (the tonic) is where the music rests; the subdominant, relative and dominant lead away and mostly return. |
| **Melody** | Bells play motifs of three to five notes: mostly steps, sometimes a leap, rising and falling back. The drone holds the home note underneath, like a pedal. |
| **Rhythm & meter** | Bars of four beats (eight steps), phrases of two bars. Every note lands on the grid. |
| **Tension & resolution** | Phrases come in pairs: a question ends on a tone of the current chord, often away from home; the answer comes home to the tonic chord. |
| **Repetition & contrast** | A section restates its motif, varied by sequence (moving it up or down the scale) and by leaving notes out. New sections bring new motifs, in a new register. |
| **Form** | Sections of eight phrases in a rondo: A A B A C A. |
| **Texture, dynamics & timbre** | Six layers through one shared reverb. Phrases swell towards their middle; B sections are a touch louder, C softer and sparser. `bright` sets the timbre. |

## API

### `create(options?)`

| Option | Default | |
|---|---|---|
| `seed` | 1 | The same seed and the same calls give the same music |
| `places` | `PRESETS.hush` | `{ id: place }` |
| `place` | the first | Starting place |
| `volume` | 0.5 | 0–1 |
| `mix` | all 1 | Per-layer levels, 0–2: `{ drone, pad, bells, wind, motion, blips }` |
| `context` | a new one | Play inside your own `AudioContext` |
| `destination` | `context.destination` | Connect to your own node, e.g. a music bus |
| `autoUpdate` | true | `false`: call `update()` from your game loop instead of the built-in timer |
| `settle` | 2.5 | Seconds a new scene must hold before the music follows |
| `minGap` | 4 | Minimum seconds between scene changes |
| `keyStep` | 3 | Seconds between the steps of a key or mode change |

### The engine

| | |
|---|---|
| `start()` | Fade in over four seconds. Call from a user gesture. |
| `stop()` | Fade out over two seconds. An engine-owned context is suspended afterwards. |
| `update()` | Schedule the next stretch of music. Only with `autoUpdate: false`; call at least every 250 ms. |
| `setScene({ place, tint, motion, near })` | Where the listener is. Any field can be left out. Returns `true` if anything changed. |
| `setPlace(id)` | Shorthand for `setScene({ place })`. |
| `setMood({ key, mode, tempo, bright, density, noise, space }, { settle })` | Steer directly, over the place. `null` hands a field back. Waits `settle` seconds (0.6) for more changes, e.g. while a slider is being dragged. |
| `clearMood()` | Hand everything back to the place. |
| `addPlace(id, place)` | Add or replace a place at runtime. |
| `setVolume(v)`, `setMix({ layer: level })` | Levels; they glide. |
| `on(event, fn)` → unsubscribe, `off(event, fn)` | See events. |
| `analyser()` | An `AnalyserNode` on the output, for scopes and visuals. |
| `describe()` | `"Harbour · D Dorian"`: the place and the key actually sounding. |
| `state` | `{ key, mode, tempo, target, stepsToGo, waiting, section, bar, chord }` |
| `scene`, `mood`, `places`, `mix`, `playing`, `output`, `context` | Read-only views. |
| `dispose()` | Stop at once and release everything. |

### Events

Every event carries `time`: the audio-clock time it sounds at, slightly ahead of now, so you can schedule visuals to land with it.

| Event | Data |
|---|---|
| `change` | A new scene or mood was taken up: `{ description, target, scene, from, steps }` |
| `key` | One step of a key change: `{ from, to, remaining }` |
| `tempo` | The tempo arrived: `{ tempo }` |
| `section` | `{ section: 'A' \| 'B' \| 'C', phrase }` |
| `phrase` | `{ section, phrase, answer, played, degrees }` |
| `chord` | `{ notes, duration, degree }` (MIDI notes; degree 0 is home) |
| `bell` | `{ note, level, pan }` |
| `drone` | `{ notes }` |
| `blip`, `start`, `stop` | |

### Also exported

`definePlace(id, place)` (validate a place), `modulationPath(from, to)`, `PRESETS` (`hush` and `chartedDark`), `SCALES`, `LAYERS`, `NOTE_NAMES`, `TEMPO_RANGE`, `VERSION`.

## Recipes

**Inside your game's mixer, driven by your loop**

```js
const hush = create({ context: game.audio, destination: game.musicBus, autoUpdate: false });
function frame() { hush.update(); /* … */ requestAnimationFrame(frame); }
```

**Regions on a map**

```js
const hush = create({ places: PRESETS.chartedDark });
setInterval(() => hush.setScene({ place: regionAt(camera), near: camera.zoom > 8, motion: ship.moving }), 500);
```

**A story beat**

```js
hush.setMood({ mode: 'aeolian', tempo: 40, bright: 0.25 });   // something has gone wrong
// later
hush.clearMood();
```

**Visuals on the beat**

```js
hush.on('bell', ({ time, note }) => setTimeout(() => flash(note), (time - hush.context.currentTime) * 1000));
```

## Development

```sh
npm test        # builds dist/ and runs the tests (Node 18+), using a stand-in audio context
npm run build   # src/hush.mjs → dist/hush.mjs (ES module) and dist/hush.js (script tag / CommonJS)
```

Open `index.html` through any static server for the playground. The tests check, among other things, that every note stays in the scale, that every key change moves one note per step, that the same seed gives the same music, and that answers resolve home.

See [ROADMAP.md](ROADMAP.md) for where it's going and [CONTRIBUTING.md](CONTRIBUTING.md) to help.

## Licence

MIT © Charl Fourie
