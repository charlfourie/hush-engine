// The home page and the lessons: every element their scripts ask for exists, and the strip draws what it's given.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { grid } from '../site/strip.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
for (const page of ['index.html', 'learn.html', 'posters.html']) test(`${page}: ids and files used all exist`, () => {
  const html = read(page), code = html + (page === 'posters.html' ? read('posters/app.mjs') : ''), ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, id] of code.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(ids.has(id), `#${id}`);
  assert.equal(ids.size, [...html.matchAll(/\sid="([^"$]+)"/g)].length, 'no id twice');
  for (const [, f] of html.matchAll(/(?:href|src)="((?:site|dist|live|posters|learn|index)[^"#?]*)"/g)) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f);
});

test('the strip: notes swell their dots, the present one is lit, and nothing is drawn ahead of now', () => {
  const music = { chords: [{ time: 0, notes: [50, 57] }], notes: [{ time: 4, note: 62, level: 0.06 }, { time: 9.5, note: 74, level: 0.06 }, { time: 12, note: 80, level: 0.06 }] };
  const w = 1000, now = 10, g = grid(music, now, w, 300, { playing: true }), still = grid(music, now, w, 300);
  const per = Math.max(14, Math.min(34, w / 38)) / (w / 6.5), first = Math.floor((now - 0.68 * per * w / 6.5) / per), ahead = [], heard = [];
  for (let q = 0; q < g.size.length; q++) ((first + q % g.cols) * per > now ? ahead : heard).push([g.size[q], g.lit[q]]);
  assert.ok(ahead.length && ahead.every(([s, on]) => s < 0.1 && !on), 'the future is blank');
  assert.ok(Math.max(...heard.map((x) => x[0])) > 0.7);
  assert.ok(heard.some((x) => x[1]) && !still.lit.some(Boolean), 'lit only while playing');
});
