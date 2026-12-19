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
node build.mjs && node --test test/*.test.mjs   # builds dist/ and runs the tests with a stand-in audio context
```

Open `index.html` through a static server (`python3 -m http.server`) to listen. Change `src/hush.mjs`, never `dist/` by hand.

- Add a test for anything musical you change: notes in scale, steps of one note, spacing, determinism.
- Keep the README's API tables and the types in step with the code. Edit `hush.d.mts`; the build writes `hush.d.ts` from it. A test fails if an export, engine method, state field or event is missing from the types, and `npm run test:types` type-checks the examples in `test/types/` (add a line there for anything new).
- Add a line to `CHANGELOG.md`.
- For anything that changes the melody over time, run `node tools/repetition.mjs` before and after.

## Releasing

Hush Engine is distributed from GitHub only (`package.json` is marked `private` so it can't be published to a registry by accident). A release is a version tag.

1. Bump `version` in `package.json` and add a `## x.y.z · date` section to `CHANGELOG.md`. Merge that to `main`.
2. Tag `main` as `vx.y.z`: either draft a new release on GitHub with a new tag on `main` and publish it, or

   ```sh
   git checkout main && git pull
   git tag v0.9.0 && git push origin v0.9.0
   ```

3. `.github/workflows/release.yml` runs the tests on Node 18, 20 and 22, checks the tag matches `package.json` and the changelog, creates the GitHub release from the changelog section if there isn't one yet, and attaches `dist/hush.js`, `dist/hush.mjs` and their minified twins (`hush.min.js`, `hush.min.mjs`, made by `npm run build:min`) to it. Re-running it is safe.

Once tagged, the version can be loaded from `https://cdn.jsdelivr.net/gh/charlfourie/hush-engine@vx.y.z/src/hush.mjs`, downloaded from the release, or added to a bundled project as `github:charlfourie/hush-engine#vx.y.z` (the `prepare` script builds `dist/`).

## Reporting a problem

Say what you heard, what you expected, and the seed and calls that produce it if you can. Determinism means a seed plus a list of calls reproduces it exactly.
