// Builds the two distributable files from src/hush.mjs, with no dependencies:
//   dist/hush.mjs   ES module            import { create } from 'hush-engine'
//   dist/hush.js    classic script / CJS  <script src="hush.js"> → window.HushEngine; require('hush-engine')
// and the types for the second from the first's:
//   hush.d.mts      edited by hand       types for import
//   hush.d.ts       written from it      types for require() and the HushEngine global
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = readFileSync(new URL('./src/hush.mjs', import.meta.url), 'utf8');
const { VERSION } = await import('./src/hush.mjs');
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });

const banner = `/*! Hush Engine ${VERSION} · MIT · https://github.com/charlfourie/hush-engine */\n`;
writeFileSync(new URL('./dist/hush.mjs', import.meta.url), banner + src);

const body = src
  .replace(/^export default .*$/m, '')
  .replace(/^export (const|function|async function) /gm, '$1 ');
const iife = `${banner}(function (global) {
'use strict';
${body}
const HushEngine = { create, simple, render, renderWav, toWav, SOUNDS, HARMONIES, PROGRESSIONS, THEMES, definePlace, modulationPath, longestRepeat, PRESETS, SCALES, METERS, FORM_KINDS, STYLES, ROOMS, STINGERS, DEFAULT_SAMPLES, LAYERS, NOTE_NAMES, TEMPO_RANGE, VERSION };
if (typeof module !== 'undefined' && module.exports) module.exports = HushEngine;
global.HushEngine = HushEngine;
})(typeof window !== 'undefined' ? window : globalThis);
`;
writeFileSync(new URL('./dist/hush.js', import.meta.url), iife);
// require('hush-engine') returns the HushEngine object itself (module.exports =), so its
// types are the same declarations inside a namespace, with `export =` in place of a default.
const dmts = readFileSync(new URL('./hush.d.mts', import.meta.url), 'utf8');
const cut = dmts.indexOf('\ndeclare const HushEngine');
if (cut < 0) throw new Error('hush.d.mts: expected the `declare const HushEngine` default export at the end');
const decls = dmts.slice(0, cut).replace(/^(\/\/.*\n)+/, '').trim();
const dts = `// Type definitions for Hush Engine ${VERSION}, for require() and the HushEngine global.
// Written by build.mjs from hush.d.mts: edit that file instead.

export = HushEngine;
export as namespace HushEngine;

declare namespace HushEngine {
${decls.replace(/^(?=.)/gm, '  ')}
}
`;
writeFileSync(new URL('./hush.d.ts', import.meta.url), dts);

console.log(`built dist/hush.js and dist/hush.mjs (v${VERSION})`);
