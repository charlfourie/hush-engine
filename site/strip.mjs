// The strip on the home page: the music as the engine writes it, in dots. Time runs left to right and pitch runs up.
// Right of now is blank, because the engine hasn't written it yet. What's sounding is in the lit colour.
const TAU = Math.PI * 2, P = 6.5, NOW = 0.68, LOW = 34, HIGH = 90, LIT = 3.2;
const clamp = (x) => Math.max(0, Math.min(1, x));
/** Seconds of music across a strip this wide. */
export const span = (w) => Math.max(14, Math.min(34, w / 38));

/**
 * How big every dot is at one moment, with no canvas needed. music: { chords: [{ time, notes }], notes: [{ time, note, level }] }.
 * size is 0 to 1; lit is 1 for dots that belong to something sounding.
 */
export function grid(music, now, w, h, { playing = false, level = () => 0.35 } = {}) {
  const rows = Math.max(1, Math.floor(h / P)), cols = Math.ceil(w / P) + 2, per = span(w) * P / w, from = (now - NOW * span(w)) / per, first = Math.floor(from), size = new Float32Array(cols * rows), lit = new Uint8Array(cols * rows);
  const row = (m) => (0.95 - 0.9 * clamp((m - LOW) / (HIGH - LOW))) * (rows - 1);
  const put = (i, j, v, on) => { const q = j * cols + i; if (v > size[q]) { size[q] = v; lit[q] = on; } };
  const chords = music.chords.filter((c) => c.time <= now);
  chords.forEach((c, n) => {
    const next = chords[n + 1]?.time ?? Infinity, on = playing && n === chords.length - 1 ? 1 : 0, end = Math.min(next, c.end ?? Infinity, now);
    for (let i = Math.max(0, Math.ceil(c.time / per) - first); i < cols && (first + i) * per <= end; i++) {
      const t = (first + i) * per, edge = clamp((t - c.time) / 1.6) * clamp((Math.min(next, c.end ?? Infinity) - t) / 0.9);
      for (const m of c.notes) { const y = row(m); for (let j = Math.max(0, Math.ceil(y - 2)); j <= Math.min(rows - 1, y + 2); j++) put(i, j, edge * (0.42 + 0.3 * level(t)) * Math.exp(-((j - y) ** 2) / 0.9), on); }
    }
  });
  for (const n of music.notes) {
    if (n.time > now) continue;
    const y = row(n.note), i0 = n.time / per - first, v = 0.72 + 0.28 * clamp(n.level * 8), on = playing && now - n.time < LIT ? 1 : 0;
    for (let i = Math.max(0, Math.floor(i0 - 2)); i < Math.min(cols, i0 + 26) && (first + i) * per <= now; i++) {
      const d = i - i0, along = d < 0 ? Math.exp(-d * d / 1.4) : Math.exp(-d / 9);
      for (let j = Math.max(0, Math.ceil(y - 3)); j <= Math.min(rows - 1, y + 3); j++) put(i, j, v * along * Math.exp(-((j - y) ** 2) / (d < 3 ? 2.6 : 1)), on);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const t = (first + i) * per, q = j * cols + i, base = t > now ? 0.07 : 0.1 + 0.2 * level(t); if (size[q] < 0.2) lit[q] = 0; size[q] = Math.min(0.98, base + (0.98 - base) * size[q]); }
  return { rows, cols, size, lit, shift: (from - first) * P };
}

export function paint(canvas, music, now, options) {
  const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(2, globalThis.devicePixelRatio || 1); if (!w || !h) return;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  const g = canvas.getContext('2d'), css = getComputedStyle(canvas), { rows, cols, size, lit, shift } = grid(music, now, w, h, options), y0 = (h - (rows - 1) * P) / 2, dim = new Path2D(), bright = new Path2D();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = j * cols + i, r = P / 2 * size[q], x = i * P - shift, y = y0 + j * P, p = lit[q] ? bright : dim; p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); }
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = css.getPropertyValue('--dot').trim(); g.fill(dim); g.fillStyle = css.getPropertyValue('--lit').trim(); g.fill(bright);
}

/** Follow an engine and draw it. rest: { music, now }, the picture shown before anyone presses play. */
export function follow(canvas, hush, rest) {
  let music = rest.music, now = rest.now, fresh = true, on = false, last = 0; const levels = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const add = (k, e) => { if (fresh) { music = { chords: [], notes: [] }; levels.clear(); fresh = false; } music[k].push(e); };
  hush.on('chord', (e) => add('chords', { time: e.time, notes: e.notes }));
  hush.on('bell', (e) => add('notes', { time: e.time, note: e.note, level: e.level }));
  hush.on('loop', (e) => add('notes', { time: e.time, note: e.note, level: e.level ?? 0.05 }));
  const level = (t) => levels.get(Math.floor(t * 4)) ?? (fresh ? 0.35 : 0.05), draw = () => paint(canvas, music, now, { playing: on, level });
  let wave = null;
  function frame(at) {
    if (!on) return; requestAnimationFrame(frame); if (calm.matches && at - last < 600) return; last = at; if (fresh) return;
    now = hush.context.currentTime; const an = hush.analyser();
    if (an) { wave ??= new Float32Array(an.fftSize); an.getFloatTimeDomainData(wave); let s = 0; for (const v of wave) s += v * v; levels.set(Math.floor(now * 4), clamp(Math.sqrt(s / wave.length) * 7)); }
    const old = now - 60; if (music.notes[0]?.time < old) music.notes = music.notes.filter((n) => n.time > old); while (music.chords[1]?.time < old) music.chords.shift(); if (levels.size > 400) for (const k of levels.keys()) if (k < old * 4) levels.delete(k);
    draw();
  }
  new ResizeObserver(draw).observe(canvas); draw();
  return { play() { if (!on) { on = true; requestAnimationFrame(frame); } }, stop() { on = false; music = { chords: music.chords.filter((c) => c.time <= now).map((c) => ({ ...c, end: Math.min(c.end ?? now, now) })), notes: music.notes.filter((n) => n.time <= now) }; requestAnimationFrame(draw); } };
}
