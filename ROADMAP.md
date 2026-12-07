# Roadmap

Hush Engine's aim is to be the generative music engine people reach for when a game or app needs music that lives with the world: always changing, never looping, and always musically right, and as good as or better than anything paid. The principles stay the same as it grows: **free forever, calm by default, every change made the way a musician would make it, deterministic, and small.**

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

## 0.2: real instruments (now)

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
- [ ] Checked on real iPhones and Android phones (WebKit and Firefox engines are tested; the hardware isn't yet)

Why not an AudioWorklet? Web Audio's own nodes already render on the audio thread, so a busy game frame can't stutter what's already scheduled. What a busy page *can* do is delay the scheduling, which the worker clock, the 1.2 s lookahead and stall recovery now cover. A worklet would only be needed for custom DSP, which may come with plug-in instruments.

## 0.4: reacting to the game (now)

- [x] **Intensity**: one 0–1 control for tension, easing in, never changing the key
- [x] **Stingers**: discovery, arrival, success, reward, danger, failure, or your own, in key on the next beat
- [x] **Leitmotifs**: place themes from degrees or from the name, opening A sections; `quote()` on demand
- [x] **Ducking** under dialogue, by hand or following an audio node

## 0.5: more expression

- [ ] **More styles, and styles as plug-ins.** Layers and instruments become modules with a small interface, so people can add their own (a plucked string, granular textures from samples).
- [ ] **More harmonic colour.** Suspended chords that resolve, added sixths and ninths, a pedal that can move to the fifth.
- [ ] **Time signatures.** 3/4 and 5/4 alongside 4/4.

## 0.6: tools

- [ ] **Stems and WAV export.** A helper that renders separate layers to WAV files, for trailers and for engines that can't run Web Audio.
- [ ] **Hush Studio.** The playground grows into a free tool for designing places and styles by ear and exporting them as JSON.
- [ ] **More recorded instruments**: strings and voices, as permissively licensed recordings become available.
- [ ] **MIDI out.** Send the notes to a DAW or hardware synth.

## Beyond

- [ ] **Ports.** The composer is pure logic, so it can be shared: Unity (C#) and Godot first, driving their own audio.
- [ ] **Adaptive form.** Sections that follow the game's story beats instead of a fixed rondo.
- [ ] **Recipes and examples** for Phaser, Three.js, PixiJS and plain canvas games.

Ideas and requests are welcome as issues.
