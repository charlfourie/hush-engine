// Renders every style offline in Chromium, Firefox and WebKit with the recorded instruments, and fails
// if any style is silent, broken (NaN), clipping, out of balance with the others, or can't load its
// instruments, and checks render() makes a WAV. Run with: node tools/check-browsers.mjs  (needs Playwright with Chromium, Firefox and WebKit)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const server = createServer(async (req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(path); res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/test/browser/check.html`;

const STYLES = ['glass', 'felt', 'tape', 'choir', 'chime', 'deep', 'pulse', 'kalimba', 'harp', 'vibes', 'cathedral', 'crystal', 'nocturne', 'airports'];
const TARGET = -28, TOLERANCE = 2.5;
let failed = false;
for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const browser = await type.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.setDefaultTimeout(300000);
  await page.goto(url);
  const problems = [];
  const levels = [];
  for (const style of STYLES) {
    const r = await page.evaluate((s) => window.renderStyle(s, 24), style);
    levels.push(r.rmsDb);
    if (r.bad) problems.push(`${style}: ${r.bad} broken samples`);
    if (Math.abs(r.rmsDb - TARGET) > TOLERANCE) problems.push(`${style}: ${r.rmsDb} dB RMS, expected ${TARGET} ± ${TOLERANCE}`);
    if (r.peakDb > -0.5) problems.push(`${style}: peaks at ${r.peakDb} dB`);
    for (const [inst, state] of Object.entries(r.samples)) if (state !== 'ready') problems.push(`${style}: ${inst} ${state}`);
  }
  const ex = await page.evaluate(() => window.exportCheck());
  if (ex.samples !== 6 * 44100 * 2) problems.push(`export: ${ex.samples} samples, expected ${6 * 44100 * 2}`);
  if (ex.peak < 30) problems.push('export: silent');
  if (ex.diff > 4) problems.push(`export: two renders differ by ${ex.diff}`);
  // the seed posters (posters.html): one is drawn at full size, in more than one colour, and no script fails
  await page.goto(new URL('/posters.html#harbour-1978', url).href);
  await page.waitForFunction(() => document.getElementById('poster').getAttribute('aria-label') !== 'Poster');
  const poster = await page.evaluate(() => { const c = document.getElementById('poster'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 404) seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); return { colours: seen.size, video: !document.getElementById('film').hidden }; });
  if (poster.colours < 6) problems.push(`posters: only ${poster.colours} colours drawn`);
  // Hush Live (live.html): the poster on air is drawn
  await page.goto(new URL('/live.html', url).href);
  await page.waitForFunction(() => document.getElementById('form').children.length > 0);
  const sheet = await page.evaluate(() => { const c = document.querySelector('.sheet.up'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 404) seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); return seen.size; });
  if (sheet < 4) problems.push(`live: only ${sheet} colours drawn`);
  // the home page: the strip is drawn, pressing play turns it dark, and the lessons load
  await page.goto(new URL('/index.html', url).href);
  const inked = () => page.evaluate(() => { const c = document.getElementById('strip'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  if (!(await inked())) problems.push('home: the strip is empty');
  // the menu behind a yellow word is the page's own, at a normal size, and choosing from it changes the music
  await page.click('#sounds');
  const menu = await page.evaluate(() => { const m = document.querySelector('.pick'); return m && { size: parseFloat(getComputedStyle(m).fontSize), rows: m.children.length, all: document.getElementById('sounds').options.length }; });
  if (!menu || menu.size > 20 || menu.rows !== menu.all) problems.push(`home: the sound menu is wrong (${JSON.stringify(menu)})`);
  else {
    await page.click('.pick div:last-child');
    if (!(await page.evaluate(() => !document.querySelector('.pick') && document.getElementById('sounds').selectedIndex === document.getElementById('sounds').options.length - 1))) problems.push('home: choosing a sound from the menu did nothing');
  }
  await page.click('#play');
  if (!(await page.evaluate(() => document.getElementById('strip').classList.contains('ink')))) problems.push('home: play did not start');
  await page.goto(new URL('/learn.html', url).href);
  problems.push(...errors);
  console.log(`${name.padEnd(8)} ${problems.length ? 'FAIL' : 'ok'}  RMS ${Math.min(...levels)} … ${Math.max(...levels)} dB, poster ${poster.colours} colours${poster.video ? '' : ', no video'}`);
  for (const p of problems) console.log(`  - ${p}`);
  if (problems.length) failed = true;
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
