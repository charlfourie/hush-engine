# Roadmap

Hush Engine's aim is to be the generative music engine people reach for when a game or app needs music that lives with the world: always changing, never looping, and always musically right. The principles stay the same as it grows: **calm by default, every change made the way a musician would make it, deterministic, and small.**

## 0.1: foundations (now)

- [x] Six layers: drone, pad, bells, wind, motion, blips
- [x] Places, scenes and direct mood control
- [x] Key and mode changes one note at a time; tempo that eases in; echoes that cross-fade
- [x] A composer: meter, motifs, question-and-answer phrases, harmonic rhythm, rondo form
- [x] Your own audio context and mixer, driven by your game loop; events; per-layer mix
- [x] Seeded and deterministic; tests; TypeScript types
- [x] Seven styles: glass, felt, tape, choir, chime, deep, pulse
- [x] Offline rendering through `OfflineAudioContext`
- [x] A public playground

## 0.2: more expression

- [ ] **More styles, and styles as plug-ins.** Layers and instruments become modules with a small interface, so people can add their own (a plucked string, granular textures from samples).
- [ ] **Intensity.** One 0–1 control that thickens the texture, raises density and register, and opens the filters together, for tension in a game without changing the mood.
- [ ] **Stingers.** Short musical cues that land in key and on the beat: discovery, arrival, danger, success.
- [ ] **Motifs from seeds.** A place, character or item can own a motif the bells quote now and then (a leitmotif).
- [ ] **More harmonic colour.** Suspended chords that resolve, added sixths and ninths, a pedal that can move to the fifth.
- [ ] **Time signatures.** 3/4 and 5/4 alongside 4/4.

## 0.3: tools

- [ ] **Stems and WAV export.** A helper that renders separate layers to WAV files, for trailers and for engines that can't run Web Audio.
- [ ] **A place designer.** The playground grows into a tool for designing places and exporting them as JSON.
- [ ] **MIDI out.** Send the notes to a DAW or hardware synth.

## Beyond

- [ ] **Ports.** The composer is pure logic, so it can be shared: Unity (C#) and Godot first, driving their own audio.
- [ ] **Adaptive form.** Sections that follow the game's story beats instead of a fixed rondo.
- [ ] **Recipes and examples** for Phaser, Three.js, PixiJS and plain canvas games.

Ideas and requests are welcome as issues.
