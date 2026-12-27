// The seed posters (posters/): what is drawn must be the music the engine plays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../dist/hush.mjs';
import { MockAudioContext, advance } from './mock-audio.mjs';
import { PLACES } from '../live/schedule.mjs';
import { compose, optionsFor } from '../posters/compose.mjs';
import { draw, layoutOf, LAYOUTS } from '../posters/draw.mjs';

test('posters: the poster holds the notes a listener hears', () => {
  for (const place of ['harbour', 'deepsea', 'dawn']) {
    const d = compose(1978, place), heard = [];
    const ctx = new MockAudioContext({ keep: false }), h = create({ ...optionsFor(1978, place), context: ctx, autoUpdate: false, samples: false });
    h.on('bell', (e) => heard.push(e.note)); h.start();
    while (ctx.currentTime < 120) advance(ctx, h, 0.1);
    assert.ok(heard.length > 3); assert.deepEqual(d.notes.slice(0, heard.length).map((n) => n.m), heard, place);
  }
});

test('posters: every place gives one whole form, and every layout is some seed’s own', () => {
  for (const place of Object.keys(PLACES)) {
    const d = compose(5, place);
    assert.ok(d.end > 120 && d.end < 1500, `${place}: ${d.end}`); assert.ok(d.notes.length && d.chords.length && d.sections.length > 3, place);
    assert.equal(d.sections[0].t, d.chords[0].t); assert.equal(d.sections.at(-1).end, d.end);
  }
  const own = new Set(); for (let s = 1; s <= 40; s++) own.add(layoutOf(compose(s, 'harbour')));
  assert.deepEqual([...own].sort(), LAYOUTS.slice().sort());
});

test('posters: every layout draws, part way and whole, with no broken numbers', () => {
  const bad = [], canvas = { width: 500, height: 707 };
  const ctx = new Proxy({ canvas, measureText: (s) => ({ width: s.length * 8 }) }, {
    get: (o, k) => o[k] ?? ((...a) => { if (a.some((x) => typeof x === 'number' && !Number.isFinite(x))) bad.push(String(k)); }),
    set: (o, k, v) => { if (/NaN|undefined/.test(String(v))) bad.push(`${String(k)} = ${v}`); o[k] = v; return true; },
  });
  for (const place of Object.keys(PLACES)) for (const layout of LAYOUTS) for (const part of [0, 0.4, 1]) { const d = compose(9, place); draw(ctx, d, { layout, time: d.end * part, pop: 2 }); }
  assert.deepEqual(bad, []);
});
