// Builds the two distributable files from src/hush.mjs, with no dependencies:
//   dist/hush.mjs   ES module            import { create } from 'hush-engine'
//   dist/hush.js    classic script / CJS  <script src="hush.js"> → window.HushEngine; require('hush-engine')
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
const HushEngine = { create, simple, render, renderWav, toWav, SOUNDS, HARMONIES, PROGRESSIONS, THEMES, definePlace, modulationPath, longestRepeat, PRESETS, SCALES, METERS, STYLES, ROOMS, STINGERS, DEFAULT_SAMPLES, LAYERS, NOTE_NAMES, TEMPO_RANGE, VERSION };
if (typeof module !== 'undefined' && module.exports) module.exports = HushEngine;
global.HushEngine = HushEngine;
})(typeof window !== 'undefined' ? window : globalThis);
`;
writeFileSync(new URL('./dist/hush.js', import.meta.url), iife);
console.log(`built dist/hush.js and dist/hush.mjs (v${VERSION})`);
