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

## Releasing

Releases are published to npm by `.github/workflows/release.yml` when a version tag is pushed. It runs the tests on Node 18, 20 and 22, checks the tag matches `package.json` and that `CHANGELOG.md` has a heading for the version, publishes with [provenance](https://docs.npmjs.com/generating-provenance-statements), and creates a GitHub release from the changelog section.

1. Bump `version` in `package.json` and add a `## x.y.z · date` section to `CHANGELOG.md`. Merge that to `main`.
2. Tag the merge commit and push the tag:

   ```sh
   git checkout main && git pull
   git tag v0.6.1
   git push origin v0.6.1
   ```

3. Watch the **Release** run in the Actions tab. Re-pushing a tag for a version that is already on npm skips the publish, so a failed run can be retried safely.

### One-time setup

**Trusted publishing (preferred, no token to keep).** On npmjs.com, open the `hush-engine` package → **Settings** → **Trusted Publisher** → **GitHub Actions**, and enter:

- Organization or user: `charlfourie`
- Repository: `hush-engine`
- Workflow filename: `release.yml`
- Environment: `npm`

Then, on the same page, it's worth setting **Publishing access** to require 2FA and disallow tokens, so only this workflow (or you, with 2FA) can publish. That also turns off the token fallback below.

**Token fallback.** If trusted publishing isn't set up, create a granular access token on npmjs.com with read and write access to `hush-engine` and **Bypass 2FA** ticked, and add it as a repository secret named `NPM_TOKEN`. The workflow uses it only when the secret exists.

## Reporting a problem

Say what you heard, what you expected, and the seed and calls that produce it if you can. Determinism means a seed plus a list of calls reproduces it exactly.
