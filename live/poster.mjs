// The picture on Hush Live: each form of the music draws itself as a poster while it plays, in the
// layouts of the seed posters (posters/draw.mjs), but in its own colours (colours.mjs) and wide enough to fill a television.
// posterAt() works out what the poster is from what has been played; Scene draws it.
import { PLACES, SLOT } from './schedule.mjs';
import { compose } from '../posters/compose.mjs';
import { LAYOUTS, TAU, clamp, lerp, pc, ease } from '../posters/draw.mjs';
import { paletteOf, NOTE, css, mix, fifths } from './colours.mjs';

const SHORT = 120, GUESS = 420; // a poster shorter than this many seconds runs on into the next form

/**
 * The poster showing `t` seconds into a day. A new one starts with each form, and when a new place is
 * reached; if a place arrives near the end of a form, its poster takes in the next form too.
 * `tape` is what has been played: { forms, marks, places, phrases, tension, chords, notes, loops }.
 * Everyone listening gets the same answer, whenever they joined.
 */
export function posterAt(tape, day, t) {
  const heard = (a) => a.filter((e) => e.t <= t), forms = heard(tape.forms);
  const phrase = tape.phrases.findLast((p) => p.t <= t), length = phrase ? phrase.beats * 60 / phrase.tempo : 10;
  // every section of every form: when it began, or when it should
  const plan = forms.map((f, i) => {
    const next = forms[i + 1], until = next?.t ?? Infinity, marks = tape.marks.filter((m) => m.t >= f.t - 0.01 && m.t < until - 0.01 && m.t <= t);
    let at = f.t;
    const sections = f.sections.map((s, k) => { const start = marks[k]?.t ?? Math.max(at, t); at = start + s.phrases * length; return { id: `${f.form}.${k}`, t: start, role: s.role }; }).slice(0, next ? marks.length : undefined); // a new place can cut a form short
    const end = next ? until : at; sections.forEach((s, k) => { s.end = sections[k + 1]?.t ?? end; });
    return { t: f.t, end, form: f.form, sections };
  });
  // where posters begin
  const slot = Math.floor(t / SLOT);
  let arrived = null, open = null;
  const starts = [...forms.map((f) => ({ t: f.t, form: f.form })), ...heard(tape.places).map((p) => ({ ...p, slot: Math.floor((p.t + 5) / SLOT) }))].sort((a, b) => a.t - b.t);
  for (const s of starts) {
    if (s.place) { arrived = s; const now = plan.findLast((f) => f.t <= s.t); open = { t: s.t, form: now?.form ?? 0, joined: !now || now.end - s.t < SHORT }; continue; }
    const here = arrived ? arrived.slot : Math.floor(s.t / SLOT);
    if (arrived && Math.floor(s.t / SLOT) > here) continue; // the next place is a moment away
    if (open?.joined) { open.joined = false; open.took = true; } else open = { t: s.t, form: s.form };
  }
  arrived ||= t < SLOT + 60 ? { slot: 0, place: day.order[0] } : { slot, place: day.order[slot] };
  open ||= { t: Math.max(0, t - 1), form: 0, joined: true };
  const sections = plan.flatMap((f) => f.sections).filter((s) => s.end > open.t + 0.01).map((s) => ({ ...s, t: Math.max(s.t, open.t) }));
  let end = sections.at(-1)?.end ?? t;
  if (open.joined) end = Math.max(end, open.t + GUESS);
  for (const s of sections) { const v = tape.tension.filter((e) => e.t >= s.t - 0.01 && e.t < s.end - 0.01 && e.t <= t); s.tension = v.length ? v.reduce((a, e) => a + e.v, 0) / v.length : 0.2; }
  const during = (a) => a.filter((e) => e.t >= open.t - 0.01 && e.t <= t);
  const chords = tape.chords.filter((c, i, a) => c.t <= t && (a[i + 1]?.t ?? Infinity) > open.t).map((c, i, a) => ({ t: Math.max(c.t, open.t), end: a[i + 1]?.t ?? Infinity, notes: c.notes, root: c.root }));
  return {
    id: `${arrived.slot}/${open.t.toFixed(1)}`, place: arrived.place, layout: LAYOUTS[(open.form + arrived.slot) % LAYOUTS.length],
    start: open.t, end: Math.max(end, t + 1), sections, chords, notes: during(tape.notes), loops: during(tape.loops),
  };
}

const DOT = 1.45; // bigger dots than the printed posters: this one is read from a sofa
const SAMPLES = 160;

/** Draws one poster on a stage of any shape. base() is the picture so far; over() what moves in between. */
export class Scene {
  constructor(poster, seed) {
    this.id = poster.id; this.layout = poster.layout; this.place = poster.place;
    // one silent run of the same composer in the same place says how high and how loud its notes go
    const like = compose(seed, poster.place), lows = like.chords.flatMap((x) => x.notes), highs = [...like.notes, ...like.loops].map((n) => n.m);
    const levels = like.notes.map((n) => n.level).sort((a, b) => a - b);
    this.lo = Math.min(...lows); this.hi = Math.max(...lows, ...highs); this.soft = levels[0] || 0; this.loud = levels[Math.floor(levels.length * 0.97)] || 1;
    this.root = NOTE[like.key]; this.P = paletteOf(like); this.tension = new Map(); this.end = 0;
  }
  resize(w, h) { this.w = w; this.h = h; this.wide = w > h * 1.1; this.u = this.wide ? h / 1000 : w / 1000; }
  /** Take in the poster as it is now. Lengths and tensions are only known as they come, so they ease to their new values. */
  update(p, t) {
    this.p = p; this.t = t;
    this.end = this.end ? lerp(this.end, p.end, 0.12) : p.end; if (this.end < t) this.end = p.end;
    for (const s of p.sections) { const was = this.tension.get(s.id); s.tension = was === undefined ? s.tension : lerp(was, s.tension, 0.08); this.tension.set(s.id, s.tension); }
    if (this.layout === 'dunes') this.ridges();
  }
  share(t) { return clamp((t - this.p.start) / (this.end - this.p.start)); }
  pitch(m) { return clamp((m - this.lo) / (this.hi - this.lo || 1), -0.03, 1.05); }
  chord(c) { return mix(this.P.main, this.P.accent, fifths(c.root, this.root) / 7); }
  tense(s, amount) { return mix(this.P.ground, this.P.main, s.t <= this.t ? 0.08 + amount * clamp(s.tension) : 0.06); }
  size(n) { return (this.layout === 'dunes' ? 1.2 : DOT) * this.u * (4 + 9.5 * clamp((n.level - this.soft) / (this.loud - this.soft || 1)) ** 1.4); }
  get circle() { // orbit and bloom: a round picture beside the words, or above them on a tall screen
    const { w, h, wide } = this, low = h < 600, r = Math.min(h * 0.46, w * 0.28, low ? (h - 76) / 2 : h); // a phone on its side: keep clear of the buttons
    return wide ? { x: w * 0.395 + r, y: low ? 68 + r : h * 0.5, r } : { x: w / 2, y: Math.max(70 + w * 0.47, h * 0.35), r: Math.min(w * 0.46, h * 0.28) };
  }

  base(g) {
    const { w, h, P } = this;
    g.fillStyle = css(P.ground); g.fillRect(0, 0, w, h);
    this[this.layout](g);
    if (this.layout !== 'dunes') {
      g.lineWidth = 2.5 * this.u; g.strokeStyle = css(P.ink);
      // in a bloom they would all fall on the same three lines, so only the latest are drawn
      for (const n of this.p.loops) if (this.layout !== 'bloom' || this.t - n.t < 90) { this.dot(g, this.at(n), 11 * this.u); g.stroke(); }
    }
    for (const n of this.p.notes) if (this.t - n.t > 1) this.note(g, n, 1);
  }
  dot(g, [x, y], r) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); }
  note(g, n, grown) {
    const { P, u } = this;
    this.dot(g, this.at(n), this.size(n) * grown); g.fillStyle = css(this.layout === 'dunes' ? P.ink : P.accent); g.fill();
    if (this.layout !== 'dunes') { g.lineWidth = 2 * u; g.strokeStyle = css(P.ground); g.stroke(); }
  }
  /** Thirty times a second: the notes just struck, and where the music is now. `level` is how loud the sound is, 0 to 1. */
  over(g, t, still, level) {
    const { P, u, p } = this;
    g.clearRect(0, 0, this.w, this.h);
    this[`${this.layout}Now`]?.(g, t, still ? 0 : level);
    for (const n of p.notes) {
      const age = t - n.t; if (age < 0 || age > 3) continue;
      if (!still) { this.dot(g, this.at(n), this.size(n) + 34 * u * ease(age / 3)); g.lineWidth = 3 * u; g.strokeStyle = css(this.layout === 'dunes' ? P.ink : P.accent, 0.7 * (1 - age / 3)); g.stroke(); }
      if (age < 1.6) this.note(g, n, still ? 1 : ease(age / 0.5));
    }
  }

  at(n) { return this[`${this.layout}At`](n); }

  // Orbit: one turn of the circle is the whole form, and pitch runs outwards.
  angle(t) { return -Math.PI / 2 + TAU * this.share(t); }
  radius(m) { return this.circle.r * lerp(0.2, 0.9, this.pitch(m)); }
  orbitAt(n) { const { x, y } = this.circle, a = this.angle(n.t), r = this.radius(n.m); return [x + r * Math.cos(a), y + r * Math.sin(a)]; }
  orbit(g) {
    const { x, y, r } = this.circle, { p, t, u } = this;
    for (const s of p.sections) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, r * (0.8 + 0.28 * clamp(s.tension, 0, 0.7)), this.angle(s.t), this.angle(s.end)); g.closePath(); g.fillStyle = css(this.tense(s, 0.75)); g.fill(); }
    g.lineWidth = 15 * u;
    for (const c of p.chords) for (const m of c.notes) { g.beginPath(); g.arc(x, y, this.radius(m), this.angle(c.t), this.angle(Math.min(c.end, t))); g.strokeStyle = css(this.chord(c)); g.stroke(); }
  }
  orbitNow(g, t, level) {
    const { x, y, r } = this.circle, { P, u } = this, a = this.angle(t);
    g.lineWidth = 3 * u; g.strokeStyle = css(P.ink); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); g.stroke();
    this.dot(g, [x, y], r * (0.105 + 0.045 * level)); g.fillStyle = css(P.ink); g.fill(); this.dot(g, [x, y], 9 * u); g.fillStyle = css(P.ground); g.fill();
  }

  // Loom: time runs across the cloth, and low notes are at the bottom.
  get cloth() { return this.wide ? { top: 0, high: this.h * 0.12, low: this.h * 0.57, bottom: this.h * 0.62 } : { top: 0, high: 90, low: this.h * 0.62, bottom: this.h * 0.67 }; }
  loomAt(n) { const { high, low } = this.cloth; return [this.w * this.share(n.t), lerp(low, high, this.pitch(n.m))]; }
  loom(g) {
    const { w, p, t, u } = this, { top, high, low, bottom } = this.cloth, X = (s) => w * this.share(s), thick = (low - high) / (this.hi - this.lo) * 1.5;
    for (const s of p.sections) { g.fillStyle = css(this.tense(s, 0.85)); g.fillRect(X(s.t), top, X(s.end) - X(s.t) + 0.5, bottom - top); }
    for (const c of p.chords) for (const m of c.notes) { g.fillStyle = css(this.chord(c)); g.fillRect(X(c.t) + 1.5 * u, this.loomAt({ t: 0, m })[1] - thick / 2, Math.max(0, X(Math.min(c.end, t)) - X(c.t) - 3 * u), thick); }
    g.lineWidth = 3 * u; g.strokeStyle = css(this.P.accent, 0.55);
    for (const n of p.notes) { const [x, y] = this.loomAt(n); g.beginPath(); g.moveTo(x, y); g.lineTo(X(Math.min(n.t + 7, t)), y); g.stroke(); }
  }
  loomNow(g, t) { const { top, bottom } = this.cloth; g.fillStyle = css(this.P.ink); g.fillRect(this.w * this.share(t) - 1.5 * this.u, top, 3 * this.u, bottom - top); }

  // Bloom: the twelve notes stand round a clock, home at the top. Each chord joins its notes, the first outermost.
  reach(t) { return this.circle.r * (1 - 0.88 * this.share(t)); }
  hour(m) { return -Math.PI / 2 + TAU * pc(m - this.root) / 12; }
  bloomAt(n) { const { x, y } = this.circle, r = this.reach(n.t), a = this.hour(n.m); return [x + r * Math.cos(a), y + r * Math.sin(a)]; }
  petal(g, c, r) {
    const { x, y } = this.circle, hours = [...new Set(c.notes.map((m) => pc(m - this.root)))].sort((a, b) => a - b).map((h) => this.hour(h + this.root));
    g.beginPath(); hours.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a))); g.closePath(); g.lineJoin = 'round';
  }
  bloom(g) {
    const { x, y, r } = this.circle, { P, p, t, u } = this;
    this.dot(g, [x, y], r); g.fillStyle = css(mix(P.ground, P.main, 0.1)); g.fill();
    g.lineWidth = 2 * u; g.strokeStyle = css(mix(P.ground, P.main, 0.28));
    for (let i = 0; i < 12; i++) { const a = this.hour(this.root + i); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); g.stroke(); }
    for (const c of p.chords) {
      const s = p.sections.findLast((e) => e.t <= c.t + 0.01), grown = ease((t - c.t) / 3), col = mix(this.chord(c), P.ground, 0.62 - 0.75 * clamp(s?.tension ?? 0.2, 0, 0.75));
      this.petal(g, c, this.reach(c.t) * lerp(0.6, 1, grown));
      g.fillStyle = g.strokeStyle = css(col, grown); g.fill(); g.lineWidth = 11 * u; g.stroke(); g.lineWidth = 2.4 * u; g.strokeStyle = css(P.ground, grown); g.stroke();
    }
  }
  bloomNow(g, t, level) { // the chord sounding, outlined
    const c = this.p.chords.at(-1); if (!c) return;
    const grown = ease((t - c.t) / 3);
    this.petal(g, c, this.reach(c.t) * lerp(0.6, 1, grown)); g.lineWidth = (3 + 5 * level) * this.u; g.strokeStyle = css(this.P.ink, grown); g.stroke();
  }

  // Dunes: one ridge for each section, the first furthest away. The melody's height shapes the ridge.
  ridges() {
    const { p, t, h, u } = this, N = p.sections.length, top = this.wide ? 0.66 : 0.52, tall = this.wide ? 1 : 1.25;
    this.dune = p.sections.map((s, i) => {
      const length = s.end - s.t, foot = h * lerp(top, 1, (i + 0.4) / N), up = ease((t - s.t) / Math.min(60, length * 0.35)), mine = p.notes.filter((n) => n.t >= s.t && n.t < s.end);
      const amp = (60 + 160 * clamp(s.tension)) * up * u * tall;
      // a new note lifts the ridge slowly, so the land swells instead of jumping
      const y = Array.from({ length: SAMPLES + 1 }, (_, k) => { let a = 0.35, b = 0.12; for (const n of mine) { const v = Math.exp(-(((n.t - s.t) / length - k / SAMPLES) ** 2) / 0.00605) * ease((t - n.t) / 8); a += v; b += v * this.pitch(n.m); } return foot - amp * (b / a) * Math.min(1, 0.4 + a / 4) - 14 * u * Math.sin(k / SAMPLES * 5 + i * 2.1); });
      return { s, length, y, up };
    });
  }
  ridge(d, x) { const k = clamp(x) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(k)); return lerp(d.y[i], d.y[i + 1], k - i); }
  dunesAt(n) { const d = this.dune.findLast((r) => r.s.t <= n.t + 0.01) || this.dune[0]; if (!d) return [-99, -99]; const x = (n.t - d.s.t) / d.length; return [x * this.w, this.ridge(d, x) - (14 + 46 * this.pitch(n.m)) * this.u]; }
  dunes(g) {
    const { w, h, P, p, t, u, wide } = this, N = p.sections.length;
    this.dot(g, [w * (wide ? lerp(0.55, 0.88, this.root / 11) : lerp(0.25, 0.75, this.root / 11)), h * (wide ? 0.45 : 0.46)], (wide ? 190 : 175) * u); g.fillStyle = css(P.accent); g.fill();
    this.dune.forEach((d, i) => {
      const near = mix(mix(P.ground, P.main, 0.18 + 0.82 * (i + 1) / N), P.ink, P.dark ? 0 : 0.3 * i / N);
      g.beginPath(); g.moveTo(0, h); for (let k = 0; k <= SAMPLES; k++) g.lineTo(k / SAMPLES * w, d.y[k]); g.lineTo(w, h); g.closePath(); g.fillStyle = css(mix(P.ground, near, lerp(0.45, 1, d.up))); g.fill();
      g.lineWidth = 7 * u;
      for (const c of p.chords) {
        const a = (Math.max(c.t, d.s.t) - d.s.t) / d.length, b = (Math.min(c.end, d.s.end, t) - d.s.t) / d.length; if (b <= a) continue;
        g.beginPath(); for (let x = a; ; x += 0.006) { const v = Math.min(x, b); g.lineTo(v * w, this.ridge(d, v) + 9 * u); if (x >= b) break; } g.strokeStyle = css(mix(this.chord(c), P.ink, 0.12)); g.stroke();
      }
    });
  }
}
