import { create } from '../dist/hush.mjs';
import { PLACES } from '../live/schedule.mjs';
import { compose, optionsFor } from './compose.mjs';
import { draw, layoutOf, LAYOUTS, W, H, minutes } from './draw.mjs';

const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)'), FILM = 20, HOLD = 2.5;
const canvas = $('poster'), ctx = canvas.getContext('2d');
const LABEL = { orbit: 'Orbit', loom: 'Loom', bloom: 'Bloom', dunes: 'Dunes' };
const READ = {
  orbit: 'One turn is the whole piece, clockwise from the top. Low notes sit near the middle and high ones near the rim.',
  loom: 'Time runs from top to bottom, and low notes are on the left.',
  bloom: 'The twelve notes stand round a clock with the home note at the top. The piece opens from the middle out.',
  dunes: 'Each ridge is one section, the first furthest away, and time runs left to right. The ridges climb with the melody. Its notes are the loose dots above them, and the disc is the home note.',
};
const BODY = ['Long runs are chords, swells are melody notes, and louder notes are bigger. Everything thickens where the music is tense.', 'Dots are thickest where the music is tense, and louder notes are bigger.'];
let seed = 1, place = 'harbour', chosen = null, d, playing = null, raf = 0, film = null, wallRun = 0;
const past = [];
const say = (t) => { $('msg').textContent = t; };
const layout = () => chosen || layoutOf(d);
const paint = (o) => draw(ctx, d, { layout: layout(), ...o });
const words = (id, text) => { ($(id).querySelector('span') ?? $(id)).textContent = text; if (id === 'listen') $('icon').setAttribute('d', text === 'Stop' ? 'M4 4h12v12H4z' : 'M6 3.5v13l11-6.5z'); };

function size() { const w = Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio || 1)); if (!film && w && canvas.width !== w) { canvas.width = w; canvas.height = Math.round(w * H / W); if (d && !raf) paint(); } }
function halt() {
  cancelAnimationFrame(raf); raf = 0;
  if (film) { film.cancelled = true; if (film.rec.state !== 'inactive') film.rec.stop(); film = null; }
  if (playing) { const p = playing; playing = null; p.hush.stop(); setTimeout(() => { p.hush.dispose(); p.audio.close(); }, 5000); }
  words('listen', 'Listen'); words('animate', 'Watch in 20 seconds'); words('film', 'Save video');
}
function show() {
  halt(); say('');
  d = compose(seed, place); size(); paint();
  $('seed').value = seed; $('back').disabled = !past.length;
  canvas.setAttribute('aria-label', `Poster for ${d.name}, seed ${seed}: ${d.key} ${d.mode}, ${minutes(d.end)}, ${d.chords.length} chords and ${d.notes.length} melody notes`);
  $('place').value = place; $('layout').value = chosen || 'seed'; $('layout').options[0].textContent = `${LABEL[layoutOf(d)]}, its own shape`;
  $('read').replaceChildren(...[READ[layout()], BODY[layout() === 'dunes' ? 1 : 0], `${d.key} ${d.mode} chose the paper: the darker the mode, the darker the sheet.`].map((t) => Object.assign(document.createElement('p'), { textContent: t })));
  try { history.replaceState(null, '', `#${place}-${seed}${chosen ? `-${chosen}` : ''}`); } catch { /* the frame may refuse */ }
  wall();
}
/** The twelve small posters, one a frame so the page stays quick. */
function wall() {
  const run = ++wallRun, all = [...$('places').children];
  all.forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === place));
  const next = () => { if (run !== wallRun || !all.length) return; const b = all.shift(), c = b.firstChild, x = compose(seed, b.dataset.id); c.width = 320; c.height = 452; draw(c.getContext('2d'), x, { layout: chosen || layoutOf(x) }); setTimeout(next, 0); };
  setTimeout(next, 30);
}
function go(s, p = place) { if (s === seed && p === place) return; past.push([seed, place]); seed = s; place = p; show(); }

// ---------- twenty seconds ----------
function run(done) {
  const t0 = performance.now(), rate = d.end / (FILM - HOLD);
  const step = (now) => {
    const s = (now - t0) / 1000;
    paint({ time: Math.max(0, s) * rate, pop: rate * 0.5, glow: rate * 0.5, on: true });
    if (film) $('film').textContent = `Filming, ${Math.max(0, Math.ceil(FILM - s))} s`;
    if (s < FILM) raf = requestAnimationFrame(step); else { raf = 0; paint(); done(); }
  };
  raf = requestAnimationFrame(step);
}
$('animate').onclick = () => { const was = raf && !playing && !film; halt(); if (was) return paint(); words('animate', 'Stop'); say(''); run(halt); };

// ---------- listening: the same seed played by the engine, with the poster drawn as it goes ----------
$('listen').onclick = async () => {
  if (playing) { halt(); paint(); say(''); return; }
  halt(); say('Loading the instruments.'); words('listen', 'Stop');
  const audio = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
  const hush = create({ ...optionsFor(seed, place), context: audio, samples: new URL('../samples/', import.meta.url).href, volume: 0.7 }), me = playing = { audio, hush }, piece = d;
  hush.setMix({ texture: 0 });
  await audio.resume();
  await Promise.race([hush.preload([PLACES[place].style]), new Promise((r) => setTimeout(r, 6000))]);
  if (playing !== me) return;
  let zero = audio.currentTime; hush.on('start', (e) => { zero = e.time; });
  hush.start(); say(`Playing. The poster fills in over ${minutes(piece.end)}.`);
  const step = () => { if (playing !== me) return; const t = audio.currentTime - zero; paint({ time: Math.max(0, t), pop: 0.7, on: true }); if (t >= piece.end) { halt(); say('That was the whole form.'); } else raf = requestAnimationFrame(step); };
  step();
};

// ---------- saving ----------
const file = (ext) => `hush-${place}-${seed}-${layout()}.${ext}`;
function save(filename, blob) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000); say('Saved to your downloads.');
}
$('png').onclick = () => {
  const c = document.createElement('canvas'); c.width = 2480; c.height = 3508; // A4 at 300 dots an inch
  draw(c.getContext('2d'), d, { layout: layout() });
  c.toBlob((b) => (b ? save(file('png'), b) : say('This browser could not make the picture.')), 'image/png');
};
const TYPE = window.MediaRecorder && ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
$('film').onclick = () => {
  if (film) { halt(); size(); paint(); say('Filming stopped.'); return; }
  halt(); canvas.width = 1080; canvas.height = 1528;
  const chunks = [], rec = new MediaRecorder(canvas.captureStream(30), { mimeType: TYPE, videoBitsPerSecond: 10e6 }), me = film = { rec };
  const name = file(TYPE.includes('mp4') ? 'mp4' : 'webm');
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => { if (!me.cancelled) { film = null; halt(); size(); paint(); save(name, new Blob(chunks, { type: TYPE.split(';')[0] })); } };
  say('Filming takes 20 seconds. Keep this page in view.');
  paint({ time: 0, on: true }); rec.start(1000); run(() => { if (rec.state !== 'inactive') rec.stop(); });
};

// ---------- set the page up ----------
const option = (id, text) => new Option(text, id);
$('layout').append(option('seed', ''), ...LAYOUTS.map((id) => option(id, LABEL[id])));
$('place').append(...Object.entries(PLACES).map(([id, p]) => option(id, p.name)));
$('layout').onchange = () => { chosen = $('layout').value === 'seed' ? null : $('layout').value; show(); };
$('place').onchange = () => go(seed, $('place').value);
for (const [id, p] of Object.entries(PLACES)) { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.dataset.id = id; s.textContent = p.name; b.append(document.createElement('canvas'), s); b.onclick = () => { go(seed, id); canvas.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }; $('places').append(b); }
$('dice').onclick = () => go(1 + Math.floor(Math.random() * 9999));
$('back').onclick = () => { const p = past.pop(); if (p) { [seed, place] = p; show(); } };
$('seed').onchange = () => { const n = Number($('seed').value.replace(/\D/g, '')); if (n >= 1 && n <= 4294967295) go(n); else { $('seed').value = seed; say('A seed is a whole number from 1 up.'); } };
$('seed').onkeydown = (e) => { if (e.key === 'Enter') $('seed').blur(); };
function fromHash() { const [p, s, l] = location.hash.slice(1).split('-'); if (PLACES[p] && +s >= 1 && +s <= 4294967295) { place = p; seed = Math.floor(+s); chosen = LAYOUTS.includes(l) ? l : null; return true; } return false; }
addEventListener('hashchange', () => { if (fromHash()) show(); });
new ResizeObserver(size).observe(canvas);
if (!fromHash()) { place = 'tundra'; seed = 207; }
await document.fonts.load('400 160px Jost').catch(() => {});
show();
if (TYPE && canvas.captureStream) $('film').hidden = false;
