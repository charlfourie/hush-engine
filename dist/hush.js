/*! Hush Engine 0.1.0 · MIT · https://github.com/charlfourie/hush-engine */
(function (global) {
'use strict';
/*
 * Hush Engine: generative ambient music for the browser and games.
 *
 * A small modular synth on the Web Audio API. Nothing is pre-recorded: every note
 * is chosen live from a seeded random walk over the current scale, so the music
 * never loops, but each place always sounds like itself.
 *
 * Layers (all feed a shared reverb and a tempo-synced ping-pong delay, then a soft compressor):
 *   drone   3 detuned voices through a slowly swept low-pass, drifting between voicings
 *   pad     4-note chords, slow attack and release, overlapping every 18–28 s
 *   bells   sparse 2-operator FM bells walking the scale, mostly sent to the delay
 *   wind    looped noise through drifting band-pass filters
 *   motion  a low pulsing hum, faded in while something is travelling
 *   blips   faint two-tone beacons, only when up close
 *
 * Changes are made the way a musician would make them:
 *   key and mode move one note at a time, by the shortest path around the circle of
 *   fifths and the ladder of modes, so every step shares all its notes but one;
 *   pad notes that no longer fit are faded out; tempo eases in a few percent per beat;
 *   echoes cross-fade to the new tempo instead of warping in pitch.
 *
 * MIT licence. https://github.com/charlfourie/hush-engine
 */

const VERSION = '0.1.0';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pc = (m) => ((m % 12) + 12) % 12;
function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Calm, consonant scales, as semitones above the root, from brightest to darkest. A place can also pass its own array. */
const SCALES = {
  lydian: [0, 2, 4, 6, 7, 9, 11],
  ionian: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  majpenta: [0, 2, 4, 7, 9],
  minpenta: [0, 3, 5, 7, 10],
};
const MODE_NAMES = { ionian: 'major', lydian: 'Lydian', mixolydian: 'Mixolydian', dorian: 'Dorian', aeolian: 'Aeolian', majpenta: 'major pentatonic', minpenta: 'minor pentatonic' };
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const NOTE_INDEX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/**
 * Ready-made sets of places. A place is { name, root, mode, bright, density, noise, space, tempo }:
 *   root     the key, as a note name ('D', 'F#', 'Bb') or semitones above C
 *   mode     a name from SCALES, or an array of semitones
 *   bright   0–1, from muffled to glassy                  (default 0.45)
 *   density  0–1, how often the bells ring                (default 0.25)
 *   noise    0–1, how much wind                           (default 0.35)
 *   space    0–1, how much reverb                         (default 0.85)
 *   tempo    beats per minute; the echoes follow it       (default 50)
 */
const PRESETS = {
  hush: {
    dawn:    { name: 'Dawn',     root: 'G', mode: 'lydian',   bright: 0.55, density: 0.22, noise: 0.35 },
    harbour: { name: 'Harbour',  root: 'D', mode: 'dorian',   bright: 0.45, density: 0.30, noise: 0.30 },
    meadow:  { name: 'Meadow',   root: 'A', mode: 'majpenta', bright: 0.55, density: 0.28, noise: 0.25 },
    deepsea: { name: 'Deep sea', root: 'E', mode: 'aeolian',  bright: 0.30, density: 0.20, noise: 0.45 },
    tundra:  { name: 'Tundra',   root: 'B', mode: 'minpenta', bright: 0.40, density: 0.18, noise: 0.55 },
  },
  // The regions of The Charted Dark, the game the engine was first written for.
  chartedDark: {
    deep:      { name: 'Deep dark',          root: 'G', mode: 'lydian',   bright: 0.50, density: 0.18, noise: 0.55 },
    halvard:   { name: 'Halvard Collective', root: 'D', mode: 'dorian',   bright: 0.45, density: 0.30, noise: 0.30 },
    kell:      { name: 'Kell Compact',       root: 'A', mode: 'majpenta', bright: 0.55, density: 0.28, noise: 0.25 },
    blacktide: { name: 'Black Tide',         root: 'E', mode: 'aeolian',  bright: 0.30, density: 0.20, noise: 0.45 },
    unclaimed: { name: 'Unclaimed space',    root: 'B', mode: 'minpenta', bright: 0.40, density: 0.20, noise: 0.40 },
  },
};

const LAYERS = ['drone', 'pad', 'bells', 'wind', 'motion', 'blips'];
const TEMPO_RANGE = [30, 120];

function rootOf(r, id) {
  if (typeof r === 'number' && Number.isFinite(r)) return pc(Math.round(r));
  const k = typeof r === 'string' ? r.trim().replace('♯', '#').replace('♭', 'b') : r;
  if (typeof k === 'string' && k in NOTE_INDEX) return NOTE_INDEX[k];
  throw new TypeError(`Hush Engine: ${id} has an unknown key ${JSON.stringify(r)}. Use a note name like 'D' or 'F#', or 0–11.`);
}
function scaleOf(m, id) {
  if (Array.isArray(m)) {
    const s = [...new Set(m.map((x) => pc(Math.round(x))))].sort((a, b) => a - b);
    if (!s.includes(0) || s.length < 3) throw new TypeError(`Hush Engine: ${id} needs a scale with the root (0) and at least three notes.`);
    return { scale: s, mode: s.join(','), modeName: 'custom scale' };
  }
  const name = m ?? 'dorian';
  if (!SCALES[name]) throw new TypeError(`Hush Engine: ${id} has an unknown mode "${m}". Use one of ${Object.keys(SCALES).join(', ')}, or an array of semitones.`);
  return { scale: SCALES[name], mode: name, modeName: MODE_NAMES[name] };
}
function num(id, k, v, lo = 0, hi = 1) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`Hush Engine: ${id}.${k} must be a number from ${lo} to ${hi}.`);
  return clamp(v, lo, hi);
}

/** Check and normalise a place definition. Throws a readable error on a mistake. */
function definePlace(id, p) {
  const who = `place "${id}"`;
  if (!p || typeof p !== 'object') throw new TypeError(`Hush Engine: ${who} must be an object.`);
  return {
    id, name: p.name || id,
    root: rootOf(p.root ?? 'D', who), ...scaleOf(p.mode, who),
    bright: num(who, 'bright', p.bright ?? 0.45), density: num(who, 'density', p.density ?? 0.25),
    noise: num(who, 'noise', p.noise ?? 0.35), space: num(who, 'space', p.space ?? 0.85),
    tempo: num(who, 'tempo', p.tempo ?? 50, ...TEMPO_RANGE),
  };
}

const bits = (root, scale) => scale.reduce((b, iv) => b | (1 << pc(root + iv)), 0);
const popcount = (x) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };

/**
 * The gentlest route from one key and mode to another: a list of [root, mode] steps where
 * each step changes at most one note (or adds or drops one), and the root only moves by a
 * fifth or a fourth, or to a relative key that shares every note. Exported for tests and tools.
 */
function modulationPath(from, to) {
  const states = [];
  for (let r = 0; r < 12; r++) for (const [mode, scale] of Object.entries(SCALES)) states.push({ root: r, mode, scale });
  const key = (s) => s.root + '|' + s.mode;
  const goal = { root: to.root, mode: to.mode, scale: to.scale };
  if (!states.some((s) => key(s) === key(goal))) states.push(goal);
  const start = { root: from.root, mode: from.mode, scale: from.scale };
  if (key(start) === key(goal)) return [];
  if (!states.some((s) => key(s) === key(start))) states.push(start);
  const B = new Map(states.map((s) => [key(s), bits(s.root, s.scale)]));
  const near = (a, b) => {
    const d = popcount(B.get(key(a)) ^ B.get(key(b)));
    if (d > 2) return false;
    const step = pc(b.root - a.root);
    return step === 0 || step === 5 || step === 7 || d === 0;
  };
  // Breadth-first: fewest steps. Among equals, the order of SCALES (bright to dark) keeps routes tidy.
  const prev = new Map([[key(start), null]]);
  let frontier = [start];
  while (frontier.length && !prev.has(key(goal))) {
    const next = [];
    for (const a of frontier) for (const b of states) {
      if (prev.has(key(b)) || !near(a, b)) continue;
      prev.set(key(b), a); next.push(b);
    }
    frontier = next;
  }
  if (!prev.has(key(goal))) return [goal]; // nothing gentler exists: go straight there
  const path = [];
  for (let s = goal; s && key(s) !== key(start); s = prev.get(key(s))) path.unshift({ root: s.root, mode: s.mode, scale: s.scale });
  return path;
}

function impulse(ctx, seconds, rnd) {
  const len = (ctx.sampleRate * seconds) | 0;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      lp += (rnd() * 2 - 1 - lp) * (0.85 - 0.8 * k); // darkens as it decays
      d[i] = lp * Math.pow(1 - k, 2.2);
    }
  }
  return buf;
}
function noiseBuffer(ctx, seconds, rnd) {
  const len = (ctx.sampleRate * seconds) | 0;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) { lp += (rnd() * 2 - 1 - lp) * 0.25; d[i] = lp * 2.5; }
  return buf;
}

/**
 * Create an engine. Options:
 *   seed         number; the same seed and the same calls give the same music
 *   places       { id: place } (default PRESETS.hush)
 *   place        starting place id (default: the first)
 *   volume       0–1 (default 0.5)
 *   mix          per-layer levels, 0–2 each (default 1)
 *   context      an AudioContext to play in (default: a new one, created on start)
 *   destination  an AudioNode to connect to (default: context.destination), e.g. your game's music bus
 *   autoUpdate   false to drive the engine yourself with update() from your game loop (default true)
 *   settle       seconds a new scene must hold before the music follows (default 2.5)
 *   minGap       minimum seconds between scene changes (default 4)
 *   keyStep      seconds between the one-note steps of a key or mode change (default 3)
 */
function create(opts = {}) {
  const seed = (opts.seed >>> 0) || 1;
  const P = {};
  for (const [id, p] of Object.entries(opts.places || PRESETS.hush)) P[id] = definePlace(id, p);
  if (!Object.keys(P).length) throw new TypeError('Hush Engine: give at least one place.');
  const SETTLE = opts.settle ?? 2.5, MIN_GAP = opts.minGap ?? 4, KEY_STEP = opts.keyStep ?? 3;
  const AUTO = opts.autoUpdate !== false;
  const R = mulberry(seed);
  let ctx = opts.context || null;
  const ownCtx = !opts.context;
  let N = null, running = false, timer = null, analyser = null, disposed = false;
  const startPlace = opts.place ?? Object.keys(P)[0];
  if (!P[startPlace]) throw new TypeError(`Hush Engine: unknown starting place "${startPlace}".`);

  // scene: where the listener is. over: explicit overrides from setMood(). T: the target mood.
  let scene = { place: startPlace, tint: 0, motion: false, near: false };
  let over = {};
  let T = target(scene, over), sceneKey = keyOf(scene, over);
  // H: the harmony actually sounding, which walks towards T one note at a time.
  let H = { root: T.root, mode: T.mode, scale: T.scale, modeName: T.modeName };
  let route = [], keyNext = 0;
  // Tempo: seconds per step (an eighth note), easing towards the target.
  let stepLen = 30 / T.tempo;
  let vol = clamp(opts.volume ?? 0.5, 0, 1);
  const mix = Object.fromEntries(LAYERS.map((k) => [k, clamp(opts.mix?.[k] ?? 1, 0, 2)]));
  let nextT = 0, padNext = 0, lastPad = -99, droneRoot = 36 + H.root;
  // The composer: meter, phrases, motifs, a simple harmonic rhythm and a form (see compose()).
  let stepNo = 0, phraseNo = -1, plan = [], chordDeg = 0, homeNext = true;
  const motifs = {};
  let pending = null, pendingAt = 0, lastApply = -99, droneNext = 0, revoiceNext = 0, tmpl = [0, 7, 12];
  const padVoices = [];
  const listeners = {};
  const emit = (ev, data) => { (listeners[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { setTimeout(() => { throw e; }); } }); };

  function target(s, o) {
    const p = P[s.place];
    const root = o.key != null ? rootOf(o.key, 'setMood key') : p.root;
    const sc = o.mode != null ? scaleOf(o.mode, 'setMood mode') : { scale: p.scale, mode: p.mode, modeName: p.modeName };
    return {
      root, ...sc,
      bright: clamp((o.bright ?? p.bright) + (s.tint || 0) * 0.12, 0.1, 0.9),
      density: (o.density ?? p.density) * (s.motion ? 0.8 : 1),
      noise: o.noise ?? p.noise, space: o.space ?? p.space,
      tempo: o.tempo ?? p.tempo,
      blips: s.near ? 1 : 0, engine: s.motion ? 1 : 0,
      label: p.name,
    };
  }
  function keyOf(s, o) { return JSON.stringify([s.place, (+s.tint || 0).toFixed(2), s.motion ? 1 : 0, o]); }

  const scaleNotes = (lo, hi) => {
    const out = [];
    for (let m = lo; m <= hi; m++) if (H.scale.includes(pc(m - H.root))) out.push(m);
    return out;
  };
  const cutoff = (kind) => kind === 'drone' ? 160 + T.bright * 900 : kind === 'pad' ? 380 + T.bright * 2200 : 2500 + T.bright * 9000;

  // Drone voicings, as intervals over the root. Only those that fit the current scale are used.
  const TEMPLATES = [[0, 7, 12], [0, 7, 14], [0, 7, 15], [0, 7, 16], [0, 5, 12], [-5, 0, 7], [0, 12, 19], [0, 7, 10], [0, 7, 11], [0, 2, 7], [-12, 0, 7]];
  const inScale = (iv) => H.scale.includes(pc(iv));
  const validTemplates = () => { const v = TEMPLATES.filter((t) => t.every(inScale)); return v.length ? v : [[0, 12, 24]]; };
  function fitRoot() {
    // keep the drone root within a fifth of where it was, so key changes glide a short way
    let r = 36 + H.root;
    while (r - droneRoot > 6) r -= 12;
    while (droneRoot - r > 6) r += 12;
    droneRoot = clamp(r, 33, 47);
  }
  const droneNotes = () => tmpl.map((iv) => droneRoot + iv);
  function retune(t, tc) {
    droneNotes().forEach((m, i) => N.drones[i].forEach((o) => o.frequency.setTargetAtTime(mtof(m), t, tc)));
    N.eng.forEach((o, i) => o.frequency.setTargetAtTime(mtof(droneRoot + i * 12), t, tc));
    emit('drone', { time: t, notes: droneNotes() });
  }

  // Layer levels: each layer bus has a base level; mix multiplies it.
  const BASE = { drone: 0.07, pad: 0.11, bells: 1, blips: 1 };
  const layerLevel = (k) => k === 'wind' ? T.noise * 0.05 * mix.wind : k === 'motion' ? T.engine * 0.07 * mix.motion : BASE[k] * mix[k];
  const busOf = (k) => ({ drone: N.droneBus, pad: N.padBus, bells: N.bellBus, wind: N.windBus, motion: N.engBus, blips: N.blipBus })[k];
  const revLevel = () => 0.15 + 0.6 * T.space;

  function build() {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) throw new Error('Hush Engine: this environment has no Web Audio API.');
      ctx = new AC();
    }
    const n = {};
    n.master = ctx.createGain(); n.master.gain.value = 0;
    n.tone = ctx.createBiquadFilter(); n.tone.type = 'lowpass'; n.tone.frequency.value = cutoff('master');
    n.comp = ctx.createDynamicsCompressor();
    n.comp.threshold.value = -22; n.comp.ratio.value = 3; n.comp.attack.value = 0.05; n.comp.release.value = 0.8;
    n.out = ctx.createGain();
    n.master.connect(n.tone); n.tone.connect(n.comp); n.comp.connect(n.out); n.out.connect(opts.destination || ctx.destination);

    // shared effects
    n.dry = ctx.createGain(); n.dry.gain.value = 0.8; n.dry.connect(n.master);
    n.rev = ctx.createConvolver(); n.rev.buffer = impulse(ctx, 7, mulberry(seed ^ 0x51));
    n.revOut = ctx.createGain(); n.revOut.gain.value = revLevel();
    n.rev.connect(n.revOut); n.revOut.connect(n.master);
    // Two tempo-synced ping-pong delays. When the tempo moves, the idle one is retimed and the
    // input cross-fades to it, while the old one's echoes ring out: no pitch warble.
    n.dIn = ctx.createGain();
    n.dOut = ctx.createGain(); n.dOut.gain.value = 0.5; n.dOut.connect(n.master); n.dOut.connect(n.rev);
    n.delays = [0, 1].map((i) => {
      const inG = ctx.createGain(), dl = ctx.createDelay(4), dr = ctx.createDelay(4), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(), mg = ctx.createChannelMerger(2);
      inG.gain.value = i === 0 ? 1 : 0;
      dl.delayTime.value = stepLen * 1.5; dr.delayTime.value = stepLen * 2.25; fb.gain.value = 0.42;
      dlp.type = 'lowpass'; dlp.frequency.value = 2600;
      n.dIn.connect(inG); inG.connect(dl); dl.connect(dlp); dlp.connect(dr); dr.connect(fb); fb.connect(dl);
      dl.connect(mg, 0, 0); dr.connect(mg, 0, 1); mg.connect(n.dOut);
      return { inG, dl, dr, step: stepLen, at: -99 };
    });
    n.activeDelay = 0;

    const bus = (gain, d, r, del) => {
      const g = ctx.createGain(); g.gain.value = gain;
      const s = (dest, v) => { if (!v) return; const x = ctx.createGain(); x.gain.value = v; g.connect(x); x.connect(dest); };
      s(n.dry, d); s(n.rev, r); s(n.dIn, del);
      return g;
    };

    // DRONE
    n.droneF = ctx.createBiquadFilter(); n.droneF.type = 'lowpass'; n.droneF.Q.value = 0.7; n.droneF.frequency.value = cutoff('drone');
    n.droneBus = bus(0, 0.7, 0.7, 0);
    n.droneF.connect(n.droneBus);
    const sweep = ctx.createOscillator(), sweepG = ctx.createGain();
    sweep.frequency.value = 0.012 + R() * 0.02; sweepG.gain.value = 110; sweep.connect(sweepG); sweepG.connect(n.droneF.frequency); sweep.start();
    n.sources = [sweep];
    // each drone voice: triangle + sine + a quiet saw for the filter to work on, breathing on its own slow LFO
    n.drones = droneNotes().map((m, i) => {
      const vg = ctx.createGain(), base = i === 0 ? 0.5 : 0.3;
      vg.gain.value = base; vg.connect(n.droneF);
      const br = ctx.createOscillator(), bg = ctx.createGain();
      br.frequency.value = 0.015 + R() * 0.035; bg.gain.value = base * 0.4; br.connect(bg); bg.connect(vg.gain); br.start();
      const oscs = [['triangle', -5, 0.5], ['sine', 5, 0.5], ['sawtooth', 0, 0.06]].map(([type, det, lvl]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = mtof(m); o.detune.value = det;
        g.gain.value = lvl; o.connect(g); g.connect(vg); o.start();
        return o;
      });
      const wob = ctx.createOscillator(), wg = ctx.createGain();
      wob.frequency.value = 0.02 + R() * 0.03; wg.gain.value = 8 + R() * 7; wob.connect(wg);
      oscs.forEach((o) => wg.connect(o.detune)); wob.start();
      n.sources.push(br, wob, ...oscs);
      return oscs;
    });

    // PAD / BELLS / BLIPS buses
    n.padBus = bus(0, 0.5, 0.9, 0.15);
    n.bellBus = bus(0, 0.35, 0.8, 0.55);
    n.blipBus = bus(0, 0.2, 0.4, 0.8);

    // WIND
    n.windBus = bus(0, 0.6, 0.7, 0);
    const nb = noiseBuffer(ctx, 5, mulberry(seed ^ 0x77));
    [-0.7, 0.7].forEach((pan, i) => {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain(), p = ctx.createStereoPanner();
      src.buffer = nb; src.loop = true;
      bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.value = 900 + i * 300;
      lfo.frequency.value = 0.019 + i * 0.011; lg.gain.value = 650; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
      p.pan.value = pan; src.connect(bp); bp.connect(p); p.connect(n.windBus); src.start(0, i * 2.3);
      n.sources.push(src, lfo);
    });

    // MOTION
    n.engBus = bus(0, 0.8, 0.3, 0);
    n.engF = ctx.createBiquadFilter(); n.engF.type = 'lowpass'; n.engF.frequency.value = 320; n.engF.connect(n.engBus);
    n.engAmp = ctx.createGain(); n.engAmp.gain.value = 0.7; n.engAmp.connect(n.engF);
    const puls = ctx.createOscillator(), pg = ctx.createGain();
    puls.frequency.value = 0.14; pg.gain.value = 0.3; puls.connect(pg); pg.connect(n.engAmp.gain); puls.start();
    n.eng = [0, 12].map((o, i) => {
      const x = ctx.createOscillator(); x.type = i ? 'triangle' : 'sine';
      x.frequency.value = mtof(droneRoot + o); x.connect(n.engAmp); x.start(); return x;
    });
    n.sources.push(puls, ...n.eng);

    N = n;
    for (const k of LAYERS) busOf(k).gain.value = layerLevel(k);
  }

  // A new target: glide the colour at once; harmony and tempo follow at their own pace.
  function applyColour(t, tc) {
    N.droneF.frequency.setTargetAtTime(cutoff('drone'), t, tc);
    N.tone.frequency.setTargetAtTime(cutoff('master'), t, tc);
    N.windBus.gain.setTargetAtTime(layerLevel('wind'), t, tc);
    N.revOut.gain.setTargetAtTime(revLevel(), t, tc);
    N.engBus.gain.setTargetAtTime(layerLevel('motion'), t, 4);
  }
  function commit() {
    const from = { ...scene };
    scene = pending.s; over = pending.o; sceneKey = pending.key; pending = null;
    const placeChanged = from.place !== scene.place;
    T = target(scene, over);
    route = modulationPath(H, T);
    if (N) { applyColour(ctx.currentTime, placeChanged ? 6 : 9); lastApply = ctx.currentTime; keyNext = Math.min(keyNext, ctx.currentTime); }
    else if (route.length) { H = { ...route[route.length - 1], modeName: T.modeName }; route = []; droneRoot = 36 + H.root; }
    emit('change', { description: api.describe(), target: describeKey(T), scene: { ...scene }, from: from.place, steps: route.length, time: ctx ? ctx.currentTime : 0 });
  }
  const describeKey = (k) => NOTE_NAMES[k.root] + ' ' + (k.modeName || MODE_NAMES[k.mode] || 'custom scale');

  // One step of a key or mode change: only one note differs from the last step.
  function keyStep(t) {
    const prev = H;
    const s = route.shift();
    H = { root: s.root, mode: s.mode, scale: s.scale, modeName: MODE_NAMES[s.mode] || (s.mode === T.mode ? T.modeName : 'custom scale') };
    fitRoot();
    if (!tmpl.every(inScale)) { const v = validTemplates(); tmpl = v[(R() * v.length) | 0]; }
    retune(t, 4);
    // pad notes that no longer belong are released, not left to clash
    for (const v of padVoices) if (v.end > t && !inScale(v.note - H.root)) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.8); v.end = t + 4; }
    // mark the arrival, and big moves, with a fresh chord in the new key
    if (!route.length || t - lastPad > 8) padNext = Math.min(padNext, t);
    if (!route.length) homeNext = true; // arriving in a new key: confirm it with the home chord
    keyNext = t + KEY_STEP;
    emit('key', { time: t, from: describeKey(prev), to: describeKey(H), remaining: route.length });
  }

  // Tempo eases towards the target by at most 4% a step, then the echoes are retimed by cross-fade.
  function tempoStep(t) {
    const want = 30 / T.tempo;
    if (Math.abs(stepLen - want) > 1e-4) {
      stepLen = stepLen < want ? Math.min(want, stepLen * 1.04) : Math.max(want, stepLen / 1.04);
      if (Math.abs(stepLen - want) < 1e-4) emit('tempo', { time: t, tempo: Math.round(30 / stepLen) });
    }
    const a = N.delays[N.activeDelay], b = N.delays[1 - N.activeDelay];
    if (Math.abs(a.step - stepLen) / stepLen > 0.03 && t - a.at > 1.5 && t - b.at > 6) {
      b.dl.delayTime.setValueAtTime(stepLen * 1.5, t); b.dr.delayTime.setValueAtTime(stepLen * 2.25, t);
      b.step = stepLen; b.at = t;
      a.inG.gain.setTargetAtTime(0, t, 0.25); b.inG.gain.setTargetAtTime(1, t, 0.25);
      N.activeDelay = 1 - N.activeDelay;
    }
  }

  // The drone never sits still: every 15–35 s one voice swoops slowly to a neighbouring scale tone,
  // and every 60–100 s the whole chord drifts to a new voicing. Glides take 20–40 s to land.
  function droneMove(t) {
    droneNext = t + 15 + R() * 20;
    const i = R() < 0.15 ? 0 : 1 + ((R() * 2) | 0);
    const cur = tmpl[i], cand = [];
    for (let d = -5; d <= 5; d++) { const iv = cur + d; if (d && Math.abs(d) >= 2 && inScale(iv) && iv >= -12 && iv <= 21) cand.push(iv); }
    if (cand.length) { tmpl = tmpl.slice(); tmpl[i] = cand[(R() * cand.length) | 0]; retune(t, 10 + R() * 4); }
  }
  function revoice(t) {
    revoiceNext = t + 60 + R() * 40;
    const v = validTemplates().filter((x) => x.join() !== tmpl.join());
    if (v.length) { tmpl = v[(R() * v.length) | 0]; retune(t, 12); }
    const c = cutoff('drone');
    N.droneF.frequency.setTargetAtTime(c * (1.2 + R() * 0.3), t, 8);
    N.droneF.frequency.setTargetAtTime(c, t + 20, 10);
  }

  // Harmonic rhythm: each pad chord is built on a scale degree. Home (the tonic) is where the music
  // rests; the subdominant, relative and dominant degrees lead away and back. Away chords mostly
  // return home next time, so tension always resolves.
  function nextChordDegree() {
    const L = H.scale.length;
    if (homeNext) { homeNext = false; return 0; }
    if (chordDeg !== 0) return R() < 0.65 ? 0 : [3, 5, 4, 1].filter((d) => d < L && d !== chordDeg)[(R() * 3) | 0] ?? 0;
    const away = [3, 5, 4, 1].filter((d) => d < L);
    return R() < 0.25 ? 0 : away[(R() * away.length) | 0];
  }
  function pad(t) {
    lastPad = t;
    chordDeg = nextChordDegree();
    const sc = scaleNotes(52, 79);
    const want = pc(H.root + H.scale[chordDeg]);
    const roots = sc.map((m, k) => k).filter((k) => pc(sc[k]) === want && k + 7 < sc.length);
    const i = roots.length ? roots[(R() * roots.length) | 0] : 0;
    const notes = [sc[i], sc[i + 2], sc[i + 4], sc[i + (R() < 0.5 ? 6 : 7)]].filter((x) => x != null);
    const dur = 30, v = 0.05;
    for (let k = padVoices.length - 1; k >= 0; k--) if (padVoices[k].end < t) padVoices.splice(k, 1);
    notes.forEach((m) => {
      const a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
      a.type = 'sawtooth'; b.type = 'triangle';
      a.frequency.value = b.frequency.value = mtof(m); a.detune.value = -7; b.detune.value = 7;
      f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = cutoff('pad');
      p.pan.value = R() * 1.2 - 0.6;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 8);
      g.gain.setValueAtTime(v, t + dur - 10); g.gain.linearRampToValueAtTime(0, t + dur);
      a.connect(f); b.connect(f); f.connect(g); g.connect(p); p.connect(N.padBus);
      a.start(t); b.start(t); a.stop(t + dur + 0.1); b.stop(t + dur + 0.1);
      a.onended = () => p.disconnect();
      padVoices.push({ note: m, g, end: t + dur });
    });
    emit('chord', { time: t, notes, duration: dur, degree: chordDeg });
  }

  function bell(t, m, level) {
    const f = mtof(m);
    const c = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner();
    const pan = R() * 1.6 - 0.8;
    c.frequency.value = f; mo.frequency.value = f * 2;
    mg.gain.setValueAtTime(f * 1.1, t); mg.gain.exponentialRampToValueAtTime(f * 0.04, t + 2.5);
    mo.connect(mg); mg.connect(c.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
    p.pan.value = pan;
    c.connect(g); g.connect(p); p.connect(N.bellBus);
    c.start(t); mo.start(t); c.stop(t + 5.2); mo.stop(t + 5.2);
    c.onended = () => p.disconnect();
    emit('bell', { time: t, note: m, level, pan });
  }

  function blip(t) {
    [96, 103].forEach((m, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.09;
      o.frequency.value = mtof(m);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.012, s + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.07);
      o.connect(g); g.connect(N.blipBus); o.start(s); o.stop(s + 0.1);
      o.onended = () => g.disconnect();
    });
    emit('blip', { time: t });
  }

  // ---------- the composer ----------
  // Meter: a bar is 8 steps (four beats of eighths); a phrase is two bars. Phrases come in
  // question-and-answer pairs, eight phrases make a section, and sections follow a form.
  const BAR = 8, PHRASE = 16, SECTION = 8;
  const FORM = ['A', 'A', 'B', 'A', 'C', 'A'];
  const sectionOf = (p) => FORM[Math.floor(p / SECTION) % FORM.length];

  // A motif is a short shape of 3–5 notes: rhythm (which steps) and contour (scale-degree moves).
  // Mostly steps to the next note of the scale, sometimes a leap; it rises, then falls back.
  function makeMotif() {
    const n = 3 + ((R() * 3) | 0);
    const slots = [0, 2, 3, 4, 6, 8, 10, 11, 12];
    const at = [0];
    while (at.length < n) { const s = slots[1 + ((R() * (slots.length - 1)) | 0)]; if (!at.includes(s)) at.push(s); }
    at.sort((a, b) => a - b);
    const deg = [[0, 2, 4][(R() * 3) | 0]];
    for (let k = 1; k < n; k++) {
      const up = k < n / 2 ? 0.7 : 0.3; // arch: up first, then down
      const r = R(), size = r < 0.65 ? 1 : r < 0.88 ? 2 : 3 + ((R() * 2) | 0);
      deg.push(deg[k - 1] + (R() < up ? size : -size));
    }
    return { at, deg };
  }
  const motifFor = (letter) => (motifs[letter] ||= makeMotif());

  // Scale degree to a bell pitch: degree 0 is the tonic in the octave above middle C.
  function degreeToNote(d) {
    const L = H.scale.length;
    let base = 72; while (pc(base) !== H.root) base++;
    const o = Math.floor(d / L), k = ((d % L) + L) % L;
    return base + 12 * o + H.scale[k];
  }
  // Tension and resolution: a question ends on a tone of the current chord, often not home;
  // an answer comes home to a tone of the tonic chord.
  function resolve(d, answer) {
    const L = H.scale.length, root = answer ? 0 : chordDeg;
    const ok = (x) => { const k = ((x % L) + L) % L; return [root, root + 2, root + 4].some((c) => c % L === k); };
    for (let delta = 0; delta < L; delta++) { if (ok(d - delta)) return d - delta; if (ok(d + delta)) return d + delta; }
    return d;
  }

  // At the top of each phrase, decide what the bells play in it.
  function compose(t) {
    phraseNo++;
    const letter = sectionOf(phraseNo), answer = phraseNo % 2 === 1;
    if (phraseNo % SECTION === 0) emit('section', { time: t, section: letter, phrase: phraseNo });
    // Repetition and contrast: A sections restate their motif, B and C bring a new one.
    // Repeats are varied by sequence (moving the shape up or down the scale) and by leaving notes out.
    const m = motifFor(letter);
    const shift = (letter === 'B' ? 2 : letter === 'C' ? -2 : 0) + (answer ? 0 : [0, 1, -1, 2][(R() * 4) | 0]);
    const play = R() < clamp(T.density * (letter === 'C' ? 0.9 : 1.6), 0.06, 0.95);
    plan = [];
    if (play) {
      m.at.forEach((at, k) => {
        const last = k === m.at.length - 1;
        if (!last && k > 0 && R() < 0.2) return; // leave a note out now and then
        let d = m.deg[k] + shift;
        if (last) d = resolve(d, answer);
        // dynamics: the phrase swells towards its middle, the B section is a touch louder, C softer
        const arc = 0.8 + 0.35 * Math.sin(Math.PI * (at + 1) / PHRASE);
        const sec = letter === 'B' ? 1.15 : letter === 'C' ? 0.8 : 1;
        plan.push({ at, deg: d, level: (0.028 + R() * 0.02) * arc * sec });
      });
    }
    emit('phrase', { time: t, section: letter, phrase: phraseNo, answer, played: play, degrees: plan.map((p) => p.deg) });
  }

  function step(t) {
    tempoStep(t);
    if (route.length && t >= keyNext) keyStep(t);
    if (t >= padNext) { pad(t); padNext = t + 18 + R() * 10; }
    if (t >= droneNext) droneMove(t);
    if (t >= revoiceNext) revoice(t);
    const inPhrase = stepNo % PHRASE;
    if (inPhrase === 0) compose(t);
    // degrees become pitches only when played, so a phrase stays in key through a modulation
    for (const p of plan) if (p.at === inPhrase) bell(t, degreeToNote(p.deg), p.level);
    // a stray note between phrases, on a beat, keeps sparse places from going silent
    if (!plan.length && inPhrase % 2 === 0 && R() < T.density * 0.03) {
      const L = H.scale.length;
      bell(t, degreeToNote(resolve((R() * L * 2) | 0, false)), 0.02 + R() * 0.015);
    }
    if (T.blips && stepNo % BAR === 4 && R() < 0.15) blip(t);
    stepNo++;
  }

  function tick() {
    if (!running) return;
    const now = ctx.currentTime;
    if (pending && now - pendingAt >= pending.settle && now - lastApply > pending.gap) commit();
    const ahead = ctx.currentTime + 1.2;
    while (nextT < ahead) { step(nextT); nextT += stepLen; }
  }

  const alive = () => { if (disposed) throw new Error('Hush Engine: this engine has been disposed.'); };

  // Queue a new scene and overrides. They commit after `settle` seconds without further change.
  function queue(s, o, settle, gap) {
    if (!P[s.place]) throw new TypeError(`Hush Engine: unknown place "${s.place}". Known: ${Object.keys(P).join(', ')}.`);
    target(s, o); // validates overrides now, so a mistake throws at the call
    T.blips = s.near ? 1 : 0; // nearness only toggles the faint blips, at once
    const key = keyOf(s, o);
    if (pending && key === pending.key) { pending.s.near = s.near; pending.settle = Math.min(pending.settle, settle); return false; }
    if (key === sceneKey) { pending = null; scene.near = s.near; return false; }
    pending = { s, o, key, settle, gap }; pendingAt = ctx ? ctx.currentTime : 0;
    if (!running) commit();
    return true;
  }

  const api = {
    /** Fade in and start playing. Call from a user gesture (browser autoplay rules). */
    start() {
      alive();
      if (!N) build();
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      running = true;
      const t = ctx.currentTime;
      nextT = t + 0.1; padNext = t + 0.1; droneNext = t + 15 + R() * 15; revoiceNext = t + 50 + R() * 30; keyNext = t;
      if (pending) commit();
      N.master.gain.cancelScheduledValues(t);
      N.master.gain.setValueAtTime(N.master.gain.value, t);
      N.master.gain.linearRampToValueAtTime(vol, t + 4);
      clearInterval(timer); if (AUTO) timer = setInterval(tick, 250);
      tick();
      emit('start', { time: t });
    },
    /** Fade out over two seconds. An engine-owned audio context is suspended afterwards. */
    stop() {
      if (!N || !running) return;
      running = false; clearInterval(timer);
      const t = ctx.currentTime;
      N.master.gain.cancelScheduledValues(t);
      N.master.gain.setValueAtTime(N.master.gain.value, t);
      N.master.gain.linearRampToValueAtTime(0, t + 2);
      if (ownCtx) setTimeout(() => { if (!running && !disposed && ctx.suspend) ctx.suspend(); }, 2300);
      emit('stop', { time: t });
    },
    /** Schedule the next stretch of music. Only needed with autoUpdate: false: call it every frame, or at least every 250 ms. */
    update() { tick(); },
    /**
     * Describe where the listener is: { place, tint (-1 darker … 1 brighter), motion, near }.
     * Changes wait until the scene settles, so a fast pan across a border gives one gentle shift.
     * Cheap to call every frame. Returns true if the scene changed.
     */
    setScene(s) {
      alive();
      const base = pending ? pending.s : scene;
      const next = {
        place: s.place ?? base.place,
        tint: clamp(+(s.tint ?? base.tint) || 0, -1, 1),
        motion: !!(s.motion ?? base.motion),
        near: !!(s.near ?? base.near),
      };
      return queue(next, pending ? pending.o : over, SETTLE, MIN_GAP);
    },
    /** Shorthand for setScene({ place }). Keeps any setMood() overrides. */
    setPlace(place) { return api.setScene({ place }); },
    /**
     * Steer the music directly, over the current place: { key, mode, bright, density, noise, space, tempo }.
     * Pass null for a field to hand it back to the place. Key and mode move one note at a time; tempo eases in.
     * options.settle (default 0.6 s) is how long it waits for more changes, e.g. while a slider is being dragged.
     */
    setMood(m, options = {}) {
      alive();
      const base = pending ? pending.o : over;
      const o = { ...base };
      for (const [k, v] of Object.entries(m || {})) {
        if (!['key', 'mode', 'bright', 'density', 'noise', 'space', 'tempo'].includes(k)) throw new TypeError(`Hush Engine: setMood has no "${k}". Use key, mode, bright, density, noise, space or tempo.`);
        if (v == null) { delete o[k]; continue; }
        if (k === 'key') o.key = rootOf(v, 'setMood key');
        else if (k === 'mode') { scaleOf(v, 'setMood mode'); o.mode = v; }
        else if (k === 'tempo') o.tempo = num('setMood', k, v, ...TEMPO_RANGE);
        else o[k] = num('setMood', k, v);
      }
      return queue({ ...(pending ? pending.s : scene) }, o, options.settle ?? 0.6, 0);
    },
    /** Hand every setMood() field back to the place. */
    clearMood() { alive(); return queue({ ...(pending ? pending.s : scene) }, {}, 0.6, 0); },
    /** Add or replace a place at runtime. */
    addPlace(id, place) { P[id] = definePlace(id, place); if (scene.place === id) T = target(scene, over); return api; },
    setVolume(v) {
      vol = clamp(v, 0, 1);
      if (N && running) N.master.gain.setTargetAtTime(vol, ctx.currentTime, 0.3);
    },
    /** Per-layer levels, 0–2 (1 is the default): { drone, pad, bells, wind, motion, blips }. Glides over about a second. */
    setMix(levels) {
      for (const [k, v] of Object.entries(levels || {})) {
        if (!(k in mix)) throw new TypeError(`Hush Engine: unknown layer "${k}". Layers: ${LAYERS.join(', ')}.`);
        mix[k] = clamp(+v || 0, 0, 2);
        if (N) busOf(k).gain.setTargetAtTime(layerLevel(k), ctx.currentTime, 0.4);
      }
    },
    /** Listen for 'change', 'key', 'tempo', 'section', 'phrase', 'chord', 'bell', 'drone', 'blip', 'start' or 'stop'. Returns an unsubscribe function. */
    on(event, fn) { (listeners[event] ||= []).push(fn); return () => api.off(event, fn); },
    off(event, fn) { listeners[event] = (listeners[event] || []).filter((f) => f !== fn); },
    /** An AnalyserNode on the output, for drawing a scope or driving visuals. Available once started. */
    analyser() {
      if (!N) return null;
      if (!analyser) { analyser = ctx.createAnalyser(); analyser.fftSize = 2048; N.out.connect(analyser); }
      return analyser;
    },
    /** What is sounding now, and where it is heading. */
    get state() {
      return {
        key: NOTE_NAMES[H.root], mode: H.modeName, tempo: Math.round(30 / stepLen),
        target: { key: NOTE_NAMES[T.root], mode: T.modeName, tempo: T.tempo, bright: T.bright, density: T.density, noise: T.noise, space: T.space },
        stepsToGo: route.length, waiting: !!pending,
        section: sectionOf(Math.max(0, phraseNo)), bar: Math.floor(stepNo / BAR) + 1, chord: chordDeg,
      };
    },
    get output() { return N ? N.out : null; },
    get context() { return ctx; },
    get playing() { return running; },
    get scene() { return { ...scene }; },
    get mood() { return { ...over }; },
    get pending() { return pending ? { ...pending.s } : null; },
    get places() { return Object.fromEntries(Object.entries(P).map(([k, v]) => [k, { ...v, scale: [...v.scale] }])); },
    get mix() { return { ...mix }; },
    /** e.g. "Harbour · D Dorian": the place and the key actually sounding. */
    describe() { return T.label + ' · ' + describeKey(H); },
    /** Stop immediately and release every audio node. An engine-owned context is closed. */
    dispose() {
      if (disposed) return;
      running = false; clearInterval(timer); disposed = true;
      if (N) {
        for (const s of N.sources) { try { s.stop(); } catch (e) { /* already stopped */ } }
        try { N.out.disconnect(); } catch (e) { /* ignore */ }
      }
      if (ownCtx && ctx && ctx.close) ctx.close();
      Object.keys(listeners).forEach((k) => delete listeners[k]);
    },
  };
  return api;
}



const HushEngine = { create, definePlace, modulationPath, PRESETS, SCALES, LAYERS, NOTE_NAMES, TEMPO_RANGE, VERSION };
if (typeof module !== 'undefined' && module.exports) module.exports = HushEngine;
global.HushEngine = HushEngine;
})(typeof window !== 'undefined' ? window : globalThis);
