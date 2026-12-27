// Hush Live's schedule and words (live/): every listener must work out the same day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create } from '../src/hush.mjs';
import { MockAudioContext, advance } from './mock-audio.mjs';
import { PLACES, SLOT, SLOTS, dayOf, optionsFor, timelineFor } from '../live/schedule.mjs';
import { TIPS, NOTES, READ } from '../live/notes.mjs';
import { posterAt, Scene } from '../live/poster.mjs';
import { LAYOUTS } from '../posters/draw.mjs';
import { visitStats } from '../live/stats.mjs';
import { gapWatch } from '../live/gaps.mjs';

const NOON = Date.UTC(2026, 11, 22, 12);

test('live: a day is the same for everyone, and each day is different', () => {
  const a = dayOf(NOON), b = dayOf(NOON + 11 * 3600e3), c = dayOf(NOON + 13 * 3600e3);
  assert.deepEqual(a, b); assert.equal(a.seed, 20261222); assert.equal(c.seed, 20261223);
  assert.notDeepEqual(a.order, c.order);
  for (let d = 0; d < 400; d++) {
    const { order } = dayOf(NOON + d * 86400e3);
    assert.equal(order.length, SLOTS); assert.equal(new Set(order).size, Object.keys(PLACES).length);
    order.forEach((id, i) => assert.ok(id !== order[i - 1], 'never the same place twice running'));
  }
});

test('live: two people who tune in at different times hear the same notes, through a change of place', () => {
  const day = dayOf(NOON), change = 25 * SLOT;
  const tune = (from) => {
    const ctx = new MockAudioContext({ keep: false }), notes = []; ctx.currentTime = from % 7;
    const h = create({ ...optionsFor(day), context: ctx, autoUpdate: false, samples: false }), zero = ctx.currentTime - from, line = timelineFor(day), todo = line.filter(([t]) => t > from);
    h.on('bell', (e) => notes.push([+(e.time - zero).toFixed(3), e.note])); h.on('chord', (e) => notes.push([+(e.time - zero).toFixed(3), e.name]));
    h.start({ from, timeline: line });
    while (ctx.currentTime - zero < change + 90) { while (todo.length && todo[0][0] <= ctx.currentTime - zero) { const [t, fn] = todo.shift(); fn(h, zero + t); } advance(ctx, h, 0.25); }
    return { heard: JSON.stringify(notes.filter(([t]) => t > change + 21 && t < change + 88)), n: notes.length, h };
  };
  const early = tune(change - 700.3), justBefore = tune(change - 30), after = tune(change + 20);
  assert.ok(early.n > 40);
  assert.equal(justBefore.heard, early.heard); assert.equal(after.heard, early.heard);
  const want = PLACES[day.order[25]];
  assert.equal(early.h.state.target.style, want.style);
});

// what the page keeps of the music (listenTo in live.mjs), for someone who joins at `from` and stays until `to`
function tapeOf(day, from, to) {
  const ctx = new MockAudioContext({ keep: false }), h = create({ ...optionsFor(day), context: ctx, autoUpdate: false, samples: false }), zero = ctx.currentTime - from, line = timelineFor(day), todo = line.filter(([t]) => t > from);
  const T = { notes: [], loops: [], chords: [], phrases: [], marks: [], forms: [], places: [], tension: [] }, at = (e) => e.time - zero;
  h.on('bell', (e) => T.notes.push({ t: at(e), m: e.note, level: e.level })); h.on('loop', (e) => T.loops.push({ t: at(e), m: e.note }));
  h.on('chord', (e) => T.chords.push({ ...e, t: at(e) })); h.on('section', (e) => T.marks.push({ ...e, t: at(e) })); h.on('form', (e) => T.forms.push({ ...e, t: at(e) }));
  h.on('phrase', (e) => { T.phrases.push({ t: at(e), tempo: h.state.tempo, beats: 2 * parseInt(h.state.meter, 10) }); T.tension.push({ t: at(e), v: h.state.tension ?? 0 }); });
  h.on('transition', (e) => { if (e.stage === 'arrive') T.places.push({ t: at(e), place: e.to }); });
  h.start({ from, timeline: line, history: 2400 });
  while (ctx.currentTime - zero < to) { while (todo.length && todo[0][0] <= ctx.currentTime - zero) { const [t, fn] = todo.shift(); fn(h, zero + t); } advance(ctx, h, 0.25); }
  return T;
}

test('live: everyone sees the same posters, a new one for each form and place, never one layout twice running', () => {
  const day = dayOf(NOON), at = 25 * SLOT, early = tapeOf(day, at - 900, at + 1500), late = tapeOf(day, at + 1000, at + 1500), seen = [];
  for (let t = at + 1001; t < at + 1500; t += 50) {
    const a = posterAt(early, day, t), b = posterAt(late, day, t);
    assert.deepEqual([a.id, a.place, a.layout, a.notes.map((n) => n.m)], [b.id, b.place, b.layout, b.notes.map((n) => n.m)]);
  }
  for (let t = at - 890; t < at + 1500; t += 5) { const p = posterAt(early, day, t); if (p.id !== seen.at(-1)?.id) seen.push(p); assert.ok(p.start <= t && p.end > t && p.sections.every((s) => s.end > s.t), String(t)); }
  assert.ok(seen.length > 3); assert.equal(seen[0].place, day.order[24]); assert.equal(seen.at(-1).place, day.order[25]);
  seen.forEach((p, i) => assert.ok(!i || p.layout !== seen[i - 1].layout));
  assert.equal(posterAt(tapeOf(day, 0.001, 30), day, 30).place, day.order[0]); // the first minute of a day
});

test('live: every layout draws on a television and on a phone, with no broken numbers', () => {
  const bad = [], day = dayOf(NOON), at = 9 * SLOT + 900, tape = tapeOf(day, at, at + 1), g = new Proxy({}, {
    get: (o, k) => o[k] ?? ((...a) => { if (a.some((x) => typeof x === 'number' && !Number.isFinite(x))) bad.push(String(k)); }),
    set: (o, k, v) => { if (/NaN|undefined/.test(String(v))) bad.push(`${String(k)} = ${v}`); o[k] = v; return true; },
  });
  for (const layout of LAYOUTS) for (const [w, h] of [[1920, 1080], [390, 844], [844, 390]]) for (const back of [0, 200, 500]) {
    const p = { ...posterAt(tape, day, at - back), layout }, scene = new Scene(p, day.seed);
    scene.resize(w, h); scene.update(p, at - back); scene.base(g); scene.over(g, at - back + 0.1, false, 0.5);
  }
  assert.deepEqual(bad, []);
});

test('live: every layout is explained, and every link has its lesson', () => {
  const lessons = readFileSync(new URL('../learn.html', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(READ).sort(), LAYOUTS.slice().sort());
  for (const x of [...TIPS, ...NOTES]) assert.ok(lessons.includes(`id="${x.lesson}"`), x.lesson);
});

test('live: listening time counts only while the sound runs, and each milestone once', () => {
  const sent = [], v = visitStats((name, data) => sent.push([name, data])), names = () => sent.splice(0).map(([n]) => n);
  v.tick(500, 'Harbour'); v.stop(500, 'Harbour'); assert.deepEqual(names(), []); // not playing yet
  v.play(10, 'Harbour'); v.tick(69, 'Harbour'); assert.deepEqual(names(), ['live-listen']);
  v.tick(71, 'Harbour'); v.tick(72, 'Harbour'); assert.deepEqual(names(), ['live-1-min']);
  v.stop(130, 'Harbour'); assert.deepEqual(sent.splice(0), [['live-stop', { place: 'Harbour', minutes: 2 }]]);
  v.tick(5000, 'Harbour'); assert.deepEqual(names(), []); // stopped
  v.play(5000, 'Attic'); v.tick(5179, 'Attic'); assert.deepEqual(names(), ['live-listen']);
  v.tick(5181, 'Attic'); assert.deepEqual(names(), ['live-5-min']); // 2 minutes, then 3 more
  v.read('Key'); v.read('Key'); v.read('Chord'); assert.deepEqual(names(), ['live-explain', 'live-explain']);
});

test('live: the lighter sound is for a computer that keeps falling behind, not for one hiccup', () => {
  const run = (gapsAt) => { const w = gapWatch(), one = {}; let n = 0; for (let t = 0; t < 120; t++) { if (gapsAt.includes(t)) n += 2; if (w(t, n, one)) return t; } return null; };
  assert.equal(run([]), null);
  assert.equal(run([0, 1, 2, 3, 4]), null); // starting up
  assert.equal(run([20, 60, 100]), null); // now and then
  assert.equal(run([20, 25, 31]), 31);
  const w = gapWatch(), a = {}, b = {}; w(0, 0, a); w(10, 1, a); w(11, 2, a); assert.equal(w(12, 3, b), false); // a new session starts again
});
