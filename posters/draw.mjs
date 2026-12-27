// Draws a composed piece as a poster on any canvas. The page is 1000 x 1414 units (an A sheet).
// draw(ctx, d, { layout, time, pop }): `time` is how far into the piece to draw, in seconds.
import { PLACES } from '../live/schedule.mjs';

export const W = 1000, H = 1414;
export const LAYOUTS = ['orbit', 'loom', 'bloom', 'dunes'];
export const NOTE = { C: 0, 'C♯': 1, D: 2, 'E♭': 3, E: 4, F: 5, 'F♯': 6, G: 7, 'A♭': 8, A: 9, 'B♭': 10, B: 11 };
export const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, x) => a + (b - a) * x, pc = (m) => ((Math.round(m) % 12) + 12) % 12;
export const ease = (x) => 1 - (1 - clamp(x)) ** 3;

/** Each seed has a favourite shape of form (the engine has four), and that chooses its layout. */
const SHAPES = ['intro statement statement contrast return breakdown swell return coda', 'intro statement contrast statement swell breakdown return coda', 'intro statement contrast swell return breakdown statement coda', 'intro statement breakdown contrast swell return coda'];
export const layoutOf = (d) => LAYOUTS[Math.max(0, SHAPES.indexOf(d.persona.form))];

// ---------- colour: the root chooses the hue, the mode how light the paper is, the seed the accent ----------
const PAPER = { lydian: [0.93, 0.035], ionian: [0.86, 0.075], majpenta: [0.79, 0.115], dorian: [0.4, 0.1], aeolian: [0.21, 0.055] };
export const css = ([l, c, h], a = 1) => `oklch(${l.toFixed(4)} ${c.toFixed(4)} ${h.toFixed(1)} / ${a})`;
export const mix = (p, q, x) => { const dh = ((q[2] - p[2] + 540) % 360) - 180; return [lerp(p[0], q[0], x), lerp(p[1], q[1], x), p[2] + dh * x]; };
export function paletteOf(d) {
  const h = 265 + NOTE[d.key] * 30, [l, c] = PAPER[PLACES[d.place].mode], dark = l < 0.6;
  const turn = 70 + 200 * clamp(d.persona.adventure); // an adventurous composer strays further from home
  return { dark, ground: [l, c, h], main: dark ? [0.66, 0.17, h] : [0.52, 0.19, h], accent: dark ? [0.82, 0.16, h + turn] : [0.66, 0.2, h + turn], ink: dark ? [0.97, 0.015, h] : [0.2, 0.05, h] };
}
export const fifths = (a, b) => { const x = pc((a - b) * 7); return Math.min(x, 12 - x); };

export function draw(ctx, d, { layout = layoutOf(d), time = Infinity, pop = 0.001 } = {}) {
  const P = paletteOf(d), T = Math.min(time, d.end), root = NOTE[d.key], scale = ctx.canvas.width / W;
  const lows = [...d.drones.flatMap((x) => x.notes), ...d.chords.flatMap((x) => x.notes)], highs = [...d.notes, ...d.loops, ...d.overs].map((n) => n.m);
  const lo = Math.min(...lows), hi = Math.max(...lows, ...highs);
  const levels = d.notes.map((n) => n.level).sort((a, b) => a - b), soft = levels[0] || 0, loud = levels[Math.floor(levels.length * 0.97)] || 1;
  const S = {
    ctx, d, P, T, root, lo, hi,
    grow: (t) => ease((T - t) / pop),
    pitch: (m) => (m - lo) / (hi - lo || 1),
    // chords near home take the main colour, and lean to the accent as they move round the circle of fifths
    chord: (c) => mix(P.main, P.accent, fifths(c.root, root) / 7),
    tense: (s, amount = 0.6) => mix(P.ground, P.main, 0.08 + amount * clamp(s.tension)),
    size: (n) => 3.5 + 9.5 * clamp((n.level - soft) / (loud - soft || 1)) ** 1.4,
    fill: (c, a) => { ctx.fillStyle = css(c, a); }, line: (c, w, a) => { ctx.strokeStyle = css(c, a); ctx.lineWidth = w; },
    dot: (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); },
  };
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  S.fill(P.ground); ctx.fillRect(0, 0, W, H);
  ({ orbit, loom, bloom, dunes })[layout](S);
  ctx.restore();
}

// One turn of the circle is the whole form. Pitch runs outwards.
function orbit({ ctx, d, P, T, grow, pitch, chord, tense, size, fill, line, dot, ...S }) {
  const X = 500, Y = 545, ang = (t) => -Math.PI / 2 + TAU * t / d.end, rad = (m) => lerp(92, 440, pitch(m));
  const arc = (r, a, b) => { ctx.beginPath(); ctx.arc(X, Y, r, ang(a), ang(b)); };
  for (const s of d.sections) if (s.t < T) { ctx.beginPath(); ctx.moveTo(X, Y); ctx.arc(X, Y, 385 + 160 * clamp(s.tension, 0, 0.7), ang(s.t), ang(Math.min(s.end, T))); ctx.closePath(); fill(tense(s, 0.75)); ctx.fill(); }
  for (const c of d.chords) if (c.t < T) for (const m of c.notes) { arc(rad(m), c.t, Math.min(c.end, T)); line(chord(c), 13); ctx.stroke(); }
  for (const n of d.notes) if (n.t < T) { arc(rad(n.m), n.t, Math.min(n.t + 7, T, d.end)); line(P.accent, 2.5, 0.5); ctx.stroke(); }
  const at = (n) => [X + rad(n.m) * Math.cos(ang(n.t)), Y + rad(n.m) * Math.sin(ang(n.t))];
  for (const n of d.notes) if (n.t < T) { dot(...at(n), size(n) * grow(n.t)); fill(P.accent); ctx.fill(); line(P.ground, 1.8); ctx.stroke(); }
  extras({ ctx, d, P, T, grow, line, dot }, at);
  dot(X, Y, 58); fill(P.ink); ctx.fill(); dot(X, Y, 9); fill(P.ground); ctx.fill();
  caption({ ctx, d, P, T, fill, tense });
}

// Time runs down the cloth, low notes on the left.
function loom({ ctx, d, P, T, grow, pitch, chord, tense, size, fill, line, dot }) {
  const y = (t) => 1070 * t / d.end, x = (m) => lerp(70, 930, pitch(m)), w = 860 / (S_range(d)) * 1.5;
  for (const s of d.sections) if (s.t < T) { fill(tense(s, 0.85)); ctx.fillRect(0, y(s.t), W, y(Math.min(s.end, T)) - y(s.t) + 0.5); }
  for (const c of d.chords) if (c.t < T) for (const m of c.notes) { fill(chord(c)); ctx.fillRect(x(m) - w / 2, y(c.t) + 1.5, w, Math.max(0, y(Math.min(c.end, T)) - y(c.t) - 3)); }
  for (const n of d.notes) if (n.t < T) { line(P.accent, 2.5, 0.55); ctx.beginPath(); ctx.moveTo(x(n.m), y(n.t)); ctx.lineTo(x(n.m), y(Math.min(n.t + 9, T, d.end))); ctx.stroke(); }
  for (const n of d.notes) if (n.t < T) { dot(x(n.m), y(n.t), size(n) * grow(n.t)); fill(P.accent); ctx.fill(); line(P.ground, 1.8); ctx.stroke(); }
  extras({ ctx, d, P, T, grow, line, dot }, (n) => [x(n.m), y(n.t)]);
  caption({ ctx, d, P, T, fill, tense });
}
const S_range = (d) => { const a = [...d.drones, ...d.chords].flatMap((c) => c.notes), b = [...d.notes, ...d.loops, ...d.overs].map((n) => n.m); return Math.max(...a, ...b) - Math.min(...a) || 1; };

// The twelve notes stand round a clock with home at the top. Each chord joins its notes, first chord outermost.
function bloom({ ctx, d, P, T, root, grow, chord, tense, size, fill, line, dot }) {
  const X = 500, Y = 555, R = 480, r = (t) => R * (1 - 0.9 * t / d.end), ang = (m) => -Math.PI / 2 + TAU * pc(m - root) / 12;
  const sec = (t) => d.sections.findLast((s) => s.t <= t + 0.01) || d.sections[0];
  dot(X, Y, R); fill(mix(P.ground, P.main, 0.1)); ctx.fill();
  d.chords.forEach((c, i) => {
    if (c.t >= T) return;
    const k = r(c.t) * lerp(0.6, 1, grow(c.t)), pts = [...new Set(c.notes.map((m) => pc(m - root)))].sort((a, b) => a - b).map((p) => -Math.PI / 2 + TAU * p / 12);
    ctx.beginPath(); pts.forEach((a, j) => ctx[j ? 'lineTo' : 'moveTo'](X + k * Math.cos(a), Y + k * Math.sin(a))); ctx.closePath();
    const col = mix(chord(c), P.ground, 0.62 - 0.75 * clamp(sec(c.t).tension, 0, 0.75));
    fill(col, grow(c.t)); ctx.fill(); line(col, 10, grow(c.t)); ctx.lineJoin = 'round'; ctx.stroke(); line(P.ground, 2.2, grow(c.t)); ctx.stroke();
  });
  const at = (n) => [X + r(n.t) * Math.cos(ang(n.m)), Y + r(n.t) * Math.sin(ang(n.m))];
  for (const n of d.notes) if (n.t < T) { dot(...at(n), size(n) * grow(n.t)); fill(P.accent); ctx.fill(); line(P.ground, 1.8); ctx.stroke(); }
  extras({ ctx, d, P, T, grow, line, dot }, at);
  caption({ ctx, d, P, T, fill, tense });
}

// One ridge for each section, the first furthest away. The melody's height shapes the ridge.
function dunes({ ctx, d, P, T, root, grow, pitch, chord, tense, size, fill, line, dot }) {
  const n = d.sections.length;
  dot(lerp(180, 820, root / 11), 560, 175); fill(P.accent); ctx.fill();
  d.sections.forEach((s, i) => {
    if (s.t >= T) return;
    const len = s.end - s.t, base = lerp(650, 1400, (i + 0.4) / n), up = ease((T - s.t) / (len * 0.35)), mine = d.notes.filter((o) => o.t >= s.t && o.t < s.end);
    const amp = (90 + 210 * clamp(s.tension)) * up, wide = 0.055;
    const ridge = (u) => { let a = 0.35, b = 0.12; for (const o of mine) { const g = Math.exp(-(((o.t - s.t) / len - u) ** 2) / (2 * wide * wide)); a += g; b += g * pitch(o.m); } return base - amp * (b / a) * Math.min(1, 0.4 + a / 4) - 14 * Math.sin(u * 5 + i * 2.1); };
    const col = mix(mix(P.ground, P.main, 0.18 + 0.82 * (i + 1) / n), P.ink, P.dark ? 0 : 0.3 * i / n);
    ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 5) ctx.lineTo(x, ridge(x / W)); ctx.lineTo(W, H); ctx.closePath(); fill(col); ctx.fill();
    for (const c of d.chords) { const a = Math.max(c.t, s.t), b = Math.min(c.end, s.end, T); if (b <= a) continue; ctx.beginPath(); for (let u = (a - s.t) / len, e = (b - s.t) / len; ; u += 0.006) { const v = Math.min(u, e); ctx.lineTo(v * W, ridge(v) + 9); if (u >= e) break; } line(mix(chord(c), P.ink, 0.12), 6); ctx.stroke(); }
    for (const o of mine) if (o.t < T) { const u = (o.t - s.t) / len; dot(u * W, ridge(u) - 12 - 46 * pitch(o.m), size(o) * 0.9 * grow(o.t)); fill(P.ink); ctx.fill(); }
  });
  caption({ ctx, d, P, T, fill, tense }, true);
}

// Tape loops are open rings, the harmonic voice a small square ring.
function extras({ ctx, d, P, T, grow, line, dot }, at) {
  for (const n of d.loops) if (n.t < T) { dot(...at(n), 9 * grow(n.t)); line(P.ink, 2.5); ctx.stroke(); }
  for (const n of d.overs) if (n.t < T) { const [x, y] = at(n), r = 7 * grow(n.t); line(P.ink, 2.5); ctx.strokeRect(x - r, y - r, 2 * r, 2 * r); }
}

const font = (px, weight) => `${weight} ${px}px Inter, system-ui, sans-serif`;
export const minutes = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`;
function caption({ ctx, d, P, T, fill, tense }, top = false) {
  const L = 60, R = W - 60, y = top ? 175 : 1205;
  fill(P.ink); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.letterSpacing = '-6px'; ctx.font = font(150, 640); ctx.fillText(d.name, L - 7, y); ctx.letterSpacing = '0px';
  ctx.font = font(24, 560); ctx.fillText(`Seed ${d.seed}`, L, y + 48);
  ctx.font = font(24, 420); ctx.fillText(`${d.key} ${d.mode}, ${d.tempo} bpm`, L + 300, y + 48);
  ctx.textAlign = 'right'; ctx.fillText(minutes(d.end), R, y + 48); ctx.textAlign = 'left';
  // the chords in order, as many as the line holds
  ctx.font = font(17, 420);
  const names = d.chords.map((c) => c.name).filter((x, i, a) => x !== a[i - 1]); let x = L;
  for (const c of names) { const w = ctx.measureText(c).width; if (x + w > R) break; ctx.fillText(c, x, y + 88); x += w + 16; }
  // the form, drawn to length
  const by = y + 112, X = (t) => lerp(L, R, t / d.end);
  ctx.font = font(15, 420);
  for (const s of d.sections) {
    const w = X(s.end) - X(s.t);
    fill(P.ink, 0.22); ctx.fillRect(X(s.t), by, w - 4, 6);
    if (T > s.t) { fill(P.ink); ctx.fillRect(X(s.t), by, Math.max(0, Math.min(w - 4, X(T) - X(s.t))), 6); }
    if (ctx.measureText(s.role).width < w - 4) { fill(P.ink); ctx.fillText(s.role, X(s.t), by + 28); }
  }
}
