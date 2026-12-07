import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { create, definePlace, modulationPath, PRESETS, SCALES, STYLES, LAYERS, VERSION } from '../dist/hush.mjs';
import { MockAudioContext, advance } from './mock-audio.mjs';

const require = createRequire(import.meta.url);

function run(seed, seconds = 120, setup) {
  const ctx = new MockAudioContext();
  const hush = create({ seed, context: ctx, autoUpdate: false });
  const log = [];
  for (const ev of ['bell', 'chord', 'drone', 'change', 'key']) hush.on(ev, (d) => log.push([ev, +d.time.toFixed(3), d.note ?? d.notes ?? d.description ?? d.to]));
  hush.start();
  if (setup) setup(hush, ctx);
  advance(ctx, hush, seconds);
  return { log, hush, ctx };
}

test('both builds load and agree', () => {
  const cjs = require('../dist/hush.js');
  assert.equal(cjs.VERSION, VERSION);
  assert.deepEqual(Object.keys(cjs.PRESETS), Object.keys(PRESETS));
});

test('the same seed gives exactly the same music', () => {
  const a = run(42).log, b = run(42).log;
  assert.ok(a.length > 20, `expected plenty of events, got ${a.length}`);
  assert.deepEqual(a, b);
});

test('different seeds give different music', () => {
  assert.notDeepEqual(run(1).log, run(2).log);
});

test('every note stays in the current scale', () => {
  const { log, hush } = run(7, 300);
  const place = hush.places[hush.scene.place];
  for (const [ev, , notes] of log) {
    if (ev !== 'bell' && ev !== 'chord') continue;
    for (const m of [].concat(notes)) assert.ok(place.scale.includes((((m - place.root) % 12) + 12) % 12), `${ev} note ${m} is outside ${place.name}`);
  }
});

test('a scene change waits for the scene to settle', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false });
  const changes = [];
  hush.on('change', (d) => changes.push(d));
  hush.start();
  advance(ctx, hush, 10);
  assert.equal(hush.setPlace('deepsea'), true);
  assert.equal(hush.setPlace('deepsea'), false, 'repeating the same scene is free');
  advance(ctx, hush, 1);
  assert.equal(changes.length, 0, 'too early');
  assert.equal(hush.pending.place, 'deepsea');
  advance(ctx, hush, 3);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].target, 'E Aeolian');
  assert.ok(changes[0].steps > 1, 'G Lydian to E Aeolian takes several one-note steps');
  advance(ctx, hush, changes[0].steps * 3 + 2);
  assert.equal(hush.describe(), 'Deep sea · E Aeolian');
});

test('flicking through places gives one change at the end', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false });
  const changes = [];
  hush.on('change', (d) => changes.push(d.scene.place));
  hush.start();
  advance(ctx, hush, 10);
  for (const p of ['harbour', 'meadow', 'tundra', 'deepsea', 'meadow']) { hush.setPlace(p); advance(ctx, hush, 1); }
  advance(ctx, hush, 5);
  assert.deepEqual(changes, ['meadow']);
});

test('layers can be mixed, and unknown layers are rejected', () => {
  const { hush } = run(5, 5);
  hush.setMix({ bells: 0, drone: 2 });
  assert.equal(hush.mix.bells, 0);
  assert.equal(hush.mix.drone, 2);
  assert.deepEqual(Object.keys(hush.mix), LAYERS);
  assert.throws(() => hush.setMix({ cowbell: 1 }), /unknown layer/);
});

test('custom places are checked with readable errors', () => {
  assert.equal(definePlace('x', { root: 'F#', mode: 'mixolydian' }).root, 6);
  assert.deepEqual(definePlace('x', { root: 0, mode: [0, 3, 7, 10] }).scale, [0, 3, 7, 10]);
  assert.throws(() => definePlace('x', { root: 'H' }), /unknown key/);
  assert.throws(() => definePlace('x', { mode: 'phrygian-dominant' }), /unknown mode/);
  assert.throws(() => definePlace('x', { bright: 'very' }), /bright must be a number/);
  assert.throws(() => create({ places: { a: { root: 'C' } }, place: 'b' }), /unknown starting place/);
  const hush = create({ places: { cave: { name: 'Cave', root: 'C', mode: 'aeolian' } } });
  assert.equal(hush.describe(), 'Cave · C Aeolian');
  assert.throws(() => hush.setPlace('nowhere'), /unknown place/);
  hush.addPlace('nowhere', { root: 'G', mode: 'lydian' });
  assert.equal(hush.setPlace('nowhere'), true);
});

test('custom scales are used for the notes', () => {
  const { log } = run(9, 200, (hush) => { hush.addPlace('odd', { root: 'C', mode: [0, 2, 7] }); hush.setPlace('odd'); });
  const after = log.filter(([ev]) => ev === 'key');
  assert.ok(after.length >= 1);
  const t = after.at(-1)[1];
  for (const [ev, time, notes] of log) if ((ev === 'bell' || ev === 'chord') && time > t) for (const m of [].concat(notes)) assert.ok([0, 2, 7].includes(m % 12), `note ${m}`);
});

test('it plays into a given destination, and dispose stops everything', () => {
  const ctx = new MockAudioContext();
  const bus = ctx.createGain();
  const hush = create({ seed: 1, context: ctx, destination: bus, autoUpdate: false });
  hush.start();
  assert.ok(hush.output.connections.includes(bus));
  advance(ctx, hush, 5);
  hush.dispose();
  assert.equal(ctx.state, 'running', 'a context the game owns is left alone');
  assert.throws(() => hush.start(), /disposed/);
});

const pcs = (root, scale) => new Set(scale.map((iv) => (root + iv) % 12));
const diff = (a, b) => [...a].filter((x) => !b.has(x)).length + [...b].filter((x) => !a.has(x)).length;

test('every key and mode change moves one note at a time', () => {
  const modes = Object.keys(SCALES);
  for (let r1 = 0; r1 < 12; r1++) for (const m1 of modes) for (const [r2, m2] of [[(r1 + 6) % 12, 'aeolian'], [(r1 + 1) % 12, 'majpenta'], [r1, modes[(modes.indexOf(m1) + 3) % modes.length]]]) {
    const from = { root: r1, mode: m1, scale: SCALES[m1] };
    const path = modulationPath(from, { root: r2, mode: m2, scale: SCALES[m2] });
    let cur = from;
    for (const s of path) {
      const d = diff(pcs(cur.root, cur.scale), pcs(s.root, s.scale));
      assert.ok(d <= 2, `${r1} ${m1} → ${r2} ${m2}: a step changed ${d} pitch classes`);
      const move = ((s.root - cur.root) % 12 + 12) % 12;
      assert.ok(d === 0 || [0, 5, 7].includes(move), `root moved by ${move} semitones`);
      cur = s;
    }
    assert.equal(cur.root, r2); assert.equal(cur.mode, m2);
  }
  assert.deepEqual(modulationPath({ root: 2, mode: 'dorian', scale: SCALES.dorian }, { root: 2, mode: 'dorian', scale: SCALES.dorian }), []);
  // C major to G major is one step: F becomes F sharp.
  assert.equal(modulationPath({ root: 0, mode: 'ionian', scale: SCALES.ionian }, { root: 7, mode: 'ionian', scale: SCALES.ionian }).length, 1);
});

test('key steps are spaced out and arrive at the target', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, keyStep: 3 });
  const keys = [];
  hush.on('key', (d) => keys.push(d));
  hush.start();
  advance(ctx, hush, 20);
  hush.setMood({ key: 'F#', mode: 'ionian' });
  advance(ctx, hush, 60);
  assert.ok(keys.length >= 3);
  for (let i = 1; i < keys.length; i++) assert.ok(keys[i].time - keys[i - 1].time >= 3 - 1e-6, 'steps at least keyStep apart');
  assert.equal(keys.at(-1).to, 'F♯ major');
  assert.equal(keys.at(-1).remaining, 0);
  assert.equal(hush.state.key, 'F♯');
});

test('tempo eases in rather than jumping, and the echoes are retimed', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false });
  const bells = [], tempos = [];
  hush.on('bell', (d) => bells.push(d.time));
  hush.on('tempo', (d) => tempos.push(d.tempo));
  hush.start();
  advance(ctx, hush, 10);
  hush.setMood({ tempo: 90 });
  const before = ctx.stats.created.Delay;
  advance(ctx, hush, 30);
  assert.deepEqual(tempos, [90]);
  assert.equal(hush.state.tempo, 90);
  assert.equal(ctx.stats.created.Delay, before, 'no new delay lines; the idle one is reused');
  assert.throws(() => hush.setMood({ tempo: 'fast' }), /tempo must be a number/);
  assert.throws(() => hush.setMood({ swing: 1 }), /no "swing"/);
});

test('setMood fields can be handed back to the place', () => {
  const { hush, ctx } = run(2, 5);
  hush.setMood({ key: 'C', bright: 0.9 });
  advance(ctx, hush, 30);
  assert.equal(hush.state.target.key, 'C');
  hush.setMood({ key: null });
  advance(ctx, hush, 30);
  assert.equal(hush.state.target.key, 'G');
  assert.equal(hush.mood.bright, 0.9);
  hush.clearMood();
  advance(ctx, hush, 2);
  assert.deepEqual(hush.mood, {});
});

test('the composer: answers come home, sections follow the form, chords return to the tonic', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 11, context: ctx, autoUpdate: false, places: { p: { root: 'D', mode: 'dorian', density: 0.6 } } });
  const phrases = [], sections = [], chords = [], bells = [];
  hush.on('phrase', (d) => phrases.push(d));
  hush.on('section', (d) => sections.push(d.section));
  hush.on('chord', (d) => chords.push(d.degree));
  hush.on('bell', (d) => bells.push(d));
  hush.start();
  advance(ctx, hush, 900);
  assert.deepEqual(sections.slice(0, 6), ['A', 'A', 'B', 'A', 'C', 'A']);
  // every played answer ends on D, F or A (the tonic chord of D Dorian)
  const answers = phrases.filter((p) => p.answer && p.played);
  assert.ok(answers.length > 10);
  for (const a of answers) {
    const last = a.degrees.at(-1), L = 7, k = ((last % L) + L) % L;
    assert.ok([0, 2, 4].includes(k), `answer ended on degree ${k}`);
  }
  // the first chord is home, and home is the most common chord
  assert.equal(chords[0], 0);
  const home = chords.filter((c) => c === 0).length;
  assert.ok(home > chords.length / 3, `home chords ${home} of ${chords.length}`);
  // bells land on the step grid
  const step = 30 / 50;
  for (const b of bells) assert.ok(Math.abs(((b.time - 0.1) / step) - Math.round((b.time - 0.1) / step)) < 1e-6);
});

test('every style plays, with its own instrument, and styles can be switched', () => {
  const lead = { glass: 'bell', felt: 'piano', tape: 'piano', choir: 'whistle', chime: 'gamelan', deep: 'bell', pulse: 'bell' };
  for (const style of Object.keys(STYLES)) {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 8, context: ctx, autoUpdate: false, places: { p: { root: 'A', mode: 'dorian', density: 0.7, style } } });
    const bells = [], pulses = [];
    hush.on('bell', (d) => bells.push(d.instrument));
    hush.on('pulse', (d) => pulses.push(d.note));
    hush.start();
    advance(ctx, hush, 120);
    assert.ok(bells.length > 0, `${style} played no melody`);
    assert.ok(bells.every((i) => i === lead[style]), `${style} used ${[...new Set(bells)]}`);
    assert.equal(pulses.length > 0, style === 'pulse', `${style} pulse`);
    assert.equal(hush.state.style, style);
  }
  const ctx = new MockAudioContext();
  const hush = create({ seed: 8, context: ctx, autoUpdate: false });
  const seen = new Set();
  hush.on('bell', (d) => seen.add(d.instrument));
  hush.start();
  hush.setMood({ style: 'chime' });
  advance(ctx, hush, 120);
  assert.ok(seen.has('gamelan'));
  assert.throws(() => hush.setMood({ style: 'dubstep' }), /unknown style/);
  assert.throws(() => definePlace('x', { style: 'polka' }), /unknown style/);
});
