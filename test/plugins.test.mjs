// Plug-ins (1.3): instruments and effects that live outside the engine and follow its music.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { create, render, PRESETS } from '../dist/hush.mjs';
import { MockAudioContext, MockOfflineAudioContext, advance } from './mock-audio.mjs';

const tick = () => new Promise((r) => setTimeout(r, 0));

// A plug-in that records everything it is told.
function recorder(extra = {}) {
  const log = { calls: [], harmony: [], host: null, sets: [] };
  const def = {
    id: 'rec', name: 'Recorder',
    params: { drive: { value: 0.5, min: 0, max: 1, label: 'Drive' }, size: { value: 2, min: 1, max: 8 } },
    setup(host) {
      log.host = host;
      host.on('harmony', (h) => log.harmony.push(h));
      const src = host.context.createGain(); src.connect(host.output);
      return {
        set: (c, t) => log.sets.push([c, t]),
        start: (t) => log.calls.push(['start', t]),
        stop: (t) => log.calls.push(['stop', t]),
        dispose: () => log.calls.push(['dispose']),
      };
    },
    ...extra,
  };
  return { def, log };
}

test('plug-ins: set up on start, told every chord and key as numbers that are in key', async () => {
  const { def, log } = recorder();
  const ctx = new MockAudioContext();
  const hush = create({ seed: 5, context: ctx, autoUpdate: false, samples: false, plugins: [def] });
  assert.equal(hush.plugins[0].state, 'waiting');
  hush.start();
  await tick();
  assert.equal(hush.plugins[0].state, 'ready');
  assert.deepEqual(log.calls[0][0], 'start');
  assert.equal(log.sets[0][0].drive, 0.5, 'gets its full parameters once loaded');
  advance(ctx, hush, 120);
  hush.setPlace('deepsea');
  advance(ctx, hush, 60);
  const chords = log.harmony.filter((h) => h.reason === 'chord'), keys = log.harmony.filter((h) => h.reason === 'key');
  assert.ok(chords.length > 4 && keys.length > 1, `chords ${chords.length}, keys ${keys.length}`);
  for (const h of log.harmony) {
    assert.ok(h.key.scale.includes(h.key.root));
    assert.ok(h.key.scale.includes(h.chord.root), `chord root ${h.chord.root} in ${h.key.scale}`);
    for (const x of h.chord.tones) assert.ok(h.key.scale.includes(x), `${x} out of key at ${h.reason}`);
  }
  assert.equal(hush.harmony, log.harmony.at(-1));
  assert.equal(log.harmony.at(-1).key.name, 'E');
  hush.stop();
  assert.equal(log.calls.at(-1)[0], 'stop');
  hush.dispose();
  assert.equal(log.calls.at(-1)[0], 'dispose');
});

test('plug-ins: a chord\'s harmony root is the chord the pads play, with colour harmony too', async () => {
  for (const harmony of ['plain', 'colour']) for (const composer of ['deep', 'classic']) {
    const ctx = new MockAudioContext();
    const hush = create({ seed: 9, context: ctx, autoUpdate: false, samples: false, harmony, composer });
    const seen = [];
    hush.on('chord', (c) => seen.push(['c', c.root, c.bass != null ? [c.bass, ...c.notes] : c.notes]));
    hush.on('harmony', (h) => { if (h.reason === 'chord') seen.push(['h', h.chord.root, h.chord.tones]); });
    hush.start(); advance(ctx, hush, 240);
    assert.ok(seen.length > 6);
    for (let i = 0; i < seen.length; i += 2) {
      assert.equal(seen[i][0], 'c'); assert.equal(seen[i + 1][0], 'h');
      assert.equal(seen[i][1], seen[i + 1][1]);
      // the root is usually sounding; a 6/9 over its fifth can leave it out, so only plain chords must have it
      if (harmony === 'plain') assert.ok(seen[i][2].some((m) => m % 12 === seen[i][1]), `${composer}: root ${seen[i][1]} among ${seen[i][2]}`);
    }
  }
});

test('plug-ins: places set parameters, setParams wins until handed back, false silences', async () => {
  const { def, log } = recorder();
  const places = {
    a: { root: 'A', mode: 'aeolian', plugins: { rec: { drive: 0.9, size: 99, nope: 1 } } },
    b: { root: 'D', mode: 'dorian', plugins: { rec: false } },
    c: { root: 'C', mode: 'ionian' },
  };
  const ctx = new MockAudioContext();
  const hush = create({ seed: 2, context: ctx, autoUpdate: false, samples: false, places, plugins: [def], mix: { rec: 1.5 } });
  hush.start(); await tick();
  assert.deepEqual(hush.plugins[0].params, { drive: 0.9, size: 8 }, 'clamped, unknown names left out');
  assert.equal(hush.plugins[0].level, 1.5);
  assert.deepEqual(hush.setParams('rec', { drive: 0.1 }), { drive: 0.1, size: 8 });
  assert.deepEqual(log.sets.at(-1)[0], { drive: 0.1 }, 'only what changed is sent');
  hush.setPlace('c'); advance(ctx, hush, 5);
  assert.deepEqual(hush.plugins[0].params, { drive: 0.1, size: 2 }, 'by hand still wins; the rest back to defaults');
  hush.setParams('rec', { drive: null });
  assert.equal(hush.plugins[0].params.drive, 0.5);
  hush.setPlace('b'); advance(ctx, hush, 5);
  assert.equal(hush.plugins[0].level, 0);
  hush.setMix({ rec: 0.5 });
  assert.equal(hush.mix.rec, 0.5);
  assert.throws(() => hush.setParams('rec', { loud: 1 }), /no "loud"/);
  assert.throws(() => hush.setParams('nobody', {}), /no plug-in/);
  assert.throws(() => hush.setParams('rec', { drive: 'x' }), /must be a number/);
  hush.dispose();
});

test('plug-ins: checked when added; a failing one reports and the music goes on', async () => {
  const ctx = new MockAudioContext();
  const hush = create({ seed: 1, context: ctx, autoUpdate: false, samples: false });
  assert.throws(() => hush.use({ id: 'Bad Id', setup() {} }), /lower case/);
  assert.throws(() => hush.use({ id: 'drone', setup() {} }), /already/);
  assert.throws(() => hush.use({ id: 'x' }), /setup/);
  assert.throws(() => create({ places: { a: { plugins: { x: { y: 'z' } } } } }), /must be a number/);
  const errors = [];
  hush.on('loaderror', (e) => errors.push(e));
  const early = hush.use({ id: 'early', setup: () => ({ name: 'me' }) });
  hush.start();
  assert.deepEqual(await early, { name: 'me' }, 'added before start, resolves once started');
  assert.deepEqual(await hush.use('early'), { name: 'me' });
  assert.throws(() => hush.use('nobody'), /no plug-in/);
  const r = await hush.use({ id: 'broken', setup() { throw new Error('no worklet here'); } });
  assert.equal(r, null);
  assert.deepEqual(errors, [{ plugin: 'broken', error: 'no worklet here' }]);
  assert.equal(hush.plugins[1].state, 'failed');
  advance(ctx, hush, 30);
  assert.ok(hush.stats.scheduledAhead > 0);
  hush.dispose();
});

test('plug-ins: their random stream follows the seed and the id, and never moves the music', async () => {
  const draw = async (seed, id) => {
    let host; const ctx = new MockAudioContext();
    const h = create({ seed, context: ctx, autoUpdate: false, samples: false, plugins: [{ id, setup(x) { host = x; } }] });
    const notes = []; h.on('chord', (c) => notes.push(c.notes.join()));
    h.start(); await tick();
    const r = [host.random(), host.random()];
    advance(ctx, h, 120); h.dispose();
    return { r, notes };
  };
  const a = await draw(3, 'one'), b = await draw(3, 'one'), c = await draw(3, 'two'), d = await draw(4, 'one');
  assert.deepEqual(a.r, b.r); assert.notDeepEqual(a.r, c.r); assert.notDeepEqual(a.r, d.r);
  const ctx = new MockAudioContext(), plain = create({ seed: 3, context: ctx, autoUpdate: false, samples: false });
  const notes = []; plain.on('chord', (x) => notes.push(x.notes.join())); plain.start(); advance(ctx, plain, 120);
  assert.deepEqual(a.notes, notes, 'a plug-in never changes the notes');
});

test('plug-ins: render() waits for a plug-in to load before it starts', async () => {
  let loaded = false, started = false;
  const slow = { id: 'slow', setup: () => new Promise((r) => setTimeout(() => { loaded = true; r({ start() { started = loaded; } }); }, 20)) };
  await render({ seconds: 4, sampleRate: 8000, context: new MockOfflineAudioContext(2, 32000, 8000), samples: false, plugins: [slow] });
  assert.ok(started, 'started only after loading');
});
