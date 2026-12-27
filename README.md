<p align="center">
  <a href="https://hush.charl.space"><img src=".github/banner.svg" alt="Hush Engine: generative ambient music for the browser and games. Never loops, always in key, changes like a musician would." width="100%"></a>
</p>

<p align="center">
  <a href="https://hush.charl.space"><strong>Play with it →</strong></a>
  &nbsp;·&nbsp;
  <a href="https://hush.charl.space/live.html">Hush Live</a>
  &nbsp;·&nbsp;
  <a href="https://hush.charl.space/posters.html">Seed posters</a>
  &nbsp;·&nbsp;
  <a href="https://hush.charl.space/learn.html">Learn how it works</a>
  &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a>
  &nbsp;·&nbsp;
  <a href="#simple-mode">Simple mode</a>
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
  <img alt="Free forever" src="https://img.shields.io/badge/free-forever-8fd3c7?style=flat-square">
  <a href="https://github.com/charlfourie/hush-engine/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/charlfourie/hush-engine/actions/workflows/test.yml/badge.svg"></a>
  <img alt="Version 0.9.0" src="https://img.shields.io/badge/version-0.9.0-30363f?style=flat-square">
</p>

---

**Hush Engine** writes ambient music live, in the browser, for as long as you let it play. Nothing is pre-recorded and nothing loops, yet every place in your world always sounds like itself. When the place changes, the music follows the way a musician would: **key and mode change one note at a time, tempo eases in, and nothing ever jumps.**

And it's built to be left on. Generative music shouldn't just never repeat exactly: **nobody listening should be able to hear it repeat**, however long they listen. Hush borrows Brian Eno's tools for that: tape loops of lengths that never line up, long free echoes, themes that drift as the hours go by, and sections that rest.

It's small, dependency-free and built to live inside games: give it your audio context and mixer, drive it from your game loop, and listen to its events to move your visuals with the music.

**Free forever.** Hush Engine is MIT-licensed and will never be paid, freemium or "pro". Its recorded instruments are public domain (CC0). Music you make with it is yours: use it in anything, commercial or not, with no royalties and no credit required.

## Made for musicians, not instead of them

Hush Engine is an instrument. It will never replace producers, composers or musicians, and it isn't trying to. Somebody still has to choose the places, shape the sound and decide what it should feel like.

Use it to find ideas, build textures, score a world that never stops moving, or play along with. If your project can hire a composer, hire one, and give them Hush to work with.

Hush isn't trained on anyone's music. It's written rules, synthesis and public domain recordings.

## Why it's different

| | |
|---|---|
| 🎼 **Composed, not random** | Chord progressions from film and anime scores in open voicings with sixths, sevenths and ninths, motifs in question-and-answer phrases, bars and beats. Tension builds and resolves home. |
| 🧠 **A composer with a memory** | Each seed is its own composer. It remembers its motifs and brings them back changed, plans cadences for the end of each section, shapes sections into a form (intro, statement, contrast, swell, breakdown, return, coda), lets voices answer and move against the melody, and breathes in time. [No extra controls](#the-deep-composer). |
| 🔑 **Musical transitions** | The shortest one-note-at-a-time route between any two keys and modes. Tempo eases. Echoes cross-fade to the new beat. |
| 🌫️ **Sound and space** | A slow seeded "weather" that moves light, reverb and stereo width together over minutes, layers that unfold one by one, mid-side width, and a mix kept clean: 80 Hz high-passes, a reverb free of low end, pre-delay in every room. |
| ⏳ **Hours, not minutes** | Eno-style tape loops whose lengths never line up, motifs that drift after each full form, sections that rest, polymeter and free tape echoes. A built-in check measures how repetitive it gets over simulated hours. |
| 🎻 **Real instruments** | Recorded grand piano, harp, vibraphone (struck and bowed), kalimba, hand chimes, church organ and wine glasses, alongside the synths. Public domain, streamed only when a style needs them. |
| 🎨 **Thirteen styles, five rooms** | From glass bells and felt piano to choirs, gamelan, a cathedral, pulsing arpeggios and Eno's airport tape loops, in a chamber, hall, cathedral, cave or open space. |
| 🎚️ **Finished sound** | A compressor and limiter on the output, every style matched to the same loudness, rooms matched in energy, and notes placed with a player's looseness. |
| 🎚️ **Reacts to the game** | One intensity control from calm to danger, stingers that land in key on the next beat, leitmotifs for places and characters, and ducking under dialogue, by hand or automatically. |
| 🎮 **Made for games** | Your own `AudioContext` and mixer, your own game loop, scene changes that wait for the camera to settle, events on the audio clock. |
| 🌱 **Deterministic** | The same seed and the same calls give the same music, so a saved game sounds the same when it loads. |
| 🛡️ **Built to keep running** | A Web Worker clock that keeps time in background tabs, recovery from stalls without a burst of notes, a voice budget, a light mode for weak phones, iOS silent-switch handling, and every style checked in Chromium, Firefox and WebKit on every change. |
| 🪶 **Small** | One file, no dependencies, about 34 KB gzipped (87 KB minified). Instruments load on demand. TypeScript types included. |

## Quick start

Hush Engine is distributed from GitHub, pinned to a release tag. The quickest way in needs no install and no build step: import it from jsDelivr.

```html
<script type="module">
  import { create } from 'https://cdn.jsdelivr.net/gh/charlfourie/hush-engine@v1.4.0/src/hush.mjs';

  const hush = create({
    seed: 1234,
    places: {
      harbour: { name: 'Harbour', root: 'D', mode: 'dorian',  style: 'felt', tempo: 56 },
      deepsea: { name: 'Deep sea', root: 'E', mode: 'aeolian', style: 'deep', tempo: 40, bright: 0.3 },
    },
  });

  // Browsers only allow audio after a user gesture.
  document.querySelector('button').onclick = () => hush.start();

  // Wherever the player is. Cheap to call every frame.
  hush.setScene({ place: 'deepsea', tint: -0.3, motion: true });
</script>
```

Other ways to get it, all from GitHub:

- **Download** `hush.mjs` (ES module) or `hush.js` (classic `<script>` tag, puts `HushEngine` on `window`) from the [latest release](https://github.com/charlfourie/hush-engine/releases/latest) and serve it with your game. Each has a minified twin, `hush.min.mjs` and `hush.min.js`, attached to the same release.
- **In a bundled project** (Vite, webpack, TypeScript), add the GitHub repository as a dependency, pinned to the tag, then `import { create } from 'hush-engine'`. Your package manager fetches it from GitHub and builds it on install:

  ```sh
  npm install github:charlfourie/hush-engine#v1.4.0
  ```

  TypeScript types come with it, so your editor autocompletes `create()`, `simple()`, places, moods, meters, harmony and every event, and flags a typo like `meter: 6` or `sound: 'kazoo'`. They are right for `import`, for `require()` (which returns `HushEngine` itself, no `.default`), for bundlers, and for the `HushEngine` global from a `<script>` tag:

  ```ts
  import { create, type Place, type Engine } from 'hush-engine';

  const cave: Place = { root: 'C#', mode: 'aeolian', style: 'deep', meter: '3/4', harmony: 'colour' };
  const music: Engine = create({ places: { cave } });
  music.on('chord', (e) => console.log(e.name));   // e is typed: 'IVmaj9', '♭VIadd9', …
  ```

## Simple mode

Just want calm music on a page? `simple()` is the whole engine behind five controls: play, a sound, the next sound, a mood and a volume.

```js
import { simple } from 'hush-engine';

const music = simple();
playButton.onclick = () => music.play();   // from a user gesture
nextButton.onclick = () => music.next();   // piano → harp → glass → choir → crystal → deep → piano
music.sound('crystal');                    // or pick one by name
music.mood(0.6);                           // 0 calm … 1 lively, eased in over a couple of seconds
music.volume(0.4);                         // 0–1
```

| Sound | What you hear |
|---|---|
| `piano` | Soft felt piano over an organ, in a small room |
| `harp` | Concert harp over bowed vibraphone, in a hall |
| `glass` | FM glass bells over warm pads |
| `choir` | Voices on an open "ah", with a breathy whistle |
| `crystal` | Rubbed wine glasses, endless and soft |
| `deep` | Low bells, a heavy drone and a lot of space |

Each sound brings its own key, tempo and room, plays [colour harmony](#colour-harmony) and its style's [theme in slow arcs](#themes-and-arcs), and switching glides there the way every change in Hush does. Options are `sound`, `mood` and `volume` to start with, and anything else is passed to [`create()`](#createoptions) (for example `seed`, `context` or `samples`). With no argument, `sound()`, `mood()` and `volume()` tell you the current value. For games, `music.cue('discovery')` plays a [cue](#cues) in key on the next beat, and `music.sound('deep', { at: 'bar', over: 8, cue: 'arrival' })` [travels](#transitions) there on the bar; `toggle()` plays or stops, and `music.engine` is the full engine underneath whenever you need more. The playground opens in this simple view, with a button to show every control.

## Styles

A style changes the instruments and how they behave, not the key. Every place can have its own, and switching mid-piece is seamless: new notes use the new instruments while the old ones ring out.

### Recorded instruments

| Style | Melody | Chords | Room | Character |
|---|---|---|---|---|
| `felt` | grand piano, played softly | soft organ | chamber | Close and intimate, in the vein of *Music for Airports* |
| `tape` | grand piano | soft organ | chamber | The same, on a worn cassette: wow, flutter and vinyl crackle |
| `harp` | concert harp | bowed vibraphone | hall | Flowing and warm |
| `vibes` | vibraphone, soft mallets | bowed vibraphone | hall | Late-night, glowing |
| `kalimba` | kalimba | soft organ | chamber | Bright, plucked, a little earthy |
| `cathedral` | hand chimes | church organ | cathedral | Still and vast |
| `crystal` | rubbed wine glasses | warm pads | space | Glass harmonica: pure, sustained, otherworldly |
| `nocturne` | grand piano, played softly | humming voices, in open voicing | cathedral | Piano in a long reverb over a soft hum: warm, unhurried, a lullaby |
| `airports` | grand piano, sparse, over piano tape loops | soft organ | hall | After *Music for Airports*: loops that never line up, free echoes, the odd reversed swell and half-speed note |

They come from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) (CC0), prepared by [`tools/prepare-samples.py`](tools/prepare-samples.py): trimmed, tuned (each note's tuning is measured and corrected), normalised per instrument and encoded as small MP3s, about 3.7 MB for all of them. They're streamed from a free CDN only when a style needs them; until they land, or if they can't, the style's synth stands in, so the music never waits.

### Synthesised

| Style | Melody | Chords | Character |
|---|---|---|---|
| `glass` | FM glass bells | warm saw pads | The original: clear, spacious, starlit |
| `choir` | a breathy whistle | voices on an open "ah" | Human and hymn-like |
| `chime` | gamelan bars that beat against each other | thin pads | Bright, busy, shimmering |
| `deep` | rare, low bells | dark, closed pads | Dark ambient: a heavy drone and a lot of space |
| `pulse` | sparse bells | warm pads | A Berlin-school arpeggio that follows the chords and the tempo |

### Rooms

`chamber` (small and close), `hall` (the default), `cathedral` (long and high), `cave` (dark, with early echoes off the walls) and `space` (endless and soft). A style brings its own room, a place or a mood can choose another, and changing room cross-fades between two reverbs. Every room carries the same energy, so a bigger room sounds bigger, not louder.

## Making it react to the game

```js
hush.setIntensity(0.8);            // combat: busier, higher, more tension, an arpeggio rises in
hush.cue('discovery');             // a new system charted: a rising cue on the next beat, in key
hush.transition('station', { at: 'bar', over: 8, cue: 'arrival' }); // a new scene, the way a score marks one
hush.quote();                      // the place's own theme as the next phrase
hush.duckFrom(game.dialogueBus);   // dip under dialogue automatically
```

**Intensity** (`setIntensity(0–1, { ramp })`) is tension without a change of place: the melody plays more often, climbs, and fills its gaps with passing notes; chords stay away from home longer; every filter opens; the drone and pads fill out; and from about halfway an arpeggio on the chord rises in, even in styles that don't have one. It eases there over `ramp` seconds (2) and never touches the key, so pulling it back down is seamless.

<a id="cues"></a>**Cues** (`cue(name, { at, over, spacing, level })`) are short phrases written in scale degrees, so they're always in the current key, played on the current instrument, and they wait for the next beat: `discover` (a rising arpeggio), `arrive` (a settling fall), `success` and `levelup` (bright, climbing, and confirmed with a soft home chord), `reward` (high and quick), `pickup` (a short sparkle), `secret` (open fifths that end on the second, unresolved), `danger` (below the home note) and `fail` (a slow fall). The nouns work too: `discovery`, `arrival`, `failure`, `item`, `level-up`. Or pass your own degrees: `cue([0, 4, 7])`.

- `at`: `'beat'` (the default), `'bar'` (the next downbeat), `'phrase'` (the top of the next phrase) or `'now'`.
- `over`: `'chord'` plays the cue over the chord that's sounding, so a discovery under the subdominant arpeggiates the subdominant; under a borrowed chord it borrows its notes, as the melody does. It's the default for every cue that doesn't land home. `'home'` plays it over the tonic, as `stinger()` does.
- A cue is humanised from a random stream of its own, so the music after it is exactly the music there would have been without it. The `cue` event gives `{ time, end, name, degrees, notes, at }`.

`stinger(name, { when, spacing, level })` is the 0.4 form, kept as it was: always over home, on the next beat or `{ when: 'now' }`.

<a id="transitions"></a>**Transitions** (`transition(place, { at, over, cue, cueOptions, mood })`) change place the way a score marks a new scene. `setPlace()` waits for the scene to settle and then glides; `transition()` is for a moment you choose: a door, a cutscene, a warp.

- `at`: it starts on the next `'bar'` (the default), `'beat'` or `'phrase'`, or `'now'`.
- `over`: the seconds the walk through the keys between should take (by default each step takes three). Colour, room and light glide over the same time.
- `cue`: played when the new key lands, on the next beat: `true` for `arrive`, or any cue name or degrees, with `cueOptions`.
- `mood`: `setMood()` fields to change on the way, or `null` to hand every field back to the new place. `transition(null, { mood })` changes mood on the bar without moving.
- A `transition` event fires with `stage: 'start'` (`{ from, to, steps, at }`) and `stage: 'arrive'` (`{ cue }`, the time the cue starts); `state.transition` says whether one is waiting or travelling. A later `setScene()`, `setMood()` or `transition()` replaces one that's still waiting for its bar.

- `after`: an audio time. It waits for the first bar (or beat, or phrase) from then on, so a change can be planned well ahead.

**Leitmotifs**: give a place `motif: [0, 2, 4, 2, 0]` (scale degrees), or `motif: true` for one made from its name, and the theme opens every A section there. `quote()` plays it as the next phrase, whenever the story wants it; `quote([4, 3, 2, 1, 0])` plays any theme. Written in degrees, a theme follows the key wherever the music goes.

**Ducking**: `duck(0.35)` lowers the music to 35% with a quick attack, `duck(false)` brings it back over a slower release. `duckFrom(node)` listens to an audio node (a dialogue bus, a voice-over element) and ducks whenever it carries sound, with a short hold so it doesn't pump between words.

## How it changes key

<p align="center"><img src=".github/modulation.svg" alt="The circle of fifths, with the route from D Dorian to F sharp Dorian: D, A, E, B, F sharp. Each step changes one note: F becomes F sharp, C becomes C sharp, G becomes G sharp, D becomes D sharp." width="720"></p>

The engine searches all 84 combinations of 12 keys and 7 modes for the shortest path where **every step changes one note** (or adds or drops one), and the home note only moves by a fifth or a fourth, or to a relative key with the same notes. It walks the path one step every three seconds. At each step the drone glides to the nearest new voicing, pad notes that no longer belong fade out instead of clashing, and the arrival is confirmed with the new home chord.

```
D Dorian → F♯ Dorian    D Dorian → A Dorian → E Dorian → B Dorian → F♯ Dorian
G Lydian → E Aeolian    G Lydian → C Lydian (C♯ becomes C) → E Aeolian (same notes, new home)
```

**Tempo** eases towards its target by at most 4% a beat. The echoes come from two ping-pong delays timed to the beat: when the tempo moves, the idle one is retimed and the sound cross-fades to it while the old echoes ring out. No pitch warble.

## Hours, not minutes

Notes that never repeat exactly aren't enough. A listener recognises the *shape* of a phrase, its rises and falls, even moved up or down, so a piece that keeps restating the same motifs turns, an hour in, into a loop you can hum. These are for games and apps that leave the music on all evening. Each one is [a lesson you can play](https://hush.charl.space/learn.html).

**Tape loops** (`loops` on a place, mood or style). After Eno's "2/1" from *Ambient 1: Music for Airports*, built from loops of about 23.5, 25.9 and 29.9 seconds: a few notes of the home chord, each repeating on its own loop length, chosen from the seed so that no two are in a simple ratio (within 1% of a/b for a, b ≤ 9). Loops of 3, 4 and 6 seconds come back together every 12 seconds; the default lengths take years. They follow every key change, keep turning silently while the layer is off, and have a `mix` level of their own. Give your own with `loopLengths` or `setLoopLengths()`: lengths you give all start together, so you hear whether they come back into line.

**Drift** (`drift`, default 0.3). Once each full form has gone by (A A B A C A: five to fifteen minutes, by tempo), motifs move on a little: a note steps up or down, a note moves to another beat, and now and then a motif is retired for a new one. Leitmotifs never drift. `node tools/repetition.mjs` measures it over three simulated hours:

| place | drift | third-hour phrase shapes already heard in the first half hour | most common shape |
|---|---|---|---|
| harbour | 0 | 94% | 29% of all phrases |
| harbour | 0.3 | 28% | 15% |
| river | 0 | 94% | 30% |
| river | 0.3 | 9% | 9% |
| terminal | 0 | 68% | 36% |
| terminal | 0.3 | 4% | 14% |

**Breath** (`breath`, 0–1, default 0). At the top of a section, sometimes the melody rests for the whole section and the pads fall back, while the drone, wind and loops carry on. Never the opening section, never twice running.

**Polymeter** (`cycle`, 5–15 or 0). The opening notes of each phrase become a short cell that repeats every `cycle` eighth notes, counted from the start of the piece, so against the phrase it lands somewhere new each time round.

<a id="time-signatures"></a>**Time signatures** (`meter`: 3, 4 or 5 beats in a bar, default 4). A phrase is always two bars, so in 3/4 it is 12 eighth notes and in 5/4 it is 20. The composer writes its phrase as it always does, then fits it to the bar. In 3/4 (a slow waltz) the fourth beat folds onto the third. In 5/4, counted 3 + 2 as in *Take Five*, the second half of the bar moves onto the accent on beat four. Polymeter, stingers, echoes and the arpeggio keep to the same beat. A change of meter, from a place or `setMood({ meter })`, waits for the next phrase, so no bar is ever cut short. In 4/4 the notes are exactly what they were before.

**Free echoes** (`echoes: 'free'`). Long tape echoes, about 3 to 9 seconds, darker and with more feedback, timed to nothing, as in *Discreet Music*. They cross-fade in from the beat-timed echoes and back.

**Tape treatments** (style fields `reverse` and `slow`). A new chord can be swelled into by a reversed note, and a loop note can be a recording an octave up played at half speed: the same pitch, longer and darker.

### Sound and space

From ambient production practice: slow movement over minutes, a clean low end, and space you can hear.

**Weather** (`weather`, 0–1, default 0.5, on a place or mood). One slow seeded random walk, a step every 30–60 seconds, gliding over about a minute: it opens and closes the light, the reverb and the stereo width together, so a place breathes even when nothing happens in the game. Measured on a ten-minute render at full weather: width moves about ±2.5 dB and brightness about ±1.5 dB, while loudness holds within ±0.6 dB. `0` holds still.

**Width** (`width`, 0–2, default 1). Mid-side on the whole mix: `0` is mono, `2` very wide. Mid (what both speakers share) is left alone, so nothing moves and the low end stays centred.

**Unfold** (`unfold` seconds on `create()`, or `start({ unfold })`). The layers come in one at a time: drone and wind at once, then pads, texture, loops, melody and arpeggio, each fading in. Short (20–40 s) for a game's title screen, long (a few minutes) for listening. The notes are chosen all along, unheard, so unfolding never changes what plays.

**A cleaner mix.** Everything but the drone and the motion hum is high-passed at 80 Hz, nothing below 120 Hz goes into the reverb, and every room has some pre-delay (12–50 ms), so each note is heard clear of its own tail.

**Compatibility:** each of these runs on its own random stream. With `drift: 0` and the new fields off, a seed gives exactly the notes 0.4 gave (a test checks it); with the default drift, the music is the same until the first full form has gone by, then it starts to move on.

## Colour harmony

`harmony: 'colour'` (on `create()`, a place, or `setMood()`) plays chords the way film and anime scores do. It is how simple mode and the playground sound. The default is `'plain'`, the harmony every version up to 0.6 played, so a saved seed keeps its notes.

- **Progressions.** Chords are chained from a bank of well-loved progressions: the Royal Road (IV–V–iii–vi), the falling walk (IV–iii–ii–I), falling fifths (iii–vi–ii–V–I), ii–V–I, plagal IV–I and a floating ii–IV–V left open. Each style has its favourites: `nocturne` and `felt` lean on falling fifths and walks, `glass` and `crystal` on the Royal Road, `choir` and `cathedral` on plagal cadences. They are written in major and played in the mode sounding, so in Aeolian the Royal Road becomes ♭VI–♭VII–v–i.
- **Starting away from home.** The music opens on IV or ii, not the tonic, so it floats before it lands.
- **Colour chords when the mood rises.** As intensity (or simple mode's mood) goes up, a borrowed progression lifts it: ♭VI–♭VII–I, the backdoor iv–♭VII7–I, or IV–V7/vi–vi (the *Just the Two of Us* turn). In a minor key ♭VI–♭VII–I lands on a major I. While a borrowed chord sounds, the melody, arpeggio, loops and drone take its notes instead of rubbing against it.
- **Voicing.** Added sixths, sevenths and ninths, in open voicings: a bass note, then three upper voices a third to an octave apart, never a minor ninth against each other. The bass takes the root, third or fifth, whichever moves least, and lands on the root when the music comes home; the upper voices move as little as they can.
- **Suspensions.** Now and then a fourth (or a second) stands in for the third and resolves to it ten seconds in.
- **A moving pedal.** Under the dominant the drone can move to the fifth, and it comes home with the tonic.

Pentatonic places take their chords from the major or minor scale they come from; custom scales keep plain harmony. Colour harmony has its own random stream. The `chord` event says what is playing: `{ name: 'IVmaj9', bass, colour, progression: 'Royal Road', sus }`, and `state.chordName` holds the current chord. `PROGRESSIONS` lists the bank.

## Themes and arcs

After Joe Hisaishi's way of scoring the Studio Ghibli films: write the themes first, as an "image album", then break them into fragments that are rearranged into the music, and let the music follow a scene's feeling rather than each thing that happens in it.

**Themes** (`theme: true` on `create()`, a place or `setMood()`). Each style has a short theme of its own in `THEMES`: a head (the question) and a tail (the answer). Styles without one get a theme made from their name, and you can give your own as `{ head, tail }`, each 2–8 `[eighth-note position 0–15, scale degree]` pairs.

- **A sections** open with the theme itself, then vary it: a fragment repeated as a sequence a step higher or lower, or the whole phrase with a note moved.
- **B sections** develop a fragment of the head, in sequences and upside down.
- **C sections** augment it: the fragment at half speed and lower, as if remembered.
- **It develops.** Each time the whole form has gone by, more of the theme is varied and it comes back a little changed, so it keeps its identity without wearing thin.

The `phrase` event says what was done to the theme: `theme: 'statement' | 'varied' | 'sequence' | 'inverted' | 'augmented'`. A place's leitmotif (`motif`) still takes the first phrase of an A section.

**Arcs** (`arc`, 0–1, on `create()`, a place or `setMood()`). The mood rises and falls on its own in slow arcs: calm for one to three minutes, building over two to four, a peak, then a release. It adds to whatever `setIntensity()` (or simple mode's mood) asks for, so the melody climbs and fills, chords stay away from home and colour harmony reaches for its borrowed chords as an arc builds. The `arc` event marks each stage; `state.arc` is `{ stage, value }`. `0` (the default) holds still.

Simple mode and the playground play both. With `theme` and `arc` off, a seed plays exactly the notes it did before.

## Joining part way through

`start({ from })` picks the music up part way through, as if it had been playing all along: the same seed, the same notes, at the same moments. Two people who open a page an hour apart can hear the same thing, with nothing streamed between them.

```js
const began = Date.UTC(2026, 11, 22);                       // when the broadcast started
const hush = create({ seed: 20261222 });
await context.resume();                                     // the clock must be running
hush.start({ from: (Date.now() - began) / 1000, history: 60 });
```

The music gone by is composed silently, in a fraction of a second even for a whole day, and the chord sounding fades in. If places change on the way, `timeline: [[seconds, (engine, time) => {}]]` makes those calls again at their moments; use `transition(place, { at: 'phrase', after: time })` so that everyone changes on the same phrase. `history` sends the events of the last so many seconds again, with their times in the past, so a display can fill in. It works on an engine's first start only, and it needs the same options and engine version on both sides. [Hush Live](https://hush.charl.space/live.html) is built on it.

## Gentle and long glides

For sleep, focus and meditation apps, where nothing should catch the ear.

**Gentle** (`gentle`, 0–1, on `create()`, a place or `setMood()`; default 0). The melody keeps its notes but loses its edges: levels are drawn towards one quiet level and capped, a player's touch varies less, high notes are softened, attacks are a little slower, the arpeggio has almost no accent, blips are quieter and cues and stingers play at half level. At `1`, over 400-second runs of three seeds, the loudest melody note was 35–45% quieter and the spread between loudest and quietest fell by a quarter to a half. Notes and timing are exactly what they would be without it.

**Long glides** (`setMood(fields, { over })`). Numeric fields (`bright`, `density`, `noise`, `space`, `tempo`, `loops`, `breath`, `width`, `weather`, `arc`, `gentle`) move from where they are to the new values over `over` seconds, on an S-curve, stepping every two seconds on the audio clock, so a page timer that's throttled while the phone is locked can't make it jumpy. Other fields change as usual. A later `setMood()` takes over the fields it sets; `clearMood()` stops the glide. `state.glide` shows `{ fields, progress, ends }`, and a `glide` event fires on arrival. With `setVolume(0, { over })` it makes a sleep timer:

```js
hush.setMood({ bright: 0.1, density: 0.05, tempo: 34, gentle: 1 }, { over: 45 * 60 });
setTimeout(() => hush.setVolume(0, { over: 300 }), 40 * 60 * 1000);
```

## The deep composer

From 1.0 the composer goes deeper, with no new controls: everything comes from the seed and from the music itself. `composer: 'classic'` on `create()` plays exactly the notes 0.9 played, for anyone who needs a saved seed to sound the same.

- **A composer per seed.** The seed sets a personality: favourite rhythms and intervals, how much it swings and bends time, how adventurous its harmony is, how often it answers itself, how much silence it likes, the cadences it reaches for and the shape of its forms. `state.persona` shows it (read only).
- **Memory and motifs.** The melody remembers the cells it has played and, later, brings one back transposed, slowed down, broken into a fragment and sequenced, backwards or upside down. The `phrase` event says so: `recall: 'retrograde'`.
- **Functional harmony and tension.** Chords move as tonic, predominant and dominant, by the music's tension, and change on the phrase. Each section heads for a cadence chosen by its role and the seed: authentic or plagal (home), half (on the dominant) or deceptive (away, as a surprise). Under the second half of a swell the drone holds a dominant pedal. No diminished chords, so Lydian's predominant is II. The `chord` event carries `name` and, at the end of a section, `cadence`.
- **Form.** Phrases make sections, and sections with roles (intro, statement, contrast, swell, breakdown, return, coda) make a form of five to ten minutes. Each new form is the seed's favourite shape again with changes, and the motifs drift between forms. A `form` event lists the sections; `state.form` says where you are.
- **Voice leading between layers.** Pad chords move each voice the shortest way, the bass by the smallest step (the root at cadences), never a semitone between voices; the melody ends on the nearest chord tone and avoids parallel octaves and fifths with the bass; a lower voice answers when the melody stops early, and a counter-melody moves against it in swells and returns.
- **Timbre that follows the tension.** The music's own tension (`state.tension`, from the form and the chord) brightens the filters, widens the pad's detune, adds shimmer to the bells and dries the reverb a little as it builds; it darkens and opens out as it settles.
- **Better randomness.** Dynamics, how often the melody plays and its timing follow slow seeded noise instead of a fresh dice roll per note. New motifs are drawn from a Markov chain of steps learned from what the melody has played. Surprises (a wide leap, a deceptive cadence, a phrase an octave up) spend from a budget that refills slowly, so they never cluster.
- **Space and density.** The composer counts the notes of the last ten seconds: a crowded mix leaves more notes out, plays fewer phrases and holds back its answering voices; a quiet one gets a note before the silence runs on past the seed's taste. Each melody note leans away from where the last few sat in the stereo field.
- **Humanised time.** The beat stays exact, so cues, transitions and anything a game syncs to land on it; the melody floats around it, leaning ahead in a swell, settling back in a breakdown, broadening into the end of a section, swinging its offbeats by the seed's amount (less in 3/4 and 5/4).

### The Hush model (1.1)

From 1.1 the deep composer follows a written ruleset, the Hush model, which turns lessons from Eno, Reich, Xenakis, Stockhausen and recent research into rules (the [lessons](https://hush.charl.space/learn.html) teach them one at a time). 1.1 adds four of them:

- **Walls that reflect.** A melody step past the bottom or top of its range is reflected back inside, as in Xenakis's GENDY, instead of sticking at the edge.
- **Proportion.** Each section is 3:2, 2:3 or the same length as the one before, whichever is nearest what its role wants, after Stockhausen's and Eigenfeldt's moment forms.
- **Measured orderliness.** `state.entropy` is how unpredictable the last 8 phrase shapes were, in bits (0 is one shape over and over, 3 all different), and what the section wants. Calm sections want more order and storms less, and the music steers towards it by playing motifs whole or breaking them up, and by bringing back more or fewer changed memories.
- **Events that leave a trace.** A cell with a striking leap in it is marked and comes back more often. A form with many striking moments (deceptive cadences, phrases thrown up an octave) makes the next form stormier, with an extra contrast; its `form` event says `tilt: 'storm'`.

### Moments and the layer budget (1.2)

1.2 adds two more rules of the model.

- **Moments.** `form: 'moments'` (on `create()`, a place or `setMood()`) gives the deep composer a second kind of form, after Stockhausen's moment form and Eigenfeldt's tendency masks, for sleep, focus and long listening. A form is five to seven still states, each 3:2, 2:3 or the same length as the one before. A moment doesn't develop or head anywhere: its tension, how much the melody plays and its register are drawn, phrase by phrase, between the edges of a mask that drift slowly from where the moment starts to where it ends. There's no intro, no cadence and no coda, no phrase thrown up an octave, and chords last twice as long. The `form` event and `state.form` say `kind: 'moments'`; sections have `role: 'moment'`. A change between `'journey'` (the default) and `'moments'` waits for the next section and starts a new form there, mid-stream. A journey plays the same notes as in 1.1.
- **The layer budget.** After ambient practice, fewer than about five things sound at once. Each layer's level against its usual one, weighted by how much it carries (the melody most, the motion hum least), says how much it's heard; past the budget the least heard step back to a third, over a few seconds, and come forward again when there's room. `budget` on `create()` sets it (default 5, 0 for no limit); `state.layers` lists what's sounding and what has stepped back. Levels only: never a note.

None of it depends on quality, samples or the voice budget, so a seed plays the same notes on every device, live or rendered. Over 30 minutes of three places and six seeds, against classic: twice as many different phrase shapes (52% of phrases against 29%), a shorter longest repeat (9 notes against 13), 18 different chords (counting sevenths, ninths and inversions) against 5 chord degrees, a bass that moves 30% less between chords, and about 18% more notes, counting the answering voices.

### Harmonic voices (1.3)

Rule 5 of the model, after Deruty and Grachten's finding that timbre can carry a melody: a line that lives inside one held note. The `overtones` layer sounds the drone's root as a bright buzz heard only through two narrow band-passes tuned to one of its own harmonics, so what you hear is a single high, whistling partial, as in overtone singing. Every two to four bars the band walks to a neighbouring harmonic, and the glide passes through the harmonics in between.

- Only harmonics whose pitch is in key sing (the 3rd, 4th, 5th, 6th, 8th, 9th, 10th, 12th, 15th and 16th, never the out-of-tune 7th, 11th or 13th), between 150 Hz and 1.3 kHz. They are in just intonation, a few cents off equal temperament, which is part of their colour.
- The walk is mostly steps, leans upwards as the music's tension rises and down as it settles, holds now and then, and reflects off its walls. When a key change moves the drone, the voice follows it and leaves any harmonic that fell out of key.
- On by default in `deep` (0.8) and `choir` (0.5); `overtones: 0–1` on a place or `setMood()` sets it anywhere (it glides with `over`), and `setMix({ overtones })` like any layer. An `overtone` event `{ harmonic, note, frequency }` marks each move and `state.overtone` says where it is.
- It draws from a random stream of its own: every other note a seed plays is the same as in 1.2.

## Plug-ins

Also from 1.3, an instrument or effect can live outside the engine and follow its music. The engine knows nothing about what a plug-in is: it hands it the audio context, an output into Hush's mix (so volume, fades, ducking and the limiter all apply, after the master tone filter so a plug-in's own tone controls aren't darkened twice), every event, and the harmony as plain numbers. The first one is [Hush Drone](https://github.com/charlfourie/hush-drone), a heavy modelled drone guitar.

```js
import { create } from 'hush-engine';
import { drone } from 'hush-drone';

const hush = create({
  places: {
    hold: { root: 'A', mode: 'aeolian', tempo: 34, plugins: { guitar: { drive: 0.9 } } },
    deck: { root: 'D', mode: 'dorian', plugins: { guitar: false } },   // silent here
  },
  plugins: [drone()],
});
hush.setParams('guitar', { howl: 0.5 });   // by hand; null hands it back to the place
hush.setMix({ guitar: 0.8 });
```

A plug-in is a plain object, so a tool such as Hush Studio can list it and draw its controls:

```js
const shimmer = {
  id: 'shimmer', name: 'Shimmer',
  params: { amount: { value: 0.5, min: 0, max: 1, label: 'Amount' } },
  room: 0.3,                                // how much goes to Hush's own reverb (0–1, default 0)
  setup(host) {                             // may return a promise, e.g. to load an AudioWorklet
    const osc = host.context.createOscillator(), g = host.context.createGain();
    osc.connect(g).connect(host.output); osc.start();
    host.on('harmony', (h) => {             // every chord and key step, as numbers
      if (h.reason === 'chord') osc.frequency.setValueAtTime(host.mtof(72 + h.chord.root), h.time);
    });
    return {
      set: (changes, time) => { if ('amount' in changes) g.gain.setTargetAtTime(changes.amount * 0.05, time, 0.5); },
      start: (time) => {}, stop: (time) => {}, dispose: () => osc.stop(),
    };
  },
};
```

- **`harmony` event** (and `engine.harmony`, `host.harmony`): `{ time, reason: 'chord' | 'key' | 'start', key: { root, name, mode, modeName, scale }, chord: { root, degree, tones, name } }`. Roots and tones are pitch classes (0 is C) and `scale` lists every pitch class in key, so a plug-in never has to read names. After a key step, tones that left the key are gone from the chord, as they are from the pads. It comes ahead of time like every event, so schedule at `h.time`.
- **The host** gives `context`, `output`, `params` (as they are now), `harmony`, `playing`, `state`, `on(event, fn)` (removed for you on `dispose()`), `random()` (a seeded stream of the plug-in's own: the same seed and id always draw the same, and a plug-in never changes the notes), `mtof` and `NOTE_NAMES`.
- **Loading.** Plug-ins load at the first `start()` or `preload()`, so `render()` waits for them. `use(plugin)` adds one later; `use(id)` resolves with an instance once loaded (null if it failed, with a `loaderror` event `{ plugin, error }`). A plug-in added to music already playing comes in on the chord sounding.
- **Parameters** are numbers within each one's range: a place's `plugins` settings, then any set by hand with `setParams()`, which win until handed back with `null`. `set(changes, time)` only ever gets what changed. `plugins` lists every plug-in with its state, parameters, ranges and level.

## The music theory inside

| | |
|---|---|
| **Scales & keys** | Every note comes from the current scale, built on a home note: seven calm modes from bright Lydian to dark Aeolian, two pentatonics, or your own. |
| **Chords & harmony** | Pad chords are stacked thirds on a scale degree. Home (the tonic) is where the music rests; the deep composer moves between tonic, predominant and dominant by the music's tension and ends each section on a planned cadence (authentic, plagal, half or deceptive). [Colour harmony](#colour-harmony) chains progressions, borrows chords, adds sixths, sevenths and ninths, suspends and resolves. |
| **Melody** | Motifs of three to five notes: mostly steps, sometimes a leap, rising then falling back, drawn from a Markov chain learned from the melody's own steps, and reflected off the edges of their range. The drone holds the home note underneath, like a pedal. |
| **Rhythm & meter** | Bars of three, four or five beats, phrases of two bars. The beat is exact; the melody floats around it, with the seed's own swing and rubato. |
| **Tension & resolution** | Phrases come in pairs: a question ends on a tone of the current chord, often away from home; the answer comes home to the tonic chord. |
| **Repetition & contrast** | Sections restate their motif, varied by sequence (moved up or down the scale) and by leaving notes out. Remembered cells come back transposed, slowed, fragmented, backwards or upside down, steered by how orderly the section wants to be. New sections bring new motifs in a new register. |
| **Form** | Sections with roles (intro, statement, contrast, swell, breakdown, return, coda) of two to ten phrases, each 3:2, 2:3 or the same length as the one before, in forms that vary each time round; `composer: 'classic'` keeps eight-phrase sections in a rondo, A A B A C A. Sections can rest. Motifs drift once each full form has gone by. |
| **Texture, dynamics & timbre** | Nine layers through one shared reverb. Phrases swell towards their middle; contrasts and swells are a touch louder, breakdowns softer and sparser. Styles set the timbre, and the music's tension brightens or darkens it. |

## Concepts

**Places** are the moods of your world. Give places that sit next to each other roots a fifth apart (G, D, A, E, B…) and moving between them is a single one-note step.

| Field | Range | Default | |
|---|---|---|---|
| `name` | text | the id | Shown by `describe()` |
| `root` | `'C'`…`'B'` with `#` or `b`, or 0–11 | `'D'` | The key: the home note |
| `mode` | a mode name, or an array of semitones | `'dorian'` | `lydian`, `ionian` (major), `mixolydian`, `dorian`, `aeolian` (minor), `majpenta`, `minpenta`, or e.g. `[0, 2, 3, 7, 8]` |
| `style` | a style name | `'glass'` | See [Styles](#styles) |
| `room` | a room name | the style's, or `'hall'` | See [Rooms](#rooms) |
| `motif` | up to 8 scale degrees, or `true` | none | A leitmotif that opens every A section; see [Making it react to the game](#making-it-react-to-the-game) |
| `tempo` | 30–120 bpm | 50 | The beat; the echoes follow it |
| `bright` | 0–1 | 0.45 | Muffled to glassy |
| `density` | 0–1 | 0.25 | How busy the melody is |
| `noise` | 0–1 | 0.35 | How much wind |
| `space` | 0–1 | 0.85 | How much reverb |
| `loops` | 0–1 | the style's (0, or 1 for `airports`) | How much of the tape-loop layer |
| `echoes` | `'beat'` or `'free'` | the style's (`'beat'`) | Echoes timed to the tempo, or long free tape echoes |
| `cycle` | 0, or 5–15 | 0 | Polymeter: the melody cell's length in eighth notes |
| `meter` | 3, 4 or 5 (or `'3/4'`, `'4/4'`, `'5/4'`) | `create()`'s (4) | Beats in a bar. See [Time signatures](#time-signatures) |
| `form` | `'journey'` or `'moments'` | `create()`'s (`'journey'`) | The deep composer's kind of form. See [Moments](#moments-and-the-layer-budget-12) |
| `breath` | 0–1 | 0 | How often a whole section rests |
| `width` | 0–2 | 1 | Stereo width: 0 mono, 2 very wide |
| `weather` | 0–1 | 0.5 | How much the slow weather moves light, reverb and width |
| `harmony` | `'plain'` or `'colour'` | `create()`'s (`'plain'`) | See [Colour harmony](#colour-harmony) |
| `theme` | `true`, `false` or `{ head, tail }` | `create()`'s (`false`) | See [Themes and arcs](#themes-and-arcs) |
| `arc` | 0–1 | `create()`'s (0) | How far the mood rises and falls on its own |

**The scene** is where the listener is right now: `{ place, tint, motion, near }`. `tint` (−1 to 1) darkens or brightens the place, `motion` brings in a low hum while something travels, `near` brings in faint beacons up close. A new scene must hold for 2.5 seconds before the music follows, so a camera panning across three borders produces one gentle change at the end.

**The mood** is direct control for sliders, menus and story beats: `setMood({ key, mode, style, room, tempo, bright, density, noise, space, loops, echoes, cycle, meter, form, breath, width, weather, harmony, theme, arc, gentle })` overrides the place, field by field. Pass `null` to hand a field back.

## API

### `create(options?)`

| Option | Default | |
|---|---|---|
| `seed` | 1 | The same seed and the same calls give the same music; each seed is also [its own composer](#the-deep-composer) |
| `composer` | `'deep'` | `'classic'` plays exactly the notes 0.9 played |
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
| `quality` | `'auto'` | `'low'` for lighter instruments, a shorter reverb and fewer voices on weak devices; `'auto'` picks from the device |
| `maxVoices` | 16 (6 on low) | Most melody notes ringing at once; the oldest fades out to make room |
| `worker` | `true` | `false` to keep time with a page timer instead of a tiny Web Worker |
| `audioSession` | `true` | `false` to leave the page's audio session alone (by default iOS 16.4+ plays with the ringer switch on silent) |
| `drift` | 0.3 | How much the motifs move on after each full form; 0 keeps them all session |
| `loopLengths` | from the seed | 2–8 tape-loop lengths in seconds (1–120 each) |
| `unfold` | 0 | Seconds over which the layers come in on the first start, drone first |
| `harmony` | `'plain'` | `'colour'` for [colour harmony](#colour-harmony) in every place that doesn't choose its own |
| `theme` | `false` | `true` for each style's [theme](#themes-and-arcs), or your own `{ head, tail }` |
| `arc` | 0 | How far the mood moves in [slow arcs](#themes-and-arcs), 0–1 |
| `form` | `'journey'` | `'moments'` for [still, cadence-free forms](#moments-and-the-layer-budget-12) in every place that doesn't choose |
| `budget` | 5 | Most layers sounding at once before the least heard step back; 0 for no limit |
| `samples` | the free CDN | Where the recorded instruments live: a URL (host them yourself by copying `samples/`), `false` for synths only, or `{ baseUrl, fetch }` |

### Methods and properties

| | |
|---|---|
| `preload(styles?)` | Load the recorded instruments for some styles (default: the current one) ahead of time, e.g. behind a loading screen. Resolves with their states. |
| `start({ unfold, from, timeline, history })` · `stop()` | Fade in over four seconds, unfold layer by layer, or [join part way through](#joining-part-way-through) · fade out over two. Start from a user gesture. |
| `update(seconds?)` | Schedule the next stretch of music. Only with `autoUpdate: false`; at least every 250 ms. `update(seconds)` schedules that far ahead in one go. |
| `setScene({ place, tint, motion, near })` | Where the listener is. Returns `true` if anything changed. |
| `setPlace(id)` | Shorthand for `setScene({ place })`. |
| `setMood(mood, { settle, over })` | Steer directly. Waits `settle` seconds (0.6) for more changes, e.g. while a slider is dragged. With `over` (seconds), the numeric fields glide there instead ([long glides](#gentle-and-long-glides)). |
| `clearMood()` | Hand everything back to the place. |
| `setIntensity(value, { ramp })` · `intensity` | Tension from 0 to 1, easing over `ramp` seconds (2). |
| `cue(name \| degrees, { at, over, spacing, level })` | A [cue](#cues) for a game moment: in key, over the chord, from the next beat, bar or phrase. Returns the audio time it starts. |
| `transition(place \| null, { at, after, over, cue, cueOptions, mood })` | [Travel](#transitions) on the next bar, through the keys over `over` seconds, with a cue when the key lands. |
| `stinger(name \| degrees, { when, spacing, level })` | The 0.4 cue: over home, from the next beat. Returns the audio time it starts. |
| `quote(degrees?)` | The current place's theme, or the degrees given, as the next phrase. |
| `duck(level \| false, { attack, release })` · `duckFrom(node \| null, { threshold, level, hold })` | Dip under dialogue, by hand or automatically. |
| `setDrift(value)` · `drift` | How much the motifs move on, 0–1, from the next form. |
| `setLoopLengths(lengths \| null)` · `loops` | Retime the tape loops (null: from the seed again) · each loop's `{ period, degree, pan, plays }`. |
| `addPlace(id, place)` | Add or replace a place at runtime. |
| `setVolume(v, { over })` · `setMix({ layer: level })` | Levels glide; `over` fades the volume on a smooth curve over that many seconds. Layers: `drone`, `pad`, `bells` (the melody), `wind`, `motion`, `blips`, `pulse`, `texture`, `loops`, `overtones`, and each plug-in by its id. |
| `use(plugin \| id)` · `setParams(id, values)` · `plugins` · `harmony` | [Plug-ins](#plug-ins): add one · set its parameters by hand · list them · the harmony as numbers. |
| `on(event, fn)` → unsubscribe · `off(event, fn)` | See below. |
| `analyser()` | An `AnalyserNode` on the output, for scopes and visuals. |
| `describe()` | `"Harbour · D Dorian"`: the place and the key actually sounding. |
| `state` | `{ key, mode, tempo, style, room, samples, target, stepsToGo, waiting, transition, section, bar, chord, chordName, harmony, arc, quality, clock, intensity, duck, resting, drifts, echoes, weather, width, unfolding, composer, form, tension, entropy, persona, layers }` |
| `stats` | `{ voices, maxVoices, stolen, skipped, padVoices, listeners, scheduledAhead }`, for keeping an eye on a long-running game |
| `scene` · `mood` · `places` · `mix` · `playing` · `output` · `context` | Read-only. |
| `dispose()` | Stop at once and release everything. |

### Events

Every event carries `time`: the audio-clock time it sounds at, slightly ahead of now, so visuals can land with it.

| Event | Data |
|---|---|
| `change` | A new scene or mood was taken up: `{ description, target, scene, from, steps }` |
| `key` | One step of a key change: `{ from, to, remaining }` |
| `tempo` | The tempo arrived: `{ tempo }` |
| `room` | The room changed: `{ room }` |
| `load` · `loaderror` | An instrument's samples or a plug-in arrived · couldn't load: `{ instrument }` or `{ plugin }` · with `error` |
| `section` · `phrase` | `{ section, phrase, rest, role? }` · `{ section, phrase, answer, played, degrees, rest?, theme?, role?, recall?, voices? }` (`role`, `recall` and `voices` from the deep composer) |
| `form` | The deep composer starts a form: `{ form, kind, sections: [{ role, section, phrases }] }` (`kind` is `'journey'` or `'moments'`) |
| `meter` | A new time signature began, with a new phrase: `{ meter, beats }` (`meter` like `'3/4'`) |
| `glide` | A long glide arrived: `{ done: true, fields }` |
| `arc` | The mood's slow arc moved on: `{ stage, level, seconds }` (stage `calm`, `building`, `peak`, `release`, or `off`) |
| `loop` | A tape-loop note: `{ voice, note, period, slow }` |
| `swell` | A reversed note swelling into a chord: `{ note }` |
| `drift` | The motifs moved on: `{ cycle, changed: [{ letter, how }] }` |
| `weather` | The weather took a step: `{ value, amount }` (value −1 to 1) |
| `chord` | `{ notes, duration, degree, root }`: MIDI notes; degree 0 is home; `root` the chord's root as a pitch class (0 is C). With colour harmony also `{ name, bass, colour, progression, sus? }`, `sus` being `{ note, resolves, at }`; with the deep composer `{ name, bass }`, and `cadence` on the chord a section ends on |
| `overtone` | The [harmonic voice](#harmonic-voices-13) moved: `{ harmonic, note, frequency }` (`note` is a MIDI number with cents, since harmonics are in just intonation) |
| `harmony` | With every chord, every key step and at start, the harmony as numbers for [plug-ins](#plug-ins): `{ reason, key: { root, name, mode, modeName, scale }, chord: { root, degree, tones, name } }` |
| `bell` | A melody note: `{ note, level, pan, instrument }` |
| `pulse` · `drone` · `blip` | `{ note }` · `{ notes }` · `{}` |
| `intensity` | Intensity arrived at its target: `{ intensity }` |
| `cue` | `{ end, name, degrees, notes, at }` |
| `transition` | `{ stage: 'start', from, to, steps, at }`, then `{ stage: 'arrive', from, to, cue? }` |
| `stinger` · `motif` | `{ name, degrees }` · `{ place, degrees }` |
| `duck` | `{ level }` |
| `skip` | The page stalled and missed steps were skipped rather than crammed in: `{ steps }` |
| `start` · `stop` | |

Also exported: `render`, `renderWav` and `toWav` ([export](#export-to-audio-render-renderwav-towav)), `definePlace`, `modulationPath`, `longestRepeat` (the longest run that occurs twice in any sequence), `PRESETS` (`hush`; `chartedDark` is deprecated and now lives in [`examples/charted-dark.mjs`](examples/charted-dark.mjs)), `STYLES`, `ROOMS`, `STINGERS`, `DEFAULT_SAMPLES`, `SCALES`, `LAYERS`, `NOTE_NAMES`, `TEMPO_RANGE`, `VERSION`.

### Export to audio: `render()`, `renderWav()`, `toWav()`

Render minutes of music offline, faster than real time, and save it as a WAV: for a trailer, a video, or an engine that can't run Web Audio. The same seed and options give the same notes every time. The playground has buttons for it (1, 3 or 10 minutes of whatever you've set up).

```js
import { renderWav } from 'hush-engine';

const wav = await renderWav({
  seed: 7, seconds: 180,                                     // any create() option works too
  places: { shore: { root: 'F', style: 'tape' }, cave: { root: 'D', mode: 'aeolian', style: 'deep' } },
  setup: (h) => h.setIntensity(0.3, { ramp: 0 }),           // before the music starts
  timeline: [[90, (h) => h.setScene({ place: 'cave' })]],   // changes at set times
  onProgress: (f) => bar.value = f,
});
const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
```

| | |
|---|---|
| `render(options)` | Resolves with an `AudioBuffer`. Takes every `create()` option, plus `seconds` (60, up to 3600), `sampleRate` (44100), `channels` (2), `fadeOut` (4 s), `setup(engine)`, `timeline: [[seconds, fn]]`, `onProgress(fraction)`, `preload` (styles to load first; default the starting one) and `context` (your own `OfflineAudioContext`). Quality is `'high'` unless you say otherwise. |
| `toWav(buffer, { bits, dither })` | Encodes an `AudioBuffer` as a WAV `ArrayBuffer`: `bits` 16 (default, with a seeded dither so the file is the same every time), 24 or 32 (float). |
| `renderWav(options)` | `render()`, then `toWav()`, in one call. |

The recorded instruments are loaded before the first note, so they play from the start. Rendering needs a browser; Firefox can't pause an offline render, so there the whole render is scheduled at once and `timeline` can only use time 0 (it throws otherwise). Memory: a render holds the whole piece as 32-bit floats, about 21 MB a stereo minute, and a 16-bit WAV is half that.

### Stems and MIDI (1.4)

Hush is an instrument for musicians, so its music can leave the browser in the two forms a producer works with: one WAV per layer, and the notes.

```js
import { renderStemsWav, renderMidi, midiOut, recordMidi } from 'hush-engine';

const stems = await renderStemsWav({ seed: 7, seconds: 180, places });   // { drone, pad, bells, wind, overtones, … }
for (const [layer, wav] of Object.entries(stems)) save(`hush-${layer}.wav`, wav);

const { midi } = await renderMidi({ seed: 7, seconds: 180, places });     // the same piece as a .mid file
save('hush.mid', midi);

// live: play a synth or a DAW from the engine as it plays
const access = await navigator.requestMIDIAccess();
const stop = midiOut(hush, [...access.outputs.values()][0]);
```

| | |
|---|---|
| `renderStems(options)` · `renderStemsWav(options)` | `render()`'s options, plus `layers` (default: every layer and plug-in, leaving out the ones that stay silent). Each layer is rendered on its own with every decision made as in the full mix (the layer budget too), and with the compressor and limiter flat, so the stems add up to the full render with `dynamics: false`, sample for sample (measured in Chromium: the difference is 109 dB down). Without the compressor the stems sit about 4 dB below the normal mix, with their peaks intact for your own. Resolves with `{ [layer]: AudioBuffer }` or WAVs. One render per stem, so it takes that many times as long. |
| `renderMidi(options)` | `render()` with its notes recorded: `{ buffer, midi }`, `midi` a Standard MIDI File (type 1) as an `ArrayBuffer`. |
| `recordMidi(engine, { channels })` | Record any engine, live or in a render: `rec.stop()`, `rec.notes`, `rec.toFile()`. |
| `midiOut(engine, output, { channels, latency })` | Send the notes to a Web MIDI output (or anything with `send(bytes, timestamp)`) as they play, timestamped ahead from the audio clock so they land with the sound. Returns a function that stops and lets go of every note. |
| `MIDI_CHANNELS` | A channel per layer: drone 1, pad 2, melody (`bells`, with cues and stingers) 3, pulse 4, loops 5, swells 6, overtones 7. `channels: { pulse: 0 }` leaves one out; `{ pad: 10 }` moves one. |

Notes come from the engine's own events, so they are exactly what it plays: pad chords (with their bass) hold until the next chord, the drone until it moves, melody notes for half a bar. Harmonics, being in just intonation, are rounded to the nearest key. The file's tempo map follows the engine's tempo, so a DAW's bars line up with Hush's; note times are exact either way. Two options make stems possible and work anywhere: `solo: layer` (only that layer or plug-in heard, decisions as in the full mix) and `dynamics: false`.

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
import { places } from './charted-dark.mjs';   // examples/charted-dark.mjs: one key per faction
const hush = create({ places });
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
<summary><strong>Host the instruments yourself</strong></summary>

Copy the `samples/` folder anywhere static and point the engine at it, e.g. for an offline game or a strict content policy:

```js
const hush = create({ samples: '/assets/hush-samples/' });
```
</details>

<details>
<summary><strong>Render to audio by hand, with your own OfflineAudioContext</strong></summary>

`render()` does this for you; here it is spelled out, for when you want the graph yourself (to add your own effects after `hush.output`, say).

```js
const secs = 120, ctx = new OfflineAudioContext(2, 44100 * secs, 44100);
const hush = create({ seed: 7, context: ctx, autoUpdate: false, places: { p: { root: 'F', style: 'tape' } } });
await hush.preload();                         // so the recorded piano plays from the first note
hush.start();
if (ctx.suspend) for (let t = 0.25; t < secs; t += 0.25) ctx.suspend(t).then(() => { hush.update(); ctx.resume(); });
else hush.update(secs);                      // Firefox can't suspend an offline render: schedule it all at once
const wav = toWav(await ctx.startRendering());
```
</details>

## Reliability

- **The clock is a Web Worker.** Browsers slow down a page's own timers in background tabs and in power-saving modes; a worker's timer keeps firing, so the music keeps going when the player alt-tabs. While the tab is hidden it schedules further ahead (4 s instead of 1.2 s). Where a worker can't be made (a strict content security policy), it falls back to a page timer.
- **Stalls don't cause bursts.** If the page freezes (a long frame, a breakpoint, a laptop waking up), the missed steps are skipped, not all played at once, and the bar count moves on so the meter stays in place.
- **A voice budget.** At most `maxVoices` melody notes ring at once; the oldest is faded in 40 ms to make room.
- **A light mode** for weak phones (`quality: 'low'`, chosen automatically on devices reporting ≤ 2 GB of memory or ≤ 2 cores): one oscillator per pad and drone voice, lighter synth instruments, one wind band and reverbs capped at 4 s. **Same notes**: quality and samples never change the music, only how it's voiced.
- **iOS:** the audio session is set to `playback`, so it plays with the ringer switch on silent, and the audio wakes up again after a call or when the tab comes back.
- **Tested:** 92 unit tests, including a simulated 12-hour session (nothing grows, nothing drifts), and every style rendered with the recorded instruments in **Chromium, Firefox and WebKit** on every push. A 30-minute real render through place changes holds its level within a few dB with no glitches.

## Development

```sh
node build.mjs                      # src/hush.mjs → dist/hush.mjs (ES module) and dist/hush.js (script tag / CommonJS)
npm run build:min                   # also dist/hush.min.mjs and dist/hush.min.js (fetches esbuild with npx; releases do this)
node build.mjs && node --test test/*.test.mjs   # the tests, with a stand-in audio context (Node 18+)
npm run test:types                  # type-checks the types in test/types/ as ESM, CommonJS, a bundler and a <script> would (fetches TypeScript with npx)
node tools/check-browsers.mjs       # every style in Chromium, Firefox and WebKit (needs Playwright)
node tools/repetition.mjs           # how repetitive it gets over three simulated hours, with and without drift
python3 -m http.server              # the playground at index.html, the lessons at learn.html
```

The tests check that every note stays in the scale, every key change moves one note per step, answers resolve home, every style plays its own instruments, recorded instruments load lazily and fall back cleanly, samples change the instruments but never the notes, the same seed gives the same music (and, with drift off, the same notes as 0.4), loops keep their own periods and never sit in a simple ratio, and drift keeps the third hour from being the first again.

`python3 tools/prepare-samples.py /path/to/VCSL` rebuilds the instruments from the library (needs numpy, scipy and ffmpeg).

Where it's going: [ROADMAP.md](ROADMAP.md). Want to help: [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

The engine is MIT © [Charl Fourie](https://charl.space), and free forever. The recorded instruments in `samples/` come from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) by Versilian Studios, released under CC0 (public domain): thank you. Music made with Hush Engine belongs to whoever makes it.

Hush Engine started as the soundtrack for [The Charted Dark](https://charl.space/games/), a slow space-trading game where each faction's space has its own key and crossing a border should feel like a change in light, not a new track. Its regions are in [`examples/charted-dark.mjs`](examples/charted-dark.mjs).
