// Hush Live's colours.
import { PLACES } from './schedule.mjs';
import { clamp, lerp, pc } from '../posters/draw.mjs';

export const NOTE = { C: 0, 'C♯': 1, D: 2, 'E♭': 3, E: 4, F: 5, 'F♯': 6, G: 7, 'A♭': 8, A: 9, 'B♭': 10, B: 11 };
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
