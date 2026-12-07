# Changelog

## 0.1.0 · 7 December 2026

First release, spun out of The Charted Dark's soundtrack.

- Six layers (drone, pad, bells, wind, motion, blips) through a shared reverb and a tempo-synced ping-pong delay.
- Places, scenes (`setScene`) and direct control (`setMood`), with settling so fast changes give one gentle shift.
- Key and mode changes by the shortest one-note-at-a-time route; out-of-key pad notes fade; arrivals confirmed with the home chord.
- Tempo eases in; the echoes cross-fade between two delay lines instead of warping.
- A composer: bars and phrases, motifs with sequence and variation, question-and-answer resolution, harmonic rhythm on scale degrees, a rondo form, phrase and section dynamics.
- Your own `AudioContext` and destination, `autoUpdate: false` with `update()`, per-layer `setMix`, events with audio-clock times, `analyser()`, `dispose()`.
- Presets: `hush` and `chartedDark`. Custom scales. Readable errors.
- ES module and script/CommonJS builds, TypeScript types, tests.
- The playground.
