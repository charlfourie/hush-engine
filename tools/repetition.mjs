// How repetitive does the music get over hours? Runs the engine headless for a few simulated hours per
// place, with drift off and at the default, and reports what a listener would notice:
//
//   familiar   share of the last hour's phrases whose shape (their intervals, so a transposed phrase
//              counts as the same) was already heard in the first half hour
//   top        share of all phrases taken by the single most common shape
//   shapes     how many different phrase shapes were heard
//   longest    the longest run of melody notes heard twice, exactly
//
// Run with: npm run report:repetition  [-- hours=3 seeds=1,42,777 places=harbour,dawn]
import { create, longestRepeat, PRESETS } from '../dist/hush.mjs';
import { MockAudioContext, advance } from '../test/mock-audio.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const HOURS = +(arg.hours ?? 3), SEEDS = (arg.seeds ?? '1,42,777').split(',').map(Number);
const PLACES = (arg.places ?? 'harbour,dawn,drive,river,terminal').split(',');
const secs = HOURS * 3600;

function listen(seed, place, drift) {
  const ctx = new MockAudioContext();
  const hush = create({ seed, context: ctx, autoUpdate: false, samples: false, place, drift, quality: 'high' });
  const phrases = [], notes = [];
  hush.on('phrase', (d) => { if (d.played && d.degrees.length > 1) phrases.push({ t: d.time, s: d.degrees.slice(1).map((x, i) => x - d.degrees[i]).join(',') }); });
  hush.on('bell', (d) => notes.push(d.note));
  hush.start(); advance(ctx, hush, secs);
  const early = new Set(phrases.filter((p) => p.t < 1800).map((p) => p.s)), late = phrases.filter((p) => p.t > secs - 3600);
  const counts = new Map(); phrases.forEach((p) => counts.set(p.s, (counts.get(p.s) || 0) + 1));
  return {
    familiar: late.length ? late.filter((p) => early.has(p.s)).length / late.length : 0,
    top: phrases.length ? Math.max(...counts.values()) / phrases.length : 0,
    shapes: counts.size, longest: longestRepeat(notes).length, notes: notes.length,
  };
}

const pct = (x) => (100 * x).toFixed(0).padStart(3) + '%';
const mean = (rows, k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
console.log(`${HOURS} simulated hours per run, seeds ${SEEDS.join(', ')}\n`);
console.log('place       drift   familiar   top   shapes   longest repeat');
for (const place of PLACES) {
  if (!PRESETS.hush[place]) { console.log(`${place}: not a place in PRESETS.hush`); continue; }
  for (const drift of [0, 0.3]) {
    const rows = SEEDS.map((s) => listen(s, place, drift));
    console.log(`${place.padEnd(11)} ${drift.toFixed(1).padStart(5)}   ${pct(mean(rows, 'familiar'))}     ${pct(mean(rows, 'top'))}   ${String(Math.round(mean(rows, 'shapes'))).padStart(6)}   ${Math.round(mean(rows, 'longest'))} of ${Math.round(mean(rows, 'notes'))} notes`);
  }
}
