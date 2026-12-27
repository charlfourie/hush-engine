// Runs the Hush composer without sound, as fast as it will go, for one whole form of the piece.
// What comes back is everything a poster is drawn from. No picture is ever invented here.
import { create } from '../dist/hush.mjs';
import { PLACES } from '../live/schedule.mjs';

/** The options both the poster and the Listen button use, so they are the same music. */
export const optionsFor = (seed, place) => ({ seed, place, places: PLACES, quality: 'high' });

function silentContext(clock) {
  const param = { value: 0 };
  for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) param[k] = () => param;
  const node = { connect: (d) => d, disconnect() {}, start() {}, stop() {} };
  for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) node[k] = param;
  const ctx = { sampleRate: 100, state: 'running', destination: node, resume: async () => {}, get currentTime() { return clock.t; },
    createBuffer: (n, length) => { const d = new Float32Array(length); return { length, numberOfChannels: n, duration: length / 100, getChannelData: () => d }; } };
  for (const k of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'Delay', 'ChannelMerger', 'ChannelSplitter', 'Oscillator', 'BufferSource', 'StereoPanner']) ctx[`create${k}`] = () => ({ ...node });
  return ctx;
}

const cache = new Map();
export function compose(seed, place) {
  const id = `${place}/${seed}`;
  if (cache.has(id)) return cache.get(id);
  const clock = { t: 0 }, hush = create({ ...optionsFor(seed, place), context: silentContext(clock), autoUpdate: false, samples: false });
  const d = { seed, place, name: PLACES[place].name, notes: [], loops: [], overs: [], chords: [], drones: [], sections: [], end: 0 };
  let zero = null, forms = 0;
  const at = (e) => e.time - (zero ??= e.time);
  const on = (ev, fn) => hush.on(ev, (e) => { if (forms < 2) fn(e, at(e)); });
  hush.on('start', (e) => { zero = e.time; });
  hush.on('form', (e) => { forms++; if (forms === 2) d.end = at(e); });
  on('bell', (e, t) => d.notes.push({ t, m: e.note, level: e.level }));
  on('loop', (e, t) => d.loops.push({ t, m: e.note }));
  on('overtone', (e, t) => d.overs.push({ t, m: e.note }));
  on('drone', (e, t) => d.drones.push({ t, notes: e.notes }));
  on('chord', (e, t) => d.chords.push({ t, notes: e.notes, root: e.root, name: e.name }));
  on('section', (e, t) => d.sections.push({ t, role: e.role, tension: [] }));
  on('phrase', () => d.sections.at(-1)?.tension.push(hush.state.tension ?? 0));
  hush.start();
  while (forms < 2 && clock.t < 1500) { hush.update(); clock.t += 0.25; }
  if (!d.end) d.end = clock.t;
  const s = hush.state;
  Object.assign(d, { key: s.key, mode: s.mode, tempo: s.tempo, persona: s.persona });
  hush.dispose();
  for (const k of ['notes', 'loops', 'overs', 'chords', 'drones', 'sections']) { d[k] = d[k].filter((x) => x.t < d.end - 0.01).sort((a, b) => a.t - b.t); }
  d.sections.forEach((x, i, a) => { x.end = a[i + 1]?.t ?? d.end; x.tension = x.tension.reduce((p, q) => p + q, 0) / (x.tension.length || 1); });
  d.chords.forEach((x, i, a) => { x.end = a[i + 1]?.t ?? d.end; });
  if (cache.size > 80) cache.delete(cache.keys().next().value);
  cache.set(id, d);
  return d;
}
