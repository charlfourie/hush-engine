// Keeps hush.d.mts in step with the code, with no TypeScript needed: every export, engine
// method, simple-mode method, state field and event the code has must be declared, and
// nothing declared may be missing from the code. `npm run test:types` checks the types
// themselves with tsc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as hush from '../dist/hush.mjs';
import { MockAudioContext } from './mock-audio.mjs';

const require = createRequire(import.meta.url);
const dmts = readFileSync(new URL('../hush.d.mts', import.meta.url), 'utf8');
const dts = readFileSync(new URL('../hush.d.ts', import.meta.url), 'utf8');

/** The names declared at the top level of an interface or object type, by its opening line. */
function members(opening) {
  const start = dmts.indexOf(opening);
  assert.ok(start >= 0, `hush.d.mts has no "${opening}"`);
  let depth = 0, i = dmts.indexOf('{', start), body = '';
  for (; i < dmts.length; i++) {
    const c = dmts[i];
    if (c === '{') { if (depth++ === 0) continue; }
    else if (c === '}' && --depth === 0) break;
    if (depth === 1) body += c; else if (depth > 1 && c === '\n') body += c;
  }
  body = body.replace(/\/\*\*[\s\S]*?\*\//g, '');
  return [...body.matchAll(/(?:^|[;\n])\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*[:(<]/g)].map((m) => m[1]).sort();
}

const own = (o) => {
  const names = new Set();
  for (let p = o; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) names.add(k);
  names.delete('constructor');
  return [...names].sort();
};

function engine() {
  const h = hush.create({ seed: 1, context: new MockAudioContext(), autoUpdate: false, samples: false });
  h.start(); h.update(5);
  return h;
}

test('types: every named export is declared, and every declared value exists', () => {
  const declared = [...dmts.matchAll(/^export (?:const|function) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]).sort();
  const actual = Object.keys(hush).filter((k) => k !== 'default').sort();
  assert.deepEqual(declared, actual);
});

test('types: the default export and the classic build match the declared HushEngine object', () => {
  const declared = members('declare const HushEngine');
  assert.deepEqual(Object.keys(hush.default).sort(), declared);
  assert.deepEqual(Object.keys(require('../dist/hush.js')).sort(), declared);
});

test('types: the engine, simple mode, state and stats are declared in full', () => {
  const h = engine();
  assert.deepEqual(own(h), members('export interface Engine {'));
  assert.deepEqual(Object.keys(h.state).sort(), members('export interface State {'));
  assert.deepEqual(Object.keys(h.stats).sort(), members('readonly stats:'));
  const s = hush.simple({ context: new MockAudioContext(), autoUpdate: false, samples: false });
  assert.deepEqual(own(s), members('export interface Simple {'));
  h.dispose(); s.dispose();
});

test('types: every event the engine emits is declared, and no other', () => {
  const src = readFileSync(new URL('../src/hush.mjs', import.meta.url), 'utf8');
  const emitted = [...new Set([...src.matchAll(/\bemit\('([a-z]+)'/g)].map((m) => m[1]))].sort();
  assert.deepEqual(members('export interface Events {'), emitted);
});

test('types: hush.d.ts is hush.d.mts as written by the build', () => {
  // build.mjs runs before the tests, so a stale committed hush.d.ts shows up in `git diff` in CI;
  // here, check it holds every declaration.
  const decl = (text) => [...text.matchAll(/^\s*export (?:type|interface|const|function) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]).sort();
  assert.deepEqual(decl(dts), decl(dmts));
  assert.match(dts, /^export = HushEngine;$/m);
  assert.match(dts, /^export as namespace HushEngine;$/m);
});
