// Joining part way through: start({ from }) lands on the notes a listener from the beginning hears.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../src/hush.mjs';
import { MockAudioContext, advance } from './mock-audio.mjs';

const PLACES = {
  a: { root: 'D', mode: 'dorian', style: 'felt', tempo: 56, harmony: 'colour', theme: true, arc: 0.5 },
  b: { root: 'E', mode: 'aeolian', style: 'deep', tempo: 42, form: 'moments' },
  c: { root: 'F#', mode: 'lydian', style: 'glass', tempo: 48, loops: 0.5, breath: 0.3, meter: 3 },
};
const EVENTS = ['bell', 'chord', 'phrase', 'key', 'section', 'form', 'loop', 'drone', 'weather', 'overtone', 'transition', 'arc'];
const SCORE = [[200, 'b'], [500, 'c'], [900, 'a']];
// each change is asked for a minute early, for the first phrase after its second
const timeline = SCORE.map(([at, place]) => [at - 60, (h, t) => h.transition(place, { at: 'phrase', after: t + 60, cue: true })]);

function listen({ seed, from = 0, until, at = 0, options = {}, start = {} }) {
  const ctx = new MockAudioContext({ keep: false }), log = [];
  ctx.currentTime = at;
  const h = create({ seed, places: PLACES, context: ctx, autoUpdate: false, samples: false, keyStep: 3.1, loopLengths: [23.5, 25.875, 29.9375], ...options });
  const zero = at - from;
  for (const ev of EVENTS) h.on(ev, (e) => { const { time, ...rest } = e; if (rest.sus) rest.sus = { ...rest.sus, at: 0 }; delete rest.cue; log.push([time - zero, ev, JSON.stringify(rest, (k, v) => (typeof v === 'number' ? +v.toFixed(9) : v))]); });
  h.start({ ...(from ? { from } : {}), timeline: from ? timeline : [], ...start });
  const calls = timeline.filter(([s]) => s > from).map((x) => x.slice());
  while (ctx.currentTime - zero < until) {
    while (calls.length && calls[0][0] <= ctx.currentTime - zero) { const [s, fn] = calls.shift(); fn(h, zero + s); }
    advance(ctx, h, 0.25);
  }
  return { log, h, ctx, zero };
}
// what both heard between two seconds, in order
const heard = (log, a, b) => log.filter(([t]) => t >= a && t < b).map(([t, ev, d]) => [Math.round(t * 1000) / 1000, ev, d]).sort((x, y) => (x[1] === 'weather') - (y[1] === 'weather') || x[0] - y[0] || (x[1] + x[2] < y[1] + y[2] ? -1 : 1));

test('start({ from }): the same notes, at the same moments, as someone there from the start', () => {
  for (const seed of [1, 77]) {
    const whole = listen({ seed, until: 1300 });
    for (const [from, at] of [[61.3, 0.4], [333, 7.77], [505.25, 0], [871, 1234.5], [1100.1, 3]]) {
      const late = listen({ seed, from, at, until: from + 150 });
      const a = heard(whole.log, from + 1, from + 140), b = heard(late.log, from + 1, from + 140);
      assert.ok(a.length > 20, `something plays (${a.length})`);
      assert.deepEqual(b.map((x) => x.slice(1)), a.map((x) => x.slice(1)), `seed ${seed} from ${from}`);
      // (the weather changes over a minute, and is only checked for on a tick)
      a.forEach((x, i) => assert.ok(Math.abs(x[0] - b[i][0]) < (x[1] === 'weather' ? 0.3 : 0.002), `on time: ${x} / ${b[i]}`));
      assert.equal(late.h.state.key, listen({ seed, until: from + 150 }).h.state.key);
    }
  }
});

test('start({ from }): history sends the last events with their times in the past; without it they are silent', () => {
  const quiet = listen({ seed: 5, from: 400, until: 400 }), told = listen({ seed: 5, from: 400, until: 400, start: { history: 90 } });
  const past = (l) => l.log.filter(([t, ev]) => t < 399.9 && ev !== 'drone');
  assert.equal(past(quiet).length, 0);
  assert.ok(past(told).length > 10);
  assert.ok(Math.min(...told.log.map((x) => x[0])) >= 310 - 1e-6);
  const whole = listen({ seed: 5, until: 400 });
  assert.deepEqual(heard(told.log, 311, 399).map((x) => x.slice(1)), heard(whole.log, 311, 399).map((x) => x.slice(1)));
});

test('start({ from }): takes up the chord sounding, and leaves nothing silent behind', () => {
  const ctx = new MockAudioContext();
  const h = create({ seed: 3, places: PLACES, context: ctx, autoUpdate: false, samples: false });
  h.start({ from: 300 });
  assert.ok(h.stats.padVoices >= 3, 'the pads sound from the moment of joining');
  assert.ok(h.context === ctx && h.playing);
  assert.ok(ctx.nodes.length < 600, `the five minutes gone by made no audio nodes (${ctx.nodes.length})`);
  advance(ctx, h, 30);
  assert.equal(h.stats.skipped, 0);
  h.dispose();
});

test('start({ from }) and transition({ after }): checked, and only on a first start', () => {
  const ctx = new MockAudioContext();
  const h = create({ seed: 3, places: PLACES, context: ctx, autoUpdate: false, samples: false });
  assert.throws(() => h.start({ from: 'x' }), TypeError);
  assert.throws(() => h.start({ from: 5, timeline: [['x']] }), /timeline/);
  assert.throws(() => h.transition('b', { after: 'soon' }), TypeError);
  h.start(); advance(ctx, h, 5); h.stop();
  assert.throws(() => h.start({ from: 60 }), /first time/);
  h.start();
  const starts = []; h.on('transition', (e) => e.stage === 'start' && starts.push(e.time));
  h.transition('b', { at: 'bar', after: 40 });
  advance(ctx, h, 30); assert.equal(starts.length, 0); assert.equal(h.state.transition.stage, 'waiting');
  advance(ctx, h, 20); assert.equal(starts.length, 1); assert.ok(starts[0] >= 40 && starts[0] < 46);
  h.dispose();
});

test('the same seed plays the same notes whatever the clock says when it starts', () => {
  // at 42 bpm fourteen steps are exactly ten seconds, the length of the composer's look back at density
  const play = (at) => {
    const ctx = new MockAudioContext({ keep: false }), notes = []; ctx.currentTime = at;
    const h = create({ seed: 4, places: { p: { style: 'deep', tempo: 42, form: 'moments', harmony: 'colour', theme: true } }, context: ctx, autoUpdate: false, samples: false });
    h.on('bell', (e) => e.time - at < 39990 && notes.push(e.note)); h.start({ from: 40000, history: 40000 });
    return notes.join();
  };
  const a = play(0);
  for (const at of [40000 + 1 / 3, 43777.123, 51234.5678]) assert.equal(play(at) === a, true, `started at ${at}`);
});

test('pads: a chord change scheduled before the last chord has sounded fades it from its own level', () => {
  const ctx = new MockAudioContext();
  const h = create({ seed: 3, places: { p: { style: 'glass', tempo: 60 } }, context: ctx, autoUpdate: false, samples: false });
  h.start(); h.update(120); // two minutes in one go, as an offline render without suspend does
  const fades = ctx.nodes.filter((n) => n.kind === 'Gain').map((n) => n.gain.events).filter((e) => e.some(([m]) => m === 'cancelScheduledValues') && e.some(([m, v]) => m === 'linearRampToValueAtTime' && v === 0.05));
  assert.ok(fades.length > 4);
  for (const e of fades) { const k = e.findIndex(([m]) => m === 'cancelScheduledValues'); assert.ok(e[k + 1][1] <= 0.05, `faded from ${e[k + 1][1]}`); }
});
