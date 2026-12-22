// The broadcast: what Hush Live plays, and when. Everything follows from the clock, so every
// listener works out the same day on their own. One seed a day (UTC), so each day is a new composer,
// and a new place every half hour, reached on the first phrase after its time.
//
// Changing anything here, or the engine's version, changes the music for anyone who has the new page
// while others still have the old one, until they reload.

export const SLOT = 1800;
export const DAY = 86400;
export const SLOTS = DAY / SLOT;

const colour = { harmony: 'colour', theme: true, arc: 0.5, gentle: 0.2, loops: 0 };
export const PLACES = {
  harbour:  { name: 'Harbour',     root: 'D', mode: 'dorian',   style: 'felt',      tempo: 56, bright: 0.45, density: 0.28, noise: 0.25, ...colour },
  dawn:     { name: 'Dawn',        root: 'G', mode: 'lydian',   style: 'glass',     tempo: 50, bright: 0.55, density: 0.22, noise: 0.3,  ...colour, loops: 0.4 },
  river:    { name: 'River',       root: 'E', mode: 'dorian',   style: 'harp',      tempo: 54, bright: 0.5,  density: 0.28, noise: 0.25, ...colour },
  tundra:   { name: 'Tundra',      root: 'B', mode: 'aeolian',  style: 'choir',     tempo: 44, bright: 0.4,  density: 0.18, noise: 0.45, ...colour, form: 'moments' },
  lagoon:   { name: 'Lagoon',      root: 'F', mode: 'lydian',   style: 'vibes',     tempo: 48, bright: 0.45, density: 0.26, noise: 0.2,  ...colour },
  deepsea:  { name: 'Deep sea',    root: 'E', mode: 'aeolian',  style: 'deep',      tempo: 40, bright: 0.3,  density: 0.2,  noise: 0.4,  ...colour, room: 'cathedral', form: 'moments', loops: 0.35 },
  savanna:  { name: 'Savanna',     root: 'G', mode: 'majpenta', style: 'kalimba',   tempo: 62, bright: 0.55, density: 0.3,  noise: 0.25, ...colour },
  chapel:   { name: 'Chapel',      root: 'C', mode: 'ionian',   style: 'cathedral', tempo: 40, bright: 0.45, density: 0.2,  noise: 0.1,  ...colour },
  attic:    { name: 'Attic',       root: 'F', mode: 'ionian',   style: 'tape',      tempo: 52, bright: 0.4,  density: 0.28, noise: 0.15, ...colour, space: 0.6 },
  snowfall: { name: 'Snowfall',    root: 'A', mode: 'lydian',   style: 'crystal',   tempo: 42, bright: 0.55, density: 0.18, noise: 0.35, ...colour, room: 'hall', loops: 0.4 },
  nocturne: { name: 'Nocturne',    root: 'D', mode: 'ionian',   style: 'nocturne',  tempo: 46, bright: 0.4,  density: 0.2,  noise: 0.05, ...colour },
  drive:    { name: 'Night drive', root: 'C', mode: 'aeolian',  style: 'pulse',     tempo: 76, bright: 0.4,  density: 0.22, noise: 0.2,  ...colour, gentle: 0.4 },
};

const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** The day a moment (ms since 1970) falls in: when it began, its seed, and its 48 places in order. */
export function dayOf(ms) {
  const n = Math.floor(ms / (DAY * 1000)), start = n * DAY * 1000, d = new Date(start);
  const seed = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  // every place comes round once before any comes again, and never twice running
  const R = rng(seed), ids = Object.keys(PLACES), order = [];
  while (order.length < SLOTS) {
    const round = ids.slice();
    for (let i = round.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [round[i], round[j]] = [round[j], round[i]]; }
    if (round[0] === order[order.length - 1]) round.push(round.shift());
    order.push(...round);
  }
  return { start, seed, order: order.slice(0, SLOTS) };
}

/** What create() needs for a day. The page adds its audio context and samples. */
export const optionsFor = (day) => ({ seed: day.seed, places: PLACES, place: day.order[0], loopLengths: [23.5, 25.875, 29.9375] });

/** The day's changes of place, for start({ timeline }) and for the ones still to come: each is asked for a minute early. */
export const timelineFor = (day) => day.order.slice(1).map((place, i) => {
  const at = (i + 1) * SLOT;
  return [at - 60, (hush, time) => hush.transition(place, { at: 'phrase', after: time + 60 })];
});
