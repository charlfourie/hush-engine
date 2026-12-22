// Hush Live. The clock picks the day, the day picks the seed and the places, and the engine joins the
// music where it should be by now (start({ from })). So everyone hears the same piece and nothing is
// streamed. Before you press Listen the same composer runs without sound, to draw the page.
import { create, NOTE_NAMES } from '../dist/hush.mjs';
import { PLACES, SLOT, SLOTS, DAY, dayOf, optionsFor, timelineFor } from './schedule.mjs';
import { TIPS, NOTES } from './notes.mjs';
import { visitStats, tracker, HOST } from './stats.mjs';
import { gapWatch } from './gaps.mjs';

const $ = (id) => document.getElementById(id);
const css = getComputedStyle(document.documentElement), C = {};
for (const k of ['bg', 'panel', 'raised', 'line', 'fg', 'muted', 'faint', 'accent', 'key', 'chord', 'phrase', 'weather', 'tension', 'pulse', 'voice', 'over', 'ok']) C[k] = css.getPropertyValue(`--${k}`).trim();
C.drone = '#5b628f';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), pc = (m) => ((m % 12) + 12) % 12;
const pretty = (n) => String(n).replace('#', '♯');
const STREAM = new URLSearchParams(location.search).has('stream'); // for a kiosk or an encoder: no controls, starts by itself
document.body.classList.toggle('stream', STREAM);
const stats = visitStats(location.hostname === HOST && !STREAM ? tracker() : () => {});
const placeName = () => PLACES[day.order[clamp(Math.floor((now() - day.start) / 1000 / SLOT), 0, SLOTS - 1)]].name;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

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
const HISTORY = 1500;
const newTape = () => ({ notes: [], pads: [], drones: [], overs: [], marks: [], phrases: [], chords: [], forms: [], keys: [], weather: [], tension: [], entropy: [], log: [], harmony: [] });
const LOGGED = {
  chord: ['chord', C.chord, (e) => `${e.name}  ${e.notes.map((n) => pretty(NOTE_NAMES[pc(n)])).join(' ')}${e.cadence ? `  ${e.cadence} cadence` : ''}`],
  phrase: ['phrase', C.phrase, (e) => (e.rest ? 'rest' : e.played ? `${e.answer ? 'answer' : 'question'} [${e.degrees.join(' ')}]${e.recall ? `  ${e.recall}` : e.theme ? `  ${e.theme}` : ''}` : 'silence')],
  key: ['key', C.key, (e) => `${pretty(e.from)} to ${pretty(e.to)}${e.remaining ? `, ${e.remaining} to go` : ''}`],
  section: ['section', C.tension, (e) => `${e.role}${e.rest ? ', resting' : ''}`],
  form: ['form', C.tension, (e) => `${e.kind}: ${e.sections.map((s) => s.role).join(', ')}`],
  weather: ['weather', C.weather, (e) => `${e.value >= 0 ? 'opens' : 'closes'} to ${e.value.toFixed(2)}`],
  loop: ['loop', C.weather, (e) => `${name(e.note)} every ${e.period.toFixed(1)} s`],
  overtone: ['overtone', C.over, (e) => `harmonic ${e.harmonic}, ${e.frequency.toFixed(0)} Hz`],
  arc: ['arc', C.pulse, (e) => `${e.stage}${e.seconds ? `, ${Math.round(e.seconds)} s` : ''}`],
  drift: ['drift', C.phrase, (e) => (e.changed.length ? e.changed.map((c) => `motif ${c.letter}: ${c.how === 'new' ? 'replaced' : `a ${c.how} moved`}`).join(', ') : 'nothing moved')],
  transition: ['place', C.accent, (e) => (e.stage === 'start' ? `leaving for ${PLACES[e.to].name}, ${e.steps} key step${e.steps === 1 ? '' : 's'}` : `arrived at ${PLACES[e.to].name}`)],
};
const name = (m) => pretty(NOTE_NAMES[pc(Math.round(m))]) + (Math.floor(Math.round(m) / 12) - 1);

function listenTo(hush, T, at) {
  hush.on('bell', (e) => T.notes.push({ t: at(e.time), m: e.note, level: e.level, kind: 'voice' }));
  hush.on('pulse', (e) => T.notes.push({ t: at(e.time), m: e.note, level: 0.012, kind: 'pulse' }));
  hush.on('loop', (e) => T.notes.push({ t: at(e.time), m: e.note, level: 0.03, kind: 'weather' }));
  hush.on('chord', (e) => {
    const t = at(e.time);
    for (const p of T.pads) p.end = Math.min(p.end, t + 3);
    for (const m of e.notes) T.pads.push({ t, m, end: t + e.duration });
    T.chords.push({ ...e, t });
  });
  hush.on('drone', (e) => T.drones.push({ t: at(e.time), notes: e.notes }));
  hush.on('overtone', (e) => T.overs.push({ t: at(e.time), m: e.note }));
  hush.on('phrase', (e) => T.phrases.push({ ...e, t: at(e.time), tempo: hush.state.tempo, beats: 2 * parseInt(hush.state.meter, 10) }));
  hush.on('key', (e) => T.keys.push({ ...e, t: at(e.time) }));
  hush.on('harmony', (e) => T.harmony.push({ ...e, t: at(e.time) }));
  hush.on('section', (e) => T.marks.push({ ...e, t: at(e.time) }));
  hush.on('form', (e) => T.forms.push({ ...e, t: at(e.time) }));
  hush.on('weather', (e) => T.weather.push({ t: at(e.time), v: e.value }));
  for (const [ev, [label, colour, say]] of Object.entries(LOGGED)) hush.on(ev, (e) => T.log.push({ t: at(e.time), label, colour, text: say(e) }));
  // readings the engine keeps as state, not events: sampled at the top of every phrase
  hush.on('phrase', (e) => { const s = hush.state, t = at(e.time); T.tension.push({ t, v: s.tension ?? 0 }); if (s.entropy) T.entropy.push({ t, ...s.entropy }); });
}
function trim(T, t) {
  for (const k in T) { const a = T[k], keep = k === 'notes' ? 100 : HISTORY; let i = 0; while (i < a.length && (a[i].end ?? a[i].t) < t - keep) i++; if (i > 0 && !(i === a.length && a.length === 1)) a.splice(0, Math.min(i, a.length - 1)); }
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
    this.timers = [];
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

function swap(next) { const old = session; session = next; day = next.day; tape = next.tape; old?.end(); paintDay(); }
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
  listening = true; paintListen('Tuning in');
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
    $('sigtext').textContent = 'sound could not start here';
  }
}
function paintListen(busy) {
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

// ---------- drawing ----------
const cv = {};
function canvas(id) {
  const c = cv[id] ||= { el: $(id), g: $(id).getContext('2d') };
  const r = Math.min(2, devicePixelRatio || 1), w = c.el.clientWidth, h = c.el.clientHeight;
  if (c.w !== w || c.h !== h || c.r !== r) { c.w = w; c.h = h; c.r = r; c.el.width = Math.round(w * r); c.el.height = Math.round(h * r); }
  c.g.setTransform(r, 0, 0, r, 0, 0); c.g.clearRect(0, 0, w, h);
  return c;
}
const font = (g, size, weight = 400, mono = false) => { g.font = `${weight} ${size}px ${mono ? '"JetBrains Mono"' : 'Inter'}, sans-serif`; };
const last = (a, t) => { for (let i = a.length - 1; i >= 0; i--) if (a[i].t <= t) return a[i]; return null; };

const LO = 31, HI = 100, SPAN = 80, AHEAD = 1.1;
function drawScore(t) {
  const { g, w, h } = canvas('score'), top = 22, bot = 8;
  const x = (s) => w - (t + AHEAD - s) / SPAN * w, y = (m) => top + (HI - m) / (HI - LO) * (h - top - bot), px = (h - top - bot) / (HI - LO);
  // home, in every octave, moving with the key
  const hs = tape.harmony; g.lineWidth = 1;
  let i = Math.max(0, hs.findLastIndex((e) => e.t <= t - SPAN));
  for (; i < hs.length; i++) {
    const a = Math.max(0, x(hs[i].t)), b = i + 1 < hs.length ? x(hs[i + 1].t) : w;
    g.strokeStyle = C.line; g.beginPath();
    for (let m = LO + pc(hs[i].key.root - LO); m <= HI; m += 12) { const yy = Math.round(y(m)) + 0.5; g.moveTo(a, yy); g.lineTo(b, yy); }
    g.stroke();
  }
  // sections and keys
  font(g, 11);
  const rule = (s, label, colour, yy) => { const xx = Math.round(x(s)) + 0.5; g.strokeStyle = colour; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, h); g.stroke(); g.globalAlpha = 1; g.fillStyle = colour; g.fillText(label, xx + 5, yy); };
  for (const m of tape.marks) if (m.t > t - SPAN - 12 && m.t <= t) rule(m.t, m.role, C.tension, 14);
  for (const k of tape.keys) if (k.t > t - SPAN - 12 && k.t <= t && !k.remaining) rule(k.t, pretty(k.to), C.key, 28);
  // drone
  g.strokeStyle = C.drone; g.lineWidth = Math.max(2, px * 0.9); g.lineCap = 'round'; g.lineJoin = 'round';
  const ds = tape.drones, d0 = Math.max(0, ds.findLastIndex((e) => e.t <= t - SPAN));
  for (let v = 0; v < 3; v++) {
    g.beginPath();
    for (let k = d0; k < ds.length && ds[k].t <= t; k++) {
      const yy = y(clamp(ds[k].notes[v], LO, HI)), xx = x(ds[k].t);
      if (k === d0) g.moveTo(xx, yy); else { const py = y(clamp(ds[k - 1].notes[v], LO, HI)); g.lineTo(xx, py); g.lineTo(Math.min(x(k + 1 < ds.length ? Math.min(t, ds[k + 1].t) : t), xx + w * 5 / SPAN), yy); }
      if (k + 1 >= ds.length || ds[k + 1].t > t) g.lineTo(x(t), yy);
    }
    g.stroke();
  }
  // chords: swelling in and dying away, as the pads do
  g.fillStyle = C.key;
  for (const p of tape.pads) {
    if (p.end < t - SPAN || p.t > t) continue;
    const a = x(p.t), b = x(Math.min(p.end, t)), mid = clamp((t - p.t) / 4, 0.15, 1);
    g.globalAlpha = 0.5 * mid; g.beginPath(); g.roundRect(a, y(p.m) - px * 0.55, Math.max(2, b - a - 2), Math.max(3, px * 1.1), 2); g.fill();
  }
  g.globalAlpha = 1;
  // the harmonic voice
  const os = tape.overs, on = (session.hush.state.target.overtones || 0) > 0; g.strokeStyle = C.over; g.lineWidth = 1.5; g.globalAlpha = on ? 0.75 : 0.18; g.beginPath();
  for (let k = Math.max(0, os.findLastIndex((e) => e.t <= t - SPAN)), first = true; k < os.length && os[k].t <= t; k++) { const yy = y(clamp(os[k].m, LO, HI)); first ? g.moveTo(x(os[k].t), yy) : g.lineTo(x(os[k].t) + 4, yy); first = false; g.lineTo(k + 1 < os.length && os[k + 1].t <= t ? x(os[k + 1].t) : x(t), yy); }
  g.stroke(); g.globalAlpha = 1;
  // notes: a head, a tail as long as it rings, and a glow while it is new
  for (const n of tape.notes) {
    if (n.t > t || n.t < t - SPAN - 6) continue;
    const age = t - n.t, xx = x(n.t), yy = y(clamp(n.m, LO, HI)), c = C[n.kind], ring = n.kind === 'pulse' ? 0.4 : n.kind === 'weather' ? 6 : 3.2;
    const r = clamp(2 + n.level * 55, 2.2, 6), len = Math.min(age, ring) / SPAN * w;
    const tail = g.createLinearGradient(xx, 0, xx + ring / SPAN * w, 0); tail.addColorStop(0, c); tail.addColorStop(1, 'transparent');
    g.fillStyle = tail; g.globalAlpha = 0.55; g.fillRect(xx, yy - 1.25, len, 2.5);
    if (age < 1.6 && !reduce.matches) { g.fillStyle = c; g.globalAlpha = 0.28 * (1 - age / 1.6); g.beginPath(); g.arc(xx, yy, r + 5 + age * 9, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.arc(xx, yy, r, 0, 7); g.fill();
  }
  g.fillStyle = C.accent; g.fillRect(Math.round(x(t)), 0, 1, h);
}

const FIFTHS = Array.from({ length: 12 }, (_, i) => (i * 7) % 12);
function drawWheel(t) {
  const { g, w, h } = canvas('wheel'), hm = last(tape.harmony, t); if (!hm) return;
  const R = Math.min(w, h) / 2 - 24, cx = w / 2, cy = h / 2, target = session.hush.state.target;
  const at = (i) => [cx + R * Math.sin(i / 6 * Math.PI), cy - R * Math.cos(i / 6 * Math.PI)];
  const inKey = FIFTHS.map((p) => hm.key.scale.includes(p)), tones = hm.chord.tones;
  g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
  g.strokeStyle = C.key; g.lineWidth = 3; g.globalAlpha = 0.45;
  for (let i = 0; i < 12; i++) if (inKey[i] && inKey[(i + 1) % 12]) { const a = (i / 6 - 0.5) * Math.PI; g.beginPath(); g.arc(cx, cy, R, a, a + Math.PI / 6); g.stroke(); }
  // the chord sounding, as a shape between its notes
  const pts = FIFTHS.map((p, i) => [p, i]).filter(([p]) => tones.includes(p)).map(([, i]) => at(i));
  if (pts.length > 1) { g.globalAlpha = 0.09; g.fillStyle = C.chord; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); g.globalAlpha = 0.5; g.strokeStyle = C.chord; g.lineWidth = 1; g.stroke(); }
  g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle';
  FIFTHS.forEach((p, i) => {
    const [x, y] = at(i), home = p === hm.key.root, sounding = tones.includes(p), r = home ? 16 : 13;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = home ? C.key : inKey[i] ? '#23264a' : C.panel; g.fill();
    g.lineWidth = sounding ? 2 : 1; g.strokeStyle = sounding ? C.chord : inKey[i] ? C.key : C.line; g.stroke();
    if (NOTE_NAMES[p] === target.key && !home) { g.setLineDash([3, 3]); g.strokeStyle = C.pulse; g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.stroke(); g.setLineDash([]); }
    font(g, home ? 13 : 11.5, home ? 600 : 500); g.fillStyle = home ? C.bg : inKey[i] ? C.fg : C.faint; g.fillText(pretty(NOTE_NAMES[p]), x, y + 0.5);
  });
  if (R > 60) { font(g, 20, 600); g.fillStyle = C.fg; g.fillText(pretty(hm.key.name), cx, cy - 8); font(g, 12); g.fillStyle = C.muted; g.fillText(hm.key.modeName, cx, cy + 12); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}

function drawForm(t) {
  const { g, w, h } = canvas('form'), f = last(tape.forms, t); if (!f) return;
  const total = f.sections.reduce((a, s) => a + s.phrases, 0), ps = tape.phrases.filter((p) => p.t >= f.t - 0.01 && p.t <= t), cur = ps[ps.length - 1];
  const len = cur ? cur.beats * 60 / cur.tempo : 8, pos = cur ? ps.length - 1 + clamp((t - cur.t) / len, 0, 1) : 0;
  const x = (p) => 10 + p / total * (w - 20), y0 = 30, y = (v) => h - 10 - v * (h - y0 - 16);
  let p0 = 0;
  font(g, 11.5, 500);
  for (const s of f.sections) {
    const a = x(p0), b = x(p0 + s.phrases), here = pos >= p0 && pos < p0 + s.phrases, storm = s.role === 'swell' || s.role === 'contrast';
    g.fillStyle = C.tension; g.globalAlpha = here ? 0.2 : storm ? 0.1 : 0.05; g.beginPath(); g.roundRect(a + 1, 8, b - a - 2, h - 16, 5); g.fill();
    g.globalAlpha = 1; g.fillStyle = here ? C.fg : C.muted;
    if (g.measureText(s.role).width < b - a - 12) g.fillText(s.role, a + 8, 24);
    p0 += s.phrases;
  }
  // tension so far, phrase by phrase
  const ts = tape.tension.filter((e) => e.t >= f.t - 0.01 && e.t <= t);
  if (ts.length) {
    const pts = ts.map((e, i) => [x(i), y(e.v)]); pts.push([x(pos), y(ts[ts.length - 1].v)]);
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.strokeStyle = C.tension; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    g.lineTo(x(pos), h - 8); g.lineTo(x(0), h - 8); g.globalAlpha = 0.14; g.fillStyle = C.tension; g.fill(); g.globalAlpha = 1;
    const e = pts[pts.length - 1]; g.beginPath(); g.arc(e[0], e[1], 4, 0, 7); g.fill();
  }
  $('formname').textContent = `${f.kind}, phrase ${Math.min(total, Math.floor(pos) + 1)} of ${total}`;
}

function drawPhrase(t) {
  const { g, w, h } = canvas('phrase'), ph = tape.phrases.filter((p) => p.t <= t && p.played && p.degrees.length).slice(-2);
  if (!ph.length) return;
  // the last two phrases side by side, so a question and its answer can be compared
  const all = ph.flatMap((p) => p.degrees), lo = Math.min(...all, 0), hi = Math.max(...all, 7), y = (d) => h - 14 - (d - lo) / (hi - lo || 1) * (h - 30), half = w / 2;
  g.strokeStyle = C.line; g.lineWidth = 1;
  for (let d = Math.ceil(lo / 7) * 7; d <= hi; d += 7) { g.beginPath(); g.moveTo(8, y(d)); g.lineTo(w - 8, y(d)); g.stroke(); }
  ph.forEach((p, i) => {
    const o = ph.length === 1 ? half : i * half, n = p.degrees.length, x = (k) => o + 18 + (n === 1 ? 0 : k / (n - 1) * (half - 36)), age = i === ph.length - 1 ? 1 : 0.4;
    g.globalAlpha = age; g.strokeStyle = g.fillStyle = C.phrase; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    p.degrees.forEach((d, k) => (k ? g.lineTo(x(k), y(d)) : g.moveTo(x(k), y(d)))); g.stroke();
    p.degrees.forEach((d, k) => { g.beginPath(); g.arc(x(k), y(d), 3.5, 0, 7); g.fill(); });
    g.globalAlpha = 1;
  });
  const p = ph[ph.length - 1], how = p.recall || p.theme;
  $('phrasekind').textContent = (p.answer ? 'answer' : 'question') + (how ? `, ${how}` : p.motif ? ', motif' : '');
}

function drawEntropy(t) {
  const { g, w, h } = canvas('entropy'), e = last(tape.entropy, t), y = 9;
  g.fillStyle = C.raised; g.beginPath(); g.roundRect(0, y, w, 6, 3); g.fill();
  font(g, 11); g.fillStyle = C.faint; g.fillText('orderly', 0, h - 4); g.textAlign = 'right'; g.fillText('surprising', w, h - 4); g.textAlign = 'left';
  if (!e) { $('bits').textContent = 'listening'; return; }
  const x = (v) => clamp(v / 3, 0, 1) * w;
  g.fillStyle = C.tension; g.beginPath(); g.roundRect(0, y, Math.max(6, x(e.now)), 6, 3); g.fill();
  g.fillStyle = C.fg; g.fillRect(clamp(x(e.want) - 1, 0, w - 2), y - 5, 2, 16);
  $('bits').textContent = `${e.now.toFixed(2)} bits`;
}

function drawWeather(t) {
  const { g, w, h } = canvas('weather'), W = 900, x = (s) => w - (t - s) / W * w, y = (v) => h / 2 - v * (h / 2 - 9);
  g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  const ws = tape.weather.filter((e) => e.t > t - W - 120 && e.t <= t); if (!ws.length) return;
  g.strokeStyle = C.weather; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
  ws.forEach((e, i) => { if (!i) g.moveTo(x(e.t), y(e.v)); else { const p = ws[i - 1], mid = (x(p.t) + x(e.t)) / 2; g.bezierCurveTo(mid, y(p.v), mid, y(e.v), x(e.t), y(e.v)); } });
  const v = ws[ws.length - 1].v; g.lineTo(w, y(v)); g.stroke();
  $('wtext').textContent = Math.abs(v) < 0.2 ? 'still' : v > 0 ? 'opening: brighter, wider' : 'closing: darker, narrower';
}

let bins = null;
function drawSignal() {
  const { g, w, h } = canvas('signal');
  if (!listening || !analyser) { g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h - 12); g.lineTo(w, h - 12); g.stroke(); if (!$('sigtext').textContent.startsWith('sound')) $('sigtext').textContent = 'press Listen'; return; }
  bins ||= new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(bins);
  const n = Math.max(16, Math.floor(w / 6)), f0 = 40, f1 = 9000, hz = audio.sampleRate / analyser.fftSize; g.fillStyle = C.ok;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(f0 * (f1 / f0) ** (i / n) / hz), b = Math.max(a + 1, Math.floor(f0 * (f1 / f0) ** ((i + 1) / n) / hz)); let v = 0;
    for (let k = a; k < b; k++) v = Math.max(v, bins[k]);
    const y = v / 255 * (h - 16); g.globalAlpha = 0.3 + 0.7 * v / 255; g.fillRect(i * (w / n), h - 8 - y, w / n - 2, y + 1);
  }
  g.globalAlpha = 1; $('sigtext').textContent = '40 Hz to 9 kHz';
}

// ---------- words and numbers ----------
const text = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
const TRAITS = [['swing', 'Swing', 0.4], ['rubato', 'Rubato', 1], ['adventure', 'Adventure', 1], ['answer', 'Answering', 1], ['space', 'Silence', 1]];
const LAYER = { drone: ['Drone', C.drone], pad: ['Chords', C.key], bells: ['Melody', C.voice], wind: ['Wind', C.faint], pulse: ['Arpeggio', C.pulse], texture: ['Vinyl', C.faint], loops: ['Tape loops', C.weather], overtones: ['Harmonics', C.over], motion: ['Motion', C.faint], blips: ['Blips', C.faint] };
function bars(el, rows) {
  while (el.children.length < rows.length) { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = '<span></span><u><i></i></u>'; el.append(r); }
  while (el.children.length > rows.length) el.lastChild.remove();
  rows.forEach(([label, v, colour, off], i) => { const r = el.children[i]; if (r.firstChild.textContent !== label) r.firstChild.textContent = label; const b = r.querySelector('i'); b.style.width = `${Math.round(clamp(v, 0, 1) * 100)}%`; b.style.background = colour; r.classList.toggle('off', !!off); });
}
const hm = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function words(t) {
  const s = session.hush.state, slot = clamp(Math.floor(t / SLOT), 0, SLOTS - 1), arrived = last(tape.harmony, t);
  text('place', PLACES[day.order[slot]].name);
  text('next', slot + 1 < SLOTS ? `${PLACES[day.order[slot + 1]].name} at ${hm(day.start + (slot + 1) * SLOT * 1000)}` : `a new composer at ${hm(day.start + DAY * 1000)}`);
  text('clock', `${new Date(day.start + t * 1000).toISOString().slice(11, 19)} UTC`);
  if (arrived) text('key', `${s.tempo} bpm, ${s.meter}`);
  text('seed', String(day.seed));
  if (s.persona) bars($('persona'), TRAITS.map(([k, label, max]) => [label, s.persona[k] / max, C.phrase]));
  const c = last(tape.chords, t);
  if (c) {
    text('chord', c.name || '–'); text('chordnotes', c.notes.map(name).join('  '));
    text('chordkind', c.progression || (c.colour ? 'borrowed' : ''));
    const far = arrived ? pc(arrived.chord.root - arrived.key.root) : 0;
    text('chordrole', c.cadence ? { authentic: 'Cadence: lands home', plagal: 'Cadence: settles home', half: 'Cadence: left hanging', deceptive: 'Cadence: swerves away' }[c.cadence] : c.colour ? 'Borrowed from outside the key' : far === 0 ? 'At home' : far === 7 || far === 11 ? 'Pulling towards home' : 'Away from home');
  }
  const { sounding, back, budget } = s.layers;
  bars($('layers'), sounding.map((k, i) => [LAYER[k][0], back.includes(k) ? 0.2 : 1 - i * 0.12, LAYER[k][1], back.includes(k)]));
  text('budget', `${sounding.length - back.length} up, ${back.length} back (limit ${budget})`);
  const p = tape.phrases.filter((e) => e.t <= t).pop();
  if (p) { const b = Math.min(p.beats - 1, Math.floor((t - p.t) * p.tempo / 60)), bar = p.beats / 2; text('beat', `bar ${Math.floor(b / bar) + 1} of 2, beat ${b % bar + 1}`); }
  const v = session.hush.stats.voices; text('stats', `${v} note${v === 1 ? '' : 's'} ringing`);
  const log = tape.log.filter((e) => e.t <= t).slice(-12).reverse(), key = log[0] && `${log[0].t}${log[0].label}`;
  if ($('log').dataset.k !== key) {
    $('log').dataset.k = key || '';
    $('log').replaceChildren(...log.map((e) => { const li = document.createElement('li'), a = document.createElement('time'), b = document.createElement('b'), d = document.createElement('span'); a.textContent = new Date(day.start + e.t * 1000).toISOString().slice(11, 19); b.textContent = e.label; b.style.setProperty('--c', e.colour); d.textContent = e.text; li.append(a, b, d); return li; }));
  }
  const nowEl = $('day').children[slot]; if (nowEl) nowEl.style.setProperty('--x', `${((t / SLOT) % 1) * 100}%`);
  if (slot !== paintDay.slot) paintDay();
}
function paintDay() {
  const slot = clamp(Math.floor((now() - day.start) / 1000 / SLOT), 0, SLOTS - 1); paintDay.slot = slot;
  $('day').replaceChildren(...day.order.map((id, i) => { const b = document.createElement('button'), label = `${hm(day.start + i * SLOT * 1000)} ${PLACES[id].name}`; b.className = i < slot ? 'past' : i === slot ? 'now' : ''; b.title = label; b.setAttribute('aria-label', label); if (i === slot) b.setAttribute('aria-current', 'time'); b.onclick = () => showTip(b, { title: PLACES[id].name, now: i < slot ? `Played from ${hm(day.start + i * SLOT * 1000)}.` : i === slot ? `Playing until ${hm(day.start + (i + 1) * SLOT * 1000)}.` : `Coming up at ${hm(day.start + i * SLOT * 1000)}.`, then: `${pretty(PLACES[id].root)} ${{ dorian: 'Dorian', lydian: 'Lydian', aeolian: 'Aeolian', ionian: 'Ionian', majpenta: 'major pentatonic' }[PLACES[id].mode]}, ${PLACES[id].tempo} beats a minute. The day holds 48 places, in an order drawn from its date.` }); b.append(document.createElement('i')); return b; }));
}

// ---------- tooltips ----------
const tip = $('tip'); let tipFor = null, hoverTimer = 0;
function showTip(el, content, colour) {
  hideTip(); tipFor = el; el.setAttribute('aria-expanded', 'true');
  tip.style.setProperty('--c', colour || C.accent);
  const h = document.createElement('h2'), a = document.createElement('p'), b = document.createElement('p'); h.textContent = content.title; a.textContent = content.now; b.textContent = content.then;
  tip.replaceChildren(h, a, b);
  if (content.lesson) { const l = document.createElement('a'); l.href = `learn.html#${content.lesson}`; l.target = '_blank'; l.textContent = 'Play with this idea in the lessons'; tip.append(l); }
  tip.hidden = false;
  const r = el.getBoundingClientRect(), W = tip.offsetWidth, H = tip.offsetHeight;
  tip.style.left = `${clamp(r.left, 12, innerWidth - W - 12)}px`;
  tip.style.top = `${r.bottom + H + 14 < innerHeight ? r.bottom + 6 : Math.max(12, r.top - H - 6)}px`;
}
function hideTip() { clearTimeout(hoverTimer); if (tipFor) tipFor.setAttribute('aria-expanded', 'false'); tipFor = null; tip.hidden = true; }
const holdOrHide = () => { clearTimeout(hoverTimer); hoverTimer = setTimeout(hideTip, 250); };
for (const el of document.querySelectorAll('[data-tip]')) {
  const open = () => showTip(el, TIPS[el.dataset.tip], getComputedStyle(el).getPropertyValue('--c')), hover = matchMedia('(hover: hover)');
  let pinned = false; // a click keeps it open; a hover lets go again
  el.setAttribute('aria-expanded', 'false'); el.setAttribute('aria-controls', 'tip');
  if (el.classList.contains('ch')) el.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 7.2v4M8 4.6v.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>');
  el.addEventListener('click', () => { if (tipFor === el && pinned) { pinned = false; hideTip(); } else { open(); pinned = true; stats.read(TIPS[el.dataset.tip].title); } });
  el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse' || !hover.matches) return; clearTimeout(hoverTimer); if (tipFor === el) return; hoverTimer = setTimeout(() => { open(); pinned = false; }, 350); });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; if (tipFor === el && pinned) return; holdOrHide(); });
}
tip.addEventListener('pointerenter', () => clearTimeout(hoverTimer));
tip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') holdOrHide(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const el = tipFor; hideTip(); el?.focus(); } });
document.addEventListener('pointerdown', (e) => { if (tipFor && !tip.contains(e.target) && !tipFor.contains(e.target)) hideTip(); });
addEventListener('resize', hideTip);

// ---------- the notes along the bottom ----------
// The history runs in order; a note tied to something the music has just done takes its turn next.
const HOLD = 24000, story = NOTES.filter((n) => n.year !== 'Just now');
let noteI = Math.floor(Date.now() / HOLD) % story.length, noteAt = 0, seen = 0; const told = new Map();
function showNote(n) { text('nyear', n.year); text('ntext', n.text); $('nlink').href = `learn.html#${n.lesson}`; noteAt = performance.now(); if (n.on) told.set(n.on, performance.now()); }
function turn(d) { noteI = (noteI + d + story.length) % story.length; showNote(story[noteI]); }
function just(t) {
  const since = (a, f = () => true) => a.some((e) => e.t > seen && e.t <= t && f(e)), hit = {
    recall: since(tape.phrases, (p) => p.recall && p.played), deceptive: since(tape.chords, (c) => c.cadence === 'deceptive'), key: since(tape.keys),
    form: since(tape.forms), moments: since(tape.forms, (f) => f.kind === 'moments'), storm: since(tape.marks, (m) => m.role === 'swell' || m.role === 'contrast'),
    cadence: since(tape.chords, (c) => c.cadence === 'authentic' || c.cadence === 'plagal'), loop: since(tape.notes, (n) => n.kind === 'weather'),
  };
  if (performance.now() - noteAt < 12000) return; // let the last one be read; what happened meanwhile still counts
  const n = NOTES.find((x) => x.on && hit[x.on] && performance.now() - (told.get(x.on) ?? -1e9) > 300000);
  seen = t;
  if (n) showNote(n); else if (performance.now() - noteAt > HOLD) turn(1);
}
document.addEventListener('click', (e) => { const a = e.target.closest?.('#tip a, #nlink'); if (a) stats.lesson(a.hash.slice(1)); });
$('nprev').onclick = () => turn(-1); $('nnext').onclick = () => turn(1);

// ---------- run ----------
let frameAt = 0, slowAt = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!session || ts - frameAt < 31) return; // thirty a second is plenty, and leaves room for the sound
  frameAt = ts;
  // what is heard now, not what has been handed to the speakers
  const t = session.at - (session.audio ? clamp(audio.outputLatency || 0, 0, 0.5) : 0);
  drawScore(t); drawSignal();
  if (ts - slowAt > 240) { slowAt = ts; words(t); drawWheel(t); drawForm(t); drawPhrase(t); drawEntropy(t); drawWeather(t); just(t); }
}
$('vol').value = volume;
$('vol').oninput = (e) => { volume = +e.target.value; if (out) out.gain.setTargetAtTime(volume ** 2 * 1.6, audio.currentTime, 0.05); try { localStorage.setItem('hush-live-volume', volume); } catch { /* private mode */ } };
$('listen').onclick = listen;
addEventListener('pagehide', () => { if (listening && audio) stats.stop(audio.currentTime, placeName()); });
addEventListener('pageshow', (e) => { if (e.persisted && listening && audio) stats.play(audio.currentTime, placeName()); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (listening) audio?.resume(); keepTime(); } });

await setClock();
preview(); seen = session.at; showNote(story[noteI]);
setInterval(keepTime, 250);
setInterval(keepUp, 1000);
requestAnimationFrame(frame);
if (STREAM) listen();
if (new URLSearchParams(location.search).has('test')) window.hushLive = { get session() { return session; }, now };
