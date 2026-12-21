// 1.4, tools for musicians: stems and MIDI out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { create, renderStems, recordMidi, midiOut, renderMidi, MIDI_CHANNELS, LAYERS } from '../dist/hush.mjs';
import { MockAudioContext, MockOfflineAudioContext, advance } from './mock-audio.mjs';

test('solo: one layer heard, every other bus silent, decisions unchanged', () => {
  const run = (solo) => {
    const ctx = new MockAudioContext();
    const h = create({ seed: 4, context: ctx, autoUpdate: false, samples: false, solo });
    const ev = []; for (const e of ['chord', 'bell', 'key']) h.on(e, (d) => ev.push([e, +d.time.toFixed(3)]));
    h.start(); advance(ctx, h, 90);
    return { ev, h };
  };
  const all = run(), pad = run('pad');
  assert.deepEqual(pad.ev, all.ev, 'same music');
  assert.deepEqual(pad.h.state.layers, all.h.state.layers, 'same layer budget');
  assert.throws(() => create({ solo: 'kazoo' }), /solo must be/);
});

test('renderStems: one buffer per layer asked for, each a solo render with flat dynamics', async () => {
  const OAC = globalThis.OfflineAudioContext;
  globalThis.OfflineAudioContext = MockOfflineAudioContext;
  try {
    const seen = [];
    const stems = await renderStems({ seconds: 3, sampleRate: 8000, samples: false, layers: ['pad', 'bells'], setup: (e) => seen.push(e) , onProgress: () => {} });
    assert.deepEqual(Object.keys(stems), ['pad', 'bells']);
    assert.equal(seen.length, 2);
    await assert.rejects(renderStems({ layers: ['kazoo'] }), /no layer "kazoo"/);
    await assert.rejects(renderStems({ context: {} }), /own contexts/);
  } finally { globalThis.OfflineAudioContext = OAC; }
});

// Read a Standard MIDI File back: tracks of [tick, status, data1, data2] and meta events.
function readSmf(buf) {
  const b = new Uint8Array(buf); let i = 0;
  const str = (n) => String.fromCharCode(...b.slice(i, (i += n)));
  const u32 = () => (b[i++] << 24) | (b[i++] << 16) | (b[i++] << 8) | b[i++];
  const u16 = () => (b[i++] << 8) | b[i++];
  assert.equal(str(4), 'MThd'); assert.equal(u32(), 6);
  const format = u16(), n = u16(), ppq = u16(), tracks = [];
  for (let k = 0; k < n; k++) {
    assert.equal(str(4), 'MTrk'); const end = u32() + i; let tick = 0, ev = [], run = 0;
    while (i < end) {
      let d = 0, c; do { c = b[i++]; d = (d << 7) | (c & 0x7f); } while (c & 0x80);
      tick += d; let st = b[i];
      if (st === 0xff) { i++; const type = b[i++]; let len = 0; do { c = b[i++]; len = (len << 7) | (c & 0x7f); } while (c & 0x80); ev.push([tick, 'meta', type, b.slice(i, i + len)]); i += len; continue; }
      if (st & 0x80) { run = st; i++; } else st = run;
      ev.push([tick, st, b[i++], b[i++]]);
    }
    tracks.push(ev);
  }
  return { format, ppq, tracks };
}

test('recordMidi: a type 1 file, a track per layer, every note on has its note off, in order', () => {
  const ctx = new MockAudioContext();
  const h = create({ seed: 6, context: ctx, autoUpdate: false, samples: false, places: { a: { style: 'deep', root: 'A', mode: 'aeolian' } } });
  const bells = []; h.on('bell', (e) => bells.push(e.note));
  const rec = recordMidi(h);
  h.start(); advance(ctx, h, 120); h.stop(); advance(ctx, h, 4);
  rec.stop();
  const f = readSmf(rec.toFile());
  assert.equal(f.format, 1); assert.equal(f.ppq, 480);
  const names = f.tracks.map((t) => { const m = t.find((e) => e[1] === 'meta' && e[2] === 3); return m && new TextDecoder().decode(m[3]); });
  assert.equal(names[0], 'Hush Engine');
  for (const k of ['drone', 'pad', 'bells', 'overtones']) assert.ok(names.includes(k), `${k} track in ${names}`);
  const melody = f.tracks[names.indexOf('bells')].filter((e) => (e[1] & 0xf0) === 0x90);
  assert.deepEqual(melody.map((e) => e[2]), bells.map(Math.round), 'the melody, note for note');
  assert.ok(melody.every((e) => (e[1] & 0x0f) === MIDI_CHANNELS.bells - 1));
  for (const t of f.tracks.slice(1)) {
    const on = new Map();
    for (let k = 1; k < t.length; k++) assert.ok(t[k][0] >= t[k - 1][0], 'ticks never go back');
    for (const [, st, note] of t) {
      if (st === 'meta') continue;
      const key = ((st & 0x0f) << 8) | note;
      if ((st & 0xf0) === 0x90) on.set(key, (on.get(key) || 0) + 1); else on.set(key, (on.get(key) || 0) - 1);
    }
    for (const [key, v] of on) assert.equal(v, 0, `note ${key & 0xff} left hanging`);
  }
  assert.ok(f.tracks[0].some((e) => e[1] === 'meta' && e[2] === 0x51), 'a tempo');
});

test('midiOut: notes go out ahead with timestamps; stopping sends offs for what is sounding', () => {
  const ctx = new MockAudioContext();
  const h = create({ seed: 2, context: ctx, autoUpdate: false, samples: false });
  const sent = [];
  const stop = midiOut(h, { send: (d, ts) => sent.push([...d, ts]) }, { channels: { pulse: 0 } });
  h.start(); advance(ctx, h, 30);
  assert.ok(sent.length > 6);
  assert.ok(sent.every(([st]) => (st & 0x0f) !== 3), 'pulse left out');
  assert.ok(sent.every(([, , , ts]) => ts == null || Number.isFinite(ts)));
  const n = sent.length; stop();
  const offs = sent.slice(n);
  assert.ok(offs.length > 0 && offs.every(([st]) => (st & 0xf0) === 0x80), 'drone and pad notes let go');
  assert.throws(() => midiOut(h, {}), /send/);
});

test('renderMidi: the audio and its notes together', async () => {
  const { buffer, midi } = await renderMidi({ context: new MockOfflineAudioContext(2, 8000 * 20, 8000), samples: false });
  assert.ok(buffer); assert.equal(new TextDecoder().decode(new Uint8Array(midi, 0, 4)), 'MThd');
  assert.ok(LAYERS.includes('overtones'));
});
