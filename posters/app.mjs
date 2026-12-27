import { create } from '../dist/hush.mjs';
import { PLACES } from '../live/schedule.mjs';
import { compose, optionsFor } from './compose.mjs';
import { draw, layoutOf, LAYOUTS, W, H, minutes } from './draw.mjs';

const $ = (id) => document.getElementById(id), FILM = 20, HOLD = 2.5;
const canvas = $('poster'), ctx = canvas.getContext('2d');
const LABEL = { orbit: 'Orbit', loom: 'Loom', bloom: 'Bloom', dunes: 'Dunes' };
const READ = {
  orbit: ['One turn is the whole form, clockwise from the top.', ['Bands', 'chords, low notes near the middle'], ['Dots', 'melody notes, bigger when louder'], ['Wedges', 'sections, reaching further out when tense']],
  loom: ['Time runs from top to bottom, and pitch from left to right.', ['Stripes', 'chord notes, as long as they are held'], ['Dots', 'melody notes, bigger when louder'], ['Background', 'sections, stronger when tense']],
  bloom: ['The twelve notes stand round a clock with the home note at the top. Time runs from the rim to the middle.', ['Shapes', 'chords, each joining its notes'], ['Dots', 'melody notes, bigger when louder'], ['Strength of colour', 'how tense the section is']],
  dunes: ['Each ridge is one section, the first furthest away. Time runs from left to right.', ['Ridge height', 'how high the melody climbs, and how tense it is'], ['Dots', 'melody notes, bigger when louder'], ['Line along the ridge', 'the chords'], ['Disc', 'the home note, further right for a higher one']],
};
let seed = 1, place = 'harbour', chosen = null, d, playing = null, raf = 0, film = null, wallRun = 0;
const past = [];
const say = (t) => { $('msg').textContent = t; };
const layout = () => chosen || layoutOf(d);
const paint = (o) => draw(ctx, d, { layout: layout(), ...o });

function size() { const w = Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio || 1)); if (!film && w && canvas.width !== w) { canvas.width = w; canvas.height = Math.round(w * H / W); if (d && !raf) paint(); } }
function halt() {
  cancelAnimationFrame(raf); raf = 0;
  if (film) { film.cancelled = true; if (film.rec.state !== 'inactive') film.rec.stop(); film = null; }
  if (playing) { const p = playing; playing = null; p.hush.stop(); setTimeout(() => { p.hush.dispose(); p.audio.close(); }, 5000); }
  $('listen').textContent = 'Listen'; $('animate').textContent = 'Animate'; $('film').textContent = 'Save video';
}
function show() {
  halt(); say('');
  d = compose(seed, place); size(); paint();
  $('seed').value = seed; $('back').disabled = !past.length;
  canvas.setAttribute('aria-label', `Poster for ${d.name}, seed ${seed}: ${d.key} ${d.mode}, ${minutes(d.end)}, ${d.chords.length} chords and ${d.notes.length} melody notes`);
  for (const b of $('layouts').children) b.setAttribute('aria-pressed', b.dataset.id === (chosen || 'seed'));
  $('read').replaceChildren(...[...READ[layout()], ...(layout() === 'dunes' ? [] : [d.loops.length && ['Open rings', 'tape loops coming round'], d.overs.length && ['Small squares', 'the harmonic voice, from the overtones of the drone'], ['Colour', 'the root note picks the hue, and the mode how light the paper is']]).filter(Boolean)].map((r) => { const li = document.createElement('li'); if (typeof r === 'string') li.textContent = r; else { const b = document.createElement('b'); b.textContent = r[0]; li.append(b, `: ${r[1]}`); } return li; }));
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
    paint({ time: Math.max(0, s) * rate, pop: rate * 0.5 });
    if (film) $('film').textContent = `Filming, ${Math.max(0, Math.ceil(FILM - s))} s`;
    if (s < FILM) raf = requestAnimationFrame(step); else { raf = 0; paint(); done(); }
  };
  raf = requestAnimationFrame(step);
}
$('animate').onclick = () => { const was = raf && !playing && !film; halt(); if (was) return paint(); $('animate').textContent = 'Stop'; say(''); run(halt); };

// ---------- listening: the same seed played by the engine, with the poster drawn as it goes ----------
$('listen').onclick = async () => {
  if (playing) { halt(); paint(); say(''); return; }
  halt(); say('Loading the instruments.'); $('listen').textContent = 'Stop';
  const audio = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
  const hush = create({ ...optionsFor(seed, place), context: audio, samples: new URL('../samples/', import.meta.url).href, volume: 0.7 }), me = playing = { audio, hush }, piece = d;
  hush.setMix({ texture: 0 });
  await audio.resume();
  await Promise.race([hush.preload([PLACES[place].style]), new Promise((r) => setTimeout(r, 6000))]);
  if (playing !== me) return;
  let zero = audio.currentTime; hush.on('start', (e) => { zero = e.time; });
  hush.start(); say(`Playing. The poster fills in over ${minutes(piece.end)}.`);
  const step = () => { if (playing !== me) return; const t = audio.currentTime - zero; paint({ time: Math.max(0, t), pop: 0.7 }); if (t >= piece.end) { halt(); say('That was the whole form.'); } else raf = requestAnimationFrame(step); };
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
  paint({ time: 0 }); rec.start(1000); run(() => { if (rec.state !== 'inactive') rec.stop(); });
};

// ---------- set the page up ----------
const button = (id, text) => { const b = document.createElement('button'); b.dataset.id = id; b.textContent = text; return b; };
for (const id of ['seed', ...LAYOUTS]) { const b = button(id, id === 'seed' ? 'Seed’s own' : LABEL[id]); b.onclick = () => { chosen = id === 'seed' ? null : id; show(); }; $('layouts').append(b); }
for (const [id, p] of Object.entries(PLACES)) { const b = button(id, ''), s = document.createElement('span'); s.textContent = p.name; b.append(document.createElement('canvas'), s); b.onclick = () => { go(seed, id); canvas.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; $('places').append(b); }
$('dice').onclick = () => go(1 + Math.floor(Math.random() * 9999));
$('back').onclick = () => { const p = past.pop(); if (p) { [seed, place] = p; show(); } };
$('seed').onchange = () => { const n = Number($('seed').value.replace(/\D/g, '')); if (n >= 1 && n <= 4294967295) go(n); else { $('seed').value = seed; say('A seed is a whole number from 1 up.'); } };
$('seed').onkeydown = (e) => { if (e.key === 'Enter') $('seed').blur(); };
function fromHash() { const [p, s, l] = location.hash.slice(1).split('-'); if (PLACES[p] && +s >= 1 && +s <= 4294967295) { place = p; seed = Math.floor(+s); chosen = LAYOUTS.includes(l) ? l : null; return true; } return false; }
addEventListener('hashchange', () => { if (fromHash()) show(); });
new ResizeObserver(size).observe(canvas);
if (!fromHash()) { place = 'tundra'; seed = 207; }
await document.fonts.load('640 150px Inter').catch(() => {});
show();
if (TYPE && canvas.captureStream) $('film').hidden = false;
