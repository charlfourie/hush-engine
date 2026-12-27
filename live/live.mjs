// Hush Live. The clock picks the day, the day picks the seed and the places, and the engine joins the
// music where it should be by now (start({ from })). So everyone hears the same piece and nothing is
// streamed. Before you press Listen the same composer runs without sound, to draw the page.
import { create } from '../dist/hush.mjs';
import { PLACES, SLOT, SLOTS, DAY, dayOf, optionsFor, timelineFor } from './schedule.mjs';
import { posterAt, Scene } from './poster.mjs';
import { paletteOf, css } from '../posters/draw.mjs';
import { TIPS, NOTES, READ, RINGS, COLOUR } from './notes.mjs';
import { visitStats, tracker, HOST } from './stats.mjs';
import { gapWatch } from './gaps.mjs';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), pc = (m) => ((m % 12) + 12) % 12;
const pretty = (n) => String(n).replace('#', '♯');
const STREAM = new URLSearchParams(location.search).has('stream'); // for a kiosk or an encoder: no controls, starts by itself
document.body.classList.toggle('stream', STREAM);
const stats = visitStats(location.hostname === HOST && !STREAM ? tracker() : () => {});
const placeName = () => PLACES[day.order[clamp(Math.floor((now() - day.start) / 1000 / SLOT), 0, SLOTS - 1)]].name;

// ---------- the clock everyone shares ----------
// A device's own clock is usually right to well under a second. If it is a couple of seconds out, take
// the server's, which is only given to the second.
let skew = 0;
const now = () => performance.timeOrigin + performance.now() + skew;
async function setClock() {
  try {
    const r = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date'));
    if (d) { const off = d + 500 - Date.now(); skew = Date.now() - (performance.timeOrigin + performance.now()) + (Math.abs(off) > 2000 ? off : 0); }
  } catch { /* offline: this device's clock will do */ }
}

// ---------- a silent audio context, for drawing the music before anyone listens ----------
function silentContext() {
  const param = { value: 0 }, t0 = performance.now();
  for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) param[k] = () => param;
  const node = { connect: (d) => d, disconnect() {}, start() {}, stop() {} };
  for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) node[k] = param;
  const ctx = { sampleRate: 100, state: 'running', destination: node, resume: async () => {}, get currentTime() { return (performance.now() - t0) / 1000; },
    createBuffer: (n, length) => { const d = new Float32Array(length); return { length, numberOfChannels: n, duration: length / 100, getChannelData: () => d }; } };
  for (const k of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'Delay', 'ChannelMerger', 'ChannelSplitter', 'Oscillator', 'BufferSource', 'StereoPanner']) ctx[`create${k}`] = () => ({ ...node });
  return ctx;
}

// ---------- what has been played, in seconds since the day began ----------
let day, tape;
const HISTORY = 2400; // longer than any place lasts, so everyone's poster began at the same moment
const newTape = () => ({ notes: [], loops: [], chords: [], phrases: [], marks: [], forms: [], places: [], tension: [], harmony: [] });
function listenTo(hush, T, at) {
  const keep = (event, list, also) => hush.on(event, (e) => T[list].push({ ...e, ...also?.(e), t: at(e.time) }));
  hush.on('bell', (e) => T.notes.push({ t: at(e.time), m: e.note, level: e.level }));
  hush.on('loop', (e) => T.loops.push({ t: at(e.time), m: e.note }));
  hush.on('transition', (e) => { if (e.stage === 'arrive') T.places.push({ t: at(e.time), place: e.to }); });
  keep('chord', 'chords'); keep('harmony', 'harmony'); keep('section', 'marks'); keep('form', 'forms');
  keep('phrase', 'phrases', () => ({ tempo: hush.state.tempo, beats: 2 * parseInt(hush.state.meter, 10) }));
  // the engine keeps its tension as state, not as an event: sampled at the top of every phrase
  hush.on('phrase', (e) => T.tension.push({ t: at(e.time), v: hush.state.tension ?? 0 }));
}
function trim(T, t) {
  for (const a of Object.values(T)) { const i = a.findIndex((e) => e.t >= t - HISTORY); if (i > 1) a.splice(0, i - 1); }
}

// ---------- a session: one engine, joined to one day ----------
// `audio` is the real context, or null for the silent one. Returns null if it was replaced while loading.
class Session {
  constructor(audio) {
    this.day = dayOf(now());
    this.audio = audio;
    this.ctx = audio || silentContext();
    this.gain = audio && audio.createGain();
    if (audio) { this.gain.gain.value = 0; this.gain.connect(out); }
    this.hush = create({ ...optionsFor(this.day), context: this.ctx, ...(audio ? { destination: this.gain, samples: new URL('../samples/', import.meta.url).href } : { autoUpdate: false, samples: false }), quality, volume: 0.7 });
    this.hush.setMix({ texture: 0 }); // the tape style's vinyl crackle: over a stream it only sounds like a fault
    this.tape = newTape();
  }
  /** The style playing now, and the next, loaded before the sound starts. */
  async load() {
    const i = Math.min(SLOTS - 1, Math.floor((now() - this.day.start) / 1000 / SLOT));
    await Promise.race([this.hush.preload([PLACES[this.day.order[i]].style]), new Promise((r) => setTimeout(r, 6000))]);
  }
  start() {
    const from = Math.max(0.001, (now() - this.day.start) / 1000);
    this.zero = this.ctx.currentTime - from; // the audio time at which the day began
    listenTo(this.hush, this.tape, (t) => t - this.zero);
    this.hush.on('skip', () => { this.lost = true; }); // the page slept: whoever slept rejoins
    const timeline = timelineFor(this.day);
    this.hush.start({ from, timeline, history: HISTORY });
    this.todo = timeline.filter(([at]) => at > from);
    if (this.gain) { const g = this.gain.gain, t = this.ctx.currentTime; g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + 2); }
  }
  /** Seconds into the day, by this engine's own clock. */
  get at() { return this.ctx.currentTime - this.zero; }
  tick() {
    while (this.todo.length && this.todo[0][0] <= this.at + 1.5) { const [at, fn] = this.todo.shift(); fn(this.hush, this.zero + at); }
    if (!this.audio) this.hush.update();
    trim(this.tape, this.at);
  }
  end(secs = 4) {
    if (this.gain) { const g = this.gain.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + secs); }
    setTimeout(() => { this.hush.dispose(); this.gain?.disconnect(); }, this.gain ? secs * 1000 + 200 : 0);
  }
}

let session = null, audio = null, out = null, analyser = null, listening = false, joining = false;
let volume = 0.7, quality = 'auto';
try { volume = clamp(parseFloat(localStorage.getItem('hush-live-volume')) || 0.7, 0, 1); } catch { /* private mode */ }

function swap(next) { const old = session; session = next; day = next.day; tape = next.tape; old?.end(); }
function preview() { const s = new Session(null); s.start(); swap(s); }
async function join() {
  if (joining) return;
  joining = true;
  try {
    const s = new Session(audio);
    await s.load();
    if (!listening) { s.hush.dispose(); return; }
    s.start(); swap(s);
  } finally { joining = false; }
}

async function listen() {
  if (listening) {
    listening = false; paintListen(); stats.stop(audio.currentTime, placeName());
    preview();
    const ctx = audio; setTimeout(() => { if (!listening) ctx.suspend(); }, 4500);
    return;
  }
  listening = true; say(''); paintListen('Tuning in');
  try {
    if (!audio) {
      // nothing here answers to a touch, so take a long buffer: it rides out moments when the computer is busy
      audio = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 0.1 });
      out = audio.createGain(); out.gain.value = volume ** 2 * 1.6;
      // the volume slider can lift a quiet place, so a limiter stands behind it
      const limit = audio.createDynamicsCompressor(); limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.15;
      analyser = audio.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.85;
      out.connect(limit); limit.connect(audio.destination); limit.connect(analyser);
      if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch { /* not allowed */ } }
    }
    await audio.resume();
    await join();
    if (listening) stats.play(audio.currentTime, placeName());
    if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: 'Hush Live', artist: 'Hush Engine' });
    paintListen();
  } catch (e) {
    console.error(e); listening = false; paintListen(); stats.failed(e);
    say('Sound could not start here.');
  }
}
function paintListen(busy) {
  document.body.classList.toggle('on', listening);
  $('listen').setAttribute('aria-pressed', listening);
  $('ltx').textContent = busy || (listening ? 'Stop' : 'Listen');
  $('lic').setAttribute('d', listening ? 'M2 2h8v8H2z' : 'M2 1l9 5-9 5z');
}

// Keep in step: a new day, a sleeping laptop, or an audio clock that has wandered from the wall clock.
function keepTime() {
  if (!session) return;
  session.tick();
  if (session.audio) stats.tick(audio.currentTime, placeName());
  if (joining || (session.audio && audio.state !== 'running')) return;
  const drift = session.at - (now() - session.day.start) / 1000;
  if (now() >= session.day.start + DAY * 1000 || session.lost || Math.abs(drift) > 0.4) { if (listening) join(); else preview(); }
}

// If the computer still can't keep up, the sound breaks into static. Browsers that count those gaps
// (playbackStats) get the engine's lighter sound: the same notes, with a shorter reverb.
const gaps = gapWatch();
function keepUp() {
  if (!listening || joining || !session?.audio || quality === 'low' || !audio.playbackStats) return;
  if (!gaps(audio.currentTime, audio.playbackStats.underrunEvents, session)) return;
  quality = 'low'; stats.gaps(placeName()); join();
}

// ---------- the picture ----------
// Two sheets, so a finished poster can fade into the next one, and a layer on top for what moves.
// The sheet is redrawn five times a second and the layer thirty, which leaves room for the sound.
const reduce = matchMedia('(prefers-reduced-motion: reduce)'), root = document.documentElement;
const sheets = [$('sheet-a'), $('sheet-b')], live = $('now'); let scene = null, front = 0;
function fit(el, most) {
  const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2, most / Math.max(w, h)), W = Math.round(w * r), H = Math.round(h * r), g = el.getContext('2d');
  if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
  g.setTransform(W / w, 0, 0, H / h, 0, 0);
  return g;
}
function drawSheet(t) {
  const p = posterAt(tape, day, t);
  if (scene?.id !== p.id) {
    const first = !scene; scene = new Scene(p, day.seed);
    if (!first) { document.body.classList.add('ready'); sheets[front].classList.remove('up'); front = 1 - front; }
    sheets[front].classList.add('up');
    root.style.setProperty('--ground', css(scene.P.ground)); root.style.setProperty('--ink', css(scene.P.ink));
    document.body.dataset.layout = scene.layout; root.style.colorScheme = scene.P.dark ? 'dark' : 'light';
    paintGuide();
  }
  const g = fit(sheets[front], 2560);
  scene.resize(innerWidth, innerHeight); scene.update(p, t); scene.base(g);
}
let wave = null, loudness = 0;
function level() {
  if (!listening || !analyser) return loudness = 0;
  wave ||= new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(wave);
  let sum = 0; for (const v of wave) sum += (v - 128) ** 2;
  return loudness += (clamp(Math.sqrt(sum / wave.length) / 14, 0, 1) - loudness) * 0.12;
}

// ---------- the few words ----------
const text = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const last = (a, t) => a.findLast((e) => e.t <= t);
const hm = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const CADENCE = { authentic: 'landing home', plagal: 'settling home', half: 'left hanging', deceptive: 'swerving away from home' };
const ROLE = { intro: 'Opening', statement: 'Statement', contrast: 'Contrast', return: 'Return', breakdown: 'Thinning out', swell: 'Swell', coda: 'Ending', moment: 'Still moment' };
function words(t) {
  const c = last(tape.chords, t), key = last(tape.harmony, t)?.key, far = c && key ? pc(c.root - key.root) : 0, p = scene.p;
  text($('place'), PLACES[scene.place].name);
  text($('key'), key ? `${pretty(key.name)} ${key.modeName}, ${CADENCE[c?.cadence] || (c?.colour ? 'borrowing from another key' : far === 0 ? 'at home' : far === 7 || far === 11 ? 'pulling towards home' : 'away from home')}` : ' ');
  const at = Math.max(0, p.sections.findLastIndex((s) => s.t <= t));
  text($('section'), ROLE[p.sections[at]?.role] || '');
  const slot = clamp(Math.floor(t / SLOT), 0, SLOTS - 1);
  text($('next'), slot + 1 < SLOTS ? `${PLACES[day.order[slot + 1]].name} at ${hm(day.start + (slot + 1) * SLOT * 1000)}` : `A new composer at ${hm(day.start + DAY * 1000)}`);
  const bar = $('form');
  while (bar.children.length < p.sections.length) bar.append(document.createElement('i'));
  while (bar.children.length > p.sections.length) bar.lastChild.remove();
  p.sections.forEach((s, i) => { const el = bar.children[i]; el.style.flexGrow = Math.max(0.1, s.end - s.t).toFixed(1); el.style.setProperty('--x', `${(clamp((t - s.t) / (s.end - s.t), 0, 1) * 100).toFixed(1)}%`); });
}
function say(s) { text($('msg'), s); }

// ---------- "How it works" ----------
const make = (tag, content, cls) => { const el = document.createElement(tag); if (cls) el.className = cls; el.append(...[content ?? ''].flat()); return el; };
const lesson = (id, words) => { const a = make('a', words); a.href = `learn.html#${id}`; a.target = '_blank'; a.onclick = () => stats.lesson(id); return a; };
function paintGuide() {
  if (!scene || $('guide').hidden) return;
  const [first, ...rows] = READ[scene.layout];
  if (scene.layout !== 'dunes' && PLACES[scene.place].loops) rows.push(RINGS);
  $('read').replaceChildren(make('p', first), ...[...rows, COLOUR].map(([a, b]) => make('p', [make('b', a), `: ${b}`])));
  $('print').href = `posters.html#${scene.place}-${day.seed}`;
  const slot = clamp(Math.floor((now() - day.start) / 1000 / SLOT), 0, SLOTS - 1);
  $('day').replaceChildren(...day.order.map((id, i) => [id, i]).slice(slot, slot + 8).map(([id, i]) => {
    const P = paletteOf({ place: id, key: PLACES[id].root, persona: session.hush.state.persona || { adventure: 0.5 } }), li = make('li', [make('span', i === slot ? 'Now' : hm(day.start + i * SLOT * 1000)), PLACES[id].name]);
    li.style.background = css(P.ground); li.style.color = css(P.ink); return li;
  }));
}
$('tips').append(...TIPS.map((tip) => {
  const d = make('details', [make('summary', tip.title), make('p', tip.now), make('p', tip.then), lesson(tip.lesson, 'Play with this idea in the lessons')]);
  d.ontoggle = () => { if (d.open) stats.read(tip.title); };
  return d;
}));
let noteI = Math.floor(Date.now() / 60000) % NOTES.length;
function turn(by) { noteI = (noteI + by + NOTES.length) % NOTES.length; const n = NOTES[noteI]; $('note').replaceChildren(make('b', n.year), make('p', n.text), lesson(n.lesson, 'Hear the idea')); }
$('older').onclick = () => turn(-1); $('newer').onclick = () => turn(1); turn(0);
function guide(open) {
  if (open === !$('guide').hidden) return;
  $('guide').hidden = !open; $('how').setAttribute('aria-expanded', open);
  if (open) { paintGuide(); $('shut').focus(); } else $('how').focus();
}
$('how').onclick = () => guide($('guide').hidden); $('shut').onclick = () => guide(false);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') guide(false); });

// ---------- left alone, the page is only the picture ----------
let idle = 0;
function awake() { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (listening && $('guide').hidden) document.body.classList.add('idle'); else awake(); }, 4000); }
for (const e of ['pointermove', 'pointerdown', 'keydown', 'focusin']) document.addEventListener(e, awake, { passive: true });
awake();
// full screen, and a screen that stays on while it is
let lock = null;
async function keepLit() { try { lock = document.fullscreenElement && document.visibilityState === 'visible' ? await navigator.wakeLock?.request('screen') : (lock?.release(), null); } catch { /* not allowed: the screen may dim */ } }
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {});
document.addEventListener('fullscreenchange', () => { text($('full'), document.fullscreenElement ? 'Leave full screen' : 'Full screen'); keepLit(); });

// ---------- run ----------
let frameAt = 0, sheetAt = -1e9;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!session || ts - frameAt < 31) return;
  frameAt = ts;
  // what is heard now, not what has been handed to the speakers
  const t = session.at - (session.audio ? clamp(audio.outputLatency || 0, 0, 0.5) : 0);
  if (ts - sheetAt > 195) { sheetAt = ts; drawSheet(t); words(t); }
  scene.over(fit(live, 2560), t, reduce.matches, level());
}
addEventListener('resize', () => { sheetAt = -1e9; });
$('vol').value = volume;
$('vol').oninput = (e) => { volume = +e.target.value; if (out) out.gain.setTargetAtTime(volume ** 2 * 1.6, audio.currentTime, 0.05); try { localStorage.setItem('hush-live-volume', volume); } catch { /* private mode */ } };
$('listen').onclick = listen;
addEventListener('pagehide', () => { if (listening && audio) stats.stop(audio.currentTime, placeName()); });
addEventListener('pageshow', (e) => { if (e.persisted && listening && audio) stats.play(audio.currentTime, placeName()); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (listening) audio?.resume(); keepTime(); } keepLit(); });

await setClock();
preview();
setInterval(keepTime, 250);
setInterval(keepUp, 1000);
requestAnimationFrame(frame);
if (STREAM) listen();
if (new URLSearchParams(location.search).has('test')) window.hushLive = { get session() { return session; }, get scene() { return scene; }, now };
