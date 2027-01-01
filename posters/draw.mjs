// Draws a composed piece as a poster on any canvas. The page is 1000 x 1414 units (an A sheet).
// Everything is a field of dots, one ink on one paper: a dot swells where the music is.
// draw(ctx, d, { layout, time, pop, glow }): `time` is how far into the piece to draw, in seconds.
// Dots the music hasn't reached stay small, and what is sounding at `time` is yellow.
// With `on`, for a poster that is playing, pale papers swap with their ink so the yellow shows.
import { PLACES } from '../live/schedule.mjs';

export const W = 1000, H = 1414;
export const LAYOUTS = ['orbit', 'loom', 'bloom', 'dunes'];
export const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, x) => a + (b - a) * x, pc = (m) => ((Math.round(m) % 12) + 12) % 12;
export const ease = (x) => 1 - (1 - clamp(x)) ** 3;

/** Each seed has a favourite shape of form (the engine has four), and that chooses its layout. */
const SHAPES = ['intro statement statement contrast return breakdown swell return coda', 'intro statement contrast statement swell breakdown return coda', 'intro statement contrast swell return breakdown statement coda', 'intro statement breakdown contrast swell return coda'];
export const layoutOf = (d) => LAYOUTS[Math.max(0, SHAPES.indexOf(d.persona.form))];

/** One green from pale to near black: the darker the mode, the darker the paper. */
const PAPER = { lydian: ['#f6f8f1', '#2c352d'], ionian: ['#cdd3c6', '#2c352d'], majpenta: ['#a4b09d', '#1d241e'], dorian: ['#445046', '#dfe5da'], aeolian: ['#141914', '#b9c5b4'] };
export const paperOf = (d, on = false) => { const mode = PLACES[d.place].mode, [paper, ink] = PAPER[mode], pale = mode === 'lydian' || mode === 'ionian'; return on && pale ? { paper: ink, ink: paper, lit: LIT } : { paper, ink, lit: LIT }; };
const LIT = '#eef05a';

const P = 11, TAIL = 2.6, HOME = { C: 0, 'C♯': 1, D: 2, 'E♭': 3, E: 4, F: 5, 'F♯': 6, G: 7, 'A♭': 8, A: 9, 'B♭': 10, B: 11 };

/** What the music gives a layout to draw with. */
function score(d) {
  const melody = [...d.notes, ...d.loops.map((n) => ({ ...n, soft: 1 })), ...d.overs.map((n) => ({ ...n, soft: 1 }))].sort((a, b) => a.t - b.t);
  const all = [...d.chords.flatMap((c) => c.notes), ...melody.map((n) => n.m)], lo = Math.min(...all), hi = Math.max(...all);
  const levels = d.notes.map((n) => n.level).sort((a, b) => a - b), quiet = levels[0] || 0, loud = levels[Math.floor(levels.length * 0.97)] || 1;
  const weight = (n) => (n.soft ? 0.5 : 0.55 + 0.45 * clamp((n.level - quiet) / (loud - quiet || 1)));
  const strain = d.sections.map((c) => clamp(c.tension)), calm = Math.min(...strain), most = Math.max(...strain);
  return { melody, weight, tense: (c) => (clamp(c.tension) - calm) / Math.max(0.15, most - calm), pitch: (m) => (m - lo) / (hi - lo || 1), home: HOME[d.key], section: (t) => d.sections.findLast((s) => s.t <= t + 0.01) || d.sections[0] };
}

/**
 * How big one dot is, from the music around it. `t` is the dot's moment, `per` how many seconds its neighbour
 * is away, and off(m) how many dots it sits from the pitch m. Returns [size 0 to 1, lit from, lit until];
 * a melody note has no end of its own, so that is 0.
 */
function tone(d, s, t, per, off) {
  const tense = s.tense(s.section(t)); let v = 0, from = 0, to = 0;
  const c = d.chords.findLast((x) => x.t <= t);
  if (c) { const edge = clamp((t - c.t) / per + 0.6) * clamp((c.end - t) / per); for (const m of c.notes) { const o = off(m), x = edge * (0.6 + 0.2 * tense) * Math.exp(-o * o / 1.3); if (x > v) { v = x; from = c.t; to = c.end + per; } } } // lit until the next chord has a dot to light
  for (const n of s.melody) {
    const a = (t - n.t) / per; if (a < -2.5) break; if (a > TAIL * 4) continue;
    const o = off(n.m), x = s.weight(n) * (a < 0 ? Math.exp(-a * a / 1.3) : Math.exp(-a / TAIL)) * Math.exp(-o * o / (a < 1.5 ? 2 : 0.8));
    if (x > v) { v = x; from = n.t; to = 0; }
  }
  const base = 0.1 + 0.24 * tense;
  return [base + (0.97 - base) * v, v > 0.2 ? from : -1, to];
}

// Each layout gives a list of dots: [x, y, radius, moment, lit from, lit until].
const LAY = {
  // One turn of the circle is the whole form, clockwise from the top. Pitch runs outwards.
  orbit(d, s) {
    const out = [], X = W / 2, Y = 530, first = 7, last = 41, ring = (m) => lerp(first + 2, last - 2, s.pitch(m));
    for (let k = first; k <= last; k++) { const n = Math.round(TAU * k); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = u * TAU - Math.PI / 2, [v, from, to] = tone(d, s, u * d.end, d.end / n, (m) => k - ring(m)); out.push([X + k * P * Math.cos(a), Y + k * P * Math.sin(a), v * P / 2, u * d.end, from, to]); } }
    return out;
  },
  // Time runs down the cloth, low notes on the left.
  loom(d, s) {
    const out = [], Q = 13.5, cols = 66, rows = 76, x0 = (W - (cols - 1) * Q) / 2, y0 = 64;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const t = (j + 0.5) / rows * d.end, [v, from, to] = tone(d, s, t, d.end / rows, (m) => i - lerp(2, cols - 3, s.pitch(m))); out.push([x0 + i * Q, y0 + j * Q, v * Q / 2, t, from, to]); }
    return out;
  },
  // The twelve notes stand round a clock with home at the top. The piece opens from the middle, like a seed head.
  bloom(d, s) {
    const out = [], X = W / 2, Y = 530, R = 452, step = P / Math.sqrt(Math.PI), n = Math.floor((R / step) ** 2), turn = Math.PI * (3 - Math.sqrt(5));
    for (let i = 4; i < n; i++) {
      const r = step * Math.sqrt(i), a = i * turn, t = (r / R) ** 1.25 * d.end, per = P / R * d.end * 1.25 * (r / R) ** 0.25;
      const [v, from, to] = tone(d, s, t, per, (m) => { const b = TAU * pc(m - s.home) / 12, gap = Math.abs(((a - b) % TAU + TAU + Math.PI) % TAU - Math.PI); return gap * r / P / (1 + r / 130); });
      out.push([X + r * Math.sin(a), Y - r * Math.cos(a), v * P / 2, t, from, to]);
    }
    return out;
  },
  // One ridge for each section, the first furthest away. The melody's height shapes the ridge, and its notes rise off it.
  dunes(d, s) {
    const out = [], n = d.sections.length, cols = 81, x0 = (W - (cols - 1) * P) / 2, top = 560, low = H - 64, ridges = d.sections.map((c, i) => {
      const len = c.end - c.t, base = lerp(top, low - 40, (i + 0.6) / n), amp = 120 + 110 * s.tense(c), mine = s.melody.filter((o) => o.t >= c.t && o.t < c.end);
      const y = (x) => { const u = (x - x0) / (W - 2 * x0); let a = 0.5, b = 0.12; for (const o of mine) { const g = Math.exp(-(((o.t - c.t) / len - u) ** 2) / 0.006); a += g; b += g * s.pitch(o.m); } return base - amp * (b / a) * Math.min(1, 0.45 + a / 5); };
      return { c, len, mine, y };
    });
    const hidden = (i, x, y) => ridges.slice(i + 1).some((r) => y > r.y(x) - P * 0.8), moment = (r, x) => r.c.t + r.len * clamp((x - x0) / (W - 2 * x0)), taken = [];
    ridges.forEach((r, i) => {
      for (const o of r.mine) { const x = x0 + (o.t - r.c.t) / r.len * (W - 2 * x0), y = r.y(x) - 16 - 62 * s.pitch(o.m); if (!hidden(i, x, y)) { const size = P * (0.3 + 0.62 * s.weight(o) ** 2); out.push([x, y, size, o.t, o.t, 0]); taken.push([x, y, size]); } }
    });
    const free = (x, y, r) => taken.every((q) => Math.hypot(q[0] - x, q[1] - y) > q[2] + r + 1.5); // room round each note, so it stays round
    ridges.forEach((r, i) => {
      for (let k = 0; k < 40; k++) for (let c = 0; c < cols; c++) {
        const x = x0 + c * P, y = r.y(x) + k * P; if (y > low || hidden(i, x, y)) continue;
        const t = moment(r, x), held = d.chords.findLast((q) => q.t <= t), size = P / 2 * (0.12 + 0.84 * Math.exp(-k / (1.8 + 3.4 * s.tense(r.c))));
        if (free(x, y, size)) out.push([x, y, size, t, k < 1 && held ? held.t : -1, held?.end ?? 0]);
      }
    });
    // the home note is a low sun, further right for a higher one
    const R = 15, X = lerp(x0 + R * P, W - x0 - R * P, s.home / 11), Y = 455;
    for (let k = 0; k <= R; k++) { const m = Math.max(1, Math.round(TAU * k)); for (let i = 0; i < m; i++) { const a = TAU * i / m, x = X + k * P * Math.cos(a), y = Y + k * P * Math.sin(a); if (!hidden(-1, x, y) && free(x, y, P * 0.44)) out.push([x, y, P * 0.44, 0, -1, 0]); } }
    return out;
  },
};

const kept = new WeakMap();
/** A layout's dots, worked out once for each piece. */
export function dotsOf(d, layout = layoutOf(d)) { let k = kept.get(d); if (!k) kept.set(d, k = {}); return k[layout] ??= LAY[layout](d, score(d)); }

export function draw(ctx, d, { layout = layoutOf(d), time = Infinity, pop = 0.001, glow = 4, on = false } = {}) {
  const { paper, ink, lit } = paperOf(d, on), T = Math.min(time, d.end), live = time < d.end, scale = ctx.canvas.width / W, bright = [];
  const fill = (list, colour) => { ctx.fillStyle = colour; for (let i = 0; i < list.length; i += 400) { ctx.beginPath(); for (const [x, y, r] of list.slice(i, i + 400)) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } ctx.fill(); } };
  ctx.save(); ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = paper; ctx.fillRect(0, 0, W, H);
  const dim = [];
  for (const [x, y, r, t, from, to] of dotsOf(d, layout)) {
    const small = Math.min(r, P * 0.045), size = t > T ? small : lerp(small, r, ease((T - t) / pop));
    if (live && from >= 0 && t <= T && from <= T && T < (to || from + glow)) bright.push([x, y, Math.min(size * 1.35, Math.max(size, P * 0.56))]); else dim.push([x, y, size]);
  }
  fill(dim, ink); fill(bright, lit);
  caption(ctx, d, T, ink, fill, layout === 'dunes');
  ctx.restore();
}

export const minutes = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`;
function caption(ctx, d, T, ink, fill, top) {
  const L = 60, R = W - 60, y = top ? 172 : 1246, font = (px) => `400 ${px}px Jost, Futura, "Century Gothic", sans-serif`;
  ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.letterSpacing = '-6px'; ctx.font = font(160); const wide = ctx.measureText(d.name).width; if (wide > R - L) ctx.font = font(160 * (R - L) / wide); ctx.fillText(d.name, L - 7, y); ctx.letterSpacing = '0px';
  ctx.font = font(27); ctx.fillText(`Seed ${d.seed}`, L, y + 54); ctx.fillText(`${d.key} ${d.mode}, ${d.tempo} bpm`, L + 300, y + 54);
  ctx.textAlign = 'right'; ctx.fillText(minutes(d.end), R, y + 54); ctx.textAlign = 'left';
  // the form: a run of dots for each section, bigger when it is tense
  const n = 81, dots = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * d.end, k = d.sections.findLastIndex((s) => s.t <= t), cut = i && d.sections.findLastIndex((s) => s.t <= (i - 0.5) / n * d.end) !== k; if (cut) continue; dots.push([L + 5 + i * (R - L - 10) / (n - 1), y + 90, t <= T ? 2 + 3.4 * clamp(d.sections[Math.max(0, k)].tension) : 1]); }
  fill(dots, ink);
}
