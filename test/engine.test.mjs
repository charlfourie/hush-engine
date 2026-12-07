import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { create, definePlace, modulationPath, PRESETS, SCALES, STYLES, ROOMS, STINGERS, LAYERS, VERSION } from '../dist/hush.mjs';
import { MockAudioContext, advance, mockFetch } from './mock-audio.mjs';

const require = createRequire(import.meta.url);

function run(seed, seconds = 120, setup) {
  const ctx = new MockAudioContext();
  const hush = create({ seed, context: ctx, autoUpdate: false, samples: false });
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
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false });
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
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false });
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
  const hush = create({ samples: false, places: { cave: { name: 'Cave', root: 'C', mode: 'aeolian' } } });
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
  const hush = create({ seed: 1, context: ctx, destination: bus, autoUpdate: false, samples: false });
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
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, keyStep: 3 });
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
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false });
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

test('the composer: answers come home, sections follow the form, chords return to the tonic, notes stay near the beat', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 11, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.6 } } });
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
  for (const b of bells) { const off = (b.time - 0.1) / step; assert.ok(Math.abs(off - Math.round(off)) * step <= 0.0121, 'within 12 ms of the beat'); }
});

test('every style plays, with its own instrument, and styles can be switched', () => {
  const lead = { glass: 'bell', felt: 'piano', tape: 'piano', choir: 'whistle', chime: 'gamelan', deep: 'bell', pulse: 'bell', kalimba: 'piano', harp: 'piano', vibes: 'bell', cathedral: 'bell', crystal: 'whistle' };
  for (const style of Object.keys(STYLES)) {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 8, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'A', mode: 'dorian', density: 0.7, style } } });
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
  const hush = create({ seed: 8, context: ctx, autoUpdate: false, samples: false });
  const seen = new Set();
  hush.on('bell', (d) => seen.add(d.instrument));
  hush.start();
  hush.setMood({ style: 'chime' });
  advance(ctx, hush, 120);
  assert.ok(seen.has('gamelan'));
  assert.throws(() => hush.setMood({ style: 'dubstep' }), /unknown style/);
  assert.throws(() => definePlace('x', { style: 'polka' }), /unknown style/);
});

const flush = () => new Promise((r) => setTimeout(r, 0));

test('sampled styles load only what they need, then play real instruments', async () => {
  const ctx = new MockAudioContext(), fetch = mockFetch();
  const hush = create({ seed: 5, context: ctx, autoUpdate: false, samples: { baseUrl: 'https://x/', fetch }, places: { p: { root: 'D', density: 0.8, style: 'felt' } } });
  const loaded = [], played = [];
  hush.on('load', (d) => loaded.push(d.instrument));
  hush.on('bell', (d) => played.push(d.instrument));
  const states = await hush.preload();
  assert.deepEqual(states, { piano: 'ready' });
  assert.deepEqual(loaded, ['piano']);
  assert.ok(fetch.calls.every((u) => u.endsWith('manifest.json') || u.includes('/piano/')), 'only the piano was fetched');
  hush.start();
  advance(ctx, hush, 120);
  assert.ok(played.length > 5 && played.every((i) => i === 'piano'));
  assert.ok(ctx.stats.created.BufferSource > played.length, 'notes come from buffers');
  // switching to a style with a sampled pad loads it on the way
  hush.setMood({ style: 'cathedral' });
  advance(ctx, hush, 2);
  await flush(); await flush();
  assert.equal(hush.state.samples.organ, 'ready');
  assert.equal(hush.state.samples.chimes, 'ready');
  assert.equal(hush.state.room, 'cathedral');
});

test('until samples arrive, or if they fail, the synth fallback plays in their place', async () => {
  const ctx = new MockAudioContext(), fetch = mockFetch(undefined, { fail: ['/kalimba/'] });
  const hush = create({ seed: 5, context: ctx, autoUpdate: false, samples: { baseUrl: 'https://x/', fetch }, places: { p: { root: 'D', density: 0.9, style: 'kalimba' } } });
  const errors = [], played = [];
  hush.on('loaderror', (d) => errors.push(d.instrument));
  hush.on('bell', (d) => played.push(d.instrument));
  hush.start();
  advance(ctx, hush, 60);
  await flush(); await flush();
  advance(ctx, hush, 60);
  assert.deepEqual(errors, ['kalimba']);
  assert.ok(played.length > 5 && played.every((i) => i === 'piano'), 'synth piano stood in');
  assert.equal(hush.state.samples.kalimba, 'failed');
});

test('samples change the instruments, never the notes', async () => {
  const notes = async (withSamples) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 21, context: ctx, autoUpdate: false, samples: withSamples ? { baseUrl: 'https://x/', fetch: mockFetch() } : false, places: { p: { root: 'E', mode: 'aeolian', density: 0.6, style: 'harp' } } });
    const out = [];
    hush.on('bell', (d) => out.push([+d.time.toFixed(4), d.note]));
    hush.on('chord', (d) => out.push(['chord', d.notes.join()]));
    await hush.preload();
    hush.start();
    advance(ctx, hush, 200);
    return out;
  };
  assert.deepEqual(await notes(true), await notes(false));
});

test('rooms: chosen by style, place or mood, cross-faded, and checked', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 2, context: ctx, autoUpdate: false, samples: false, places: { a: { root: 'C', style: 'glass' }, b: { root: 'G', room: 'cave' } } });
  const rooms = [];
  hush.on('room', (d) => rooms.push(d.room));
  hush.start();
  assert.equal(hush.state.room, 'hall');
  hush.setPlace('b');
  advance(ctx, hush, 8);
  hush.setMood({ room: 'space' });
  advance(ctx, hush, 3);
  assert.deepEqual(rooms, ['cave', 'space']);
  assert.equal(ctx.stats.created.Convolver, 2, 'two convolvers, reused');
  assert.throws(() => hush.setMood({ room: 'bathroom' }), /unknown room/);
  assert.deepEqual(Object.keys(ROOMS), ['chamber', 'hall', 'cathedral', 'cave', 'space']);
});

test('a limiter sits at the end of the chain', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 2, context: ctx, autoUpdate: false, samples: false });
  hush.start();
  assert.equal(ctx.stats.created.DynamicsCompressor, 2);
});

test('after a stall the engine skips the missed steps instead of playing them all at once', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', density: 1, style: 'chime' } } });
  const bells = [], skips = [];
  hush.on('bell', (d) => bells.push(d.time));
  hush.on('skip', (d) => skips.push(d.steps));
  hush.start();
  advance(ctx, hush, 30);
  const barBefore = hush.state.bar;
  ctx.currentTime += 12;                 // the page froze for 12 seconds
  const n = bells.length;
  hush.update();
  assert.equal(skips.length, 1);
  assert.ok(skips[0] >= 16, `skipped ${skips[0]} steps`); // 12 s less the 1.2 s already scheduled
  const burst = bells.slice(n).filter((t) => t < ctx.currentTime + 0.3).length;
  assert.ok(burst <= 2, `${burst} notes crammed into the first 0.3 s`);
  // the meter kept counting: 12 s at 50 bpm is 20 eighth-note steps, two and a half bars
  assert.ok(hush.state.bar - barBefore >= 2, 'bars moved on');
  advance(ctx, hush, 60);
  assert.ok(bells.length > n + 5, 'and the music carries on');
});

test('the voice budget fades the oldest notes to make room', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, maxVoices: 3, places: { p: { root: 'D', density: 1, style: 'chime' } } });
  let peak = 0;
  hush.start();
  for (let i = 0; i < 240; i++) { advance(ctx, hush, 0.5); peak = Math.max(peak, hush.stats.voices); }
  assert.ok(peak <= 3, `peak ${peak} voices`);
  assert.ok(hush.stats.stolen > 0);
});

test('low quality builds lighter instruments, with the same notes', () => {
  const run = (quality) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 6, context: ctx, autoUpdate: false, samples: false, quality, places: { p: { root: 'A', density: 0.8, style: 'choir' } } });
    const notes = [];
    hush.on('bell', (d) => notes.push(d.note));
    hush.start();
    advance(ctx, hush, 120);
    return { osc: ctx.stats.created.Oscillator, notes, quality: hush.state.quality };
  };
  const hi = run('high'), lo = run('low');
  assert.equal(lo.quality, 'low');
  assert.ok(lo.osc < hi.osc * 0.8, `low ${lo.osc} vs high ${hi.osc} oscillators`);
  assert.deepEqual(lo.notes, hi.notes);
});

test('twelve hours on: nothing grows, timing holds', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 9, context: ctx, autoUpdate: false, samples: false, places: PRESETS.hush });
  hush.on('bell', () => {});
  hush.start();
  const ids = Object.keys(PRESETS.hush);
  let worst = { pad: 0, voices: 0, ahead: 0 };
  for (let h = 0; h < 12; h++) {
    for (let k = 0; k < 12; k++) {
      hush.setMood({ style: Object.keys(STYLES)[(h * 12 + k) % 12], tempo: 40 + ((h * 7 + k * 13) % 60) });
      hush.setPlace(ids[(h + k) % ids.length]);
      advance(ctx, hush, 300);
      const s = hush.stats;
      worst = { pad: Math.max(worst.pad, s.padVoices), voices: Math.max(worst.voices, s.voices), ahead: Math.max(worst.ahead, s.scheduledAhead) };
    }
  }
  assert.ok(ctx.currentTime >= 12 * 3600);
  assert.ok(worst.pad <= 12, `pad voices peaked at ${worst.pad}`);
  assert.ok(worst.voices <= 16, `melody voices peaked at ${worst.voices}`);
  assert.ok(worst.ahead <= 1.2 + 1.1, `scheduled ${worst.ahead} s ahead`);
  assert.equal(hush.stats.listeners, 1);
  assert.equal(hush.stats.skipped, 0);
});

test('the clock is a page timer in Node and manual with autoUpdate: false', () => {
  const a = create({ samples: false, context: new MockAudioContext() });
  a.start();
  assert.equal(a.state.clock, 'timer');
  a.dispose();
  const b = create({ samples: false, context: new MockAudioContext(), autoUpdate: false });
  b.start();
  assert.equal(b.state.clock, 'manual');
});

test('intensity: busier, higher, more tension and an arpeggio rising in, same key', () => {
  const run = (level) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 12, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.3, style: 'glass' } } });
    const notes = [], chords = [], pulses = [];
    hush.on('bell', (d) => notes.push(d.note));
    hush.on('chord', (d) => chords.push(d.degree));
    hush.on('pulse', () => pulses.push(1));
    hush.start();
    hush.setIntensity(level, { ramp: 0 });
    advance(ctx, hush, 600);
    const scale = hush.places.p.scale;
    for (const m of notes) assert.ok(scale.includes(((m - 2) % 12 + 12) % 12), `note ${m} out of D Dorian`);
    return { n: notes.length, mean: notes.reduce((a, b) => a + b, 0) / notes.length, home: chords.filter((c) => c === 0).length / chords.length, pulses: pulses.length, chords: chords.length };
  };
  const calm = run(0), tense = run(1);
  assert.ok(tense.n > calm.n * 1.5, `notes ${calm.n} → ${tense.n}`);
  assert.ok(tense.mean > calm.mean + 1, `register ${calm.mean.toFixed(1)} → ${tense.mean.toFixed(1)}`);
  assert.ok(tense.home < calm.home, `home chords ${calm.home.toFixed(2)} → ${tense.home.toFixed(2)}`);
  assert.equal(calm.pulses, 0);
  assert.ok(tense.pulses > 100, 'the arpeggio rises in');
  assert.ok(tense.chords > calm.chords, 'chords change more often');
});

test('intensity eases rather than jumping', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 1, context: ctx, autoUpdate: false, samples: false });
  hush.start();
  advance(ctx, hush, 5);
  hush.setIntensity(1, { ramp: 4 });
  advance(ctx, hush, 1);
  assert.ok(hush.intensity > 0 && hush.intensity < 0.6, `after 1 s: ${hush.intensity}`);
  advance(ctx, hush, 5);
  assert.equal(hush.intensity, 1);
});

test('stingers: in key, on the beat, on the current instrument', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'E', mode: 'aeolian', style: 'felt', density: 0 } } });
  const notes = [], stings = [];
  hush.on('bell', (d) => notes.push(d));
  hush.on('stinger', (d) => stings.push(d));
  hush.start();
  advance(ctx, hush, 10.1);
  const scale = hush.places.p.scale, step = 30 / 50;
  for (const name of Object.keys(STINGERS)) {
    const before = notes.length;
    const t0 = hush.stinger(name);
    assert.ok(t0 >= ctx.currentTime, `${name} starts in the future`);
    const beats = (t0 - 0.1) / step;
    assert.ok(Math.abs(beats - Math.round(beats)) < 1e-6 && Math.round(beats) % 2 === 0, `${name} starts on a beat`);
    const mine = notes.slice(before);
    assert.ok(mine.length >= 4, `${name}: ${mine.length} notes`);
    for (const n of mine) {
      assert.ok(scale.includes(((n.note - 4) % 12 + 12) % 12), `${name}: ${n.note} out of E minor`);
      assert.equal(n.instrument, 'piano');
    }
    advance(ctx, hush, 4);
  }
  assert.equal(stings.length, Object.keys(STINGERS).length);
  assert.ok(hush.stinger([0, 4, 7]) > 0);
  assert.throws(() => hush.stinger('kazoo'), /unknown stinger/);
});

test('leitmotifs open A sections, and quote() plays one next', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 2, context: ctx, autoUpdate: false, samples: false, places: { home: { root: 'G', mode: 'ionian', motif: [0, 2, 4, 2, 0] }, away: { root: 'D', motif: true }, plain: { root: 'C' } } });
  const motifs = [];
  hush.on('motif', (d) => motifs.push(d));
  hush.start();
  advance(ctx, hush, 9.7 * 16 * 3 / 4);
  assert.ok(motifs.length >= 1 && motifs[0].degrees.join() === '0,2,4,2,0', 'the place motif opens the first section');
  const n = motifs.length;
  hush.quote([4, 3, 2, 1, 0]);
  advance(ctx, hush, 20);
  assert.equal(motifs[n].degrees.join(), '4,3,2,1,0');
  assert.equal(hush.places.away.motif.length >= 4, true, 'motif: true makes one from the name');
  assert.deepEqual(definePlace('away', { motif: true }).motif, hush.places.away.motif, 'and always the same one');
  hush.setPlace('plain');
  advance(ctx, hush, 10);
  assert.throws(() => hush.quote(), /no motif/);
  assert.throws(() => definePlace('x', { motif: [0, 1.5] }), /motif must be/);
});

test('ducking: by hand, and following a dialogue signal', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 2, context: ctx, autoUpdate: false, samples: false });
  hush.start();
  hush.duck(0.3);
  assert.equal(hush.state.duck, 0.3);
  hush.duck(false);
  assert.equal(hush.state.duck, 1);
  const voice = ctx.createGain();
  hush.duckFrom(voice, { level: 0.25, hold: 0.5 });
  ctx.signalLevel = 0.2;                 // someone starts talking
  advance(ctx, hush, 1);
  assert.equal(hush.state.duck, 0.25);
  ctx.signalLevel = 0;                   // they stop
  advance(ctx, hush, 0.25);
  assert.equal(hush.state.duck, 0.25, 'holds briefly');
  advance(ctx, hush, 1);
  assert.equal(hush.state.duck, 1, 'then comes back');
  hush.duckFrom(null);
});
