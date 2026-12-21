import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { create, render, renderWav, toWav, definePlace, modulationPath, PRESETS, SCALES, METERS, STYLES, ROOMS, STINGERS, LAYERS, VERSION } from '../dist/hush.mjs';
import { MockAudioContext, MockOfflineAudioContext, advance, mockFetch } from './mock-audio.mjs';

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

test('the classic composer: answers come home, sections follow the form, chords return to the tonic, notes stay near the beat', () => {
  const ctx = new MockAudioContext();
  const hush = create({ composer: 'classic', seed: 11, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.6 } } });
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
  const lead = { glass: 'bell', felt: 'piano', tape: 'piano', choir: 'whistle', chime: 'gamelan', deep: 'bell', pulse: 'bell', kalimba: 'piano', harp: 'piano', vibes: 'bell', cathedral: 'bell', crystal: 'whistle', nocturne: 'piano', airports: 'piano' };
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
  // once the cross-fade is done, the reverb that faded out stops being fed, so it costs nothing
  const conv = ctx.nodes.filter((n) => n.kind === 'Convolver');
  const fed = () => conv.map((c) => ctx.nodes.some((n) => n.connections.includes(c)));
  assert.deepEqual(fed(), [true, true], 'both fed during the cross-fade');
  advance(ctx, hush, 10);
  assert.equal(fed().filter(Boolean).length, 1, 'only the active reverb is fed after the fade');
  hush.setMood({ room: 'cave' });
  advance(ctx, hush, 2);
  assert.deepEqual(fed(), [true, true], 'the idle one is fed again when a room change needs it');
  assert.deepEqual(rooms, ['cave', 'space', 'cave']);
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
  const ctx = new MockAudioContext({ keep: false });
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
  const run = (level, composer = 'classic') => {
    const ctx = new MockAudioContext();
    const hush = create({ composer, seed: 12, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.3, style: 'glass' } } });
    const notes = [], chords = [], pulses = [], melody = [];
    hush.on('bell', (d) => notes.push(d.note));
    hush.on('phrase', (d) => melody.push(...d.degrees));
    hush.on('chord', (d) => chords.push(d.degree));
    hush.on('pulse', () => pulses.push(1));
    hush.start();
    hush.setIntensity(level, { ramp: 0 });
    advance(ctx, hush, 600);
    const scale = hush.places.p.scale;
    for (const m of notes) assert.ok(scale.includes(((m - 2) % 12 + 12) % 12), `note ${m} out of D Dorian`);
    return { n: notes.length, mean: notes.reduce((a, b) => a + b, 0) / notes.length, home: chords.filter((c) => c === 0).length / chords.length, pulses: pulses.length, chords: chords.length, melody: melody.reduce((a, b) => a + b, 0) / melody.length };
  };
  const calm = run(0), tense = run(1);
  assert.ok(tense.n > calm.n * 1.5, `notes ${calm.n} → ${tense.n}`);
  assert.ok(tense.mean > calm.mean + 1, `register ${calm.mean.toFixed(1)} → ${tense.mean.toFixed(1)}`);
  assert.ok(tense.home < calm.home, `home chords ${calm.home.toFixed(2)} → ${tense.home.toFixed(2)}`);
  assert.equal(calm.pulses, 0);
  assert.ok(tense.pulses > 100, 'the arpeggio rises in');
  assert.ok(tense.chords > calm.chords, 'chords change more often');
  // the deep composer: the same, but its chords follow the form, so only busier, higher and the arpeggio
  const dc = run(0, 'deep'), dt = run(1, 'deep');
  assert.ok(dt.n > dc.n * 1.5, `deep: notes ${dc.n} → ${dt.n}`);
  // (the melody: the answering and counter voices below it come in more as the music gets busier)
  assert.ok(dt.melody > dc.melody + 1, `deep: register ${dc.melody.toFixed(1)} → ${dt.melody.toFixed(1)} degrees`);
  assert.equal(dc.pulses, 0);
  assert.ok(dt.pulses > 100, 'deep: the arpeggio rises in');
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

// ---------- 0.5: never repeating, for hours ----------

import { readFileSync } from 'node:fs';
import { longestRepeat } from '../dist/hush.mjs';

test('compatibility: the classic composer with drift off gives exactly the notes 0.4 gave', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/v0.4-notes.json', import.meta.url), 'utf8'));
  for (const [k, want] of Object.entries(fixture)) {
    const [seed, place] = k.split(':');
    const ctx = new MockAudioContext();
    const hush = create({ composer: 'classic', seed: +seed, context: ctx, autoUpdate: false, samples: false, place, drift: 0 });
    const log = [];
    hush.on('bell', (d) => log.push(['bell', +d.time.toFixed(3), d.note]));
    hush.on('chord', (d) => log.push(['chord', +d.time.toFixed(3), d.notes.join(',')]));
    hush.start(); advance(ctx, hush, 600);
    assert.deepEqual(log, want, `${k} changed`);
  }
});

test('longestRepeat finds the longest run that occurs twice', () => {
  assert.deepEqual(longestRepeat('abcXabc'), { length: 3, first: 0, second: 4 });
  assert.equal(longestRepeat('abcdef').length, 0);
  assert.equal(longestRepeat('aaaa').length, 3, 'overlapping runs count');
  assert.equal(longestRepeat([60, 62, 64, 1, 60, 62, 64, 2]).length, 3);
  assert.equal(longestRepeat([]).length, 0);
});

// The shape of a phrase: its intervals, so a transposed phrase counts as the same one.
function shapes(seed, seconds, extra = {}, place = 'harbour') {
  const ctx = new MockAudioContext();
  const hush = create({ seed, context: ctx, autoUpdate: false, samples: false, place, ...extra });
  const out = [];
  hush.on('phrase', (d) => { if (d.played && d.degrees.length > 1) out.push({ t: d.time, s: d.degrees.slice(1).map((x, i) => x - d.degrees[i]).join(',') }); });
  hush.start(); advance(ctx, hush, seconds);
  return out;
}
const familiar = (ph, early, from) => {
  const heard = new Set(ph.filter((p) => p.t < early).map((p) => p.s)), late = ph.filter((p) => p.t > from);
  return late.filter((p) => heard.has(p.s)).length / late.length;
};

test('drift: the motifs move on after each full form, so the second hour is not the first again', () => {
  const seeds = [1, 42, 777];
  const still = seeds.map((s) => familiar(shapes(s, 7200, { drift: 0, composer: 'classic' }), 1800, 5400));
  const moving = seeds.map((s) => familiar(shapes(s, 7200, { composer: 'classic' }), 1800, 5400));
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(avg(still) > 0.8, `without drift most late phrases are old ones (${avg(still).toFixed(2)})`);
  assert.ok(avg(moving) < 0.6, `with drift most late phrases are new (${avg(moving).toFixed(2)})`);
});

test('drift happens at form boundaries, is deterministic, and leaves leitmotifs alone', () => {
  const go = (extra) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 9, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.5, motif: [0, 2, 4, 2] } }, ...extra });
    const drifts = [], motifsHeard = [], phrases = [];
    hush.on('drift', (d) => drifts.push(d));
    hush.on('motif', (d) => motifsHeard.push(d.degrees.join()));
    hush.on('phrase', (d) => phrases.push(d.phrase));
    hush.start(); advance(ctx, hush, 1800);
    return { drifts, motifsHeard, phrases, hush };
  };
  const a = go({}), b = go({});
  assert.ok(a.drifts.length >= 2, 'drifts in half an hour');
  assert.deepEqual(a.drifts.map((d) => d.changed), b.drifts.map((d) => d.changed));
  assert.equal(a.hush.state.drifts, a.drifts.length);
  assert.ok(a.motifsHeard.length > 2 && a.motifsHeard.every((m) => m === '0,2,4,2'), 'the place theme never drifts');
  assert.equal(go({ drift: 0 }).drifts.length, 0);
  assert.equal(a.hush.setDrift(2), 1);
  assert.equal(a.hush.drift, 1);
});

test('tape loops: each on its own length, never a simple ratio, in key, following a key change', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, quality: 'high', places: { p: { root: 'C', mode: 'ionian', style: 'airports' }, q: { root: 'G', mode: 'ionian', style: 'airports' } } });
  const loops = [];
  hush.on('loop', (d) => loops.push(d));
  hush.start(); advance(ctx, hush, 300);
  const L = hush.loops;
  assert.equal(L.length, 5);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const r = L[j].period / L[i].period;
    for (let b = 1; b <= 9; b++) for (let a = 1; a <= 9; a++) assert.ok(Math.abs(r - a / b) >= 0.01 * (a / b), `${L[j].period}/${L[i].period} is close to ${a}/${b}`);
  }
  // every loop repeats on exactly its own period
  for (let i = 0; i < L.length; i++) {
    const times = loops.filter((d) => d.voice === i).map((d) => d.time);
    assert.ok(times.length >= 300 / L[i].period - 2, `loop ${i} played ${times.length} times`);
    times.slice(1).forEach((t, k) => assert.ok(Math.abs(t - times[k] - L[i].period) < 1e-6, `loop ${i} is off its period`));
  }
  const inC = (m) => SCALES.ionian.includes(((m % 12) + 12) % 12);
  assert.ok(loops.every((d) => inC(d.note)), 'loop notes in C major');
  hush.setPlace('q'); advance(ctx, hush, 30);
  const n = loops.length; advance(ctx, hush, 120);
  assert.ok(loops.slice(n).every((d) => SCALES.ionian.includes(((d.note - 7) % 12 + 12) % 12)), 'loop notes follow the key to G');
});

test('tape loops are off unless asked for, keep turning silently, and can be retimed', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false });
  const loops = [];
  hush.on('loop', (d) => loops.push(d));
  hush.start(); advance(ctx, hush, 120);
  assert.equal(loops.length, 0, 'no loops in a style without them');
  const before = hush.loops.map((l) => l.next);
  hush.setMood({ loops: 0.8 }, { settle: 0 }); advance(ctx, hush, 120);
  assert.ok(loops.length > 4, 'setMood({ loops }) brings them in');
  // phase is kept: every loop note lands on its own grid from before the layer came in
  hush.loops.forEach((l, i) => loops.filter((d) => d.voice === i).forEach((d) => {
    const k = (d.time - before[i]) / l.period; assert.ok(Math.abs(k - Math.round(k)) < 1e-6, 'loop phase kept');
  }));
  hush.setMix({ loops: 0 });
  const n = loops.length; advance(ctx, hush, 60);
  assert.equal(loops.length, n, 'mix 0 silences them');
  hush.setMix({ loops: 1 });
  const eno = hush.setLoopLengths([23.5, 25.875, 29.9375]);
  assert.deepEqual(eno.map((l) => l.period), [23.5, 25.875, 29.9375]);
  assert.throws(() => hush.setLoopLengths([3]), /2–8 lengths/);
  assert.throws(() => hush.setLoopLengths([3, 500]), /2–8 lengths/);
  assert.throws(() => create({ loopLengths: 'long' }), /2–8 lengths/);
  assert.equal(hush.setLoopLengths(null).length, hush.loops.length);
});

test('simple loop lengths line up again quickly; Eno\'s lengths do not', () => {
  const lineUps = (lengths) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 2, context: ctx, autoUpdate: false, samples: false, loopLengths: lengths, places: { p: { style: 'airports', density: 0 } } });
    const at = new Map();
    hush.on('loop', (d) => { const k = d.time.toFixed(2); at.set(k, (at.get(k) || 0) + 1); });
    hush.start(); advance(ctx, hush, 600);
    return [...at.values()].filter((c) => c === lengths.length).length;
  };
  assert.ok(lineUps([3, 4, 6]) >= 40, 'every 12 s, all three together');
  assert.equal(lineUps([23.5, 25.875, 29.9375]), 1, 'only at the very start');
});

test('free echoes: long tape echoes off the beat, cross-faded in; beat echoes follow the tempo', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 6, context: ctx, autoUpdate: false, samples: false, places: { p: { tempo: 60 } } });
  hush.start(); advance(ctx, hush, 20);
  assert.equal(hush.state.echoes, 'beat');
  hush.setMood({ echoes: 'free' }, { settle: 0 }); advance(ctx, hush, 20);
  assert.equal(hush.state.echoes, 'free');
  const created = ctx.stats.created.Delay;
  assert.equal(created, 4, 'two delay pairs, reused');
  hush.setMood({ tempo: 90 }); advance(ctx, hush, 30);
  assert.equal(hush.state.echoes, 'free', 'a tempo change leaves free echoes alone');
  hush.setMood({ echoes: null }, { settle: 0 }); advance(ctx, hush, 20);
  assert.equal(hush.state.echoes, 'beat', 'and handing echoes back returns to the beat');
  assert.throws(() => hush.setMood({ echoes: 'slapback' }), /'beat' or 'free'/);
  const air = create({ samples: false, places: { p: { style: 'airports' } }, context: new MockAudioContext(), autoUpdate: false });
  assert.equal(air.state.target.echoes, 'free', 'the airports style brings free echoes');
});

test('polymeter: a cell repeating every cycle steps, crossing the phrase, in key', () => {
  const ctx = new MockAudioContext();
  const tempo = 60, step = 30 / tempo;
  const hush = create({ seed: 11, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.9, tempo, cycle: 7 } } });
  const phrases = [], bells = [];
  hush.on('phrase', (d) => phrases.push(d));
  hush.on('bell', (d) => bells.push(d));
  hush.start(); advance(ctx, hush, 600);
  let checked = 0;
  for (let k = 0; k < phrases.length - 1; k++) {
    if (!phrases[k].played) continue;
    const inside = bells.filter((b) => b.time >= phrases[k].time - 0.05 && b.time < phrases[k + 1].time - 0.05);
    const residues = new Set(inside.map((b) => Math.round((b.time - 0.1) / step) % 7));
    assert.ok(residues.size <= 2, `phrase ${k} used ${residues.size} places in the 7-step cycle`);
    checked++;
  }
  assert.ok(checked > 10);
  assert.ok(bells.every((b) => SCALES.dorian.includes(((b.note - 2) % 12 + 12) % 12)));
  assert.throws(() => definePlace('x', { cycle: 4 }), /5 to 15/);
  assert.throws(() => definePlace('x', { cycle: 7.5 }), /5 to 15/);
  assert.equal(definePlace('x', { cycle: 0 }).cycle, 0);
});

test('breath: whole sections rest now and then, never twice running, while the drone carries on', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 13, context: ctx, autoUpdate: false, samples: false, places: { p: { density: 0.6, breath: 0.6 } } });
  const sections = [], bells = [], drones = [];
  hush.on('section', (d) => sections.push(d));
  hush.on('bell', (d) => bells.push(d.time));
  hush.on('drone', (d) => drones.push(d.time));
  hush.start(); advance(ctx, hush, 2400);
  const rests = sections.filter((s) => s.rest);
  assert.ok(rests.length >= 3, `${rests.length} rests`);
  assert.equal(sections[0].rest, false, 'never the opening section');
  sections.slice(1).forEach((s, k) => assert.ok(!(s.rest && sections[k].rest), 'never twice running'));
  for (const r of rests) {
    const next = sections.find((s) => s.time > r.time);
    if (!next) continue;
    assert.equal(bells.filter((t) => t > r.time + 0.05 && t < next.time - 0.05).length, 0, 'a rest has no melody');
    assert.ok(drones.some((t) => t > r.time && t < next.time) || next.time - r.time < 40, 'the drone keeps moving');
  }
  assert.equal(create({ samples: false, context: new MockAudioContext(), autoUpdate: false }).state.target.breath, 0, 'off by default');
});

test('reverse swells and slowed loop notes, on their own random stream', async () => {
  const play = async (samples) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 21, context: ctx, autoUpdate: false, samples: samples ? { baseUrl: 'x/', fetch: mockFetch() } : false, places: { p: { style: 'airports', density: 0.4 } } });
    if (samples) await hush.preload();
    const loops = [], swells = [], bells = [];
    hush.on('loop', (d) => loops.push(d)); hush.on('swell', (d) => swells.push(d)); hush.on('bell', (d) => bells.push(d.note));
    hush.start(); advance(ctx, hush, 900);
    return { loops, swells, bells };
  };
  const synth = await play(false), real = await play(true);
  assert.ok(synth.swells.length > 2 && real.swells.length === synth.swells.length, 'reversed swells on new chords');
  assert.ok(real.loops.some((d) => d.slow) && real.loops.some((d) => !d.slow), 'some loop notes slowed to half speed');
  assert.ok(synth.loops.every((d) => !d.slow), 'nothing to slow without recordings');
  assert.deepEqual(real.loops.map((d) => d.note), synth.loops.map((d) => d.note), 'treatments never change the notes');
  assert.deepEqual(real.bells, synth.bells);
});

// ---------- 0.6: sound and space ----------

test('0.6 never changes the notes: weather, width and unfold only shape the sound', () => {
  const play = (extra, place) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 31, context: ctx, autoUpdate: false, samples: false, place: 'terminal', quality: 'high', ...extra });
    const log = [];
    for (const e of ['bell', 'chord', 'loop', 'swell', 'section']) hush.on(e, (d) => log.push(e + d.time.toFixed(3) + (d.note ?? d.notes ?? d.section)));
    hush.start(); advance(ctx, hush, 900);
    return log;
  };
  const plain = play({ places: { ...PRESETS.hush, terminal: { ...PRESETS.hush.terminal, weather: 0 } } });
  assert.ok(plain.length > 100);
  assert.deepEqual(play({ unfold: 120 }), plain, 'unfold and the default weather');
  assert.deepEqual(play({ places: { ...PRESETS.hush, terminal: { ...PRESETS.hush.terminal, weather: 1, width: 1.8 } } }), plain, 'full weather and wide');
});

test('weather: a slow seeded walk that moves light, reverb and width together', () => {
  const go = (weather) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 8, context: ctx, autoUpdate: false, samples: false, places: { p: { weather } } });
    const steps = [];
    hush.on('weather', (d) => steps.push(d));
    hush.start(); advance(ctx, hush, 1200);
    return { steps, hush, ctx };
  };
  const { steps, hush, ctx } = go(1);
  assert.ok(steps.length >= 15 && steps.length <= 40, `${steps.length} steps in 20 minutes`);
  steps.slice(1).forEach((s, k) => assert.ok(s.time - steps[k].time >= 29.9 && s.time - steps[k].time <= 60.1, 'every 30–60 s'));
  assert.ok(steps.every((s) => s.value >= -1 && s.value <= 1));
  assert.ok(Math.max(...steps.map((s) => s.value)) - Math.min(...steps.map((s) => s.value)) > 0.6, 'it really moves');
  assert.deepEqual(go(1).steps.map((s) => s.value), steps.map((s) => s.value), 'deterministic');
  assert.equal(hush.state.weather, steps[steps.length - 1].value);
  // the master filter glides on a slow time constant, not in jumps
  const slow = ctx.nodes.filter((n) => n.kind === 'BiquadFilter' && n.type === 'lowpass').some((n) => n.frequency.events.some(([m, , , tc]) => m === 'setTargetAtTime' && tc === 20));
  assert.ok(slow, 'filter moves with a 20 s time constant');
  assert.equal(go(0).steps.length, 0, 'weather 0 holds still');
  assert.throws(() => hush.setMood({ weather: 'stormy' }), /weather/);
  assert.equal(definePlace('x', { weather: 3 }).weather, 1, 'clamped');
});

test('unfold: the drone first, then each layer in turn; start({ unfold }) on a later start', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, unfold: 100 });
  hush.start();
  const t0 = ctx.currentTime;
  // entry gains are the gains that get a linear ramp to 1: one per layer that waits its turn
  const ramps = ctx.nodes.filter((n) => n.kind === 'Gain').map((n) => n.gain.events.find(([m, v]) => m === 'linearRampToValueAtTime' && v === 1)).filter(Boolean);
  const ends = ramps.map(([, , at]) => +(at - t0).toFixed(3)).sort((a, b) => a - b);
  assert.deepEqual(ends, [12 + 30, 20 + 30, 25 + 30, 35 + 30, 50 + 30, 70 + 30], 'pad, texture, overtones, loops, melody, pulse');
  assert.equal(hush.state.unfolding, true);
  advance(ctx, hush, 110);
  assert.equal(hush.state.unfolding, false);
  hush.stop(); advance(ctx, hush, 3);
  const splitters = ctx.stats.created.ChannelSplitter;
  hush.start({ unfold: 40 });
  assert.equal(hush.state.unfolding, true, 'a later start can unfold again');
  assert.equal(ctx.stats.created.ChannelSplitter, splitters, 'without rebuilding the mix');
  const c2 = new MockAudioContext(), h2 = create({ seed: 3, context: c2, autoUpdate: false, samples: false });
  h2.start();
  assert.equal(h2.state.unfolding, false, 'off by default');
});

test('mix: an 80 Hz high-pass on every layer but the low ones, a clean reverb, pre-delay in every room', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false });
  hush.start();
  const hp = ctx.nodes.filter((n) => n.kind === 'BiquadFilter' && n.type === 'highpass');
  assert.equal(hp.filter((n) => n.frequency.value === 80).length, 8, 'pad, melody, blips, pulse, loops, texture, wind, overtones');
  assert.equal(hp.filter((n) => n.frequency.value === 120).length, 1, 'into the reverb');
  for (const [name, room] of Object.entries(ROOMS)) assert.ok(room.pre >= 0.012, `${name} has pre-delay`);
});

test('width: mid-side on the mix, 0 (mono) to 2, by place or mood', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places: { p: { width: 1.5, weather: 0 } } });
  hush.start();
  assert.equal(ctx.stats.created.ChannelSplitter, 1);
  assert.equal(hush.state.width, 1.5);
  hush.setMood({ width: 0 }, { settle: 0 }); advance(ctx, hush, 2);
  assert.equal(hush.state.width, 0);
  assert.equal(hush.state.target.width, 0);
  assert.throws(() => hush.setMood({ width: 'wide' }), /width/);
  assert.equal(definePlace('x', { width: 5 }).width, 2, 'clamped');
});

test('nocturne: hums sing the chord in open voicing, in key, under the piano', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 5, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'ionian', style: 'nocturne', density: 0.5 } } });
  const chords = [], bells = [];
  hush.on('chord', (d) => chords.push(d.notes));
  hush.on('bell', (d) => bells.push(d));
  hush.start();
  advance(ctx, hush, 240);
  assert.ok(chords.length >= 3, 'chords');
  const D = [2, 4, 6, 7, 9, 11, 1];
  for (const n of chords) {
    assert.ok(n.every((m) => D.includes(((m % 12) + 12) % 12)), `in key: ${n}`);
    // root, fifth, octave, tenth: 7, 5 and 3–4 semitones apart, and spread over more than an octave
    assert.equal(n[2] - n[0], 12, `octave above the root: ${n}`);
    assert.ok([6, 7].includes(n[1] - n[0]), `fifth: ${n}`);
    assert.ok([3, 4].includes(n[3] - n[2]), `third above the octave: ${n}`);
  }
  assert.ok(bells.length > 0 && bells.every((b) => b.instrument === 'piano'), 'the piano plays the melody');
});

test('simple mode: a few controls over the whole engine', async () => {
  const { simple, SOUNDS } = await import('../dist/hush.mjs');
  const ctx = new MockAudioContext();
  const h = simple({ seed: 5, context: ctx, autoUpdate: false, samples: false });
  assert.deepEqual(h.sounds, Object.keys(SOUNDS));
  assert.equal(h.sound(), 'piano');
  assert.equal(h.playing, false);
  h.play();
  assert.equal(h.playing, true);
  advance(ctx, h.engine, 20);
  assert.equal(h.engine.state.style, 'felt');

  // a sound is a whole place: its instruments, key and tempo glide in quickly
  assert.equal(h.sound('deep'), 'deep');
  advance(ctx, h.engine, 60);
  assert.equal(h.engine.state.style, 'deep');
  assert.equal(h.engine.state.key, 'E');
  assert.equal(h.engine.state.mode, 'Aeolian');

  // next() goes round the list and back to the start
  assert.equal(h.next(), 'piano');
  assert.equal(h.next(), 'harp');

  assert.equal(h.mood(), 0);
  assert.equal(h.mood(0.7), 0.7);
  assert.equal(h.mood(5), 1, 'mood is clamped to 0–1');
  assert.equal(h.engine.intensity <= 1, true);
  assert.equal(h.volume(), 0.5);
  assert.equal(h.volume(0.2), 0.2);
  assert.equal(h.volume(-1), 0);

  assert.throws(() => h.sound('banjo'), /unknown sound "banjo".*piano/);
  assert.equal(h.toggle(), false);
  assert.equal(h.playing, false);
  h.dispose();
});

test('simple mode: options set the starting sound, mood and volume, and pass through to create()', async () => {
  const { simple } = await import('../dist/hush.mjs');
  const ctx = new MockAudioContext();
  const h = simple({ sound: 'crystal', mood: 0.4, volume: 0.3, seed: 9, context: ctx, autoUpdate: false, samples: false });
  assert.equal(h.sound(), 'crystal');
  assert.equal(h.mood(), 0.4);
  assert.equal(h.engine.intensity, 0.4, 'the starting mood is there from the first note');
  assert.equal(h.volume(), 0.3);
  assert.equal(h.engine.state.target.style, 'crystal');
  assert.throws(() => simple({ sound: 'kazoo', context: ctx, samples: false }), /unknown sound/);
});

test('simple mode is in both builds', () => {
  const cjs = require('../dist/hush.js');
  assert.equal(typeof cjs.simple, 'function');
  assert.deepEqual(Object.keys(cjs.SOUNDS), ['piano', 'harp', 'glass', 'choir', 'crystal', 'deep']);
});

test('the classic build exports everything the module does', async () => {
  const esm = await import('../dist/hush.mjs'), cjs = require('../dist/hush.js');
  assert.deepEqual(Object.keys(cjs).sort(), Object.keys(esm.default).sort());
  for (const k of ['HARMONIES', 'PROGRESSIONS', 'THEMES']) assert.ok(cjs[k], k);
});

// ---------- 0.7: colour harmony ----------
const pcOf = (m) => ((m % 12) + 12) % 12;
function colourRun(o = {}, seconds = 600, mid) {
  const ctx = new MockAudioContext();
  const hush = create({ seed: o.seed ?? 11, context: ctx, autoUpdate: false, samples: false, harmony: 'colour', ...o });
  const chords = [], bells = [], drones = [];
  hush.on('chord', (d) => chords.push(d));
  hush.on('bell', (d) => bells.push(d));
  hush.on('drone', (d) => drones.push(d));
  hush.start();
  if (mid) { advance(ctx, hush, seconds / 2); mid(hush); advance(ctx, hush, seconds / 2); } else advance(ctx, hush, seconds);
  return { hush, chords, bells, drones };
}

test('harmony: plain by default, colour by option, place or mood, and checked', () => {
  const ctx = new MockAudioContext();
  const a = create({ seed: 1, context: ctx, autoUpdate: false, samples: false });
  assert.equal(a.state.harmony, 'plain');
  const b = create({ seed: 1, context: ctx, autoUpdate: false, samples: false, harmony: 'color' });
  assert.equal(b.state.harmony, 'colour', "'color' is accepted too");
  const c = create({ seed: 1, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'C', mode: 'ionian', harmony: 'colour' } } });
  assert.equal(c.state.harmony, 'colour');
  a.start(); a.setMood({ harmony: 'colour' }); advance(ctx, a, 2);
  assert.equal(a.state.target.harmony, 'colour');
  assert.throws(() => create({ context: ctx, harmony: 'jazz' }), /unknown harmony/);
  assert.throws(() => definePlace('x', { harmony: 'loud' }), /unknown harmony/);
  assert.throws(() => a.setMood({ harmony: 'x' }), /unknown harmony/);
});

test('colour harmony: progressions from the banks, starting away from home, deterministic', () => {
  const { chords } = colourRun({ place: 'nocturne' });
  assert.ok(chords.length >= 15, `chords: ${chords.length}`);
  assert.notEqual(chords[0].degree, 0, 'the first chord is away from home');
  assert.ok(chords[0].progression, 'and part of a progression');
  assert.ok(chords.some((c) => c.degree === 0), 'it does come home');
  assert.ok(new Set(chords.map((c) => c.progression).filter(Boolean)).size >= 2, 'several progressions');
  assert.ok(chords.every((c) => typeof c.name === 'string' && c.name.length), 'every chord is named');
  assert.ok(chords.some((c) => /7|9|6/.test(c.name)), 'sevenths, ninths or sixths are added');
  assert.deepEqual(colourRun({ place: 'nocturne' }).chords.map((c) => c.notes), chords.map((c) => c.notes), 'same seed, same chords');
});

test('colour harmony: chords in key unless borrowed, in open voicing with a smooth bass', () => {
  for (const place of ['harbour', 'dawn', 'deepsea', 'chapel', 'river', 'lagoon']) {
    const { hush, chords } = colourRun({ place }, 900);
    const p = hush.places[place];
    let bassMove = 0, upperMove = 0;
    chords.forEach((c, k) => {
      assert.equal(c.notes.length, 4, `${place}: a bass and three upper voices`);
      assert.equal(c.bass, c.notes[0]);
      if (!c.colour) assert.ok(c.notes.every((m) => p.scale.includes(pcOf(m - p.root))), `${place} ${c.name} in key: ${c.notes}`);
      for (let i = 2; i < 4; i++) assert.ok(c.notes[i] - c.notes[i - 1] >= 3 && c.notes[i] - c.notes[i - 1] <= 12, `${place} ${c.name} open: ${c.notes}`);
      assert.ok(c.notes[1] - c.notes[0] >= 5, `${place}: room above the bass ${c.notes}`);
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.notEqual(pcOf(c.notes[j] - c.notes[i]), 1, `${place} ${c.name}: no minor ninths ${c.notes}`);
      if (k) { bassMove += Math.abs(c.bass - chords[k - 1].bass); upperMove += c.notes.slice(1).reduce((a, n, i) => a + Math.abs(n - chords[k - 1].notes[i + 1]), 0) / 3; }
    });
    assert.ok(bassMove / (chords.length - 1) <= 4, `${place}: the bass moves little (${(bassMove / (chords.length - 1)).toFixed(1)} semitones a chord)`);
    assert.ok(upperMove / (chords.length - 1) <= 4, `${place}: the upper voices move little`);
    assert.ok(chords.some((c) => /\/[35]$/.test(c.name)), `${place}: some chords are inversions`);
  }
});

test('colour harmony: suspensions resolve to the third, ten seconds in', () => {
  const sus = [];
  for (const seed of [1, 2, 3, 4]) sus.push(...colourRun({ seed, place: 'chapel' }, 900).chords.filter((c) => c.sus));
  assert.ok(sus.length >= 3, `suspensions: ${sus.length}`);
  for (const c of sus) {
    assert.ok(c.notes.includes(c.sus.note), 'the suspended note is in the chord');
    assert.ok([1, 2].includes(Math.abs(c.sus.note - c.sus.resolves)), `resolves by step: ${c.sus.note} → ${c.sus.resolves}`);
    assert.ok(Math.abs(c.sus.at - c.time - 10) < 1e-6);
    assert.match(c.name, /sus[24]/);
    assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pcOf(c.sus.resolves)), 'onto a note of C major');
  }
});

test('colour harmony: borrowed chords come when the mood rises, and the melody borrows with them', () => {
  const calm = [], rising = [];
  for (const seed of [1, 2, 3]) {
    calm.push(...colourRun({ seed, place: 'chapel' }, 1200).chords);
    rising.push(...colourRun({ seed, place: 'chapel' }, 1200, (h) => h.setIntensity(0.9, { ramp: 30 })).chords);
  }
  const share = (cs) => cs.filter((c) => c.colour).length / cs.length;
  assert.ok(share(rising) > share(calm) * 1.5 && share(rising) > 0.08, `more colour as the mood rises: ${share(calm).toFixed(2)} → ${share(rising).toFixed(2)}`);
  assert.ok(rising.some((c) => /♭VI|♭VII|iv/.test(c.name) && c.colour), 'borrowed ♭VI, ♭VII or iv');
  // every melody note is in C major, or a note of the borrowed chord sounding
  const { chords, bells } = colourRun({ seed: 2, place: 'chapel' }, 1200, (h) => h.setIntensity(1, { ramp: 5 }));
  const C = [0, 2, 4, 5, 7, 9, 11];
  let borrowedNotes = 0;
  for (const b of bells) {
    const ch = chords.filter((c) => c.time <= b.time + 1e-9).pop();
    if (C.includes(pcOf(b.note))) continue;
    borrowedNotes++;
    assert.ok(ch && ch.colour, `melody note ${b.note} out of key only under a borrowed chord (${ch && ch.name})`);
  }
  assert.ok(chords.some((c) => c.colour), 'colour chords played');
  assert.ok(borrowedNotes > 0, 'and the melody took some of their notes');
});

test('colour harmony: the pedal moves to the fifth under the dominant, and home with the tonic', () => {
  let moved = 0, home = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const { chords, drones, hush } = colourRun({ seed, place: 'chapel' }, 900);
    for (const d of drones) {
      const ch = chords.filter((c) => c.time <= d.time + 1e-9).pop();
      if (!ch) continue;
      const fifthBelow = d.notes[1] - d.notes[0] === 7 && pcOf(d.notes[0]) === 7; // G under C major
      if (fifthBelow) moved++;
      if (fifthBelow) assert.ok(!(ch.degree === 0 && !ch.progression), 'never on the fifth under a home landing');
      if (ch.degree === 0 && !ch.progression) home++;
    }
    hush.dispose();
  }
  assert.ok(moved > 0, 'the pedal moved to the fifth');
  assert.ok(home > 0);
});

test('colour harmony: pentatonic places borrow chords from their parent scale; custom scales stay plain', () => {
  const { chords, bells, hush } = colourRun({ place: 'meadow' }, 600);
  const A = [9, 11, 1, 2, 4, 6, 8]; // A major
  for (const c of chords) if (!c.colour) assert.ok(c.notes.every((m) => A.includes(pcOf(m))), `${c.name} in A major: ${c.notes}`);
  const p = hush.places.meadow;
  for (const b of bells) {
    const ch = chords.filter((c) => c.time <= b.time + 1e-9).pop();
    assert.ok(p.scale.includes(pcOf(b.note - p.root)) || (ch && ch.colour), 'the melody stays pentatonic, but for borrowed notes');
  }
  const custom = colourRun({ places: { x: { root: 'C', mode: [0, 2, 3, 7, 8] } } }, 200).chords;
  assert.ok(custom.length && custom.every((c) => c.colour === undefined && c.progression === undefined), 'a custom scale keeps plain harmony');
});

test('colour harmony never touches plain: the same seed plays the same notes with harmony plain', () => {
  const plain = run(42).log;
  const ctx = new MockAudioContext();
  const hush = create({ seed: 42, context: ctx, autoUpdate: false, samples: false, harmony: 'plain' });
  const log = [];
  for (const ev of ['bell', 'chord', 'drone', 'change', 'key']) hush.on(ev, (d) => log.push([ev, +d.time.toFixed(3), d.note ?? d.notes ?? d.description ?? d.to]));
  hush.start(); advance(ctx, hush, 120);
  assert.deepEqual(log, plain);
});

test('simple mode plays colour harmony', async () => {
  const { simple, SOUNDS } = await import('../dist/hush.mjs');
  assert.ok(Object.values(SOUNDS).every((s) => s.harmony === 'colour'));
  const ctx = new MockAudioContext();
  const h = simple({ seed: 3, context: ctx, autoUpdate: false, samples: false });
  const names = [];
  h.engine.on('chord', (d) => names.push(d.name));
  h.play(); advance(ctx, h.engine, 120);
  assert.equal(h.engine.state.harmony, 'colour');
  assert.ok(names.length && names.every(Boolean));
  h.dispose();
});

// ---------- themes and arcs ----------
function themeRun(o = {}, seconds = 900) {
  const ctx = new MockAudioContext();
  const hush = create({ seed: o.seed ?? 4, context: ctx, autoUpdate: false, samples: false, ...o });
  const phrases = [], arcs = [], bells = [];
  hush.on('phrase', (d) => phrases.push(d));
  hush.on('arc', (d) => arcs.push(d));
  hush.on('bell', (d) => bells.push(d));
  hush.start();
  advance(ctx, hush, seconds);
  return { hush, phrases, arcs, bells };
}

test('themes: off by default, checked, and every A section opens with the theme', () => {
  assert.equal(themeRun({}, 60).hush.state.target.theme, false);
  const ctx = new MockAudioContext();
  assert.throws(() => create({ context: ctx, theme: { head: [[0, 1]], tail: [[0, 0], [4, 1]] } }), /theme must be/);
  assert.throws(() => definePlace('x', { theme: { head: [[4, 1], [2, 0]], tail: [[0, 0], [4, 1]] } }), /positions rising/);
  const { phrases } = themeRun({ place: 'harbour', theme: true, drift: 0, composer: 'classic' }, 1200);
  const { THEMES } = require('../dist/hush.js');
  const head = THEMES.felt.head.map((n) => n[1]);
  const opens = phrases.filter((p) => p.section === 'A' && p.phrase % 8 === 0 && !p.rest);
  assert.ok(opens.length >= 2);
  for (const p of opens) {
    assert.ok(p.played && ['statement', 'varied'].includes(p.theme), `A opens with the theme: ${p.theme}`);
    // the head's shape: every note but the last (which resolves) as written, or moved a step when varied
    const d = p.degrees.slice(0, -1), w = head.slice(0, d.length);
    assert.ok(d.every((x, i) => Math.abs(x - w[i]) <= 1), `head ${d} against ${w}`);
  }
});

test('themes: fragments are sequenced, inverted and augmented in B and C, and it develops over time', () => {
  const { phrases } = themeRun({ place: 'river', theme: true }, 3600);
  const kinds = (sec) => new Set(phrases.filter((p) => p.section === sec).map((p) => p.theme));
  assert.ok(kinds('B').has('sequence') && kinds('B').has('inverted'), `B: ${[...kinds('B')]}`);
  assert.deepEqual([...kinds('C')], ['augmented']);
  const form = 48, varied = (from, to) => phrases.filter((p) => p.phrase >= from && p.phrase < to && p.section === 'A' && p.theme !== 'statement').length;
  assert.ok(varied(form, 2 * form) > varied(0, form), 'the second form varies the theme more than the first');
  assert.ok(phrases.some((p) => p.theme === 'varied'), 'the theme comes back changed');
});

test('themes: your own theme, setMood, and a theme made for styles without one', () => {
  const theme = { head: [[0, 0], [4, 2], [8, 4]], tail: [[0, 3], [4, 1], [8, 0]] };
  const { phrases } = themeRun({ place: 'harbour', theme, drift: 0 }, 120);
  assert.deepEqual(phrases[0].degrees.slice(0, 2), [0, 2]);
  const made = themeRun({ place: 'chapel', theme: true }, 120).phrases;
  assert.ok(made[0].theme === 'statement' && made[0].played, 'cathedral gets a theme made from its name');
  const a = themeRun({ place: 'harbour' }, 60).hush;
  a.setMood({ theme: true }); advance(a.context, a, 2);
  assert.equal(a.state.target.theme, true);
  assert.throws(() => a.setMood({ theme: 'yes' }), /theme must be/);
});

test('arcs: the mood rises and falls slowly on its own, on top of intensity, and is off by default', () => {
  assert.equal(themeRun({}, 300).arcs.length, 0);
  const { arcs, hush } = themeRun({ place: 'harbour', arc: 1 }, 1800);
  assert.deepEqual(arcs.slice(0, 5).map((a) => a.stage), ['calm', 'building', 'peak', 'release', 'calm']);
  for (const a of arcs) if (a.seconds) assert.ok(a.seconds >= 30 && a.seconds <= 240, 'stages last minutes, not seconds');
  assert.ok(arcs.some((a) => a.stage === 'building' && a.level >= 0.4));
  // the intensity follows: sample it through a building stage
  const ctx = new MockAudioContext();
  const h = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, arc: 1 });
  h.start();
  let peak = 0, steps = 0, last = 0, jumps = 0;
  for (let s = 0; s < 1200; s++) { advance(ctx, h, 1); const v = h.intensity; peak = Math.max(peak, v); if (Math.abs(v - last) > 0.05) jumps++; last = v; steps++; }
  assert.ok(peak > 0.35, `intensity rose to ${peak.toFixed(2)}`);
  assert.equal(jumps, 0, 'and never jumps');
  assert.equal(h.state.target.arc, 1);
  hush.setMood({ arc: 0 }); advance(hush.context, hush, 30);
  assert.equal(hush.state.arc.stage, 'off');
});

test('themes and arcs never change the notes when off', () => {
  const plain = run(42).log;
  const ctx = new MockAudioContext();
  const hush = create({ seed: 42, context: ctx, autoUpdate: false, samples: false, theme: false, arc: 0 });
  const log = [];
  for (const ev of ['bell', 'chord', 'drone', 'change', 'key']) hush.on(ev, (d) => log.push([ev, +d.time.toFixed(3), d.note ?? d.notes ?? d.description ?? d.to]));
  hush.start(); advance(ctx, hush, 120);
  assert.deepEqual(log, plain);
});

test('simple mode plays its style themes in slow arcs', async () => {
  const { SOUNDS } = await import('../dist/hush.mjs');
  assert.ok(Object.values(SOUNDS).every((s) => s.theme === true && s.arc > 0));
});

test('the Charted Dark regions live in examples/, and the deprecated preset still matches them', async () => {
  const { places } = await import('../examples/charted-dark.mjs');
  assert.deepEqual(places, PRESETS.chartedDark);
  const hush = create({ seed: 3, context: new MockAudioContext(), autoUpdate: false, samples: false, places });
  assert.deepEqual(Object.keys(hush.places), Object.keys(places));
  hush.dispose();
});

function meterRun(meter, seconds = 600, setup) {
  const ctx = new MockAudioContext();
  const tempo = 60, step = 30 / tempo;
  const hush = create({ seed: 21, context: ctx, autoUpdate: false, samples: false, meter, places: { p: { root: 'D', mode: 'dorian', density: 0.9, tempo } } });
  const phrases = [], bells = [], meters = [];
  hush.on('phrase', (d) => phrases.push(d));
  hush.on('bell', (d) => bells.push(d));
  hush.on('meter', (d) => meters.push(d));
  hush.start();
  if (setup) setup(hush, ctx);
  advance(ctx, hush, seconds);
  return { hush, ctx, phrases, bells, meters, step };
}

test('meter: 4/4 by default, 3 and 5 by option, place or mood, and checked', () => {
  assert.deepEqual(METERS, [3, 4, 5]);
  const { hush } = meterRun(undefined, 5);
  assert.equal(hush.state.meter, '4/4');
  assert.equal(hush.state.target.meter, 4);
  assert.equal(definePlace('x', { meter: '3/4' }).meter, 3);
  assert.equal(definePlace('x', { meter: 5 }).meter, 5);
  assert.equal(definePlace('x', {}).meter, null);
  assert.throws(() => definePlace('x', { meter: 6 }), /meter/);
  assert.throws(() => definePlace('x', { meter: '6/8' }), /meter/);
  assert.throws(() => create({ meter: 7, context: new MockAudioContext(), autoUpdate: false }), /meter/);
  assert.throws(() => hush.setMood({ meter: 2 }), /meter/);
  const placed = create({ samples: false, context: new MockAudioContext(), autoUpdate: false, places: { w: { meter: 3 } } });
  assert.equal(placed.state.target.meter, 3);
});

test('meter: a phrase is two bars of 3 or 5 beats, with every note inside its phrase and in key', () => {
  for (const meter of [3, 5]) {
    const { hush, phrases, bells, step } = meterRun(meter);
    const len = 4 * meter;
    assert.equal(hush.state.meter, `${meter}/4`);
    for (let k = 1; k < phrases.length; k++) assert.ok(Math.abs(phrases[k].time - phrases[k - 1].time - len * step) < 1e-6, `${meter}/4: phrases ${len} eighths apart`);
    let checked = 0;
    for (let k = 0; k < phrases.length - 1; k++) {
      if (!phrases[k].played) continue;
      const inside = bells.filter((b) => b.time >= phrases[k].time - 0.05 && b.time < phrases[k + 1].time - 0.05);
      for (const b of inside) assert.ok(Math.round((b.time - phrases[k].time) / step) < len);
      checked += inside.length;
    }
    assert.ok(checked > 30, `${meter}/4 played ${checked} notes`);
    assert.ok(bells.every((b) => SCALES.dorian.includes(((b.note - 2) % 12 + 12) % 12)), `${meter}/4 stays in key`);
    // phrases open on the downbeat: most played phrases have a note there
    const onOne = phrases.slice(0, -1).filter((p, k) => p.played && bells.some((b) => Math.abs(b.time - p.time) < 0.05)).length;
    assert.ok(onOne > phrases.filter((p) => p.played).length / 2, `${meter}/4: phrases start on the one`);
  }
});

test('meter: a change waits for the next phrase, so no bar is cut short', () => {
  const { meters, phrases, hush } = meterRun(4, 120, (h, ctx) => { advance(ctx, h, 23); h.setMood({ meter: 3 }, { settle: 0 }); });
  assert.equal(meters.length, 1);
  assert.equal(meters[0].meter, '3/4');
  assert.ok(phrases.some((p) => Math.abs(p.time - meters[0].time) < 1e-9), 'the new meter starts with a phrase');
  assert.equal(hush.state.meter, '3/4');
});

test('meter: after a stall, phrases stay on the bar line', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 5, context: ctx, autoUpdate: false, samples: false, meter: 5, places: { p: { tempo: 60 } } });
  const phrases = [];
  hush.on('phrase', (d) => phrases.push(d.time));
  hush.start(); advance(ctx, hush, 30);
  ctx.currentTime += 17.3; // the page froze
  advance(ctx, hush, 60);
  const first = phrases[0];
  assert.ok(phrases.length > 4);
  for (const t of phrases) { const n = (t - first) / (20 * 0.5); assert.ok(Math.abs(n - Math.round(n)) < 1e-6, `phrase at ${t} is off the 5/4 grid`); }
});

test('meter never changes the notes in 4/4', () => {
  const a = run(42, 200).log;
  const ctx = new MockAudioContext();
  const hush = create({ seed: 42, context: ctx, autoUpdate: false, samples: false, meter: '4/4' });
  const log = [];
  for (const ev of ['bell', 'chord', 'drone', 'change', 'key']) hush.on(ev, (d) => log.push([ev, +d.time.toFixed(3), d.note ?? d.notes ?? d.description ?? d.to]));
  hush.start(); advance(ctx, hush, 200);
  assert.deepEqual(log, a);
});

// ---------- game hooks (0.8): cue() and transition() ----------

const onGrid = (t, unit, step = 0.6) => { const n = (t - 0.1) / step; return Math.abs(n - Math.round(n)) < 1e-6 && Math.round(n) % unit === 0; };
const inScale = (note, root, scale) => scale.includes((((note - root) % 12) + 12) % 12);

test('cue: in key, over the chord sounding, on the next beat, bar or phrase', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, harmony: 'plain', places: { p: { root: 'E', mode: 'aeolian', style: 'felt', density: 0, tempo: 50 } } });
  const cues = [];
  hush.on('cue', (d) => cues.push(d));
  assert.equal(hush.cue('discover'), null, 'nothing plays before start');
  hush.start();
  advance(ctx, hush, 10.1);
  const scale = hush.places.p.scale;
  for (const name of Object.keys(STINGERS)) {
    const t0 = hush.cue(name);
    assert.ok(t0 >= ctx.currentTime && onGrid(t0, 2), `${name} starts on a beat`);
    const c = cues[cues.length - 1];
    assert.equal(c.name, name);
    assert.ok(c.notes.length >= 4);
    for (const n of c.notes) assert.ok(inScale(n, 4, scale), `${name}: ${n} out of E minor`);
    advance(ctx, hush, 4);
  }
  const bar = hush.cue('success', { at: 'bar' }), phrase = hush.cue('success', { at: 'phrase' });
  assert.ok(onGrid(bar, 8), 'at: bar lands on a downbeat');
  assert.ok(onGrid(phrase, 16), 'at: phrase lands on a phrase');
  assert.ok(hush.cue('fail', { at: 'now' }) - ctx.currentTime < 0.1, 'at: now does not wait');

  // over the chord: a cue that doesn't land home is moved onto the chord sounding
  const chord = hush.state.chord, L = scale.length;
  hush.cue('discover', { at: 'now' });
  assert.deepEqual(cues[cues.length - 1].degrees, [0, 2, 4, L].map((d) => d + (chord % L)));
  hush.cue('discover', { at: 'now', over: 'home' });
  assert.deepEqual(cues[cues.length - 1].degrees, [0, 2, 4, L]);
  hush.cue('arrive', { at: 'now' });
  assert.deepEqual(cues[cues.length - 1].degrees, [4, 2, 1, 0], 'home cues land home');

  // names people reach for first, and your own degrees
  hush.cue('discovery'); assert.equal(cues[cues.length - 1].name, 'discover');
  hush.cue('failure'); assert.equal(cues[cues.length - 1].name, 'fail');
  hush.cue([0, 4, 7]); assert.equal(cues[cues.length - 1].name, 'custom');
  assert.throws(() => hush.cue('kazoo'), /unknown cue "kazoo"/);
  assert.throws(() => hush.cue('discover', { at: 'soon' }), /at must be one of/);
  assert.throws(() => hush.cue('discover', { loud: 1 }), /no option "loud"/);
  assert.throws(() => hush.cue([0, 1.5]), /whole scale degrees/);
});

test('cue never changes the music that follows, and nothing changes without it', () => {
  const play = (withCue) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 11, context: ctx, autoUpdate: false, samples: false, harmony: 'colour' });
    const log = [], cues = [];
    for (const ev of ['bell', 'chord', 'drone', 'phrase', 'key']) hush.on(ev, (d) => log.push([ev, +d.time.toFixed(3), d.note ?? d.notes ?? d.degrees ?? d.to]));
    hush.on('cue', (d) => cues.push(d));
    hush.start();
    advance(ctx, hush, 30);
    if (withCue) { hush.cue('discover'); hush.cue('levelup', { at: 'bar' }); }
    advance(ctx, hush, 90);
    return { log, cues };
  };
  const a = play(false), b = play(true);
  assert.equal(b.cues.length, 2);
  // leave out the cues' own notes (and anything else in their windows), then the rest is identical
  const outside = (log, cues) => log.filter(([ev, t]) => ev !== 'bell' || cues.every((c) => t < c.time - 0.05 || t > c.end + 0.05));
  assert.deepEqual(outside(b.log, b.cues), outside(a.log, b.cues));
  assert.ok(a.log.length > 20, `plenty of music to compare (${a.log.length})`);
});

test('transition: starts on the next bar, travels over the time given, and cues the arrival in the new key', () => {
  const ctx = new MockAudioContext();
  const places = { home: { root: 'C', mode: 'ionian', tempo: 50, density: 0.3 }, away: { root: 'A', mode: 'ionian', tempo: 50, density: 0.3 } };
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places });
  const ev = [], keys = [], cues = [];
  hush.on('transition', (d) => ev.push(d));
  hush.on('key', (d) => keys.push(d));
  hush.on('cue', (d) => cues.push(d));
  hush.start();
  advance(ctx, hush, 20.3);
  hush.transition('away', { over: 9, cue: true });
  assert.equal(hush.state.transition.stage, 'waiting');
  assert.equal(ev.length, 0, 'it waits for the bar');
  advance(ctx, hush, 8);
  const start = ev.find((e) => e.stage === 'start');
  assert.ok(start && onGrid(start.time, 8), `starts on a downbeat (${start && start.time})`);
  assert.equal(start.from, 'home'); assert.equal(start.to, 'away'); assert.equal(start.steps, 3);
  assert.equal(hush.state.transition.stage, 'travelling');
  advance(ctx, hush, 20);
  const arrive = ev.find((e) => e.stage === 'arrive');
  assert.ok(arrive, 'it arrives');
  assert.equal(keys.length, 3);
  assert.ok(Math.abs(keys[0].time - start.time) < 1e-6, 'the first key step is on the bar');
  assert.ok(arrive.time - start.time <= 9 && arrive.time - start.time >= 5, `the journey takes about 9 s (${arrive.time - start.time})`);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].name, 'arrive');
  assert.ok(cues[0].time >= arrive.time && onGrid(cues[0].time, 2), 'the arrival cue lands on a beat after the key');
  for (const n of cues[0].notes) assert.ok(inScale(n, 9, SCALES.ionian), `${n} is in A major`);
  assert.equal(hush.state.key, 'A');
  assert.equal(hush.state.transition, null);
});

test('transition: at now, beat or phrase; with mood; replaced by a later call; checked', () => {
  const ctx = new MockAudioContext();
  const places = { home: { root: 'C', mode: 'ionian', tempo: 50 }, away: { root: 'G', mode: 'ionian', tempo: 50 } };
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places });
  const ev = [];
  hush.on('transition', (d) => ev.push(d));
  hush.start();
  advance(ctx, hush, 10.3);
  hush.transition('away', { at: 'now', mood: { bright: 0.8 } });
  assert.equal(ev[0].stage, 'start');
  assert.equal(hush.scene.place, 'away');
  assert.equal(hush.mood.bright, 0.8);
  advance(ctx, hush, 10);
  hush.transition('home', { at: 'phrase', mood: null });
  advance(ctx, hush, 20);
  const p = ev.filter((e) => e.stage === 'start')[1];
  assert.ok(onGrid(p.time, 16), 'at: phrase starts on a phrase');
  assert.deepEqual(hush.mood, {}, 'mood: null hands everything back');
  hush.transition('away', { at: 'beat' });
  hush.setPlace('home'); // the latest call wins
  advance(ctx, hush, 10);
  assert.equal(hush.scene.place, 'home');
  assert.equal(ev.filter((e) => e.stage === 'start').length, 2);
  hush.transition(null, { at: 'now', mood: { tempo: 60 } });
  assert.equal(hush.scene.place, 'home', 'null stays in the place');
  assert.throws(() => hush.transition('mars'), /unknown place "mars"/);
  assert.throws(() => hush.transition('away', { at: 'later' }), /at must be one of/);
  assert.throws(() => hush.transition('away', { cue: 'kazoo' }), /unknown cue/);
  assert.throws(() => hush.transition('away', { speed: 2 }), /no option "speed"/);
  assert.throws(() => hush.transition('away', { mood: { colour: 1 } }), /setMood has no "colour"/);
});

test('transition before start commits at once, like setPlace', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places: { a: { root: 'C' }, b: { root: 'E', mode: 'aeolian' } } });
  hush.transition('b', { cue: 'arrive' });
  assert.equal(hush.scene.place, 'b');
  assert.equal(hush.describe().endsWith('E Aeolian'), true);
  hush.start();
  advance(ctx, hush, 5);
});

test('simple mode: cues, and sounds that travel', async () => {
  const { simple } = await import('../dist/hush.mjs');
  const ctx = new MockAudioContext();
  const h = simple({ seed: 5, context: ctx, autoUpdate: false, samples: false });
  assert.equal(h.cue('discovery'), null, 'nothing before play');
  h.play();
  advance(ctx, h.engine, 10);
  const cues = [], ev = [];
  h.engine.on('cue', (d) => cues.push(d));
  h.engine.on('transition', (d) => ev.push(d));
  assert.ok(h.cue('discovery') > ctx.currentTime);
  assert.equal(cues[0].name, 'discover');
  assert.equal(h.sound('deep', { at: 'bar', over: 6, cue: 'arrive' }), 'deep');
  advance(ctx, h.engine, 40);
  assert.deepEqual(ev.map((e) => e.stage), ['start', 'arrive']);
  assert.equal(h.engine.state.key, 'E');
  assert.equal(cues[cues.length - 1].name, 'arrive');
  h.dispose();
});

// ---------- export: offline render to WAV ----------
function offlineRender(o = {}, ctxOpts = {}) {
  const secs = o.seconds ?? 30, sr = 4000;
  const ctx = new MockOfflineAudioContext(2, secs * sr, sr, ctxOpts);
  const notes = [];
  return render({ seed: 3, samples: false, context: ctx, ...o, setup: (h) => { listen(h, notes); o.setup?.(h); } })
    .then((buffer) => ({ buffer, notes, ctx }));
}
// the notes as they are scheduled: melody, chords, drone, tape loops
const listen = (h, out) => { for (const ev of ['bell', 'chord', 'drone', 'loop', 'phrase']) h.on(ev, (d) => out.push([ev, +d.time.toFixed(3), d.note ?? d.notes ?? d.section])); };
const BUSY = { p: { root: 'D', mode: 'dorian', density: 0.8, style: 'glass', loops: 1 } };

test('render: plays the same notes as a live engine with the same seed', async () => {
  const { notes } = await offlineRender({ seconds: 60, places: BUSY });
  const ctx = new MockAudioContext(), live = [];
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places: BUSY });
  listen(hush, live); hush.start(); advance(ctx, hush, 60);
  assert.ok(notes.filter((e) => e[0] === 'bell').length > 10, 'some melody');
  // compare what both scheduled inside the minute
  const inside = (l) => l.filter((e) => e[1] < 59);
  assert.deepEqual(inside(notes), inside(live));
  const again = await offlineRender({ seconds: 60, places: BUSY });
  assert.deepEqual(again.notes, notes);
});

test('render: fades out at the end, and reports progress', async () => {
  const progress = [];
  const { buffer } = await offlineRender({ seconds: 20, fadeOut: 4, onProgress: (f) => progress.push(f) });
  const L = buffer.getChannelData(0), sr = 4000;
  assert.equal(L[sr * 10], 0.5);
  assert.equal(L[sr * 16 - 1], 0.5);
  assert.ok(Math.abs(L[sr * 18] - 0.25) < 0.01, 'half way down the fade');
  assert.ok(L[L.length - 1] < 0.001);
  assert.ok(progress.length >= 15 && progress.every((p, i) => i === 0 || p > progress[i - 1]));
  assert.equal(progress.at(-1), 1);
});

test('render: setup and timeline steer the music, and the engine is released', async () => {
  const changes = [];
  let engine;
  await offlineRender({
    seconds: 40,
    setup: (h) => { engine = h; h.on('change', (d) => changes.push([+d.time.toFixed(2), d.scene.place])); },
    timeline: [[10, (h) => h.setScene({ place: 'deepsea' })]],
  });
  assert.equal(changes.length, 1);
  assert.equal(changes[0][1], 'deepsea');
  assert.ok(changes[0][0] >= 10 + 2.5 && changes[0][0] < 14, 'after it settles');
  assert.equal(engine.playing, false);
  assert.throws(() => engine.start(), /disposed/);
});

test('render: without suspend (Firefox) it schedules everything up front, and timelines are refused', async () => {
  const { notes } = await offlineRender({ seconds: 30, places: BUSY }, { canSuspend: false });
  assert.ok(notes.filter((e) => e[0] === 'bell').length > 5);
  assert.ok(Math.max(...notes.map((e) => e[1])) > 25, 'notes all the way through');
  await assert.rejects(offlineRender({ seconds: 30, timeline: [[5, () => {}]] }, { canSuspend: false }), /can't pause/);
});

test('render: options are checked', async () => {
  await assert.rejects(render({ samples: false }), /OfflineAudioContext/);
  await assert.rejects(render({ context: new MockAudioContext(), samples: false }), /OfflineAudioContext/);
  await assert.rejects(offlineRender({ timeline: [[5]] }), /timeline/);
  await assert.rejects(offlineRender({ channels: 3 }), /channels/);
});

test('toWav: 16-bit, 24-bit and float files with correct headers and samples', () => {
  const sr = 8000, len = 100, data = [new Float32Array(len), new Float32Array(len)];
  data[0][0] = 1; data[0][1] = -1; data[0][2] = 0.5; data[0][3] = 2; data[0][4] = NaN; data[1][0] = -0.25;
  const buf = { sampleRate: sr, numberOfChannels: 2, length: len, getChannelData: (c) => data[c] };
  for (const bits of [16, 24, 32]) {
    const wav = toWav(buf, { bits, dither: false }), v = new DataView(wav), b = bits / 8;
    const tag = (o) => String.fromCharCode(...new Uint8Array(wav, o, 4));
    assert.equal(tag(0), 'RIFF'); assert.equal(tag(8), 'WAVE'); assert.equal(tag(12), 'fmt '); assert.equal(tag(36), 'data');
    assert.equal(wav.byteLength, 44 + len * 2 * b);
    assert.equal(v.getUint32(4, true), wav.byteLength - 8);
    assert.equal(v.getUint16(20, true), bits === 32 ? 3 : 1);
    assert.equal(v.getUint16(22, true), 2);
    assert.equal(v.getUint32(24, true), sr);
    assert.equal(v.getUint32(28, true), sr * 2 * b);
    assert.equal(v.getUint16(32, true), 2 * b);
    assert.equal(v.getUint16(34, true), bits);
    assert.equal(v.getUint32(40, true), len * 2 * b);
    const at = (frame, c) => {
      const o = 44 + (frame * 2 + c) * b;
      if (bits === 16) return v.getInt16(o, true) / 32767;
      if (bits === 32) return v.getFloat32(o, true);
      return (((v.getUint8(o + 2) << 24) | (v.getUint8(o + 1) << 16) | (v.getUint8(o) << 8)) >> 8) / 8388607;
    };
    assert.ok(Math.abs(at(0, 0) - 1) < 1e-4);
    assert.ok(Math.abs(at(1, 0) + 1) < 1e-4);
    assert.ok(Math.abs(at(2, 0) - 0.5) < 1e-4);
    assert.equal(at(4, 0), 0, 'NaN becomes silence');
    assert.ok(Math.abs(at(0, 1) + 0.25) < 1e-4, 'channels interleave');
    if (bits === 32) assert.equal(at(3, 0), 2, 'float keeps overs'); else assert.ok(Math.abs(at(3, 0) - 1) < 1e-4, 'clipped');
  }
  // dither: tiny, and the same every time
  const a = new Uint8Array(toWav(buf)), b2 = new Uint8Array(toWav(buf));
  assert.deepEqual(a, b2);
  const quiet = new DataView(a.buffer).getInt16(44 + (50 * 2) * 2, true);
  assert.ok(Math.abs(quiet) <= 1);
  assert.throws(() => toWav(buf, { bits: 8 }), /bits/);
  assert.throws(() => toWav({}), /AudioBuffer/);
});

test('renderWav: renders and encodes in one call', async () => {
  const sr = 4000, ctx = new MockOfflineAudioContext(1, sr * 10, sr);
  const wav = await renderWav({ seed: 2, samples: false, context: ctx, bits: 24 });
  const v = new DataView(wav);
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint16(34, true), 24);
  assert.equal(wav.byteLength, 44 + sr * 10 * 3);
});

test('render: a throw in a timeline call rejects the render instead of leaving it paused', async () => {
  await assert.rejects(offlineRender({ seconds: 20, timeline: [[5, () => { throw new Error('oops'); }]] }), /oops/);
});

test('preload builds the reverb of each style it loads, ahead of the switch', () => {
  const ctx = new MockAudioContext();
  let made = 0;
  const createBuffer = ctx.createBuffer.bind(ctx);
  ctx.createBuffer = (ch, len, sr) => { if (ch === 2 && len > ctx.sampleRate) made++; return createBuffer(ch, len, sr); };
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places: { a: { root: 'C', style: 'glass' }, b: { root: 'D', style: 'crystal' } } });
  hush.start();
  const atStart = made;
  hush.preload('crystal');
  assert.equal(made, atStart + 1, 'the space reverb is built by preload');
  hush.setPlace('b');
  advance(ctx, hush, 4);
  assert.equal(hush.state.room, 'space');
  assert.equal(made, atStart + 1, 'and reused by the switch');
});

test('gentle: off by default, checked, and never changes which notes play or when', () => {
  assert.equal(run(5, 5).hush.state.target.gentle, 0);
  assert.throws(() => create({ gentle: 'x', samples: false, autoUpdate: false, context: new MockAudioContext() }), /gentle/);
  const notes = (g) => run(11, 240, g == null ? undefined : (h) => h.setMood({ gentle: g })).log.filter(([ev]) => ev === 'bell' || ev === 'chord').map(([ev, t, n]) => [ev, t, n]);
  const plain = notes(null);
  assert.ok(plain.length > 20);
  assert.deepEqual(notes(1), plain, 'gentle changes loudness only');
  assert.deepEqual(notes(0), plain);
});

test('gentle: notes are quieter, closer together in level, and high notes are softened', () => {
  const levels = (g) => {
    const out = [];
    run(21, 400, (h) => { h.setMood({ gentle: g }); h.on('bell', (d) => out.push([d.note, d.level])); });
    return out;
  };
  const stats = (xs) => { const ls = xs.map(([, l]) => l); return { max: Math.max(...ls), spread: Math.max(...ls) / Math.min(...ls) }; };
  const a = levels(0), b = levels(1);
  assert.ok(a.length > 20 && b.length === a.length);
  const sa = stats(a), sb = stats(b);
  assert.ok(sb.max < sa.max, `loudest note ${sb.max} should be below ${sa.max}`);
  assert.ok(sb.spread < sa.spread * 0.7, `level spread ${sb.spread} should be well below ${sa.spread}`);
  const high = b.filter(([m]) => m >= 90), low = b.filter(([m]) => m < 79);
  if (high.length && low.length) assert.ok(Math.max(...high.map(([, l]) => l)) < Math.max(...low.map(([, l]) => l)));
});

test('glide: setMood { over } moves fields smoothly to their new values, then reports done', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, place: 'meadow' });
  const glides = [];
  hush.on('glide', (d) => glides.push(d));
  hush.start();
  advance(ctx, hush, 10);
  const t0 = hush.state.target;
  hush.setMood({ bright: 0.1, tempo: 36, gentle: 1 }, { over: 600 });
  advance(ctx, hush, 5);
  const early = hush.state;
  assert.ok(early.glide, 'a glide is under way');
  assert.deepEqual(Object.keys(early.glide.fields).sort(), ['bright', 'gentle', 'tempo']);
  assert.ok(Math.abs(early.target.bright - t0.bright) < 0.02, 'barely moved after 5 s of 600');
  advance(ctx, hush, 295);
  const mid = hush.state.target;
  assert.ok(mid.bright < t0.bright && mid.bright > 0.1, `halfway bright ${mid.bright}`);
  assert.ok(mid.tempo <= t0.tempo && mid.tempo >= 36);
  assert.ok(mid.gentle > 0.3 && mid.gentle < 0.7, `halfway gentle ${mid.gentle}`);
  assert.equal(glides.length, 0);
  advance(ctx, hush, 310);
  const end = hush.state;
  assert.equal(end.glide, null);
  assert.ok(Math.abs(end.target.bright - 0.1) < 1e-9);
  assert.equal(end.target.tempo, 36);
  assert.equal(end.target.gentle, 1);
  assert.equal(glides.length, 1);
  assert.deepEqual(glides[0].fields.sort(), ['bright', 'gentle', 'tempo']);
});

test('glide: a later setMood takes over the fields it sets; clearMood stops it', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 4, context: ctx, autoUpdate: false, samples: false });
  hush.start();
  advance(ctx, hush, 10);
  hush.setMood({ bright: 0.1, density: 0.05 }, { over: 300 });
  advance(ctx, hush, 20);
  hush.setMood({ bright: 0.9 });
  advance(ctx, hush, 5);
  assert.deepEqual(Object.keys(hush.state.glide.fields), ['density']);
  assert.equal(hush.state.target.bright, 0.9);
  hush.clearMood();
  advance(ctx, hush, 5);
  assert.equal(hush.state.glide, null);
});

test('glide: nothing to move means no glide, and over is checked', () => {
  const { hush } = run(9, 20);
  hush.setMood({ bright: hush.state.target.bright }, { over: 60 });
  assert.equal(hush.state.glide, null);
  hush.setMood({ bright: 0.2 }, { over: 0 });
  assert.equal(hush.state.glide, null, 'over 0 is an ordinary setMood');
});

test('setVolume { over } fades the master on a smooth curve; without it, as before', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 1, context: ctx, autoUpdate: false, samples: false });
  hush.start();
  advance(ctx, hush, 2);
  hush.setVolume(0, { over: 60 });
  const curves = ctx.nodes.flatMap((n) => n.gain.events.filter(([m]) => m === 'setValueCurveAtTime'));
  assert.equal(curves.length, 1, 'one curve on the master');
  const [, c, , secs] = curves[0];
  assert.equal(secs, 60);
  assert.ok(Math.abs(c[c.length - 1]) < 1e-9);
  for (let i = 1; i < c.length; i++) assert.ok(c[i] <= c[i - 1] + 1e-9, 'falls steadily');
  hush.setVolume(0.5);
  assert.equal(ctx.nodes.flatMap((n) => n.gain.events.filter(([m]) => m === 'setValueCurveAtTime')).length, 1, 'no curve without over');
});

// ---------- 1.0: the deep composer ----------

function deepRun(o = {}, seconds = 900) {
  const ctx = new MockAudioContext();
  const hush = create({ seed: o.seed ?? 7, context: ctx, autoUpdate: false, samples: false, ...o });
  const ev = { form: [], section: [], phrase: [], chord: [], bell: [], tension: [] };
  for (const k of ['form', 'section', 'phrase', 'chord', 'bell']) hush.on(k, (d) => ev[k].push(d));
  hush.start();
  for (let t = 0; t < seconds; t += 5) { advance(ctx, hush, 5); ev.tension.push([hush.state.form.role, hush.state.tension]); }
  return { hush, ctx, ...ev };
}

test('deep composer: the default, checked, and classic is a switch away', () => {
  const h = create({ samples: false, context: new MockAudioContext(), autoUpdate: false });
  assert.equal(h.state.composer, 'deep');
  assert.throws(() => create({ composer: 'fancy', context: new MockAudioContext() }), /composer must be/);
  const c = create({ composer: 'classic', samples: false, context: new MockAudioContext(), autoUpdate: false });
  assert.equal(c.state.composer, 'classic');
  assert.equal(c.state.form, null); assert.equal(c.state.persona, null); assert.equal(c.state.tension, null);
});

test('deep composer: each seed is its own composer, and the same seed is always the same one', () => {
  const p = (seed) => create({ seed, samples: false, context: new MockAudioContext(), autoUpdate: false }).state.persona;
  assert.deepEqual(p(5), p(5));
  const all = [1, 2, 3, 4, 5, 6, 7, 8].map(p);
  assert.ok(new Set(all.map((x) => JSON.stringify(x))).size === 8, 'eight seeds, eight personalities');
  assert.ok(new Set(all.map((x) => x.form)).size >= 2, 'more than one favourite form');
  assert.ok(all.some((x) => x.swing === 0) && all.some((x) => x.swing > 0), 'some swing, some play it straight');
  for (const x of all) for (const k of ['rubato', 'adventure', 'answer', 'space']) assert.ok(x[k] >= 0 && x[k] <= 1, k);
});

test('deep composer: phrases make sections with roles, sections make forms, and forms vary', () => {
  const { form, section, hush } = deepRun({}, 1500);
  assert.ok(form.length >= 2, `${form.length} forms`);
  assert.equal(form[0].sections[0].role, 'intro', 'the first form opens with an intro');
  assert.ok(form.slice(1).every((f) => f.sections.every((s) => s.role !== 'intro')), 'later forms do not');
  // the sections played are the sections planned, in order
  const planned = form.flatMap((f) => f.sections.map((s) => s.role));
  assert.deepEqual(section.map((s) => s.role), planned.slice(0, section.length));
  assert.ok(section.every((s) => ['A', 'B', 'C'].includes(s.section)));
  assert.ok(new Set(planned).size >= 6, 'statement, contrast, swell, breakdown, return and coda all come');
  const st = hush.state.form;
  assert.ok(st.section >= 1 && st.section <= st.of && st.phrase >= 1 && st.phrase <= st.phrases && st.number >= 2);
});

test('deep composer: tension follows the form, and the timbre follows the tension', () => {
  const { tension } = deepRun({ seed: 3 }, 1500);
  const avg = (role) => { const v = tension.filter(([r]) => r === role).map(([, x]) => x); return v.reduce((a, b) => a + b, 0) / v.length; };
  assert.ok(avg('swell') > avg('breakdown') + 0.1, `swell ${avg('swell').toFixed(2)} over breakdown ${avg('breakdown').toFixed(2)}`);
  assert.ok(avg('swell') > avg('intro'), 'and over the intro');
  assert.ok(tension.every(([, x]) => x >= 0 && x <= 1));
});

test('deep composer: functional harmony with cadences planned at the ends of sections', () => {
  let cadences = 0;
  for (const seed of [1, 2, 3, 4]) {
    for (const place of ['harbour', 'attic', 'dawn']) {
      const { chord, phrase } = deepRun({ seed, place }, 900);
      assert.equal(chord[0].degree, 0, 'the first chord is home');
      assert.ok(chord.every((c) => !c.name.includes('°')), `no diminished chords (${place})`);
      for (const c of chord.filter((x) => x.cadence)) {
        cadences++;
        if (c.cadence === 'authentic' || c.cadence === 'plagal') assert.equal(c.degree, 0, `${c.cadence} lands home`);
        if (c.cadence === 'half') assert.notEqual(c.degree, 0, 'a half cadence stays away');
        if (c.cadence === 'deceptive') assert.notEqual(c.degree, 0, 'a deceptive cadence turns away from home');
      }
      // chords change at the top of a phrase (or when a key arrives)
      const tops = new Set(phrase.map((p) => p.time.toFixed(4)));
      assert.ok(chord.filter((c) => tops.has(c.time.toFixed(4))).length >= chord.length - 1, 'on the phrase');
    }
  }
  assert.ok(cadences > 20, `${cadences} cadences`);
});

test('deep composer: voice leading in the pads, and voices that answer the melody', () => {
  const { chord, phrase } = deepRun({ seed: 2, place: 'harbour' }, 1500);
  const moves = chord.slice(1).map((c, i) => Math.abs(c.bass - chord[i].bass));
  assert.ok(moves.reduce((a, b) => a + b, 0) / moves.length <= 5, 'the bass moves a short way');
  for (const c of chord) {
    const up = c.notes.slice(1);
    for (let i = 1; i < up.length; i++) assert.ok(up[i] - up[i - 1] >= 3 || c.name.includes('/'), `${c.notes}: voices apart`);
    for (let i = 0; i < c.notes.length; i++) for (let j = i + 1; j < c.notes.length; j++) assert.notEqual(((c.notes[j] - c.notes[i]) % 12 + 12) % 12, 1, `no semitone in ${c.notes}`);
  }
  const voices = new Set(phrase.flatMap((p) => p.voices || []));
  assert.ok(voices.has('answer') && voices.has('counter'), `answers and counter-melodies: ${[...voices]}`);
  // every played answer still ends on a tone of home
  for (const p of phrase.filter((x) => x.answer && x.played && !x.motif && x.degrees.length)) assert.ok([0, 2, 4].includes(((p.degrees.at(-1) % 7) + 7) % 7));
});

test('deep composer: it remembers its own motifs and brings them back changed', () => {
  const { phrase } = deepRun({ seed: 4 }, 1800);
  const kinds = new Set(phrase.filter((p) => p.recall).map((p) => p.recall));
  assert.ok(kinds.size >= 4, `recalled as ${[...kinds]}`);
  assert.ok(phrase.findIndex((p) => p.recall) > 3, 'only once it has something to remember');
});

test('deep composer: humanised time floats the melody, but the beat stays exact', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 6, context: ctx, autoUpdate: false, samples: false, places: { p: { root: 'D', mode: 'dorian', density: 0.8, tempo: 50 } } });
  const bells = [], phrases = [];
  hush.on('bell', (d) => bells.push(d)); hush.on('phrase', (d) => phrases.push(d));
  hush.start(); advance(ctx, hush, 900);
  const step = 30 / 50;
  for (let k = 1; k < phrases.length; k++) assert.ok(Math.abs(phrases[k].time - phrases[k - 1].time - 16 * step) < 1e-6, 'phrases on the grid');
  const offs = bells.map((b) => { const x = (b.time - 0.1) / step; return (x - Math.round(x)) * step; });
  assert.ok(offs.every((o) => o > -0.42 * step && o < 0.62 * step), 'never far from the beat');
  assert.ok(offs.filter((o) => Math.abs(o) > 0.013).length > bells.length / 4, 'but not stuck to it');
  // the cue grid is untouched
  const t0 = hush.cue('discover', { at: 'bar' });
  assert.ok(Math.abs(((t0 - 0.1) / step) % 8) < 1e-6 || Math.abs(((t0 - 0.1) / step) % 8 - 8) < 1e-6, 'cues still land on the bar');
});

test('deep composer: a sparse place is never silent for long, and wide leaps are rationed', () => {
  const { bell, section } = deepRun({ seed: 8, places: { p: { root: 'C', density: 0.05 } } }, 1200);
  const rests = section.filter((s) => s.rest).map((s) => s.time);
  const t = bell.map((b) => b.time);
  const gaps = t.slice(1).map((x, i) => [t[i], x - t[i]]).filter(([at]) => !rests.some((r) => at > r - 1 && at < r + 120));
  assert.ok(Math.max(...gaps.map((g) => g[1])) < 30, `longest silence ${Math.max(...gaps.map((g) => g[1])).toFixed(1)} s`);
  // leaps of a fourth or more inside a motif: some, but far fewer than steps
  let steps = 0, leaps = 0;
  const phrase = [1, 2, 3].flatMap((seed) => deepRun({ seed, places: { p: { root: 'C', density: 0.6 } } }, 900).phrase.filter((p) => !p.recall && !p.theme));
  for (const p of phrase) for (let i = 1; i < p.degrees.length; i++) { const d = Math.abs(p.degrees[i] - p.degrees[i - 1]); if (d >= 3) leaps++; else steps++; }
  assert.ok(leaps > 0 && leaps < steps / 2, `${leaps} leaps, ${steps} steps`);
});

test('the Hush model, 1.1: section lengths keep simple proportions, 3:2, 2:3 or the same', () => {
  let pairs = 0;
  for (const seed of [1, 2, 3, 4]) {
    const { form } = deepRun({ seed, place: 'harbour' }, 1500);
    for (const f of form) {
      const n = f.sections.map((s) => s.phrases);
      assert.ok(n.every((x) => x >= 2 && x <= 12), `lengths ${n}`);
      for (let i = 1; i < n.length; i++, pairs++) assert.ok([Math.round(n[i - 1] * 1.5), Math.round(n[i - 1] / 1.5), n[i - 1]].includes(n[i]), `${n[i - 1]} then ${n[i]} in ${n}`);
    }
  }
  assert.ok(pairs > 30);
});

test('the Hush model, 1.1: orderliness is measured, and calm sections want and get more of it than storms', () => {
  const calm = [], storm = [], want = { calm: [], storm: [] };
  for (const seed of [1, 2, 3, 42]) {
    const ctx = new MockAudioContext();
    const hush = create({ seed, context: ctx, autoUpdate: false, samples: false, place: 'harbour' });
    assert.equal(hush.state.entropy, null, 'nothing to measure yet');
    hush.on('phrase', (p) => {
      const e = hush.state.entropy; if (!e) return;
      assert.ok(e.now >= 0 && e.now <= 3 && e.want >= 2 && e.want <= 3);
      const k = ['statement', 'coda', 'intro'].includes(p.role) ? 'calm' : ['swell', 'contrast'].includes(p.role) ? 'storm' : null;
      if (k) { (k === 'calm' ? calm : storm).push(e.now); want[k].push(e.want); }
    });
    hush.start(); advance(ctx, hush, 1800);
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(avg(want.calm) < avg(want.storm) - 0.3, 'calm wants more order');
  assert.ok(avg(calm) < avg(storm) - 0.1, `calm ${avg(calm).toFixed(2)} bits, storm ${avg(storm).toFixed(2)}`);
});

test('the Hush model, 1.1: a form stirred by striking moments makes the next one stormier', () => {
  let tilted = 0, plain = 0;
  for (const seed of [1, 2, 3, 42, 777]) {
    const { form } = deepRun({ seed, place: 'dawn' }, 3600);
    for (const f of form) {
      if (f.tilt) { tilted++; assert.equal(f.tilt, 'storm'); assert.ok(f.form > 0, 'never the first form'); }
      else plain++;
    }
    const a = deepRun({ seed, place: 'dawn' }, 1200).form, b = deepRun({ seed, place: 'dawn' }, 1200).form;
    assert.deepEqual(a, b, 'the same seed tilts the same way');
  }
  assert.ok(tilted > 0 && tilted < plain, `${tilted} stormier forms, ${plain} as planned`);
});

test('the Hush model, 1.1: the melody stays between its walls', () => {
  for (const seed of [1, 2, 3]) {
    const { phrase } = deepRun({ seed, places: { p: { root: 'C', density: 0.9 } } }, 900);
    for (const p of phrase.filter((x) => x.played && !x.theme)) for (const d of p.degrees) assert.ok(d >= -5 && d <= 18, `degree ${d}`);
  }
});

test('the Hush model, 1.2: moments are still states in 3:2 proportions, with no cadences', () => {
  assert.throws(() => create({ form: 'sonata', context: new MockAudioContext() }), /unknown form/);
  for (const seed of [1, 2, 3]) {
    const { form, section, chord, hush } = deepRun({ seed, form: 'moments' }, 1800);
    assert.ok(form.length >= 2 && form.every((f) => f.kind === 'moments'));
    for (const f of form) {
      assert.ok(f.sections.length >= 5 && f.sections.length <= 7 && f.sections.every((s) => s.role === 'moment'));
      for (let i = 1; i < f.sections.length; i++) {
        const r = f.sections[i].phrases / f.sections[i - 1].phrases;
        assert.ok(Math.abs(r - 1.5) < 0.34 || Math.abs(r - 2 / 3) < 0.17 || r === 1, `moment lengths ${f.sections[i - 1].phrases} → ${f.sections[i].phrases}`);
      }
    }
    assert.ok(section.every((s) => s.role === 'moment'));
    assert.equal(chord.filter((c) => c.cadence).length, 0, 'no cadences');
    assert.equal(hush.state.form.kind, 'moments');
    assert.equal(hush.state.form.cadence, null);
  }
  // stiller than a journey: calmer, steadier and with slower chords
  const j = deepRun({ seed: 5 }, 1800), m = deepRun({ seed: 5, form: 'moments' }, 1800);
  const stats = (r) => { const t = r.tension.map((x) => x[1]), a = t.reduce((x, y) => x + y) / t.length; return { mean: a, chords: r.chord.length }; };
  const sj = stats(j), sm = stats(m);
  assert.ok(sm.mean < sj.mean, `tension ${sm.mean.toFixed(2)} vs ${sj.mean.toFixed(2)}`);
  assert.ok(sm.chords < sj.chords * 0.75, `${sm.chords} chords vs ${sj.chords}`);
});

test('the Hush model, 1.2: a journey and moments swap at the next section, and a journey keeps its notes', () => {
  const { hush, ctx } = deepRun({ seed: 4 }, 300);
  const forms = [], sections = [];
  hush.on('form', (f) => forms.push(f)); hush.on('section', (s) => sections.push(s));
  hush.setMood({ form: 'moments' });
  advance(ctx, hush, 600);
  assert.equal(forms[0].kind, 'moments', 'a new form starts at the next section');
  assert.equal(sections[0].role, 'moment');
  hush.setMood({ form: null });
  advance(ctx, hush, 900);
  assert.ok(forms.some((f) => f.kind === 'journey' && f.sections.every((s) => s.role !== 'intro')), 'back on a journey, mid-stream');
  // asking for a journey changes nothing
  const a = deepRun({ seed: 9 }, 600).bell.map((b) => b.note), b = deepRun({ seed: 9, form: 'journey' }, 600).bell.map((b) => b.note);
  assert.deepEqual(a, b);
});

test('the Hush model, 1.2: no more than the budget of layers sound at once; the least heard step back', () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 3, context: ctx, autoUpdate: false, samples: false, places: { p: { style: 'tape', noise: 0.5 } } });
  hush.start(); advance(ctx, hush, 20);
  assert.deepEqual(hush.state.layers.back, []);
  hush.setIntensity(1, { ramp: 0 }); advance(ctx, hush, 20);
  const L = hush.state.layers;
  assert.equal(L.budget, 5);
  assert.ok(L.sounding.length <= 5 && L.back.length >= 1, JSON.stringify(L));
  assert.ok(L.sounding.includes('bells') && !L.back.includes('bells'), 'the melody keeps its place');
  hush.setIntensity(0, { ramp: 0 }); advance(ctx, hush, 20);
  assert.deepEqual(hush.state.layers.back, [], 'they come forward again when there is room');
  // no limit, and the same notes either way
  const run = (budget) => { const c = new MockAudioContext(), h = create({ seed: 3, context: c, autoUpdate: false, samples: false, budget, places: { p: { style: 'tape' } } }), n = []; h.on('bell', (b) => n.push(b.note)); h.start(); h.setIntensity(1, { ramp: 0 }); advance(c, h, 300); return { n, back: h.state.layers.back }; };
  const on = run(5), off = run(0);
  assert.deepEqual(off.back, []);
  assert.deepEqual(on.n, off.n, 'levels only, never notes');
});

test('harmonic voices: a line in the drone\'s harmonics, always in key, that never moves anything else', () => {
  const play = (overtones) => {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 11, context: ctx, autoUpdate: false, samples: false, places: { a: { root: 'A', mode: 'aeolian', style: 'deep', ...(overtones != null ? { overtones } : {}) }, b: { root: 'E', mode: 'dorian', style: 'deep' } } });
    const ot = [], notes = [];
    hush.on('overtone', (e) => ot.push(e));
    for (const ev of ['bell', 'chord', 'loop']) hush.on(ev, (e) => notes.push([ev, +e.time.toFixed(3), e.note ?? e.notes]));
    hush.on('key', (e) => notes.push(['key', +e.time.toFixed(3)]));
    hush.start(); advance(ctx, hush, 240);
    hush.setPlace('b'); advance(ctx, hush, 120);
    return { ot, notes, hush };
  };
  const { ot, notes, hush } = play();
  assert.equal(hush.state.target.overtones, 0.8, 'deep sings by default');
  assert.ok(ot.length > 12, `moves: ${ot.length}`);
  const hs = new Set(ot.map((e) => e.harmonic));
  assert.ok(hs.size >= 3, `uses several harmonics: ${[...hs]}`);
  for (const e of ot) {
    assert.ok([3, 4, 5, 6, 8, 9, 10, 12, 15, 16].includes(e.harmonic));
    assert.ok(e.frequency >= 150 && e.frequency <= 1300, `${e.frequency} Hz`);
  }
  // mostly steps: a move skips more than one harmonic in the list only now and then
  // and every note sounding is in the key of its moment (checked on the last place, E Dorian)
  const last = ot.filter((e) => e.time > 330), dorianE = [4, 6, 7, 9, 11, 1, 2];
  assert.ok(last.length);
  for (const e of last) assert.ok(dorianE.includes(((Math.round(e.note) % 12) + 12) % 12), `${e.note} out of E Dorian`);
  // the walk has its own stream: the music around it is the same with it silent
  assert.deepEqual(play(0).notes, notes);
  assert.equal(hush.state.overtone.harmonic, ot.at(-1).harmonic);
  assert.throws(() => hush.setMood({ overtones: 'loud' }), /overtones/);
  hush.setMix({ overtones: 0.5 });
  assert.equal(hush.mix.overtones, 0.5);
});
