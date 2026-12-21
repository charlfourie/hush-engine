# Roadmap

Hush Engine's aim is to be the generative music engine people reach for when a game or app needs music that lives with the world: always changing, never looping, and always musically right, and as good as or better than any paid tool. It is an instrument for musicians, producers and composers, never a replacement for them. The principles stay the same as it grows: **free forever, calm by default, every change made the way a musician would make it, never wearing thin, deterministic, and small.**

**Free forever** means everything on this roadmap ships free and open source: no paid tier, no pro version, no paid packs.

## 0.1: foundations

- [x] Six layers: drone, pad, bells, wind, motion, blips
- [x] Places, scenes and direct mood control
- [x] Key and mode changes one note at a time; tempo that eases in; echoes that cross-fade
- [x] A composer: meter, motifs, question-and-answer phrases, harmonic rhythm, rondo form
- [x] Your own audio context and mixer, driven by your game loop; events; per-layer mix
- [x] Seeded and deterministic; tests; TypeScript types
- [x] Seven styles: glass, felt, tape, choir, chime, deep, pulse
- [x] Offline rendering through `OfflineAudioContext`
- [x] A public playground

## 0.2: real instruments

- [x] Recorded instruments from the Versilian Community Sample Library (CC0): grand piano, harp, vibraphone (struck and bowed), kalimba, hand chimes, church organ, wine glasses
- [x] Five new styles on them: kalimba, harp, vibes, cathedral, crystal; felt and tape now use the recorded piano
- [x] Lazy loading from a free CDN, self-hosting, a synth fallback while loading or offline, `preload()`
- [x] Rooms: chamber, hall, cathedral, cave, space, cross-faded and matched in energy
- [x] A limiter on the output and every style matched to the same loudness
- [x] Humanising: notes up to 12 ms off the beat, a variable touch, strummed chords

## 0.3: reliability

- [x] A Web Worker clock that keeps time in background tabs, with further lookahead while hidden
- [x] Stall recovery: missed steps are skipped, never crammed in, and the meter stays in place
- [x] A voice budget and a light mode for weak devices, chosen automatically; same notes either way
- [x] iOS: plays with the ringer switch on silent, wakes up after interruptions
- [x] Every style checked in Chromium, Firefox and WebKit; a simulated 12-hour run; 30-minute real renders
- [x] GitHub Actions on every push: unit tests on Node 18, 20 and 22, and the three browser engines

Why not an AudioWorklet? Web Audio's own nodes already render on the audio thread, so a busy game frame can't stutter what's already scheduled. What a busy page *can* do is delay the scheduling, which the worker clock, the 1.2 s lookahead and stall recovery now cover. A worklet would only be needed for custom DSP, which may come with plug-in instruments.

## 0.4: reacting to the game

- [x] **Intensity**: one 0–1 control for tension, easing in, never changing the key
- [x] **Stingers**: discovery, arrival, success, reward, danger, failure, or your own, in key on the next beat
- [x] **Leitmotifs**: place themes from degrees or from the name, opening A sections; `quote()` on demand
- [x] **Ducking** under dialogue, by hand or following an audio node

## 0.5: hours, not minutes

From Alex Bainter's *Introduction to Generative Music* and Eno's own methods: the test isn't that it never repeats, it's that nobody listening can hear it repeat.

- [x] **Tape loops** whose lengths never line up, after *Music for Airports*
- [x] **Drift**: motifs that move on after each full form, measured over simulated hours
- [x] **Breath**: sections that rest
- [x] **Polymeter**: a melody cell of 5–15 eighth notes against the phrase
- [x] **Free tape echoes**, after *Discreet Music*, and reversed and half-speed recordings
- [x] A repetition report, and **eight playable lessons** on how it all works (sixteen since 1.0)

## 0.6: sound and space

From ambient production practice: movement over minutes, not seconds, a clean low end, and space you can hear.

- [x] **Weather**: one slow seeded walk moving light, reverb and width together
- [x] **Width**: mid-side stereo, mono to very wide
- [x] **Unfold**: layers that come in one at a time
- [x] **A cleaner mix**: 80 Hz high-passes, a reverb free of low end, pre-delay in every room

## 0.7: more expression

- [x] **More harmonic colour.** Suspended chords that resolve, added sixths and ninths, a pedal that can move to the fifth: colour harmony, with progression banks from film and anime scores, borrowed chords as the mood rises, and open voicings with a smooth bass.
- [x] **Themes, after Hisaishi's image albums.** Short themes for each style that the engine quotes, fragments, varies and recombines, and a mood that follows slow arcs (calm, building, release) instead of reacting at once.
- [x] **Time signatures.** 3/4 and 5/4 alongside 4/4: `meter` on places, moods and `create()`, changing at the next phrase.

## 0.8: tools

- [x] **WAV export.** `render()`, `renderWav()` and `toWav()`, and buttons in the playground, for trailers and for engines that can't run Web Audio.

## 0.9: for listening

- [x] **Gentle mode.** `gentle` caps and evens out the melody, softens high notes and quiets cues, without changing a note.
- [x] **Long glides.** `setMood(fields, { over })` over minutes or hours on the audio clock, and `setVolume(v, { over })` fades.

## 1.0: depth, not dials

Deeper music with no new controls: it all comes from the seed and the music itself. `composer: 'classic'` keeps 0.9's notes.

- [x] **A composer per seed**: rhythms, intervals, swing, rubato, harmonic adventure, answers, silence, cadences and forms
- [x] **Memory**: motifs remembered and brought back transposed, augmented, fragmented, backwards or inverted
- [x] **Functional harmony**: tonic, predominant and dominant by tension; cadences planned per section; a dominant pedal in swells
- [x] **Form**: sections with roles, forms that vary each time round
- [x] **Voice leading between layers**: smallest-step pads, parallels avoided, answering voices and counter-melodies
- [x] **Timbre that follows the tension**
- [x] **Better randomness**: slow seeded noise, a Markov chain learned from the melody, a surprise budget
- [x] **Space and density awareness**, in time and across the stereo field
- [x] **Humanised time** around an exact beat
- [x] **Signals for Hush Studio**: the form, tension, cadence, chord and phrase are events and state, ready to be patched as cables carrying musical ideas

## 1.1: the Hush model

A written ruleset that turns the lessons into Hush's own model. Four of its rules are new in 1.1.
- [x] **Walls that reflect** instead of clamping, after Xenakis
- [x] **Proportion**: sections in 3:2 and 2:3, after Stockhausen and Eigenfeldt
- [x] **Measured orderliness**: phrase-shape entropy, steered by section role
- [x] **Events that leave a trace**: striking cells recalled more, stirred forms make the next stormier

## 1.2: moments (now)

- [ ] **Moments**: a second kind of form, for sleep, focus and long listening. Still states with tendency masks, in 3:2 proportions, no cadences, starting mid-stream
- [ ] **A layer budget**: no more than about five layers sounding at once; the quietest step back

## 1.3: styles as plug-ins

- [ ] **Plug-ins.** Layers and instruments become modules with a small, documented interface, so anyone can add their own (a plucked string, granular textures from samples)
- [ ] **Hush Drone, the first plug-in**: modelled guitar strings, amps and tape echo that follow Hush's chords, in its own repo with its own page
- [ ] **Harmonic voices**: a line carried in the loud upper harmonic of a drone

## 1.4: tools for musicians

- [ ] **Stems.** The same render, one WAV per layer.
- [ ] **MIDI out.** Send the notes to a DAW or hardware synth.

## 1.5: more sound

- [ ] **More recorded instruments**: strings and voices, as permissively licensed recordings become available.
- [ ] **Field recordings**: public-domain rain, water, wind and room tone, blended under the synths, one per place.
- [ ] **Battery saver.** A lighter engine while the screen is off: one reverb, fewer voices.
- [ ] **Checked on real iPhones and Android phones**, not only in browser engines.

## The Hush family

Separate apps with their own repos and identities. They use the engine's events, state and plug-ins; none of their code lives in it.

- [ ] **Hush Studio.** A free visual rack where cables carry musical ideas (key, chord, phrase, tension, weather) between composer and sound modules. Patches export as JSON a game can load. Most useful once plug-ins exist.
- [ ] **Hush Drone** as a mode in Ongoing, the phone app and the Hush box.

## Beyond

- [ ] **Ports.** The composer is pure logic, so it can be shared: Unity (C#) and Godot first, driving their own audio.
- [ ] **Adaptive form.** Sections that follow the game's story beats instead of a fixed rondo.
- [ ] **Loops that wear.** Tape loops that slowly lose their top end and gain hiss over an evening, like real tape.
- [ ] **Recipes and examples** for Phaser, Three.js, PixiJS and plain canvas games.

Ideas and requests are welcome as issues.
