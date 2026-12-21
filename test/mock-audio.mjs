// A stand-in for the Web Audio API, just enough to run the engine headless in Node.
// Time only moves when the test moves it, so runs are exactly repeatable.

function param(value = 0, keep = true) {
  const p = { value, events: [] };
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues', 'setValueCurveAtTime']) {
    p[m] = (...args) => { if (keep) p.events.push([m, ...args]); if (m === 'setValueAtTime' || m === 'setTargetAtTime') p.value = args[0]; return p; };
  }
  return p;
}

function node(ctx, kind) {
  const n = {
    kind, connections: [],
    connect(dest) { if (ctx.keep) n.connections.push(dest); ctx.stats.connects++; return dest; },
    disconnect() { n.connections = []; },
    start() { ctx.stats.started++; }, stop() { ctx.stats.stopped++; },
  };
  if (kind === 'Analyser') {
    n.fftSize = 2048;
    // tests set ctx.signalLevel (0–1) to fake what's flowing through the node
    n.getFloatTimeDomainData = (buf) => { for (let i = 0; i < buf.length; i++) buf[i] = (ctx.signalLevel || 0) * (i % 2 ? 1 : -1); };
  }
  for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'threshold', 'ratio', 'attack', 'release', 'knee', 'playbackRate']) n[k] = param(k === 'gain' ? 1 : 0, ctx.keep !== false);
  return n;
}

export class MockAudioContext {
  // keep: false forgets nodes, connections and automation once made, so very long runs don't hold every note in memory
  // (a real context lets a finished note go even while a shared LFO still feeds it)
  constructor({ sampleRate = 4000, keep = true } = {}) {
    this.sampleRate = sampleRate; this.keep = keep; this.currentTime = 0; this.state = 'running';
    this.stats = { connects: 0, started: 0, stopped: 0, created: {} };
    this.destination = node(this, 'destination');
    this.nodes = [];
    const make = (kind) => () => { this.stats.created[kind] = (this.stats.created[kind] || 0) + 1; const n = node(this, kind); if (keep) this.nodes.push(n); return n; };
    for (const k of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'Delay', 'ChannelMerger', 'ChannelSplitter', 'Oscillator', 'BufferSource', 'StereoPanner', 'Analyser']) this[`create${k}`] = make(k);
  }
  createBuffer(channels, length) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, numberOfChannels: channels, getChannelData: (c) => data[c] };
  }
  decodeAudioData(buf, ok) {
    const b = { duration: buf.byteLength / 1000, length: buf.byteLength, fake: true };
    if (ok) ok(b);
    return Promise.resolve(b);
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}

// Run an engine for `seconds`, driving update() four times a second.
export function advance(ctx, engine, seconds) {
  const end = ctx.currentTime + seconds;
  while (ctx.currentTime < end - 1e-9) { ctx.currentTime = +(ctx.currentTime + 0.25).toFixed(6); engine.update(); }
}

// A stand-in for fetch that serves a tiny manifest and fake audio files, and counts requests.
export function mockFetch(instruments = { piano: [48, 60, 72], organ: [48, 60, 72], bowedvibes: [60], kalimba: [60, 72], harp: [48, 60, 72], vibes: [60, 72], chimes: [72], glasses: [80] }, { fail = [] } = {}) {
  const calls = [];
  const manifest = { instruments: Object.fromEntries(Object.entries(instruments).map(([k, notes]) => [k, { notes: notes.map((n) => ({ note: n, file: `${k}/${n}.mp3`, tune: 0, ...(k === 'organ' || k === 'bowedvibes' || k === 'glasses' ? { loop: [1, 3] } : {}) })) }])) };
  const fn = (url) => {
    calls.push(url);
    const failed = fail.some((f) => url.includes(f));
    if (url.endsWith('manifest.json')) return Promise.resolve({ ok: true, json: () => Promise.resolve(manifest) });
    return Promise.resolve({ ok: !failed, status: failed ? 404 : 200, arrayBuffer: () => Promise.resolve(new ArrayBuffer(6000)) });
  };
  fn.calls = calls;
  return fn;
}

// A stand-in for OfflineAudioContext: suspend(t) pauses at t, and startRendering() walks through
// the pauses in order, then hands back a buffer filled with `fill` (so fades can be measured).
// canSuspend: false behaves like Firefox, which can't suspend an offline render.
export class MockOfflineAudioContext extends MockAudioContext {
  constructor(channels, length, sampleRate, { canSuspend = true, fill = 0.5 } = {}) {
    super({ sampleRate });
    this.numberOfChannels = channels; this.length = length; this.fill = fill; this.pauses = [];
    this.state = 'suspended';
    if (!canSuspend) this.suspend = undefined;
  }
  suspend(t) {
    if (t >= this.length / this.sampleRate) return Promise.reject(new Error('suspend after the end'));
    if (this.pauses.some((p) => p.t === t)) return Promise.reject(new Error('two suspends at once'));
    return new Promise((resolve) => this.pauses.push({ t, resolve }));
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  async startRendering() {
    this.state = 'running';
    for (const p of this.pauses.sort((a, b) => a.t - b.t)) {
      this.currentTime = p.t; this.state = 'suspended';
      p.resolve(); await null; await null;
      if (this.state !== 'running') throw new Error(`not resumed at ${p.t}`);
    }
    this.currentTime = this.length / this.sampleRate;
    const b = this.createBuffer(this.numberOfChannels, this.length);
    b.sampleRate = this.sampleRate;
    for (let c = 0; c < this.numberOfChannels; c++) b.getChannelData(c).fill(this.fill);
    return b;
  }
}
