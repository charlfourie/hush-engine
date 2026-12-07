# Contributing

Thanks for wanting to help. Hush Engine is small on purpose, so a few ground rules keep it that way.

## Principles

1. **Calm by default.** Consonant scales, slow attacks, no percussion unless someone asks for it.
2. **Every change is musical.** Nothing jumps: keys move one note at a time, tempo eases, levels glide. A change that would be heard as a glitch is a bug.
3. **Deterministic.** All randomness comes from the seeded generator, in a fixed order. The same seed and the same calls must give the same music. A new feature takes its own seeded stream (see `LR`, `DR`, `TR`, `BR` in `create()`), so switching it on or off never changes the notes everything else chooses.
4. **No dependencies, no build step needed to use it.** One source file, two plain builds.
5. **Plain names.** Options and events are named for what a game developer sees (`place`, `tint`, `motion`), not for DSP internals.

## Working on it

```sh
npm test    # builds dist/ and runs the tests with a stand-in audio context
```

Open `index.html` through a static server (`npx serve .`) to listen. Change `src/hush.mjs`, never `dist/` by hand.

- Add a test for anything musical you change: notes in scale, steps of one note, spacing, determinism.
- Keep the README's API tables and `hush.d.ts` in step with the code.
- Add a line to `CHANGELOG.md`.
- For anything that changes the melody over time, run `npm run report:repetition` before and after.

## Reporting a problem

Say what you heard, what you expected, and the seed and calls that produce it if you can. Determinism means a seed plus a list of calls reproduces it exactly.
