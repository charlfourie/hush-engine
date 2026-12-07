<p align="center">
  <a href="https://hush-engine.vercel.app"><img src=".github/banner.svg" alt="Hush Engine: generative ambient music for the browser and games. Never loops, always in key, changes like a musician would." width="100%"></a>
</p>

<p align="center">
  <a href="https://hush-engine.vercel.app"><strong>Play with it →</strong></a>
  &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a>
  &nbsp;·&nbsp;
  <a href="#styles">Styles</a>
  &nbsp;·&nbsp;
  <a href="#api">API</a>
  &nbsp;·&nbsp;
  <a href="ROADMAP.md">Roadmap</a>
</p>

<p align="center">
  <img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-c9b8ff?style=flat-square">
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-0-8fd3c7?style=flat-square">
  <img alt="TypeScript types included" src="https://img.shields.io/badge/types-included-8fd3c7?style=flat-square">
  <img alt="Web Audio API" src="https://img.shields.io/badge/runs%20on-Web%20Audio-c9b8ff?style=flat-square">
  <img alt="Version 0.1.0" src="https://img.shields.io/badge/version-0.1.0-30363f?style=flat-square">
</p>

---

**Hush Engine** writes ambient music live, in the browser, for as long as you let it play. Nothing is pre-recorded and nothing loops, yet every place in your world always sounds like itself. When the place changes, the music follows the way a musician would: **key and mode change one note at a time, tempo eases in, and nothing ever jumps.**

It's small, dependency-free and built to live inside games: give it your audio context and mixer, drive it from your game loop, and listen to its events to move your visuals with the music.

> It started as the soundtrack for [The Charted Dark](https://charl.space/games/), a slow space-trading game, where each faction's space has its own key and crossing a border should feel like a change in light, not a new track.

## Why it's different

| | |
|---|---|
| 🎼 **Composed, not random** | Chords on scale degrees, motifs in question-and-answer phrases, bars and beats, and a rondo form. Tension builds and resolves home. |
| 🔑 **Musical transitions** | The shortest one-note-at-a-time route between any two keys and modes. Tempo eases. Echoes cross-fade to the new beat. |
| 🎨 **Seven styles** | Glass bells, felt piano, worn tape, choir, gamelan, dark drones and pulsing arpeggios, from one engine. |
| 🎮 **Made for games** | Your own `AudioContext` and mixer, your own game loop, scene changes that wait for the camera to settle, events on the audio clock. |
| 🌱 **Deterministic** | The same seed and the same calls give the same music, so a saved game sounds the same when it loads. |
| 🪶 **Small** | One file, no dependencies, about 50 KB unminified. TypeScript types included. |

## Quick start

```sh
npm install hush-engine
```

```js
import { create } from 'hush-engine';

const hush = create({
  seed: 1234,
  places: {
    harbour: { name: 'Harbour', root: 'D', mode: 'dorian',  style: 'felt', tempo: 56 },
    deepsea: { name: 'Deep sea', root: 'E', mode: 'aeolian', style: 'deep', tempo: 40, bright: 0.3 },
  },
});

playButton.onclick = () => hush.start();      // browsers only allow audio after a user gesture

// Wherever the player is. Cheap to call every frame.
hush.setScene({ place: 'deepsea', tint: -0.3, motion: true });
```

No build step? The script build puts `HushEngine` on `window`:

```html
<script src="https://cdn.jsdelivr.net/npm/hush-engine/dist/hush.js"></script>
<script>
  const hush = HushEngine.create({ places: HushEngine.PRESETS.hush });
  document.querySelector('button').onclick = () => hush.start();
</script>
```

## Styles

A style changes the instruments and how they behave, not the key. Every place can have its own, and switching mid-piece is seamless: new notes use the new instruments while the old ones ring out.

| Style | Melody | Chords | Character |
|---|---|---|---|
| `glass` | FM glass bells | warm saw pads | The original: clear, spacious, starlit |
| `felt` | felt piano | soft organ | Close and intimate, in the vein of *Music for Airports* |
| `tape` | felt piano | soft organ | The same, on a worn cassette: wow, flutter and vinyl crackle |
| `choir` | a breathy whistle | voices on an open "ah" | Human and hymn-like |
| `chime` | gamelan bars that beat against each other | thin pads | Bright, busy, shimmering |
| `deep` | rare, low bells | dark, closed pads | Dark ambient: a heavy drone and a lot of space |
| `pulse` | sparse bells | warm pads | A Berlin-school arpeggio that follows the chords and the tempo |

## How it changes key

<p align="center"><img src=".github/modulation.svg" alt="The circle of fifths, with the route from D Dorian to F sharp Dorian: D, A, E, B, F sharp. Each step changes one note: F becomes F sharp, C becomes C sharp, G becomes G sharp, D becomes D sharp." width="720"></p>

The engine searches all 84 combinations of 12 keys and 7 modes for the shortest path where **every step changes one note** (or adds or drops one), and the home note only moves by a fifth or a fourth, or to a relative key with the same notes. It walks the path one step every three seconds. At each step the drone glides to the nearest new voicing, pad notes that no longer belong fade out instead of clashing, and the arrival is confirmed with the new home chord.

```
D Dorian → F♯ Dorian    D Dorian → A Dorian → E Dorian → B Dorian → F♯ Dorian
G Lydian → E Aeolian    G Lydian → C Lydian (C♯ becomes C) → E Aeolian (same notes, new home)
```

**Tempo** eases towards its target by at most 4% a beat. The echoes come from two ping-pong delays timed to the beat: when the tempo moves, the idle one is retimed and the sound cross-fades to it while the old echoes ring out. No pitch warble.

## The music theory inside

| | |
|---|---|
| **Scales & keys** | Every note comes from the current scale, built on a home note: seven calm modes from bright Lydian to dark Aeolian, two pentatonics, or your own. |
| **Chords & harmony** | Pad chords are stacked thirds on a scale degree. Home (the tonic) is where the music rests; the subdominant, relative and dominant lead away and mostly return. |
| **Melody** | Motifs of three to five notes: mostly steps, sometimes a leap, rising then falling back. The drone holds the home note underneath, like a pedal. |
| **Rhythm & meter** | Bars of four beats, phrases of two bars. Every note lands on the grid. |
| **Tension & resolution** | Phrases come in pairs: a question ends on a tone of the current chord, often away from home; the answer comes home to the tonic chord. |
| **Repetition & contrast** | Sections restate their motif, varied by sequence (moved up or down the scale) and by leaving notes out. New sections bring new motifs in a new register. |
| **Form** | Sections of eight phrases in a rondo: A A B A C A. |
| **Texture, dynamics & timbre** | Eight layers through one shared reverb. Phrases swell towards their middle; B sections are a touch louder, C sections softer and sparser. Styles set the timbre. |

## Concepts

**Places** are the moods of your world. Give places that sit next to each other roots a fifth apart (G, D, A, E, B…) and moving between them is a single one-note step.

| Field | Range | Default | |
|---|---|---|---|
| `name` | text | the id | Shown by `describe()` |
| `root` | `'C'`…`'B'` with `#` or `b`, or 0–11 | `'D'` | The key: the home note |
| `mode` | a mode name, or an array of semitones | `'dorian'` | `lydian`, `ionian` (major), `mixolydian`, `dorian`, `aeolian` (minor), `majpenta`, `minpenta`, or e.g. `[0, 2, 3, 7, 8]` |
| `style` | a style name | `'glass'` | See [Styles](#styles) |
| `tempo` | 30–120 bpm | 50 | The beat; the echoes follow it |
| `bright` | 0–1 | 0.45 | Muffled to glassy |
| `density` | 0–1 | 0.25 | How busy the melody is |
| `noise` | 0–1 | 0.35 | How much wind |
| `space` | 0–1 | 0.85 | How much reverb |

**The scene** is where the listener is right now: `{ place, tint, motion, near }`. `tint` (−1 to 1) darkens or brightens the place, `motion` brings in a low hum while something travels, `near` brings in faint beacons up close. A new scene must hold for 2.5 seconds before the music follows, so a camera panning across three borders produces one gentle change at the end.

**The mood** is direct control for sliders, menus and story beats: `setMood({ key, mode, style, tempo, bright, density, noise, space })` overrides the place, field by field. Pass `null` to hand a field back.

## API

### `create(options?)`

| Option | Default | |
|---|---|---|
| `seed` | 1 | The same seed and the same calls give the same music |
| `places` | `PRESETS.hush` | `{ id: place }` |
| `place` | the first | Starting place |
| `volume` | 0.5 | 0–1 |
| `mix` | all 1 | Per-layer levels, 0–2 |
| `context` | a new one | Play inside your own `AudioContext` or `OfflineAudioContext` |
| `destination` | `context.destination` | Connect to your own node, e.g. a music bus |
| `autoUpdate` | `true` | `false`: call `update()` from your own loop |
| `settle` | 2.5 | Seconds a new scene must hold before the music follows |
| `minGap` | 4 | Minimum seconds between scene changes |
| `keyStep` | 3 | Seconds between the steps of a key or mode change |

### Methods and properties

| | |
|---|---|
| `start()` · `stop()` | Fade in over four seconds · out over two. Start from a user gesture. |
| `update()` | Schedule the next stretch of music. Only with `autoUpdate: false`; at least every 250 ms. |
| `setScene({ place, tint, motion, near })` | Where the listener is. Returns `true` if anything changed. |
| `setPlace(id)` | Shorthand for `setScene({ place })`. |
| `setMood(mood, { settle })` | Steer directly. Waits `settle` seconds (0.6) for more changes, e.g. while a slider is dragged. |
| `clearMood()` | Hand everything back to the place. |
| `addPlace(id, place)` | Add or replace a place at runtime. |
| `setVolume(v)` · `setMix({ layer: level })` | Levels glide. Layers: `drone`, `pad`, `bells` (the melody), `wind`, `motion`, `blips`, `pulse`, `texture`. |
| `on(event, fn)` → unsubscribe · `off(event, fn)` | See below. |
| `analyser()` | An `AnalyserNode` on the output, for scopes and visuals. |
| `describe()` | `"Harbour · D Dorian"`: the place and the key actually sounding. |
| `state` | `{ key, mode, tempo, style, target, stepsToGo, waiting, section, bar, chord }` |
| `scene` · `mood` · `places` · `mix` · `playing` · `output` · `context` | Read-only. |
| `dispose()` | Stop at once and release everything. |

### Events

Every event carries `time`: the audio-clock time it sounds at, slightly ahead of now, so visuals can land with it.

| Event | Data |
|---|---|
| `change` | A new scene or mood was taken up: `{ description, target, scene, from, steps }` |
| `key` | One step of a key change: `{ from, to, remaining }` |
| `tempo` | The tempo arrived: `{ tempo }` |
| `section` · `phrase` | `{ section, phrase }` · `{ section, phrase, answer, played, degrees }` |
| `chord` | `{ notes, duration, degree }`: MIDI notes; degree 0 is home |
| `bell` | A melody note: `{ note, level, pan, instrument }` |
| `pulse` · `drone` · `blip` | `{ note }` · `{ notes }` · `{}` |
| `start` · `stop` | |

Also exported: `definePlace`, `modulationPath`, `PRESETS` (`hush`, `chartedDark`), `STYLES`, `SCALES`, `LAYERS`, `NOTE_NAMES`, `TEMPO_RANGE`, `VERSION`.

## Recipes

<details>
<summary><strong>Inside your game's mixer, driven by your loop</strong></summary>

```js
const hush = create({ context: game.audio, destination: game.musicBus, autoUpdate: false });
function frame() { hush.update(); /* … */ requestAnimationFrame(frame); }
```
</details>

<details>
<summary><strong>Regions on a map</strong></summary>

```js
const hush = create({ places: PRESETS.chartedDark });
setInterval(() => hush.setScene({ place: regionAt(camera), near: camera.zoom > 8, motion: ship.moving }), 500);
```
</details>

<details>
<summary><strong>A story beat</strong></summary>

```js
hush.setMood({ mode: 'aeolian', style: 'deep', tempo: 40, bright: 0.25 });   // something has gone wrong
// later
hush.clearMood();
```
</details>

<details>
<summary><strong>Visuals on the beat</strong></summary>

```js
hush.on('bell', ({ time, note }) => setTimeout(() => flash(note), (time - hush.context.currentTime) * 1000));
```
</details>

<details>
<summary><strong>Render to audio, offline</strong></summary>

```js
const secs = 120, ctx = new OfflineAudioContext(2, 44100 * secs, 44100);
const hush = create({ seed: 7, context: ctx, autoUpdate: false, places: { p: { root: 'F', style: 'tape' } } });
for (let t = 0.25; t < secs; t += 0.25) ctx.suspend(t).then(() => { hush.update(); ctx.resume(); });
hush.start();
const buffer = await ctx.startRendering();   // an AudioBuffer: encode it to WAV for a trailer
```
</details>

## Development

```sh
npm test        # builds dist/ and runs the tests with a stand-in audio context (Node 18+)
npm run build   # src/hush.mjs → dist/hush.mjs (ES module) and dist/hush.js (script tag / CommonJS)
npx serve .     # the playground, at index.html
```

The tests check that every note stays in the scale, every key change moves one note per step, answers resolve home, every style plays its own instruments, and the same seed gives the same music.

Where it's going: [ROADMAP.md](ROADMAP.md). Want to help: [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

MIT © [Charl Fourie](https://charl.space)
