# Changelog

## Unreleased

- **[Hush Live](https://hush.charl.space/live.html).** A round-the-clock broadcast on the site: one piece a day, composed in each listener's browser and the same for everyone. Every few minutes of it draws itself as a poster, in the style of the seed posters, with only a few large words so it reads from across a room. It lives in `live.html` and `live/`, outside the engine. The page counts visits and listening time with the site's own cookieless stats; the engine itself still sends nothing anywhere. It leaves out the tape style's vinyl crackle, plays through a longer audio buffer, and changes to the lighter sound if the browser reports gaps.
- **[Seed posters](https://hush.charl.space/posters.html).** A page on the site that lets a seed write one whole form, then draws it in dots from its own chords, melody and sections, in one of four layouts. Pale or dark paper comes from the mode, and yellow marks what is sounding. Play it, watch it fill in, or save it as an A4 PNG or a 20 second video. It lives in `posters.html` and `posters/`, outside the engine.
- **Join part way through.** `start({ from: 3600 })` picks the music up an hour in, playing the notes, at the moments, that someone listening from the beginning hears. The hour gone by is composed silently, in a few hundredths of a second on a laptop (a whole day in about a third of a second). `timeline` repeats the calls made on the way, and `history` sends the last events again so a display can fill in. For shared broadcasts, resumed saves and screens that wake up late.
- **Plan a change ahead.** `transition(place, { after })` waits for the first bar, beat or phrase from an audio time on.
- **No more burst at a chord change scheduled far ahead.** When many seconds were scheduled in one go (`update(60)`, or an offline render in Firefox), a synth chord could fade out from full volume instead of its own level. It now fades from where its swell has got to.
- **The same notes whenever it starts.** Over many hours, the last binary digit of the clock could tip a decision that fell exactly on a step, so one seed could drift apart in two engines started at different times. Those comparisons now allow a millionth of a second.

- **Weeks of music in the room of an hour.** The composer kept the plan of every form it had finished, about 0.14 MB for each day played. It now lets old plans go as it plays; over a simulated week memory stays at 5.9 MB. Every seed plays the same notes.

## 1.4.0 · 21 December 2026

Tools for musicians: stems and MIDI. Every seed plays the same notes as in 1.3.

- **Stems.** `renderStems()` and `renderStemsWav()`: the same render, one buffer or WAV per layer and plug-in, silent ones left out. Each is rendered alone with every decision made as in the full mix and the dynamics flat, so they add up to the mix sample for sample (109 dB down in Chromium).
- **MIDI.** `renderMidi()` (audio and a Standard MIDI File together), `recordMidi(engine)` (record any engine, live or offline) and `midiOut(engine, output)` (play a synth or DAW through Web MIDI, timestamped from the audio clock). A channel per layer, `MIDI_CHANNELS`; a tempo map that follows the engine.
- Two `create()` options behind them, useful on their own: `solo` (one layer or plug-in heard, decisions unchanged) and `dynamics: false` (compressor and limiter flat).
- The classic build's `HushEngine` object is now built from the module's default export, so the two can't drift apart.

## 1.3.0 · 21 December 2026

Plug-ins, and harmonic voices. Every seed plays the same notes as in 1.2; `deep` and `choir` gain a new voice on top.

- **Harmonic voices** (rule 5 of the Hush model, after Deruty and Grachten): a new `overtones` layer sings a slow line inside the drone, one in-key harmonic of its root at a time (3rd to 16th, never the 7th, 11th or 13th, 150 Hz to 1.3 kHz), walking every two to four bars, leaning with the tension and reflecting off its walls, and following key changes. On in `deep` (0.8) and `choir` (0.5); `overtones` on a place or `setMood()`, `setMix({ overtones })`, the `overtone` event and `state.overtone`. Its own random stream, so nothing else moves.

- **Plug-ins.** `create({ plugins })`, `use(plugin | id)`, `setParams(id, values)`, `plugins`. A plug-in is a plain object (`id`, `name`, `params` with ranges and labels, `room`/`echo` sends, `setup(host)`), so a tool can list it and draw its controls. It gets its own bus into Hush's mix, set like a layer with `setMix({ [id]: level })`, and a seeded random stream of its own.
- **Places set plug-ins.** `plugins: { guitar: { drive: 0.9 } }` on a place, or `{ guitar: false }` to silence one there; values glide in with the place and are clamped to each parameter's range.
- **The harmony as numbers.** A new `harmony` event (and `engine.harmony`) with every chord, key step and start: the key's root and every pitch class in key, and the chord's root, degree and tones. `chord` events now carry `root` too.
- The master tone filter now sits before the master gain instead of after the width and ducking stages, so plug-ins can join after it. The layers pass through the same stages as before.
- Types for all of it.

## 1.2.0 · 21 December 2026

Moments and the layer budget, two more rules of the Hush model. A journey (the default) plays the same notes as in 1.1.

- **Moments** (after Stockhausen's moment form and Eigenfeldt's tendency masks): `form: 'moments'` on `create()`, a place or `setMood()`. Forms of five to seven still states in 3:2 or 2:3 proportions, each with a tendency mask for tension, melody density and register that drifts from the moment's start to its end. No intro, cadences or coda, no octave lifts, chords twice as long. Measured over 30 minutes of six seeds against a journey: tension 0.24 against 0.34 (and steadier, 0.08 against 0.12), 1.5 chords a minute against 3.2, 8 melody notes a minute against 11. A change between kinds waits for the next section. `FORM_KINDS`, `kind` on the `form` event and `state.form`, `role: 'moment'`.
- **The layer budget** (after ambient practice): no more than `budget` layers (default 5, 0 for no limit) sound at once; past it, the least heard (by level against usual, weighted by how much each layer carries) step back to a third, and come forward when there's room. In the shipped styles it only acts when the music is busy: tape, or airports, at full intensity. Levels only, never notes. `state.layers`.
- Types for all of it.

## 1.1.1 · 21 December 2026

A fix for crackle and stutter on pages with more than one engine. Every seed plays the same notes as 1.1.0.

- **A stopped engine on a shared audio context now costs nothing.** Before, `stop()` faded it out but left its drones, wind, reverbs and echoes running silently, so each engine a page had ever started kept using the audio thread at full cost. With a few stopped engines the audio thread ran out of time and the sound crackled (the lessons page, with one engine per lesson, was the clearest case). Now, once its fade is done, a stopped engine is cut off from its output and nothing in it is processed; `start()` joins it again. In Chromium, a context with three stopped engines and one playing went from 874 to 243 ms of rendering per second of music, against 217 for the playing engine alone. An engine that owns its context still suspends it as before.
- Lessons page: the harmonics lesson schedules a second ahead instead of 0.3 s, so a busy page can't make it stumble.

## 1.1.0 · 21 December 2026

The Hush model: the deep composer now follows a written ruleset drawn from the lessons, and four of its rules are new. Every seed sounds a little different from 1.0 (as agreed: one composer, with the version tag pinning the notes); `composer: 'classic'` still plays exactly the notes 0.9 played.

- **Walls that reflect** (after Xenakis's GENDY): a motif step past its range is reflected back inside instead of clamped to the edge.
- **Section lengths in proportion** (after Stockhausen and Eigenfeldt): each section is 3:2, 2:3 or the same length as the one before, nearest what its role wants. Forms still run about seven minutes.
- **Measured orderliness** (after Xenakis's entropy): `state.entropy` gives the entropy of the last 8 phrase shapes and what the section wants (2.1 bits for the calmest, 3 for the stormiest). Fewer notes are dropped and fewer memories recalled when the music is more disordered than wanted, more when it is more orderly.
- **Events that leave a trace** (after Di Scipio's critique of memoryless processes): cells with a leap of a fifth or more are marked and recalled 2.5 times as often; a form with at least 0.12 striking moments a phrase (deceptive cadences, octave lifts) makes the next one stormier with an extra contrast, reported as `tilt: 'storm'` on the `form` event. About one form in five is tilted.
- Breath never rests two sections running, now that sections can be longer than eight phrases.
- A wandering drone voice never forms the dominant pedal's shape under the tonic.
- Measured over 2 hours of five places and three seeds at the default drift, against 1.0: the share of the last hour's phrase shapes already heard in the first half hour is about the same (5–17%, against 7–18%); the gap in orderliness between calm sections (statements, codas) and storms (contrasts, swells) grows from 0.15 to 0.24 bits; the most common shape takes 7–14% of phrases (6–9%), since calm sections now hold on to their motifs.
- Types for `state.entropy` and the form event's `tilt`.

## 1.0.0 · 21 December 2026

A deeper composer, with no new controls. Every seed now sounds different from 0.9; `composer: 'classic'` plays exactly the notes 0.9 played.

- **A composer per seed.** The seed sets a personality (favourite rhythms and intervals, swing, rubato, harmonic adventure, how often it answers itself, how much silence it likes, its cadences and its favourite form). `state.persona`.
- **Memory.** Played cells are remembered and come back transposed, augmented, fragmented and sequenced, backwards or inverted. `phrase.recall`.
- **Functional harmony and tension.** Chords move as tonic, predominant and dominant by tension, change on the phrase, and head for a cadence at the end of each section (authentic, plagal, half or deceptive, by role and seed). A dominant pedal in the drone under the second half of a swell; no diminished chords. Plain harmony chords now carry a `name` and `bass`; the last chord of a section carries `cadence`. Colour harmony keeps its progressions and lands its authentic and plagal cadences home.
- **Form.** Sections with roles (intro, statement, contrast, swell, breakdown, return, coda) make forms of five to ten minutes that vary each time round. `form` event, `section.role`, `phrase.role`, `state.form`.
- **Voice leading between layers.** Plain pads voice-lead like colour harmony (smallest-step bass, upper voices the shortest way, no semitones); hums keep their open voicing. The melody ends on the nearest chord tone and avoids parallel octaves and fifths with the bass. A lower voice answers when the melody stops early; a counter-melody moves against it in swells, contrasts and returns. `phrase.voices`.
- **Timbre follows the tension** (`state.tension`): filters, pad detune, bell shimmer and reverb level.
- **Better randomness**: slow seeded noise for dynamics, density and timing; a Markov chain of steps learned from the melody for new motifs; a surprise budget for leaps, deceptive cadences and octave lifts.
- **Space and density awareness**: a crowded mix plays and answers less and leaves more out; a quiet one gets a note; melody notes lean away from where the last few sat in the stereo field.
- **Humanised time** around an exact beat: breathing, push in swells, settling in breakdowns, broadening into section ends, seeded swing; phrase downbeats, cues and transitions stay on the grid.
- A register ceiling at G6 for the deep composer.
- Nothing here depends on quality, samples or the voice budget: the same seed plays the same notes on every device, live or rendered, and `gentle` still changes only loudness. `cue()` still never changes the music after it.
- Measured over 30 minutes of three places and six seeds against classic: 52% of phrases have a shape of their own (29%), the longest repeated run of melody notes is 9 (13), 18 different chords counting sevenths, ninths and inversions (5 degrees), the bass moves 30% less between chords, and about 18% more notes including the answering voices.
- `create({ composer })`, types for all of the above (`Composer`, `SectionRole`, `Cadence`).

## 0.9.0 · 19 December 2026

For listening apps (sleep, focus, meditation): a gentle mode, glides that take as long as you like, and volume fades.

- **`gentle`** (0–1) on `create()`, a place or `setMood()`. The melody's levels are drawn towards one quiet level and capped, touch varies less, notes above about G5 are softened, sampled and bell attacks are slower, the arpeggio loses most of its accent, blips are quieter, and cues and stingers play at half level. Over 400-second runs of three seeds at `gentle: 1`, the loudest melody note was 35–45% quieter and the spread from loudest to quietest fell by a quarter to a half. The notes and their timing don't change. `state.target.gentle`.
- **Long glides**: `setMood(fields, { over: seconds })` moves `bright`, `density`, `noise`, `space`, `tempo`, `loops`, `breath`, `width`, `weather`, `arc` and `gentle` from where they are to the new values over that time (up to a day), on an S-curve, in two-second steps driven by the audio clock, so a page timer slowed down on a locked phone can't make it jumpy. Other fields change at once as before. A later `setMood()` takes over the fields it sets; `clearMood()` stops it. `state.glide` and a `glide` event on arrival.
- **`setVolume(v, { over })`** fades on a raised-cosine curve over `over` seconds, scheduled on the audio clock in one go. Without `over` it glides as before.
- Types for all of the above. Nothing changes for a seed that uses none of it: every existing test of the notes still passes.

## 0.8.1 · 17 December 2026

Smoother on phones: less work for the reverb, and none when switching to a style you've preloaded.

- **The reverb that fades out goes idle.** When the room changes, the two reverbs cross-fade as before, but once the old one has faded (about seven seconds) it stops being fed, rings out its tail and then costs nothing. Before, both kept convolving for good after the first room change, even the one at zero volume. With a long room like `space`, that is most of the engine's work: in Chromium, rendering piano and then crystal took about a quarter less time per second of music after the switch (piano to harp: 262 ms down to 198 ms). On a phone, that headroom is the difference between clean audio and crackle.
- **`preload(styles)` builds their reverbs too**, so a switch to a preloaded style doesn't stop to compute a 15-second impulse. Switching back to the room the idle reverb still holds reuses it as well.
- Nothing changes in the notes: every existing seed plays the same music.

## 0.8.0 · 15 December 2026

Game hooks and tools: cues that sit inside the harmony, transitions a score would make, export to WAV, and types that are right everywhere.

- **`cue(name, { at, over, spacing, level })`** on the engine and in simple mode: a game moment in the current key, on the current instrument, from the next beat, bar (`at: 'bar'`) or phrase (`at: 'phrase'`), or now. Cues are played over the chord sounding (`over: 'chord'`, the default for cues that don't land home), borrowing a colour chord's notes as the melody does. They're humanised from a random stream of their own, so the music after a cue is exactly what it would have been without it. A `cue` event with `{ time, end, name, degrees, notes, at }`.
- **Three new cues**: `pickup` (a short sparkle), `levelup` (a climb, confirmed with the home chord) and `secret` (open fifths ending unresolved on the second). Every cue also answers to a noun: `discovery`, `arrival`, `failure`, `item`, `level-up`. The playground's game-moment buttons play cues.
- **`transition(place, { at, over, cue, cueOptions, mood })`**: change place on the next bar (or beat, phrase, or now), walk through the keys between over `over` seconds, with colour, room and light gliding over the same time, and play a cue when the new key lands. `mood` changes `setMood()` fields on the way (`null` hands them all back). A `transition` event at `start` and `arrive`, and `state.transition`. In simple mode, `sound(id, options)` travels the same way. The playground has a "travel on the bar" switch for its places.
- `stinger()` is unchanged, and nothing changes for a seed that uses neither: every existing test of the notes still passes.

- **Export to audio.** `render(options)` renders any length of music (up to an hour) offline, faster than real time, and resolves with an `AudioBuffer`; `toWav(buffer, { bits })` encodes it as a 16-bit (dithered), 24-bit or 32-bit float WAV; `renderWav()` does both. Every `create()` option works, plus `seconds`, `sampleRate`, `channels`, `fadeOut` (4 s by default), `setup(engine)`, `timeline: [[seconds, fn]]` for changes at set times, `onProgress` and `preload`. The same seed and options give the same notes as live play, and the recorded instruments are loaded before the first note. In Chromium a minute renders in about eight seconds.
- **The playground saves WAVs**: 1, 3 or 10 minutes of whatever you've set up, in either view, without stopping what's playing.
- Both builds export `render`, `renderWav` and `toWav`, with types.

- **Types that are right everywhere.** The types were only right in bundlers: in Node's own module modes, TypeScript told `require('hush-engine')` users to add a `.default` that isn't there, and gave `import` users CommonJS types. Now `import` gets `hush.d.mts`, `require()` gets `hush.d.ts` (written by the build from it, with `export =`), and a `<script>` tag gets a typed `HushEngine` global. [arethetypeswrong](https://arethetypeswrong.github.io) finds no problems in any mode.
- **The types are checked.** A test fails if any export, engine or simple-mode method, `state` field or event is missing from the types (or declared but gone), and CI type-checks examples of `create()`, `simple()`, places, moods, meters, harmony, themes and events with TypeScript as ESM, CommonJS, a bundler and a script, including lines that must not compile (`meter: 6`, `sound: 'kazoo'`).
- Fixed: the `samples` option's description had slipped onto `drift`.

## 0.7.0 · 15 December 2026

More expression, and a project of its own: simple mode, colour harmony, themes in slow arcs, time signatures and minified builds.

- **Colour harmony** (`harmony: 'colour'` on `create()`, a place or `setMood()`), after film and anime scoring:
  - **Progression banks**: the Royal Road (IV–V–iii–vi), the falling walk (IV–iii–ii–I), falling fifths (iii–vi–ii–V–I), ii–V–I, plagal and a floating ii–IV–V, written in major and played in the mode sounding. Each style has its own favourites. `PROGRESSIONS` lists them.
  - **Starts away from home**, on IV or ii, so the music floats before it lands.
  - **Borrowed chords when the mood rises**: ♭VI–♭VII–I, the backdoor iv–♭VII7–I and IV–V7/vi–vi. The melody, arpeggio, loops and drone borrow their notes while they sound.
  - **Open voicings** with added sixths, sevenths and ninths: a bass on the root, third or fifth, whichever moves least (about 1.5 semitones a chord, measured), and three upper voices that move as little as they can, never a minor ninth apart.
  - **Suspensions that resolve**: a fourth or second in place of the third, resolving to it ten seconds in.
  - **A pedal that moves to the fifth** under the dominant and comes home with the tonic.
  - The `chord` event adds `name` (e.g. `'IVmaj9'`, `'♭VIadd9'`, `'vi7/3'`), `bass`, `colour`, `progression` and `sus`; `state` adds `chordName` and `harmony`.
  - Pentatonic places take chords from their parent major or minor scale; custom scales keep plain harmony.
- **Themes** (`theme: true`, or your own `{ head, tail }`), after Joe Hisaishi's image albums: each style has a short theme in `THEMES` (or one made from its name). A sections open with it and vary it, B sections sequence and invert a fragment of it, C sections augment it, and it comes back more changed as each full form goes by. The `phrase` event adds `theme`.
- **Arcs** (`arc`, 0–1): the mood rises and falls on its own in slow arcs (calm, building, peak, release, over minutes), on top of `setIntensity()`. An `arc` event, and `state.arc`.
- Themes and arcs run on their own random streams; off (the default), every seed plays the notes it did before.
- The classic build (`dist/hush.js`) now exports `HARMONIES`, `PROGRESSIONS` and `THEMES` too.
- **Simple mode's sounds play colour harmony, their style's theme and arcs of 0.5.** The playground's places play colour harmony and themes, with a harmony switch to hear plain against colour.

- **`simple()`**: the whole engine behind a few controls: `play()`, `stop()`, `toggle()`, `sound(name)`, `next()`, `mood(0–1)` (calm to lively) and `volume(0–1)`. `music.engine` is the full engine underneath.
- **Six sounds in `SOUNDS`**: `piano`, `harp`, `glass`, `choir`, `crystal` and `deep`, each a ready-made place with its own instruments, key, tempo and room. Switching follows within a fraction of a second and glides there like any scene change.
- **The playground opens in a simple view**: play, the six sounds, one mood dial and volume. The "every control" button brings back the full playground.
- Nothing else changes: `create()` (harmony `'plain'` by default) plays exactly the notes 0.6.1 played.

- **Time signatures** (`meter`: 3, 4 or 5, or `'3/4'`, `'4/4'`, `'5/4'`, on `create()`, a place or `setMood()`). A phrase is two bars: 12 eighth notes in 3/4 and 20 in 5/4. The composer writes as before and fits the phrase to the bar. In 3/4 the fourth beat folds onto the third; 5/4 is counted 3 + 2, with the second half of the bar on beat four. A change waits for the next phrase. A `meter` event, `state.meter` and `METERS`. In 4/4 every seed plays exactly the notes it did. The playground has a time switch.
- **Its own project.** The Charted Dark's regions move to [`examples/charted-dark.mjs`](examples/charted-dark.mjs); `PRESETS.chartedDark` still works but is deprecated and leaves in 0.8. The game is now a credit at the end of the README rather than part of the pitch.
- **Minified builds**: `npm run build:min` makes `dist/hush.min.js` and `dist/hush.min.mjs` (about 24 KB gzipped), and every release attaches them.

## 0.6.1 · 8 December 2026

Piano and hums.

- **New style `nocturne`**: the recorded grand piano, played softly, in a cathedral-length reverb, over a new **humming voice** (pad kind `hum`): two singers a few cents apart, a warm nasal resonance near 270 Hz, the closed-mouth dip near 1 kHz, almost nothing above, and a slow vibrato that only comes in once the note has settled.
- Hums sing the chord in **open voicing** on seven-note scales (root, fifth, octave, and the third above it), the spacing choirs use for warmth; on pentatonic scales they keep the usual voicing.
- **New place `nocturne`** (D major, 46 bpm, almost no wind). Measured at -28 dB RMS like every style; above 4 kHz it sits 60 dB down, so there's no hiss.
- Nothing else changes: every other style plays exactly the notes 0.6.0 played.

## 0.6.0 · 7 December 2026

Sound and space. Nothing here changes a single note: the same seed plays exactly what 0.5 played.

- **Weather** (`weather` on places and moods, 0–1, default 0.5): one slow seeded random walk that moves the light, the reverb and the stereo width together over minutes. A `weather` event and `state.weather`. At full weather over ten minutes: width ±2.5 dB, brightness ±1.5 dB, loudness within ±0.6 dB.
- **Width** (`width`, 0–2): mid-side on the whole mix, 0 mono to 2 very wide, the centre left alone.
- **Unfold** (`unfold` on `create()`, or `start({ unfold })`): layers come in one at a time, drone first and melody later; `state.unfolding`. The playground unfolds over 30 s.
- **A cleaner mix**: an 80 Hz high-pass on every layer but the drone and the motion hum, nothing below 120 Hz into the reverb, and pre-delay in every room (hall 25 ms, chamber 12 ms, cave 18 ms). Make-up gain +0.6 dB, so every style still sits at -28 dB RMS (measured in Chromium: -28.5 to -26.5).
- Playground: weather and width sliders in Eno's toolkit.
- Tests: 47 (from 42), including that weather, width and unfold never change the notes.

## 0.5.0 · 7 December 2026

Hours, not minutes: Eno's toolkit, and music that doesn't wear thin.

- **Tape loops**, after *Music for Airports*: a new `loops` layer of a few home-chord notes, each repeating on its own loop length, chosen from the seed so no two are in a simple ratio (they almost never line up). `loops` on places, moods and styles; `loopLengths` and `setLoopLengths()`; a `loops` getter and a `loop` event. They follow key changes, keep their phase while silent, and share the voice budget.
- **Drift** (`drift`, default 0.3; `setDrift()`): after each full form, motifs move on a little (a note steps, a note moves beat, now and then a motif is retired). Over three simulated hours, the share of third-hour phrase shapes already heard in the first half hour falls from about 90% to 4–33%, depending on the place. Leitmotifs never drift. A `drift` event.
- **Breath** (`breath`): now and then a whole section rests; the pads fall back while the drone, wind and loops carry on. `section` and `phrase` events say `rest`; `state.resting`.
- **Polymeter** (`cycle`: 5–15 eighth notes): the melody's cell runs against the 16-step phrase.
- **Free echoes** (`echoes: 'free'`): long, dark tape echoes off the beat, cross-faded to and from the beat-timed ones. Delay lines now go up to 12 s.
- **Tape treatments**: reversed swells into new chords (style `reverse`, on in `tape` and `airports`, with a `swell` event) and half-speed loop notes (style `slow`).
- **New style `airports`** (recorded piano on tape loops, free echoes, a faint organ) and **new places** `terminal` (airports, with breath) and `tidepool` (kalimba in a 7-step cycle).
- **`longestRepeat(seq)`**, exported, and `npm run report:repetition`, which measures how repetitive the music gets over simulated hours.
- **Learn page** (`learn.html`): eight playable lessons, from Eno's loops to drift measured live in the browser. The playground gets an "Eno's toolkit" panel.
- **Compatibility:** every new feature has its own random stream. With `drift: 0` a seed gives exactly the notes 0.4 gave, checked against a recorded fixture; with the default drift, the music is the same until the first full form has gone by.
- Tests: 42 (from 31), including loops never in a simple ratio, Eno's lengths not lining up where 3·4·6 do, drift measured over two hours, rests, polymeter, free echoes and treatments never changing the notes. Every style, `airports` included, matched to the same loudness in the browser render.

## 0.4.0 · 7 December 2026

Reacting to the game.

- **Intensity**: `setIntensity(0–1, { ramp })`. Busier, higher melody with passing notes; chords that stay away from home longer and change more often; opener filters; fuller drone and pads; an arpeggio that rises in from about halfway in any style. Eases over `ramp` seconds; never changes the key. About 2.5 dB louder at full tension, measured; peaks stay safe.
- **Stingers**: `stinger('discover' | 'arrive' | 'success' | 'reward' | 'danger' | 'fail' | degrees, { when, spacing, level })`, in the current key and on the current instrument, from the next beat; home-landing cues get a soft tonic chord.
- **Leitmotifs**: `motif` on places (degrees, or `true` for one made from the name) opens every A section; `quote()` plays it, or any degrees, as the next phrase.
- **Ducking**: `duck(level | false)` and `duckFrom(node)`, which follows a dialogue signal with a short hold.
- Playground: an intensity slider, game-moment buttons, "play this place's theme" and "hold to talk".
- Tests for all four, including that intensity and stingers stay in key and stingers land on the beat.

## 0.3.0 · 7 December 2026

Reliability.

- **Worker clock.** Time is kept by a tiny Web Worker, whose timer isn't slowed in background tabs the way page timers are; schedules 4 s ahead while the tab is hidden. Falls back to a page timer where workers can't be made (`worker: false` forces it). `state.clock` says which.
- **Stall recovery.** After a freeze, missed steps are skipped instead of played all at once; the bar count moves on. New `skip` event.
- **Voice budget.** `maxVoices` (16, or 6 on low quality): the oldest melody note fades out in 40 ms to make room.
- **Quality.** `quality: 'high' | 'low' | 'auto'`. Low: single-oscillator pads and drones, lighter synth instruments, one wind band, reverbs capped at 4 s. Auto picks low on devices reporting ≤ 2 GB or ≤ 2 cores. All random choices are made before any quality or sample branch, so the notes are identical either way.
- **iOS.** Sets the audio session to `playback` (iOS 16.4+) so the music plays with the ringer switch on silent (`audioSession: false` to opt out), and resumes after interruptions when the tab is visible again.
- **Firefox offline renders.** `update(seconds)` schedules that far ahead in one go, for browsers whose `OfflineAudioContext` can't suspend.
- `stats` for long-running games: voices, stolen, skipped, pad voices, listeners, how far ahead it's scheduled.
- Older Safari: no longer assumes `detune` on buffer sources.
- **Tests:** a simulated 12-hour session, stall recovery, the voice budget, low quality keeping the notes, the clock. `npm run test:browsers` renders every style in Chromium, Firefox and WebKit and checks level, peaks, glitches and instrument loading. GitHub Actions runs both on every push.

## 0.2.1 · 7 December 2026

- **Quieter, softer wind.** The wind layer read as static: it was broad, bright noise, and the 0.2 loudness matching made it louder still in some styles. It's now two narrow bands of soft noise around 500–700 Hz under a low-pass, its level follows `noise²` (so the default 0.35 is a hint of air and only high values are windy), and it no longer rises with a style's loudness trim. High-frequency noise at the default setting is down by about 10 dB.

## 0.2.0 · 7 December 2026

Real instruments, finished sound. Free forever.

- **Recorded instruments** from the Versilian Community Sample Library (CC0): grand piano (soft), harp, vibraphone with soft mallets and bowed, kalimba, hand chimes, Renaissance church organ and rubbed wine glasses. Measured and corrected tuning, about 3.7 MB in all, streamed from jsDelivr only when a style needs them, or self-hosted with `samples: '/your/path/'`.
- **Five new styles**: `kalimba`, `harp`, `vibes`, `cathedral` and `crystal`. `felt` and `tape` now play the recorded piano. Every sampled style has a synth fallback while loading, offline or with `samples: false`.
- `preload(styles)` to load instruments ahead of time; `load` and `loaderror` events; `state.samples`.
- **Rooms**: `chamber`, `hall`, `cathedral`, `cave` and `space`, on places, moods and styles, cross-faded between two reverbs and matched in energy. Fixed a reverb filter that could run away with long, dark rooms.
- **Finishing**: a limiter after the compressor, and every style matched to the same loudness (about -28 dB RMS, measured by rendering).
- **Humanising**: melody notes land up to 12 ms either side of the beat with a variable touch; pad chords are strummed.
- `hush` preset: five new places, one per new style.
- Tests for lazy loading, fallback, rooms, the limiter, and that samples never change the notes.

## 0.1.0 · 7 December 2026

First release, spun out of The Charted Dark's soundtrack.

- Six layers (drone, pad, bells, wind, motion, blips) through a shared reverb and a tempo-synced ping-pong delay.
- Places, scenes (`setScene`) and direct control (`setMood`), with settling so fast changes give one gentle shift.
- Key and mode changes by the shortest one-note-at-a-time route; out-of-key pad notes fade; arrivals confirmed with the home chord.
- Tempo eases in; the echoes cross-fade between two delay lines instead of warping.
- A composer: bars and phrases, motifs with sequence and variation, question-and-answer resolution, harmonic rhythm on scale degrees, a rondo form, phrase and section dynamics.
- Your own `AudioContext` and destination, `autoUpdate: false` with `update()`, per-layer `setMix`, events with audio-clock times, `analyser()`, `dispose()`.
- Seven styles: glass, felt, tape, choir, chime, deep and pulse, each with its own melody and chord instruments; tape wow and flutter, vinyl crackle, a sequenced arpeggio.
- Works with `OfflineAudioContext` for rendering to audio.
- Presets: `hush` (seven places, one per style) and `chartedDark`. Custom scales. Readable errors.
- ES module and script/CommonJS builds, TypeScript types, tests.
- The playground.
