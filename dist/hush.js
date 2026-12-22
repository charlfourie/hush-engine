/*! Hush Engine 1.4.0 · MIT · https://github.com/charlfourie/hush-engine */
(function (global) {
'use strict';
/*
 * Hush Engine: generative ambient music for the browser and games.
 *
 * A small modular synth on the Web Audio API. Nothing is pre-recorded: every note
 * is chosen live from a seeded random walk over the current scale, so the music
 * never loops, but each place always sounds like itself.
 *
 * Layers (all feed a shared reverb and a tempo-synced ping-pong delay, then a soft compressor):
 *   drone   3 detuned voices through a slowly swept low-pass, drifting between voicings
 *   pad     4-note chords, slow attack and release, overlapping every 18–28 s
 *   bells   sparse 2-operator FM bells walking the scale, mostly sent to the delay
 *   wind    looped noise through drifting band-pass filters
 *   motion  a low pulsing hum, faded in while something is travelling
 *   blips   faint two-tone beacons, only when up close
 *   loops   Eno-style tape loops: a few notes, each repeating on its own period, the periods chosen
 *           so they never line up, so the loops keep making combinations nobody wrote
 *
 * Over hours, not minutes: motifs drift a note at a time once each full form has gone by, a
 * section can rest and breathe, and echoes can run free of the beat, so repetition never
 * becomes something a listener can hear.
 *
 * Changes are made the way a musician would make them:
 *   key and mode move one note at a time, by the shortest path around the circle of
 *   fifths and the ladder of modes, so every step shares all its notes but one;
 *   pad notes that no longer fit are faded out; tempo eases in a few percent per beat;
 *   echoes cross-fade to the new tempo instead of warping in pitch.
 *
 * MIT licence. https://github.com/charlfourie/hush-engine
 */

const VERSION = '1.4.0';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// an elastic wall, after Xenakis's GENDY: a step past lo or hi is reflected back inside, not cut off
const wall = (v, a, b) => clamp(v > b ? 2 * b - v : v < a ? 2 * a - v : v, a, b);
const pc = (m) => ((m % 12) + 12) % 12;
function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Calm, consonant scales, as semitones above the root, from brightest to darkest. A place can also pass its own array. */
const SCALES = {
  lydian: [0, 2, 4, 6, 7, 9, 11],
  ionian: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  majpenta: [0, 2, 4, 7, 9],
  minpenta: [0, 3, 5, 7, 10],
};
const MODE_NAMES = { ionian: 'major', lydian: 'Lydian', mixolydian: 'Mixolydian', dorian: 'Dorian', aeolian: 'Aeolian', majpenta: 'major pentatonic', minpenta: 'minor pentatonic' };
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const NOTE_INDEX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/**
 * Ready-made sets of places. A place is { name, root, mode, bright, density, noise, space, tempo }:
 *   root     the key, as a note name ('D', 'F#', 'Bb') or semitones above C
 *   mode     a name from SCALES, or an array of semitones
 *   bright   0–1, from muffled to glassy                  (default 0.45)
 *   density  0–1, how often the bells ring                (default 0.25)
 *   noise    0–1, how much wind                           (default 0.35)
 *   space    0–1, how much reverb                         (default 0.85)
 *   tempo    beats per minute; the echoes follow it       (default 50)
 *   style    the instruments, from STYLES                 (default 'glass')
 *   room     the reverb's space, from ROOMS               (default: the style's, or 'hall')
 *   harmony  'plain' or 'colour', from HARMONIES          (default: create()'s, or 'plain')
 *   theme    true (the style's theme), false, or { head, tail } (default: create()'s, or false)
 *   arc      0–1, how much the mood moves in slow arcs     (default: create()'s, or 0)
 *   gentle   0–1, how even and soft the notes are          (default: create()'s, or 0)
 */
const PRESETS = {
  hush: {
    dawn:    { name: 'Dawn',       root: 'G', mode: 'lydian',   bright: 0.55, density: 0.22, noise: 0.35, style: 'glass' },
    harbour: { name: 'Harbour',    root: 'D', mode: 'dorian',   bright: 0.45, density: 0.30, noise: 0.30, style: 'felt', tempo: 56 },
    meadow:  { name: 'Meadow',     root: 'A', mode: 'majpenta', bright: 0.55, density: 0.28, noise: 0.25, style: 'chime', tempo: 60 },
    deepsea: { name: 'Deep sea',   root: 'E', mode: 'aeolian',  bright: 0.30, density: 0.20, noise: 0.45, style: 'deep', tempo: 40 },
    tundra:  { name: 'Tundra',     root: 'B', mode: 'minpenta', bright: 0.40, density: 0.18, noise: 0.55, style: 'choir', tempo: 44 },
    attic:   { name: 'Attic',      root: 'F', mode: 'ionian',   bright: 0.40, density: 0.28, noise: 0.15, style: 'tape', tempo: 52, space: 0.6 },
    drive:   { name: 'Night drive', root: 'C', mode: 'aeolian', bright: 0.50, density: 0.25, noise: 0.20, style: 'pulse', tempo: 84 },
    savanna: { name: 'Savanna',    root: 'G', mode: 'majpenta', bright: 0.55, density: 0.30, noise: 0.25, style: 'kalimba', tempo: 64 },
    river:   { name: 'River',      root: 'E', mode: 'dorian',   bright: 0.50, density: 0.28, noise: 0.30, style: 'harp', tempo: 54 },
    lagoon:  { name: 'Lagoon',     root: 'F', mode: 'lydian',   bright: 0.45, density: 0.26, noise: 0.20, style: 'vibes', tempo: 48 },
    chapel:  { name: 'Chapel',     root: 'C', mode: 'ionian',   bright: 0.45, density: 0.20, noise: 0.10, style: 'cathedral', tempo: 40 },
    snowfall: { name: 'Snowfall',  root: 'A', mode: 'lydian',   bright: 0.60, density: 0.18, noise: 0.40, style: 'crystal', tempo: 42 },
    nocturne: { name: 'Nocturne',  root: 'D', mode: 'ionian',   bright: 0.40, density: 0.20, noise: 0.05, style: 'nocturne', tempo: 46 },
    terminal: { name: 'Terminal',  root: 'F', mode: 'ionian',   bright: 0.45, density: 0.12, noise: 0.15, style: 'airports', tempo: 40, breath: 0.3 },
    tidepool: { name: 'Tide pool', root: 'D', mode: 'majpenta', bright: 0.50, density: 0.32, noise: 0.25, style: 'kalimba', tempo: 58, cycle: 7 },
  },
  // Deprecated: moved to examples/charted-dark.mjs, and leaves PRESETS in 0.8.
  chartedDark: {
    deep:      { name: 'Deep dark',          root: 'G', mode: 'lydian',   bright: 0.50, density: 0.18, noise: 0.55 },
    halvard:   { name: 'Halvard Collective', root: 'D', mode: 'dorian',   bright: 0.45, density: 0.30, noise: 0.30 },
    kell:      { name: 'Kell Compact',       root: 'A', mode: 'majpenta', bright: 0.55, density: 0.28, noise: 0.25 },
    blacktide: { name: 'Black Tide',         root: 'E', mode: 'aeolian',  bright: 0.30, density: 0.20, noise: 0.45 },
    unclaimed: { name: 'Unclaimed space',    root: 'B', mode: 'minpenta', bright: 0.40, density: 0.20, noise: 0.40 },
  },
};

const LAYERS = ['drone', 'pad', 'bells', 'wind', 'motion', 'blips', 'pulse', 'texture', 'loops', 'overtones'];

/**
 * Styles: the instruments and how they behave. A style changes the sound, not the key.
 *   lead     the melody instrument: bell (FM glass), piano (felt piano), whistle (breathy sine), gamelan (paired metal)
 *   pad      the chord instrument: saw (warm synth), organ (soft sines), choir (vowel formants), dark (low, closed filter)
 *   drone, padLevel, leadLevel   relative levels
 *   density  how busy the melody is, times the place's density
 *   octave   melody register, in octaves from the octave above middle C
 *   echo     how much of the melody goes to the delay
 *   tone     how open the master filter is
 *   wow      tape wow and flutter, 0–1
 *   crackle  vinyl crackle, 0–1
 *   arp      a sequenced arpeggio on the chord, 0–1
 *   loops    how much of the tape-loop layer plays, 0–1 (a place or mood can override it)
 *   overtones  how loud the harmonic voice is, 0–1: a line sung in the drone's upper harmonics (1.3)
 *   echoes   'beat' (timed to the tempo) or 'free' (long tape echoes that drift against the beat)
 *   reverse  chance that a new chord is swelled into by a reversed note, 0–1
 *   slow     chance that a loop note is a recording played at half speed, 0–1
 */
const BASE_STYLE = { drone: 1, padLevel: 1, leadLevel: 1, density: 1, octave: 0, echo: 1, tone: 1, wow: 0, crackle: 0, arp: 0, gain: 1, loops: 0, overtones: 0, echoes: 'beat', reverse: 0, slow: 0 };
const style = (o) => ({ ...BASE_STYLE, ...o });
const STYLES = {
  glass: { lead: 'bell',    pad: 'saw',   drone: 1,   padLevel: 1,   leadLevel: 1,   density: 1,   octave: 0,  echo: 1,   tone: 1,    wow: 0, crackle: 0, arp: 0 },
  felt:  { lead: 'piano',   pad: 'organ', drone: 0.6, padLevel: 0.9, leadLevel: 1.8, density: 1.5, octave: -1, echo: 0.35, tone: 0.9, wow: 0, crackle: 0, arp: 0, leadSample: 'piano', room: 'chamber' , gain: 1.84 },
  tape:  { lead: 'piano',   pad: 'organ', drone: 0.7, padLevel: 0.9, leadLevel: 1.3, density: 1.2, octave: -1, echo: 0.5, tone: 0.55, wow: 1, crackle: 1, arp: 0, leadSample: 'piano', room: 'chamber' , gain: 1.53, reverse: 0.3 },
  choir: { lead: 'whistle', pad: 'choir', overtones: 0.5, drone: 0.8, padLevel: 1.4, leadLevel: 0.9, density: 0.7, octave: 0,  echo: 0.6, tone: 0.95, wow: 0, crackle: 0, arp: 0 , gain: 1.22 },
  chime: { lead: 'gamelan', pad: 'saw',   drone: 0.7, padLevel: 0.6, leadLevel: 1.6, density: 1.9, octave: 0, echo: 0.8, tone: 1,    wow: 0, crackle: 0, arp: 0 , gain: 1.32 },
  deep:  { lead: 'bell',    pad: 'dark',  overtones: 0.8, drone: 1.1, padLevel: 1,   leadLevel: 0.6, density: 0.4, octave: -1, echo: 1,   tone: 0.5,  wow: 0, crackle: 0, arp: 0 , gain: 0.92 },
  pulse: { lead: 'bell',    pad: 'saw',   drone: 0.8, padLevel: 0.85, leadLevel: 0.7, density: 0.6, octave: 0, echo: 1,   tone: 1,    wow: 0, crackle: 0, arp: 1 , gain: 1.22 },
  // Sampled styles: real instruments from the Versilian Community Sample Library (CC0). Until a
  // style's samples have loaded (or if they can't be), its synth fallback plays instead.
  kalimba:   style({ lead: 'piano', leadSample: 'kalimba', pad: 'organ', drone: 0.6, padLevel: 0.7, leadLevel: 1.2, density: 1.7, echo: 0.7, room: 'chamber' , gain: 1.9 }),
  harp:      style({ lead: 'piano', leadSample: 'harp', pad: 'organ', padSample: 'bowedvibes', drone: 0.7, padLevel: 0.9, leadLevel: 1.1, density: 1.4, octave: -1, echo: 0.55 , gain: 1.41 }),
  vibes:     style({ lead: 'bell', leadSample: 'vibes', pad: 'organ', padSample: 'bowedvibes', drone: 0.6, padLevel: 1, leadLevel: 1.1, density: 1.2, octave: -1, echo: 0.5, tone: 0.9 , gain: 1.26 }),
  cathedral: style({ lead: 'bell', leadSample: 'chimes', pad: 'organ', padSample: 'organ', drone: 0.8, padLevel: 0.9, leadLevel: 0.9, density: 0.8, echo: 0.5, room: 'cathedral' , gain: 1.0 }),
  crystal:   style({ lead: 'whistle', leadSample: 'glasses', pad: 'saw', drone: 0.7, padLevel: 0.7, leadLevel: 1, density: 0.6, echo: 0.7, tone: 1, room: 'space' , gain: 1.17 }),
  // After Music for Airports: a few piano notes on tape loops of different lengths, long free
  // echoes, the odd reversed swell, a faint organ underneath and a sparse melody on top.
  // Piano and hums: a grand piano played softly in a long reverb, over voices humming the chord
  // in open voicing (root, fifth, octave, and the third above), the way a choir keeps it warm.
  nocturne:  style({ lead: 'piano', leadSample: 'piano', pad: 'hum', drone: 0.35, padLevel: 1.3, leadLevel: 1.1, density: 0.6, octave: 0, echo: 0.45, tone: 0.8, room: 'cathedral', gain: 1.6 }),
  airports:  style({ lead: 'piano', leadSample: 'piano', loopSample: 'piano', pad: 'organ', drone: 0.5, padLevel: 0.6, leadLevel: 1.2, density: 0.5, octave: -1, echo: 0.6, tone: 0.85, room: 'hall', loops: 1, echoes: 'free', reverse: 0.25, slow: 0.35, gain: 1.9 }),
};
for (const k of Object.keys(STYLES)) STYLES[k] = { ...BASE_STYLE, ...STYLES[k] };

/**
 * Rooms: the reverb's space. A place, a mood or a style can choose one (default 'hall').
 *   secs   length of the tail     damp   how quickly the tail darkens (higher is darker)
 *   pre    pre-delay in seconds   early  discrete early reflections, as in a cave or a small room
 * Every room has some pre-delay, so the dry note is heard clear of its own tail.
 */
const ROOMS = {
  chamber:   { secs: 2.6, damp: 0.7, pre: 0.012, early: 4 },
  hall:      { secs: 7, damp: 0.8, pre: 0.025, early: 0 },
  cathedral: { secs: 11, damp: 0.86, pre: 0.035, early: 3 },
  cave:      { secs: 5, damp: 0.95, pre: 0.018, early: 7 },
  space:     { secs: 15, damp: 0.7, pre: 0.05, early: 0 },
};
function roomOf(v, id) {
  if (v == null) return null;
  if (!ROOMS[v]) throw new TypeError(`Hush Engine: ${id} has an unknown room "${v}". Use one of ${Object.keys(ROOMS).join(', ')}.`);
  return v;
}

// Where the instruments live: served free by jsDelivr from this repository, pinned to the commit
// that added them, so a published version always gets exactly the samples it was tuned against.
const DEFAULT_SAMPLES = 'https://cdn.jsdelivr.net/gh/charlfourie/hush-engine@70406c3c3917146a441f1161ba5d3f1d64dd9bba/samples/';
// How each sampled instrument is played: attack and release (s), how long a melody note is held
// before it is let go (null: let the sample ring out), and a level trim.
const PLAY = {
  piano:      { attack: 0.003, hold: null, release: 0.5, level: 1.6 },
  kalimba:    { attack: 0.002, hold: null, release: 0.3, level: 1.5 },
  vibes:      { attack: 0.003, hold: null, release: 0.6, level: 1.5 },
  harp:       { attack: 0.002, hold: null, release: 0.5, level: 1.5 },
  chimes:     { attack: 0.003, hold: null, release: 0.8, level: 1.3 },
  glasses:    { attack: 0.5, hold: 2.4, release: 2.2, level: 1.3 },
  bowedvibes: { attack: 0.8, hold: 3, release: 2.5, level: 1.2 },
  organ:      { attack: 0.3, hold: 3, release: 1.5, level: 0.35 },
};
function styleOf(v, id) {
  if (v == null) return 'glass';
  if (!STYLES[v]) throw new TypeError(`Hush Engine: ${id} has an unknown style "${v}". Use one of ${Object.keys(STYLES).join(', ')}.`);
  return v;
}
const TEMPO_RANGE = [30, 120];

function rootOf(r, id) {
  if (typeof r === 'number' && Number.isFinite(r)) return pc(Math.round(r));
  const k = typeof r === 'string' ? r.trim().replace('♯', '#').replace('♭', 'b') : r;
  if (typeof k === 'string' && k in NOTE_INDEX) return NOTE_INDEX[k];
  throw new TypeError(`Hush Engine: ${id} has an unknown key ${JSON.stringify(r)}. Use a note name like 'D' or 'F#', or 0–11.`);
}
function scaleOf(m, id) {
  if (Array.isArray(m)) {
    const s = [...new Set(m.map((x) => pc(Math.round(x))))].sort((a, b) => a - b);
    if (!s.includes(0) || s.length < 3) throw new TypeError(`Hush Engine: ${id} needs a scale with the root (0) and at least three notes.`);
    return { scale: s, mode: s.join(','), modeName: 'custom scale' };
  }
  const name = m ?? 'dorian';
  if (!SCALES[name]) throw new TypeError(`Hush Engine: ${id} has an unknown mode "${m}". Use one of ${Object.keys(SCALES).join(', ')}, or an array of semitones.`);
  return { scale: SCALES[name], mode: name, modeName: MODE_NAMES[name] };
}
function num(id, k, v, lo = 0, hi = 1) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`Hush Engine: ${id}.${k} must be a number from ${lo} to ${hi}.`);
  return clamp(v, lo, hi);
}

// A leitmotif: up to eight scale degrees (0 is home), or true for one made from the place's name.
function motifOf(v, id, who) {
  if (v == null || v === false) return null;
  if (v === true) {
    let h = 2166136261;
    for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const r = mulberry(h >>> 0), n = 4 + ((r() * 3) | 0), deg = [[0, 2, 4][(r() * 3) | 0]];
    for (let k = 1; k < n; k++) deg.push(deg[k - 1] + (r() < 0.7 ? 1 : 2) * (k < n / 2 ? 1 : -1) * (r() < 0.8 ? 1 : -1));
    return deg;
  }
  if (!Array.isArray(v) || !v.length || v.length > 8 || !v.every((d) => Number.isInteger(d) && Math.abs(d) <= 14)) {
    throw new TypeError(`Hush Engine: ${who}.motif must be true, or 1–8 whole scale degrees (0 is home).`);
  }
  return v.slice();
}

/**
 * Stingers, or cues: short phrases in the current key, on the current instrument, starting on the next beat.
 * deg(L) gives scale degrees (L = notes in the scale, so L is the octave); spacing is in eighth notes.
 * Cues marked home land on the tonic and are confirmed with a soft home chord; the others are
 * played over the chord sounding when you call cue() (stinger() plays every one over home).
 */
const STINGERS = {
  discover: { deg: (L) => [0, 2, 4, L], spacing: 1, level: 1.1 },
  arrive:   { deg: () => [4, 2, 1, 0], spacing: 2, level: 1, home: true },
  success:  { deg: (L) => [0, 2, 4, L, L + 2], spacing: 1, level: 1.2, home: true },
  reward:   { deg: (L) => [L, L + 2, L + 4, 2 * L], spacing: 0.5, level: 1 },
  danger:   { deg: () => [0, -1, 0, -2, -3], spacing: 1, level: 1.1, octave: -1 },
  fail:     { deg: () => [4, 3, 1, 0], spacing: 2.5, level: 0.9, octave: -1 },
  // 0.8
  pickup:   { deg: (L) => [L, L + 4, 2 * L, 2 * L], spacing: 0.5, level: 0.8 },
  levelup:  { deg: (L) => [0, 1, 2, 3, 4, L], spacing: 0.5, level: 1.1, home: true },
  secret:   { deg: (L) => [4, L + 1, L + 4, 2 * L + 1], spacing: 1.5, level: 0.9 },
};
// The names people reach for first, as nouns.
const CUE_ALIASES = { discovery: 'discover', arrival: 'arrive', failure: 'fail', item: 'pickup', 'level-up': 'levelup' };
const CUE_TIMES = ['now', 'beat', 'bar', 'phrase'];

/*
 * Harmony. 'plain' is the harmony every version up to 0.6 played: triads and sevenths stacked on a
 * scale degree, home and back. 'colour' (0.7) plays it the way film and anime scores do:
 *
 *   progressions  chained from a bank of well-loved ones, each style with its own favourites, and the
 *                 music starts away from home (on IV or ii) so it floats before it lands
 *   colour        when the mood rises, a borrowed chord: ♭VI–♭VII–I, the backdoor iv–♭VII7–I, or
 *                 IV–V7/vi–vi; the melody, arpeggio, loops and drone borrow its notes while it sounds
 *   voicing       added sixths, sevenths and ninths in open voicings, the bass on the root or an
 *                 inversion, whichever keeps it moving least, and the upper voices moving smoothly
 *   suspensions   now and then a fourth (or a second) in place of the third, which resolves to it
 *   pedal         the drone can move to the fifth under the dominant, and comes home with the tonic
 *
 * Diatonic progressions are written as degrees of the major scale (0 is I) and played in the mode
 * sounding: in Aeolian, the Royal Road IV–V–iii–vi becomes ♭VI–♭VII–v–i. Colour progressions are
 * [semitones above home, chord] for major-like and minor-like modes. Pentatonic places take their
 * chords from the major or minor scale they come from; custom scales keep plain harmony.
 */
const HARMONIES = ['plain', 'colour'];
const PROGRESSIONS = {
  royal:    { name: 'Royal Road', degrees: [3, 4, 2, 5] },           // IV V iii vi
  walk:     { name: 'falling walk', degrees: [3, 2, 1, 0] },         // IV iii ii I
  fifths:   { name: 'falling fifths', degrees: [2, 5, 1, 4, 0] },    // iii vi ii V I
  cadence:  { name: 'ii–V–I', degrees: [1, 4, 0] },
  plagal:   { name: 'plagal', degrees: [3, 0] },                     // IV I
  float:    { name: 'floating', degrees: [1, 3, 4] },                // ii IV V, left open
  lift:     { name: '♭VI–♭VII–I', colour: { major: [[8, 'maj7'], [10, 'add9'], [0, 'maj9']], minor: [[8, 'maj7'], [10, 'add9'], [0, 'maj9']] } },
  backdoor: { name: 'backdoor', colour: { major: [[5, 'm7'], [10, '7'], [0, 'maj9']], minor: [[5, 'm7'], [10, '7'], [0, 'm9']] } },
  twoOfUs:  { name: 'Just the Two of Us', colour: { major: [[5, 'maj7'], [4, '7'], [9, 'm9']], minor: [[8, 'maj7'], [7, '7'], [0, 'm9']] } },
};
// Chords for colour progressions, as intervals over their root: third, fifth, seventh, ninth.
const QUAL = {
  maj7: { 3: 4, 5: 7, 7: 11, 9: 14 }, maj9: { 3: 4, 5: 7, 7: 11, 9: 14 }, add9: { 3: 4, 5: 7, 9: 14 },
  7: { 3: 4, 5: 7, 7: 10, 9: 14 }, m7: { 3: 3, 5: 7, 7: 10, 9: 14 }, m9: { 3: 3, 5: 7, 7: 10, 9: 14 },
};
// Each style's favourite progressions (weights), its colour chords, and how often it suspends.
const BANK_DEFAULT = { banks: { royal: 2, walk: 2, fifths: 2, cadence: 1, plagal: 1, float: 1 }, colour: { lift: 2, backdoor: 2, twoOfUs: 1 }, sus: 0.18 };
const BANKS = {
  felt:      { banks: { walk: 3, fifths: 2, royal: 2, cadence: 1, float: 1 }, colour: { twoOfUs: 2, backdoor: 2, lift: 1 }, sus: 0.18 },
  tape:      { banks: { walk: 3, royal: 2, plagal: 1, float: 1 }, colour: { backdoor: 2, lift: 1 }, sus: 0.18 },
  nocturne:  { banks: { fifths: 3, walk: 3, royal: 1, cadence: 1 }, colour: { twoOfUs: 3, backdoor: 2, lift: 1 }, sus: 0.21 },
  airports:  { banks: { walk: 2, plagal: 2, float: 1 }, colour: { backdoor: 1, lift: 1 }, sus: 0.15 },
  choir:     { banks: { plagal: 3, walk: 2, fifths: 2, float: 1 }, colour: { lift: 2, backdoor: 1 }, sus: 0.27 },
  cathedral: { banks: { plagal: 3, walk: 2, fifths: 2, cadence: 1 }, colour: { lift: 2, backdoor: 1 }, sus: 0.27 },
  deep:      { banks: { plagal: 2, walk: 2, float: 1 }, colour: { lift: 1, backdoor: 1 }, sus: 0.12 },
  glass:     { banks: { royal: 3, walk: 2, float: 2, plagal: 1 }, colour: { lift: 3, twoOfUs: 1 }, sus: 0.18 },
  crystal:   { banks: { royal: 3, float: 2, walk: 1, plagal: 1 }, colour: { lift: 3, twoOfUs: 1 }, sus: 0.21 },
  vibes:     { banks: { royal: 2, fifths: 2, walk: 2, cadence: 1 }, colour: { twoOfUs: 2, lift: 2 }, sus: 0.15 },
  harp:      { banks: { royal: 3, walk: 2, fifths: 1, float: 1 }, colour: { lift: 2, twoOfUs: 1 }, sus: 0.18 },
};
const ROMAN_NUM = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
// Which mode of the major scale a seven-note scale is (0 Ionian, 1 Dorian … 5 Aeolian), or null.
function parentOf(scale) {
  const maj = SCALES.ionian;
  for (let k = 0; k < 7; k++) if (maj.every((_, i) => pc(maj[(i + k) % 7] - maj[k]) === scale[i])) return k;
  return null;
}
function harmonyOf(v, id) {
  if (v == null) return null;
  const h = v === 'color' ? 'colour' : v;
  if (!HARMONIES.includes(h)) throw new TypeError(`Hush Engine: ${id} has unknown harmony "${v}". Use 'plain' or 'colour'.`);
  return h;
}

/*
 * Themes, after Joe Hisaishi's image albums: a short melody written first, then broken into fragments
 * that are rearranged, varied and recombined, so the music has an identity it keeps coming back to.
 * A theme is two phrases, a head (the question) and a tail (the answer), each up to eight
 * [eighth-note position 0–15, scale degree] pairs. With `theme: true` a place plays its style's theme
 * (one made from the style's name if it has none of its own); you can also give your own.
 *
 *   A sections  state the head and tail, then vary them: a fragment repeated as a sequence, or the
 *               whole phrase with a note or two moved
 *   B sections  develop a fragment of the head: sequences, inversions
 *   C sections  augment it: the fragment at half speed, lower, as if remembered
 *
 * The longer it plays, the more the theme is developed and the more it comes back changed.
 */
const THEMES = {
  felt:     { head: [[0, 2], [2, 4], [4, 5], [6, 4], [10, 2]], tail: [[0, 1], [2, 2], [4, 4], [8, 1], [12, 0]] },
  nocturne: { head: [[0, 4], [3, 5], [4, 4], [6, 2], [8, 7], [12, 6]], tail: [[0, 5], [2, 4], [4, 2], [6, 1], [10, 2], [12, 0]] },
  harp:     { head: [[0, 0], [2, 2], [4, 4], [6, 7], [8, 6], [12, 4]], tail: [[0, 5], [2, 4], [4, 2], [8, 1], [12, 0]] },
  glass:    { head: [[0, 4], [4, 7], [6, 6], [8, 4], [12, 2]], tail: [[0, 3], [4, 2], [6, 1], [8, 2], [12, 0]] },
  choir:    { head: [[0, 0], [4, 1], [6, 2], [8, 4], [12, 3]], tail: [[0, 2], [4, 1], [8, -1], [12, 0]] },
  crystal:  { head: [[0, 7], [4, 6], [6, 4], [10, 5]], tail: [[0, 4], [4, 2], [6, 1], [10, 0]] },
  deep:     { head: [[0, 0], [4, 2], [8, 1], [12, 4]], tail: [[0, 3], [4, 2], [8, -1], [12, 0]] },
};
// A theme made from a name, for styles without one: a rising head and a tail that comes home.
function themeFrom(name) {
  let h = 2166136261;
  for (const ch of String(name)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = mulberry(h >>> 0), line = (n, from, up) => {
    const out = [[0, from]];
    let at = 0, d = from;
    for (let k = 1; k < n; k++) { at += [2, 2, 4, 2, 1][(r() * 5) | 0]; d += (r() < (k < n / 2 === up ? 0.75 : 0.25) ? 1 : -1) * (r() < 0.7 ? 1 : 2); out.push([Math.min(at, 12 + k - n + 1), d]); }
    return out;
  };
  const head = line(4 + ((r() * 2) | 0), [0, 2, 4][(r() * 3) | 0], true), tail = line(4, head[head.length - 1][1] - 1, false);
  tail[tail.length - 1] = [Math.max(tail[tail.length - 1][0], tail[tail.length - 2][0] + 1), 0];
  return { head, tail };
}
function themeOf(v, who) {
  if (v == null) return null;
  if (v === false || v === true) return v;
  const ok = (ph) => Array.isArray(ph) && ph.length >= 2 && ph.length <= 8 && ph.every((n, i) => Array.isArray(n) && Number.isInteger(n[0]) && n[0] >= 0 && n[0] <= 15 && Number.isInteger(n[1]) && Math.abs(n[1]) <= 14 && (!i || n[0] > ph[i - 1][0]));
  if (!v || typeof v !== 'object' || !ok(v.head) || !ok(v.tail)) throw new TypeError(`Hush Engine: ${who}.theme must be true, false, or { head, tail }: 2–8 [position 0–15, scale degree] pairs each, positions rising.`);
  return { head: v.head.map((n) => n.slice()), tail: v.tail.map((n) => n.slice()) };
}

// Echoes: 'beat' follows the tempo; 'free' runs long tape echoes that never line up with it.
function echoesOf(v, id) {
  if (v == null) return null;
  if (v !== 'beat' && v !== 'free') throw new TypeError(`Hush Engine: ${id} has unknown echoes "${v}". Use 'beat' or 'free'.`);
  return v;
}
// Time signature: beats in a bar, 3, 4 or 5 (or '3/4', '4/4', '5/4'). A phrase is two bars.
const METERS = [3, 4, 5];
function meterOf(v, id) {
  if (v == null) return null;
  const m = typeof v === 'string' && /^[345]\/4$/.test(v) ? +v[0] : v;
  if (!METERS.includes(m)) throw new TypeError(`Hush Engine: ${id} has unknown meter "${v}". Use 3, 4 or 5 (or '3/4', '4/4', '5/4').`);
  return m;
}
// The kind of form the deep composer writes: a journey (sections with roles, heading for cadences)
// or moments (still states in 3:2 proportions, no cadences, for sleep, focus and long listening).
const FORM_KINDS = ['journey', 'moments'];
function formOf(v, id) {
  if (v == null) return null;
  if (!FORM_KINDS.includes(v)) throw new TypeError(`Hush Engine: ${id} has unknown form "${v}". Use 'journey' or 'moments'.`);
  return v;
}
// Polymeter: the melody's cell repeats every `cycle` eighth notes, against the steps of a phrase. 0 is off.
function cycleOf(v, id) {
  if (v == null || v === 0 || v === false) return 0;
  if (!Number.isInteger(v) || v < 5 || v > 15) throw new TypeError(`Hush Engine: ${id}.cycle must be 0 (off) or a whole number of eighth notes from 5 to 15.`);
  return v;
}

/**
 * The longest run that occurs twice in a sequence (notes, degrees, anything comparable as a string):
 * { length, first, second } with the start of each occurrence, or length 0 if nothing repeats.
 * Used to check that the music never repeats in a way a listener could hear. O(n log n).
 */
function longestRepeat(seq) {
  const s = Array.from(seq, (x) => String(x)), n = s.length;
  const ids = new Map(), a = s.map((x) => { if (!ids.has(x)) ids.set(x, ids.size + 1); return ids.get(x); });
  const M1 = 2147483629, M2 = 2147483587, B = 1000003;
  const find = (len) => {
    if (!len) return [0, 0];
    let h1 = 0, h2 = 0, p1 = 1, p2 = 1;
    for (let i = 0; i < len; i++) { h1 = (h1 * B + a[i]) % M1; h2 = (h2 * B + a[i]) % M2; if (i) { p1 = (p1 * B) % M1; p2 = (p2 * B) % M2; } }
    const seen = new Map([[h1 + ':' + h2, 0]]);
    for (let i = len; i < n; i++) {
      h1 = ((h1 - a[i - len] * p1 % M1 + M1) * B + a[i]) % M1;
      h2 = ((h2 - a[i - len] * p2 % M2 + M2) * B + a[i]) % M2;
      const k = h1 + ':' + h2, j = seen.get(k), at = i - len + 1;
      if (j != null) {
        let same = true;
        for (let q = 0; q < len && same; q++) same = a[j + q] === a[at + q];
        if (same) return [j, at];
      } else seen.set(k, at);
    }
    return null;
  };
  let lo = 0, hi = n - 1, best = [0, 0];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1, r = find(mid);
    if (r) { lo = mid; best = r; } else hi = mid - 1;
  }
  return { length: lo, first: lo ? best[0] : -1, second: lo ? best[1] : -1 };
}

// Tape-loop lengths, after Eno's Music for Airports: a few seconds apart, and no two in a simple
// ratio (within 1% of a/b for a, b up to 9), so they almost never come back into line.
function loopLengths(count, rnd) {
  const out = [];
  const simple = (x) => { for (let b = 1; b <= 9; b++) for (let a = 1; a <= 9; a++) if (Math.abs(x - a / b) < 0.01 * (a / b)) return true; return false; };
  for (let tries = 0; out.length < count && tries < 500; tries++) {
    const p = +(15 + rnd() * 21).toFixed(3);
    if (out.every((q) => !simple(p / q) && Math.abs(p - q) > 1.2)) out.push(p);
  }
  return out.sort((x, y) => x - y);
}

/** Check and normalise a place definition. Throws a readable error on a mistake. */
function definePlace(id, p) {
  const who = `place "${id}"`;
  if (!p || typeof p !== 'object') throw new TypeError(`Hush Engine: ${who} must be an object.`);
  return {
    id, name: p.name || id,
    root: rootOf(p.root ?? 'D', who), ...scaleOf(p.mode, who),
    bright: num(who, 'bright', p.bright ?? 0.45), density: num(who, 'density', p.density ?? 0.25),
    noise: num(who, 'noise', p.noise ?? 0.35), space: num(who, 'space', p.space ?? 0.85),
    tempo: num(who, 'tempo', p.tempo ?? 50, ...TEMPO_RANGE),
    style: styleOf(p.style, who),
    room: roomOf(p.room, who),
    motif: motifOf(p.motif, id, who),
    loops: p.loops == null ? null : num(who, 'loops', p.loops),
    overtones: p.overtones == null ? null : num(who, 'overtones', p.overtones),
    echoes: echoesOf(p.echoes, who),
    cycle: cycleOf(p.cycle, who),
    meter: meterOf(p.meter, who),
    form: formOf(p.form, who),
    breath: num(who, 'breath', p.breath ?? 0),
    width: num(who, 'width', p.width ?? 1, 0, 2),
    weather: num(who, 'weather', p.weather ?? 0.5),
    harmony: harmonyOf(p.harmony, who),
    theme: themeOf(p.theme, who),
    arc: p.arc == null ? null : num(who, 'arc', p.arc),
    gentle: p.gentle == null ? null : num(who, 'gentle', p.gentle),
    plugins: pluginPlaceOf(p.plugins, who),
  };
}

// A place's settings for plug-ins: { id: { param: number } }, or { id: false } to silence one there.
function pluginPlaceOf(v, who) {
  if (v == null) return null;
  if (typeof v !== 'object' || Array.isArray(v)) throw new TypeError(`Hush Engine: ${who} plugins must be an object of { pluginId: { param: number } }.`);
  const out = {};
  for (const [id, ps] of Object.entries(v)) {
    if (ps === false) { out[id] = false; continue; }
    if (!ps || typeof ps !== 'object' || Array.isArray(ps)) throw new TypeError(`Hush Engine: ${who} plugins.${id} must be an object of numbers, or false.`);
    out[id] = {};
    for (const [k, x] of Object.entries(ps)) {
      if (typeof x !== 'number' || !Number.isFinite(x)) throw new TypeError(`Hush Engine: ${who} plugins.${id}.${k} must be a number.`);
      out[id][k] = x;
    }
  }
  return out;
}

const bits = (root, scale) => scale.reduce((b, iv) => b | (1 << pc(root + iv)), 0);
const popcount = (x) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };

/**
 * The gentlest route from one key and mode to another: a list of [root, mode] steps where
 * each step changes at most one note (or adds or drops one), and the root only moves by a
 * fifth or a fourth, or to a relative key that shares every note. Exported for tests and tools.
 */
function modulationPath(from, to) {
  const states = [];
  for (let r = 0; r < 12; r++) for (const [mode, scale] of Object.entries(SCALES)) states.push({ root: r, mode, scale });
  const key = (s) => s.root + '|' + s.mode;
  const goal = { root: to.root, mode: to.mode, scale: to.scale };
  if (!states.some((s) => key(s) === key(goal))) states.push(goal);
  const start = { root: from.root, mode: from.mode, scale: from.scale };
  if (key(start) === key(goal)) return [];
  if (!states.some((s) => key(s) === key(start))) states.push(start);
  const B = new Map(states.map((s) => [key(s), bits(s.root, s.scale)]));
  const near = (a, b) => {
    const d = popcount(B.get(key(a)) ^ B.get(key(b)));
    if (d > 2) return false;
    const step = pc(b.root - a.root);
    return step === 0 || step === 5 || step === 7 || d === 0;
  };
  // Breadth-first: fewest steps. Among equals, the order of SCALES (bright to dark) keeps routes tidy.
  const prev = new Map([[key(start), null]]);
  let frontier = [start];
  while (frontier.length && !prev.has(key(goal))) {
    const next = [];
    for (const a of frontier) for (const b of states) {
      if (prev.has(key(b)) || !near(a, b)) continue;
      prev.set(key(b), a); next.push(b);
    }
    frontier = next;
  }
  if (!prev.has(key(goal))) return [goal]; // nothing gentler exists: go straight there
  const path = [];
  for (let s = goal; s && key(s) !== key(start); s = prev.get(key(s))) path.unshift({ root: s.root, mode: s.mode, scale: s.scale });
  return path;
}

function impulse(ctx, room, rnd) {
  const { secs, damp, pre, early } = room;
  const sr = ctx.sampleRate, len = (sr * (secs + pre)) | 0, start = (sr * pre) | 0;
  const buf = ctx.createBuffer(2, len, sr);
  const taps = Array.from({ length: early }, () => [((0.004 + rnd() * 0.06) * sr) | 0, (rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.35)]);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = start; i < len; i++) {
      const k = (i - start) / (len - start);
      lp += (rnd() * 2 - 1 - lp) * Math.max(0.02, 0.85 - damp * k); // darkens as it decays
      d[i] = lp * Math.pow(1 - k, 2.2);
    }
    for (const [at, a] of taps) { const j = start + at + ch * 37; if (j < len) d[j] += a; }
  }
  // every room carries the same energy as the hall, so changing room changes the space, not the volume
  let e = 0;
  for (let ch = 0; ch < 2; ch++) for (const v of buf.getChannelData(ch)) e += v * v;
  const k = Math.sqrt((0.5 * sr) / Math.max(e, 1e-9));
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] *= k; }
  return buf;
}
function noiseBuffer(ctx, seconds, rnd) {
  const len = (ctx.sampleRate * seconds) | 0;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) { lp += (rnd() * 2 - 1 - lp) * 0.25; d[i] = lp * 2.5; }
  return buf;
}

// A stand-in for the Web Audio graph that accepts every call and makes no sound. start({ from })
// composes the music that has already gone by against it, so joining an hour in costs no audio at all.
function ghostAudio(time) {
  const param = { value: 0 }, node = { buffer: null, type: '', onended: null };
  for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) param[k] = () => param;
  for (const k of ['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime', 'playbackRate']) node[k] = param;
  node.connect = (to) => to; node.disconnect = node.start = node.stop = () => {}; node.entry = node;
  const ctx = { currentTime: time, sampleRate: 1, state: 'running' };
  for (const k of ['Gain', 'StereoPanner', 'BiquadFilter', 'Oscillator', 'BufferSource']) ctx[`create${k}`] = () => node;
  return { ctx, node };
}

/**
 * Create an engine. Options:
 *   samples      where the sampled instruments live (default DEFAULT_SAMPLES, a free CDN), or false for
 *                synth only, or { baseUrl, fetch } to supply your own loader
 *   seed         number; the same seed and the same calls give the same music
 *   places       { id: place } (default PRESETS.hush)
 *   place        starting place id (default: the first)
 *   volume       0–1 (default 0.5)
 *   mix          per-layer levels, 0–2 each (default 1)
 *   context      an AudioContext to play in (default: a new one, created on start)
 *   destination  an AudioNode to connect to (default: context.destination), e.g. your game's music bus
 *   autoUpdate   false to drive the engine yourself with update() from your game loop (default true)
 *   settle       seconds a new scene must hold before the music follows (default 2.5)
 *   minGap       minimum seconds between scene changes (default 4)
 *   keyStep      seconds between the one-note steps of a key or mode change (default 3)
 *   quality      'high', 'low' or 'auto' (default): 'low' uses lighter instruments, a shorter reverb
 *                and fewer simultaneous melody notes, for weak phones; 'auto' picks from the device
 *   maxVoices    the most melody notes allowed to ring at once (default 16, or 6 on 'low'); the
 *                oldest is faded out quickly to make room
 *   worker       false to use a page timer instead of a tiny Web Worker as the clock (default true)
 *   audioSession false to leave the page's audio session alone; by default, on iOS 16.4+ it is set
 *                to 'playback' so the music plays even with the ringer switch on silent
 *   drift        0–1 (default 0.3): after each full form (A A B A C A), how much the melody's motifs
 *                change, a note or a beat at a time, and now and then retired for new ones; 0 keeps
 *                them for the whole session. Leitmotifs never drift.
 *   loopLengths  seconds for each tape loop (2–8 of them, 1–120 s each); default: chosen from the seed
 *                so that no two are in a simple ratio
 *   unfold       seconds over which the layers come in when the music starts, drone first and melody
 *                later (default 0: everything fades in together over four seconds)
 *   form         the deep composer's kind of form: 'journey' (default) or 'moments' (still states with
 *                no cadences, for sleep, focus and long listening). A place or setMood() too.
 *   budget       most layers sounding at once before the least heard step back (default 5, 0 off)
 *   harmony      'plain' (default, the chords every version to 0.6 played) or 'colour': progressions
 *                from each style's bank, borrowed chords when the mood rises, open voicings with
 *                sixths, sevenths and ninths, suspensions that resolve and a pedal that moves to the
 *                fifth. A place or setMood() can choose its own.
 *   theme        true for each style's theme (THEMES), stated, fragmented, varied and recombined
 *                through the form; or your own { head, tail }. Default false. A place or setMood() too.
 *   arc          0–1 (default 0): how far the mood rises and falls on its own, in slow arcs of a few
 *                minutes (calm, building, peak, release), on top of setIntensity(). A place or setMood() too.
 *   meter        beats in a bar: 3 (a waltz), 4 (default) or 5 (counted 3 + 2). The change waits for the
 *                next phrase, so a bar is never cut short. A place or setMood() too.
 *   gentle       0–1 (default 0): for sleep and quiet listening. Evens out the melody's dynamics
 *                (no note much louder than the rest), softens high notes and the attack of recorded
 *                notes, levels the arpeggio's accents, and plays cues and blips softly. The notes
 *                themselves don't change. A place or setMood() too.
 */
// ---------- the deep composer's forms (1.0) ----------
// A section's role: the motif it draws on, how tense it is (from its first phrase to its last), how
// much the melody plays, how far it moves up or down the scale, how much it swings, and how it ends.
const ROLES = {
  intro: { letter: 'A', tension: [0.1, 0.2], density: 0.45, lift: 0, len: 4, swing: 0.6, sec: 0.85, cadence: ['half', 'plagal'] },
  statement: { letter: 'A', tension: [0.25, 0.35], density: 1, lift: 0, len: 8, swing: 1, sec: 1, cadence: ['authentic', 'plagal', 'half'] },
  contrast: { letter: 'B', tension: [0.4, 0.55], density: 1.05, lift: 1, len: 8, swing: 1.1, sec: 1.12, cadence: ['half', 'deceptive'] },
  swell: { letter: 'B', tension: [0.45, 0.9], density: 1.3, lift: 1, len: 6, swing: 1.2, sec: 1, cadence: ['half'] },
  breakdown: { letter: 'C', tension: [0.2, 0.15], density: 0.5, lift: -2, len: 4, swing: 0.5, sec: 0.8, cadence: ['plagal', 'half'] },
  return: { letter: 'A', tension: [0.5, 0.3], density: 1.1, lift: 0, len: 8, swing: 1, sec: 1.05, cadence: ['authentic', 'deceptive'] },
  coda: { letter: 'A', tension: [0.2, 0.05], density: 0.45, lift: 0, len: 4, swing: 0.6, sec: 0.75, cadence: ['plagal', 'authentic'] },
  // a moment (1.2): a still state. Its tension, density and register come from its tendency mask
  moment: { letter: 'A', tension: [0.2, 0.2], density: 0.7, lift: 0, len: 6, swing: 0.7, sec: 0.85, cadence: ['none'] },
};
// The shapes a whole form can take. A seed prefers one; later forms vary it (an intro only once).
// the entropy of phrase shapes (bits, over the last 8 phrases) that calm and stormy sections aim for
const ENTROPY = [2.1, 3];
// striking moments per phrase in a form that make the next form stormier
const STIR = 0.12;
const FORMS = [
  ['intro', 'statement', 'statement', 'contrast', 'return', 'breakdown', 'swell', 'return', 'coda'],
  ['intro', 'statement', 'contrast', 'statement', 'swell', 'breakdown', 'return', 'coda'],
  ['intro', 'statement', 'contrast', 'swell', 'return', 'breakdown', 'statement', 'coda'],
  ['intro', 'statement', 'breakdown', 'contrast', 'swell', 'return', 'coda'],
];
// where a motif's notes may fall, in eighth notes from the start of the phrase
const SLOTS = [0, 2, 3, 4, 6, 8, 10, 11, 12];

function create(opts = {}) {
  const seed = (opts.seed >>> 0) || 1;
  const P = {};
  for (const [id, p] of Object.entries(opts.places || PRESETS.hush)) P[id] = definePlace(id, p);
  if (!Object.keys(P).length) throw new TypeError('Hush Engine: give at least one place.');
  const SETTLE = opts.settle ?? 2.5, MIN_GAP = opts.minGap ?? 4, KEY_STEP = opts.keyStep ?? 3;
  const AUTO = opts.autoUpdate !== false;
  const HARMONY = harmonyOf(opts.harmony, 'create()') ?? 'plain';
  const METER = meterOf(opts.meter, 'create()') ?? 4;
  const FORM_KIND = formOf(opts.form, 'create()') ?? 'journey';
  // the layer budget (1.2): how many layers may sound at once before the quietest step back (0: no limit)
  const BUDGET = opts.budget == null ? 5 : Math.round(num('create()', 'budget', opts.budget, 0, LAYERS.length));
  const GENTLE = opts.gentle == null ? 0 : num('create()', 'gentle', opts.gentle);
  const THEME = themeOf(opts.theme, 'create()') ?? false, ARC = opts.arc == null ? 0 : num('create()', 'arc', opts.arc);
  // The composer (1.0): 'deep' (memory, functional harmony, form, voice leading and the rest; see
  // "the deep composer" below) or 'classic', which plays exactly the notes 0.9 played.
  const COMPOSER = opts.composer ?? 'deep';
  if (COMPOSER !== 'deep' && COMPOSER !== 'classic') throw new TypeError("Hush Engine: composer must be 'deep' or 'classic'.");
  const DEEP = COMPOSER === 'deep';
  // Quality: 'low' on devices that report very little memory or very few cores.
  const nav = globalThis.navigator || {};
  const QUALITY = opts.quality === 'low' || opts.quality === 'high' ? opts.quality
    : (nav.deviceMemory && nav.deviceMemory <= 2) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) ? 'low' : 'high';
  const LOW = QUALITY === 'low';
  const MAX_VOICES = Math.max(1, Math.round(opts.maxVoices ?? (LOW ? 6 : 16)));
  // make-up gain after the compressor: 2.5, plus 0.6 dB for the low end the 80 Hz high-passes take out
  const MAKEUP = 2.68;
  const LOOKAHEAD = 1.2, LOOKAHEAD_HIDDEN = 4, TICK_MS = 250;
  const ROOM_FADE = 1.2; // time constant of the cross-fade between rooms, in seconds
  const R = mulberry(seed);
  let ctx = opts.context || null;
  const ownCtx = !opts.context;
  let N = null, running = false, timer = null, clock = null, analyser = null, disposed = false;
  // A stopped engine on a shared context is "parked" once its fade is done: the mix is cut off from
  // the output, so nothing pulls the sources, reverbs and echoes and they cost nothing. Left joined,
  // a silent engine convolves and filters at full cost, and a page with a few of them crackles.
  let parked = false, parkTok = 0, begun = false;
  const voices = []; // melody notes still ringing: { end, out }
  let skipped = 0, stolen = 0, lastTick = 0;
  const startPlace = opts.place ?? Object.keys(P)[0];
  if (!P[startPlace]) throw new TypeError(`Hush Engine: unknown starting place "${startPlace}".`);

  // scene: where the listener is. over: explicit overrides from setMood(). T: the target mood.
  let scene = { place: startPlace, tint: 0, motion: false, near: false };
  let over = {};
  let T = target(scene, over), sceneKey = keyOf(scene, over);
  // H: the harmony actually sounding, which walks towards T one note at a time.
  let H = { root: T.root, mode: T.mode, scale: T.scale, modeName: T.modeName };
  let route = [], keyNext = 0;
  // Tempo: seconds per step (an eighth note), easing towards the target.
  let stepLen = 30 / T.tempo;
  let vol = clamp(opts.volume ?? 0.5, 0, 1);
  const mix = Object.fromEntries(LAYERS.map((k) => [k, clamp(opts.mix?.[k] ?? 1, 0, 2)]));
  // Times are sums of steps, so two that should be equal can differ in the last binary digit, and which
  // way depends on the clock when the music began. Comparisons that can land exactly on a step allow
  // this much, so the same seed plays the same notes whenever it starts.
  const EPS = 1e-6;
  let nextT = 0, padNext = 0, lastPad = -99, droneRoot = 36 + H.root;
  // The composer: meter, phrases, motifs, a simple harmonic rhythm and a form (see compose()).
  let stepNo = 0, phraseNo = -1, plan = [], chordDeg = 0, homeNext = true;
  // where we are in the phrase, which phrase by position, and the meter it is in (set at its start)
  let inPh = 0, phPos = 0, meter = 4;
  // Colour harmony (0.7), on its own random stream: the progression under way, the last voicing,
  // the notes a borrowed chord brings in (null under a chord in key), and whether the pedal is on the fifth.
  const HR = mulberry(seed ^ 0x7f6e);
  let prog = null, lastBass = 0, lastUpper = null, colourTones = null, pedal = 0, chordName = 'I', lastChordAt = 0, lastRoot = 0, lastSus = false, harmonyBegun = false;
  // Intensity: where it is now (eases per step) and where it's heading.
  let intensity = 0, intensityTarget = 0, intensityRamp = 2, quoteNext = null;
  // Ducking: the level the music dips to, and an optional dialogue signal that drives it.
  let duckLevel = 1, duckSrc = null, duckTimer = null, duckOpts = null, duckedAt = -99;
  const motifs = {};
  // Separate random streams for the features added in 0.5, so they never change the notes the
  // composer's own stream chooses: the same seed gives the same chords and phrase decisions as 0.4.
  const LR = mulberry(seed ^ 0x100f), DR = mulberry(seed ^ 0x2d1f), TR = mulberry(seed ^ 0x3e2a), BR = mulberry(seed ^ 0x4b3b), ER = mulberry(seed ^ 0x5c4c);
  let drift = clamp(opts.drift ?? 0.3, 0, 1), drifts = 0, resting = false, lastRest = -99;
  // Game hooks (0.8): cue() humanises its notes from a stream of its own, so the music after a cue
  // is the music there would have been without it. A transition waits for its boundary in `trans`,
  // then travels with key steps `keyGap` apart and plays its cue when the new key lands.
  const CR = mulberry(seed ^ 0x8f7e);
  let trans = null, travel = null, keyGap = KEY_STEP;
  // Long glides (0.9): setMood(fields, { over }) moves number fields a little at a time on the audio
  // clock (which keeps running in the worker while a phone is locked), over minutes if asked.
  let glide = null;
  const GLIDE_FIELDS = ['bright', 'density', 'noise', 'space', 'tempo', 'loops', 'overtones', 'breath', 'width', 'weather', 'arc', 'gentle'];
  const GLIDE_STEP = 2;
  // Weather: one slow seeded random walk, -1 to 1, that moves light, reverb and width together over
  // minutes, so a place breathes even when nothing happens in the game. Its own stream again.
  const WR = mulberry(seed ^ 0x6e5d);
  let weatherV = 0, weatherNext = 0;
  // Unfold: layers that come in one by one when the music starts, drone first.
  let unfoldEnd = 0;
  const FREE_ECHO = (() => { const l = 3.3 + ER() * 1.8; let r = l * (1.52 + ER() * 0.3); return { l: +l.toFixed(3), r: +Math.min(9.5, r).toFixed(3) }; })();
  let loopV = [];
  function makeLoops(lengths, t0) {
    if (lengths != null) {
      if (!Array.isArray(lengths) || lengths.length < 2 || lengths.length > 8 || !lengths.every((x) => typeof x === 'number' && x >= 1 && x <= 120)) {
        throw new TypeError('Hush Engine: loopLengths must be 2–8 lengths in seconds, each from 1 to 120.');
      }
    }
    const ps = lengths ? lengths.slice() : loopLengths(LOW ? 3 : 5, LR);
    // each loop holds one chord tone of home (root, third or fifth) in a register of its own, a fixed
    // place in the stereo field, like separate tape machines around a room
    const tones = [[0, 0], [2, 0], [4, 0], [0, 1], [4, -1], [2, 1], [4, 1], [0, -1]];
    loopV = ps.map((period, i) => {
      const [tone, oct] = tones[i % tones.length];
      // seeded lengths start spread out; lengths you give all start together, as Eno's tapes did,
      // so you hear whether (and when) they come back into line
      const pan = +(((i % 2 ? 1 : -1) * (0.2 + LR() * 0.6))).toFixed(2), level = 0.8 + LR() * 0.4, phase = LR() * period * 0.6;
      return { period, tone, oct, pan, level, next: t0 + (lengths ? 0 : phase), plays: 0 };
    });
  }
  makeLoops(opts.loopLengths ?? null, 0);
  let pending = null, pendingAt = 0, lastApply = -99, droneNext = 0, revoiceNext = 0, tmpl = [0, 7, 12];
  const padVoices = [];
  const listeners = {};
  // Sampled instruments, loaded on demand: { name: { state, notes, promise } }
  const sampleBase = opts.samples === false ? null : typeof opts.samples === 'string' ? opts.samples : opts.samples?.baseUrl ?? DEFAULT_SAMPLES;
  const fetcher = opts.samples?.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const inst = {};
  let manifestP = null;
  const impulses = {};
  // While start({ from }) catches up, `ghost` is set: nothing sounds, and only events from the last
  // `ghost.history` seconds are sent on.
  let ghost = null;
  const emit = (ev, data) => { if (ghost && !(data?.time >= ghost.since)) return; (listeners[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { setTimeout(() => { throw e; }); } }); };

  function target(s, o) {
    const p = P[s.place];
    const root = o.key != null ? rootOf(o.key, 'setMood key') : p.root;
    const sc = o.mode != null ? scaleOf(o.mode, 'setMood mode') : { scale: p.scale, mode: p.mode, modeName: p.modeName };
    return {
      root, ...sc,
      bright: clamp((o.bright ?? p.bright) + (s.tint || 0) * 0.12, 0.1, 0.9),
      density: (o.density ?? p.density) * (s.motion ? 0.8 : 1),
      noise: o.noise ?? p.noise, space: o.space ?? p.space,
      tempo: o.tempo ?? p.tempo,
      blips: s.near ? 1 : 0, engine: s.motion ? 1 : 0,
      label: p.name,
      style: o.style ?? p.style, S: STYLES[o.style ?? p.style],
      room: o.room ?? p.room ?? STYLES[o.style ?? p.style].room ?? 'hall',
      loops: o.loops ?? p.loops ?? STYLES[o.style ?? p.style].loops,
      overtones: o.overtones ?? p.overtones ?? STYLES[o.style ?? p.style].overtones,
      echoes: o.echoes ?? p.echoes ?? STYLES[o.style ?? p.style].echoes,
      cycle: o.cycle ?? p.cycle, breath: o.breath ?? p.breath,
      meter: o.meter ?? p.meter ?? METER,
      form: o.form ?? p.form ?? FORM_KIND,
      width: o.width ?? p.width, weather: o.weather ?? p.weather,
      harmony: o.harmony ?? p.harmony ?? HARMONY,
      theme: o.theme ?? p.theme ?? THEME, arc: o.arc ?? p.arc ?? ARC,
      gentle: o.gentle ?? p.gentle ?? GENTLE,
    };
  }
  function keyOf(s, o) { return JSON.stringify([s.place, (+s.tint || 0).toFixed(2), s.motion ? 1 : 0, o]); }

  const scaleNotes = (lo, hi) => {
    const out = [];
    for (let m = lo; m <= hi; m++) if (H.scale.includes(pc(m - H.root))) out.push(m);
    return out;
  };
  // intensity opens every filter: up to 60% brighter at full tension
  // (and with the deep composer, the music's own tension moves it from a touch darker to brighter)
  const lift = () => (1 + 0.6 * intensityTarget) * (DEEP ? 0.82 + 0.4 * tensS : 1);
  const wx = () => T.weather * weatherV; // the weather, scaled by how much of it this place has
  const cutoff = (kind) => (kind === 'drone' ? 160 + T.bright * 900 : kind === 'pad' ? (380 + T.bright * 2200) * (T.S.pad === 'dark' ? 0.45 : 1) : (2500 + T.bright * 9000) * T.S.tone * (1 + 0.35 * wx())) * lift();
  // the arpeggio rises in from about half intensity, even in styles that don't have one
  const arpAmount = () => Math.max(T.S.arp, clamp((intensityTarget - 0.45) / 0.4, 0, 1) * 0.8);

  // Drone voicings, as intervals over the root. Only those that fit the current scale are used.
  const TEMPLATES = [[0, 7, 12], [0, 7, 14], [0, 7, 15], [0, 7, 16], [0, 5, 12], [-5, 0, 7], [0, 12, 19], [0, 7, 10], [0, 7, 11], [0, 2, 7], [-12, 0, 7]];
  const inScale = (iv) => H.scale.includes(pc(iv));
  const validTemplates = () => { const v = TEMPLATES.filter((t) => t.every(inScale)); return v.length ? v : [[0, 12, 24]]; };
  function fitRoot() {
    // keep the drone root within a fifth of where it was, so key changes glide a short way
    let r = 36 + H.root;
    while (r - droneRoot > 6) r -= 12;
    while (droneRoot - r > 6) r += 12;
    droneRoot = clamp(r, 33, 47);
  }
  // the drone holds its voicing over the root, or sits on the fifth below while the pedal has moved
  // there (colour harmony); under a borrowed chord its notes borrow too
  const droneNotes = () => (pedal ? [-5, 2, 7] : tmpl).map((iv) => borrow(droneRoot + iv));
  function retune(t, tc) {
    droneNotes().forEach((m, i) => N.drones[i].forEach((o) => o.frequency.setTargetAtTime(mtof(m), t, tc)));
    N.eng.forEach((o, i) => o.frequency.setTargetAtTime(mtof(droneRoot + i * 12), t, tc));
    emit('drone', { time: t, notes: droneNotes() });
    overtoneRetune(t, tc);
  }

  // HARMONIC VOICES (1.3, rule 5 of the Hush model, after Deruty and Grachten): timbre carrying a
  // line. The overtone layer sounds the drone's root as a buzz heard only through a narrow band set on
  // one harmonic; every two to four bars the band walks to a neighbouring harmonic, so a slow second
  // melody moves inside one held note. Only harmonics whose pitch is in key are used (3, 4, 5, 6, 8,
  // 9, 10, 12, 15 and 16, never the out-of-tune 7th, 11th or 13th), between 150 Hz and 1.3 kHz. The
  // walk leans upwards as the music's tension rises and reflects off its walls (rule 8). It draws
  // from a random stream of its own, so it never changes a note anything else plays.
  const OT_HARMONICS = [3, 4, 5, 6, 8, 9, 10, 12, 15, 16];
  const OT_LEVEL = 0.08;
  const OR = mulberry(seed ^ 0x9a7b);
  let otH = 6, otNext = 0;
  const otComp = (h) => 0.35 * Math.pow(h, 0.85); // a harmonic's share of a saw is 1/h: lift the higher ones
  const otPc = (h) => pc(droneRoot + Math.round(12 * Math.log2(h)));
  const otFits = () => OT_HARMONICS.filter((h) => { const f = mtof(droneRoot) * h; return f >= 150 && f <= 1300 && H.scale.includes(pc(otPc(h) - H.root)); });
  function otMove(t, h, glide) {
    otH = h;
    if (!N) return;
    const f = mtof(droneRoot) * h;
    for (const b of N.otBP) b.frequency.setTargetAtTime(f, t, glide);
    N.otAmp.gain.setTargetAtTime(otComp(h), t, glide);
    emit('overtone', { time: t, harmonic: h, note: +(droneRoot + 12 * Math.log2(h)).toFixed(2), frequency: +f.toFixed(2) });
  }
  // a key step moves the drone's root: the voice follows, and leaves a harmonic that fell out of key
  function overtoneRetune(t, tc) {
    if (!N) return;
    N.otOsc.forEach((o) => o.frequency.setTargetAtTime(mtof(droneRoot), t, tc));
    const fits = otFits();
    const h = fits.includes(otH) || !fits.length ? otH : fits.reduce((a, b) => (Math.abs(b - otH) < Math.abs(a - otH) ? b : a));
    for (const b of N.otBP) b.frequency.setTargetAtTime(mtof(droneRoot) * h, t, tc);
    if (h !== otH) otMove(t, h, tc);
  }
  function overtoneStep(t) {
    if (t < otNext || inPh % (2 * meter)) return;
    // two to four bars a note; the stream is drawn whether or not the layer is heard, so its line
    // keeps its place when it comes back in
    otNext = t + stepLen * 2 * meter * (2 + Math.floor(OR() * 3)) - 1e-6;
    const hold = OR() < 0.25, up = OR() < 0.5 + 0.7 * ((DEEP ? tensS : intensityTarget) - 0.4), two = OR() < 0.2;
    const fits = otFits();
    if (!fits.length) return;
    let i = fits.indexOf(otH);
    if (i < 0) i = fits.reduce((b, h, k) => (Math.abs(h - otH) < Math.abs(fits[b] - otH) ? k : b), 0);
    else if (!hold) {
      i += (up ? 1 : -1) * (two ? 2 : 1);
      if (i < 0) i = -i; if (i > fits.length - 1) i = 2 * (fits.length - 1) - i; // walls reflect
      i = clamp(i, 0, fits.length - 1);
    }
    if (fits[i] !== otH || !hold) otMove(t, fits[i], 0.35 + OR() * 0.5);
  }

  // Layer levels: each layer bus has a base level; mix multiplies it.
  const BASE = { drone: 0.07, pad: 0.11, bells: 1, blips: 1, pulse: 1 };
  // solo (1.4, for stems): every other layer and plug-in is silent, but every decision (the layer
  // budget included) is made as in the full mix, so the stems add up to it
  const SOLO = opts.solo ?? null;
  const gate = (k) => (SOLO == null || SOLO === k ? 1 : 0);
  const layerLevel = (k) => rawLevel(k) * (back.has(k) ? BACK : 1) * gate(k);
  function rawLevel(k) {
    const S = T.S;
    // noise² so the default (about 0.35) is a hint of air and only high values are windy; divided by
    // the style's loudness trim so the wind stays the same whichever style is playing
    if (k === 'wind') return T.noise * T.noise * 0.09 * mix.wind / S.gain;
    if (k === 'motion') return T.engine * 0.07 * mix.motion;
    if (k === 'texture') return S.crackle * 0.5 * mix.texture;
    if (k === 'drone') return BASE.drone * S.drone * mix.drone * (1 + 0.35 * intensityTarget);
    // a resting section lets the pads fall back to a breath, so the space is heard
    if (k === 'pad') return BASE.pad * S.padLevel * mix.pad * (1 + 0.3 * intensityTarget) * (resting ? 0.55 : 1);
    if (k === 'pulse') return arpAmount() * mix.pulse;
    if (k === 'loops') return T.loops * mix.loops;
    if (k === 'overtones') return T.overtones * mix.overtones * OT_LEVEL * (1 + 0.25 * intensityTarget);
    return BASE[k] * mix[k];
  }
  // The layer budget (1.2), after ambient practice: fewer than about five things at once. Each layer's
  // level against its usual one, weighted by how much it carries (the melody most, the motion hum
  // least), says how much it is heard; past the budget the least heard step back to a third, gently,
  // and come forward again when there's room. Levels only: no note changes.
  const USUAL = { drone: 0.07, pad: 0.11, bells: 1, wind: 0.011, motion: 0.07, blips: 1, pulse: 1, texture: 0.5, loops: 1, overtones: 0.8 * OT_LEVEL };
  const CARRIES = { bells: 3, pad: 2, drone: 2, loops: 1.5, overtones: 1.5, pulse: 1.2, wind: 1, texture: 0.8, motion: 0.8, blips: 0.6 };
  const BACK = 0.33;
  let back = new Set(), sounding = [];
  function heardAs(k) {
    if (k === 'bells') return resting ? 0 : mix.bells * CARRIES.bells;
    if (k === 'blips') return T.blips * mix.blips * CARRIES.blips;
    return (rawLevel(k) / USUAL[k]) * CARRIES[k];
  }
  function layerBudget(t, tc = 3) {
    const h = LAYERS.map((k) => [k, heardAs(k)]).filter(([, x]) => x > 0.15).sort((a, b) => b[1] - a[1]);
    sounding = h.map(([k]) => k);
    const next = new Set(BUDGET ? sounding.slice(BUDGET) : []), moved = LAYERS.filter((k) => next.has(k) !== back.has(k));
    back = next;
    if (N) for (const k of moved) busOf(k).gain.setTargetAtTime(layerLevel(k), t, tc);
  }
  const busOf = (k) => ({ drone: N.droneBus, pad: N.padBus, bells: N.bellBus, wind: N.windBus, motion: N.engBus, blips: N.blipBus, pulse: N.arpBus, texture: N.crackleBus, loops: N.loopBus, overtones: N.otBus })[k];
  const revLevel = () => (0.15 + 0.6 * T.space) * (1 + 0.25 * wx()) * (DEEP ? 1.12 - 0.24 * tensS : 1);
  // stereo width: the side signal's level (1 is as mixed); the weather opens it out and draws it in
  const sideLevel = () => clamp(T.width * (1 + 0.35 * wx()), 0, 2.2);
  function roomImpulse(name) {
    if (ghost) return null;
    const room = LOW ? { ...ROOMS[name], secs: Math.min(ROOMS[name].secs, 4) } : ROOMS[name];
    return (impulses[name] ||= impulse(ctx, room, mulberry(seed ^ 0x51 ^ name.length * 977)));
  }
  // Stop feeding the reverb that faded out; it rings out its tail and then goes idle.
  function releaseRoom(now) {
    for (const r of N.rooms) if (r.idleAt && now >= r.idleAt && r !== N.rooms[N.activeRoom]) { r.inG.disconnect(); r.fed = false; r.idleAt = 0; }
  }
  function setRoom(t) {
    const a = N.rooms[N.activeRoom], b = N.rooms[1 - N.activeRoom];
    if (a.room === T.room) return;
    if (b.room !== T.room) { b.c.buffer = roomImpulse(T.room); b.room = T.room; }
    if (!b.fed) { b.inG.connect(b.c); b.fed = true; }
    b.idleAt = 0; a.idleAt = t + ROOM_FADE * 6; // well under -40 dB by then
    a.g.gain.setTargetAtTime(0, t, ROOM_FADE); b.g.gain.setTargetAtTime(1, t, ROOM_FADE);
    N.activeRoom = 1 - N.activeRoom;
    emit('room', { time: t, room: T.room });
  }

  // ---------- samples ----------
  const decode = (buf) => new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
  function loadInstrument(name) {
    if (!name) return Promise.resolve(null);
    if (inst[name]) return inst[name].promise;
    if (!sampleBase || !fetcher || !ctx) { inst[name] = { state: 'off', notes: [], promise: Promise.resolve(null) }; return inst[name].promise; }
    const getJson = (u) => fetcher(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
    const getBuf = (u) => fetcher(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.arrayBuffer(); });
    const rec = (inst[name] = { state: 'loading', notes: [] });
    rec.promise = (manifestP ||= getJson(sampleBase + 'manifest.json'))
      .then((m) => {
        const def = m.instruments && m.instruments[name];
        if (!def) throw new Error(`no instrument "${name}" in the manifest`);
        return Promise.all(def.notes.map((n) => getBuf(sampleBase + n.file).then(decode).then((buffer) => ({ ...n, buffer }))));
      })
      .then((notes) => { rec.notes = notes.sort((a, b) => a.note - b.note); rec.state = 'ready'; emit('load', { instrument: name }); return rec; })
      .catch((e) => { rec.state = 'failed'; rec.error = String(e && e.message || e); emit('loaderror', { instrument: name, error: rec.error }); return null; });
    return rec.promise;
  }
  const loadStyle = (S) => ghost ? null : Promise.all([loadInstrument(S.leadSample), loadInstrument(S.padSample), loadInstrument(S.loopSample)]);
  const ready = (name) => (!ghost && name && inst[name] && inst[name].state === 'ready' ? inst[name] : null);
  // Play one note from a sampled instrument: the nearest recorded note, retuned by playback rate.
  // dur: when to let go (null: let it ring out). Returns the source.
  // Treatments: slow plays the recording an octave higher at half speed (a longer, darker, tape-slowed
  // note at the same pitch); reverse plays it backwards, so it swells in. Returns null for reverse if
  // the buffer can't be read (e.g. a stand-in), so the caller can fall back.
  const reversed = new WeakMap();
  function reverseOf(buf) {
    if (reversed.has(buf)) return reversed.get(buf);
    let r = null;
    if (buf && buf.getChannelData && buf.numberOfChannels && buf.length) {
      r = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate || ctx.sampleRate);
      for (let c = 0; c < buf.numberOfChannels; c++) { const s = buf.getChannelData(c), d = r.getChannelData(c); for (let i = 0, j = s.length - 1; j >= 0; i++, j--) d[i] = s[j]; }
    }
    reversed.set(buf, r);
    return r;
  }
  function playSample(rec, name, t, m, level, dest, dur, envelope, treat = {}) {
    const want = treat.slow ? m + 12 : m;
    let n = rec.notes[0];
    for (const x of rec.notes) if (Math.abs(x.note - want) < Math.abs(n.note - want)) n = x;
    const buf = treat.reverse ? reverseOf(n.buffer) : n.buffer;
    if (!buf) return null;
    const P = PLAY[name], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (want - n.note - (n.tune || 0) / 100) / 12) * (treat.slow ? 0.5 : 1);
    if (src.detune) N.wow.connect(src.detune); // older Safari has no detune on buffer sources
    const len = (buf.duration ?? n.buffer.duration) / src.playbackRate.value;
    if (n.loop && dur != null && !treat.reverse) { src.loop = true; src.loopStart = n.loop[0]; src.loopEnd = n.loop[1]; }
    if (envelope) envelope(g.gain);
    else {
      const attack = P.attack + (treat.soft || 0); // gentle: a softer touch, the hammer or pluck rounded off
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack);
      if (dur != null) { g.gain.setValueAtTime(level, t + Math.max(attack, dur)); g.gain.setTargetAtTime(0, t + Math.max(attack, dur), P.release / 3); }
    }
    const end = dur != null ? t + dur + P.release * 1.5 : t + len;
    src.connect(g); g.connect(dest); src.start(t); src.stop(end);
    src.onended = () => g.disconnect();
    return { src, g, end, len };
  }

  function build() {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) throw new Error('Hush Engine: this environment has no Web Audio API.');
      ctx = new AC();
    }
    const n = {};
    n.master = ctx.createGain(); n.master.gain.value = 0;
    n.tone = ctx.createBiquadFilter(); n.tone.type = 'lowpass'; n.tone.frequency.value = cutoff('master');
    n.comp = ctx.createDynamicsCompressor();
    n.comp.threshold.value = -22; n.comp.ratio.value = 3; n.comp.attack.value = 0.05; n.comp.release.value = 0.8;
    // dynamics: false (for stems) leaves both compressors flat, so layers rendered apart add up
    if (opts.dynamics === false) { n.comp.threshold.value = 0; n.comp.ratio.value = 1; }
    // make-up gain, then a fast limiter so nothing ever clips, whatever the style or mix
    n.makeup = ctx.createGain(); n.makeup.gain.value = MAKEUP * T.S.gain;
    n.limit = ctx.createDynamicsCompressor();
    n.limit.threshold.value = -4; n.limit.knee.value = 0; n.limit.ratio.value = 20; n.limit.attack.value = 0.002; n.limit.release.value = 0.12;
    if (opts.dynamics === false) { n.limit.threshold.value = 0; n.limit.ratio.value = 1; }
    n.out = ctx.createGain();
    n.duck = ctx.createGain(); n.duck.gain.value = duckLevel;
    // WIDTH: mid-side on the whole mix. Mid is what both speakers share, side is what differs; turning
    // side up widens the image without moving anything or causing phase trouble in mono, and the
    // drone and bass, being in the middle, stay put.
    n.widthIn = ctx.createGain();
    {
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2), mid = ctx.createGain(), side = ctx.createGain(), inv = ctx.createGain();
      const g = (v) => { const x = ctx.createGain(); x.gain.value = v; return x; };
      const mL = g(0.5), mR = g(0.5), sL = g(0.5), sR = g(-0.5);
      n.widthIn.connect(sp);
      sp.connect(mL, 0); sp.connect(mR, 1); sp.connect(sL, 0); sp.connect(sR, 1);
      mL.connect(mid); mR.connect(mid); sL.connect(side); sR.connect(side);
      n.side = ctx.createGain(); n.side.gain.value = sideLevel(); side.connect(n.side);
      inv.gain.value = -1; n.side.connect(inv);
      mid.connect(mg, 0, 0); mid.connect(mg, 0, 1); n.side.connect(mg, 0, 0); inv.connect(mg, 0, 1);
      mg.connect(n.duck);
    }
    // The layers meet in `pre` and pass the master tone filter on the way into `master`; plug-ins join
    // at `master`, after it, so an instrument with its own tone controls isn't darkened twice.
    n.pre = ctx.createGain(); n.pre.connect(n.tone); n.tone.connect(n.master);
    n.master.connect(n.widthIn); n.duck.connect(n.comp); n.comp.connect(n.makeup); n.makeup.connect(n.limit); n.limit.connect(n.out); n.out.connect(opts.destination || ctx.destination);

    // shared effects
    n.dry = ctx.createGain(); n.dry.gain.value = 0.8; n.dry.connect(n.pre);
    // Two reverbs: when the room changes, the idle one takes the new space and they cross-fade.
    // Nothing below 120 Hz goes into the reverb: a long tail of low end is mud under the drone.
    n.rev = ctx.createGain();
    n.revHP = ctx.createBiquadFilter(); n.revHP.type = 'highpass'; n.revHP.frequency.value = 120; n.revHP.Q.value = 0.5; n.rev.connect(n.revHP);
    n.revOut = ctx.createGain(); n.revOut.gain.value = revLevel(); n.revOut.connect(n.pre);
    // Each reverb has its own input, so the idle one can be cut off once its fade is done: a
    // convolver with nothing coming in goes quiet after its tail and costs nothing, where a fed one
    // keeps convolving at full cost even at zero volume (on a phone, enough to crackle).
    n.rooms = [0, 1].map((i) => {
      const inG = ctx.createGain(), c = ctx.createConvolver(), g = ctx.createGain();
      g.gain.value = i === 0 ? 1 : 0; n.revHP.connect(inG); if (i === 0) inG.connect(c); c.connect(g); g.connect(n.revOut);
      return { inG, c, g, room: null, fed: i === 0, idleAt: 0 };
    });
    n.rooms[0].c.buffer = roomImpulse(T.room); n.rooms[0].room = T.room; n.activeRoom = 0;
    // Two ping-pong delays. When the tempo moves, the idle one is retimed and the input cross-fades
    // to it, while the old one's echoes ring out: no pitch warble. With free echoes, the idle one
    // takes long tape-echo times that don't follow the beat, and more feedback, as in Discreet Music.
    n.dIn = ctx.createGain();
    n.dOut = ctx.createGain(); n.dOut.gain.value = 0.5; n.dOut.connect(n.pre); n.dOut.connect(n.rev);
    const free = T.echoes === 'free';
    n.delays = [0, 1].map((i) => {
      const inG = ctx.createGain(), dl = ctx.createDelay(12), dr = ctx.createDelay(12), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(), mg = ctx.createChannelMerger(2);
      inG.gain.value = i === 0 ? 1 : 0;
      dl.delayTime.value = free ? FREE_ECHO.l : stepLen * 1.5; dr.delayTime.value = free ? FREE_ECHO.r : stepLen * 2.25; fb.gain.value = free ? 0.58 : 0.42;
      dlp.type = 'lowpass'; dlp.frequency.value = free ? 1700 : 2600;
      n.dIn.connect(inG); inG.connect(dl); dl.connect(dlp); dlp.connect(dr); dr.connect(fb); fb.connect(dl);
      dl.connect(mg, 0, 0); dr.connect(mg, 0, 1); mg.connect(n.dOut);
      return { inG, dl, dr, fb, dlp, step: stepLen, mode: free ? 'free' : 'beat', at: -99 };
    });
    n.activeDelay = 0;

    // A layer's bus: its level, then an entry gain (for unfolding), then, for everything but the low
    // layers, a gentle high-pass at 80 Hz so only the drone and the hum own the bottom of the mix.
    const bus = (gain, d, r, del, hp = true) => {
      const g = ctx.createGain(); g.gain.value = gain;
      const e = ctx.createGain(); e.gain.value = 1; g.connect(e); g.entry = e;
      let out = e;
      if (hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 80; f.Q.value = 0.5; e.connect(f); out = f; }
      const s = (dest, v) => { if (!v) return; const x = ctx.createGain(); x.gain.value = v; out.connect(x); x.connect(dest); };
      s(n.dry, d); s(n.rev, r); s(n.dIn, del);
      return g;
    };

    // DRONE
    n.droneF = ctx.createBiquadFilter(); n.droneF.type = 'lowpass'; n.droneF.Q.value = 0.7; n.droneF.frequency.value = cutoff('drone');
    n.droneBus = bus(0, 0.7, 0.7, 0, false);
    n.droneF.connect(n.droneBus);
    const sweep = ctx.createOscillator(), sweepG = ctx.createGain();
    sweep.frequency.value = 0.012 + R() * 0.02; sweepG.gain.value = 110; sweep.connect(sweepG); sweepG.connect(n.droneF.frequency); sweep.start();
    n.sources = [sweep];
    // each drone voice: triangle + sine + a quiet saw for the filter to work on, breathing on its own slow LFO
    n.drones = droneNotes().map((m, i) => {
      const vg = ctx.createGain(), base = i === 0 ? 0.5 : 0.3;
      vg.gain.value = base; vg.connect(n.droneF);
      const br = ctx.createOscillator(), bg = ctx.createGain();
      br.frequency.value = 0.015 + R() * 0.035; bg.gain.value = base * 0.4; br.connect(bg); bg.connect(vg.gain); br.start();
      const oscs = (LOW ? [['triangle', 0, 0.9]] : [['triangle', -5, 0.5], ['sine', 5, 0.5], ['sawtooth', 0, 0.06]]).map(([type, det, lvl]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = mtof(m); o.detune.value = det;
        g.gain.value = lvl; o.connect(g); g.connect(vg); o.start();
        return o;
      });
      const wob = ctx.createOscillator(), wg = ctx.createGain();
      wob.frequency.value = 0.02 + R() * 0.03; wg.gain.value = 8 + R() * 7; wob.connect(wg);
      oscs.forEach((o) => wg.connect(o.detune)); wob.start();
      n.sources.push(br, wob, ...oscs);
      return oscs;
    });

    // PAD / BELLS / BLIPS buses
    n.padBus = bus(0, 0.5, 0.9, 0.15);
    n.bellBus = bus(0, 0.35, 0.8, 0.55);
    n.blipBus = bus(0, 0.2, 0.4, 0.8);
    // the melody goes to a dry/wet pair, so a style can choose how much of it echoes
    n.leadDry = ctx.createGain(); n.leadDry.connect(n.bellBus);
    n.leadEcho = ctx.createGain();
    if (gate('bells')) n.leadEcho.connect(n.dIn); // the melody's own echo send, outside its bus
    n.arpBus = bus(0, 0.6, 0.5, 0.45);
    // LOOPS: plenty of room and echo, as tape loops played back into a hall would have
    n.loopBus = bus(0, 0.45, 0.85, 0.35);
    // OVERTONES (1.3): one bright, buzzy voice on the drone's root, heard only through two narrow
    // band-passes in a row, tuned to one of its own harmonics. Moving the band moves the line, and the
    // glide passes through the harmonics between, the way overtone singers and a wah'd drone do.
    n.otBus = bus(0, 0.55, 0.8, 0.3);
    {
      const f0 = mtof(droneRoot), mixG = ctx.createGain(); mixG.gain.value = 0.5;
      n.otOsc = [0, 4].map((det) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f0; o.detune.value = det; o.connect(mixG); o.start(); return o; });
      n.otBP = [0, 1].map(() => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 22; f.frequency.value = f0 * otH; return f; });
      n.otAmp = ctx.createGain(); n.otAmp.gain.value = otComp(otH);
      mixG.connect(n.otBP[0]); n.otBP[0].connect(n.otBP[1]); n.otBP[1].connect(n.otAmp); n.otAmp.connect(n.otBus);
      n.sources.push(...n.otOsc);
    }

    // TAPE: a shared wow (slow) and flutter (fast) that bends the pitch of melody and pads
    n.wow = ctx.createGain(); n.wow.gain.value = 0;
    const wowO = ctx.createOscillator(), flutO = ctx.createOscillator(), flutG = ctx.createGain();
    wowO.frequency.value = 0.45; flutO.frequency.value = 6.3; flutG.gain.value = 0.25;
    wowO.connect(n.wow); flutO.connect(flutG); flutG.connect(n.wow); wowO.start(); flutO.start();
    n.sources.push(wowO, flutO);
    // TEXTURE: sparse vinyl crackle
    n.crackleBus = bus(0, 1, 0.1, 0);
    {
      const cr = mulberry(seed ^ 0x99), len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) if (cr() < 0.0009) { const a = (cr() * 2 - 1) * (cr() < 0.1 ? 0.9 : 0.3); for (let j = 0; j < 12 && i + j < len; j++) d[i + j] += a * Math.exp(-j / 3); }
      const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter();
      src.buffer = buf; src.loop = true; hp.type = 'highpass'; hp.frequency.value = 1200;
      src.connect(hp); hp.connect(n.crackleBus); src.start();
      n.sources.push(src);
    }

    // WIND
    // Two narrow bands of soft noise drifting slowly in pitch: a breath of air, not hiss. A low-pass
    // above them takes off the top, so wind never reads as static.
    n.windBus = bus(0, 0.6, 0.7, 0);
    const windTop = ctx.createBiquadFilter(); windTop.type = 'lowpass'; windTop.frequency.value = 1800; windTop.Q.value = 0.5;
    windTop.connect(n.windBus);
    const nb = noiseBuffer(ctx, 5, mulberry(seed ^ 0x77));
    (LOW ? [0] : [-0.7, 0.7]).forEach((pan, i) => {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain(), p = ctx.createStereoPanner();
      src.buffer = nb; src.loop = true;
      bp.type = 'bandpass'; bp.Q.value = 2.2; bp.frequency.value = 520 + i * 180;
      lfo.frequency.value = 0.013 + i * 0.007; lg.gain.value = 300; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
      p.pan.value = pan; src.connect(bp); bp.connect(p); p.connect(windTop); src.start(0, i * 2.3);
      n.sources.push(src, lfo);
    });

    // MOTION
    n.engBus = bus(0, 0.8, 0.3, 0, false);
    n.engF = ctx.createBiquadFilter(); n.engF.type = 'lowpass'; n.engF.frequency.value = 320; n.engF.connect(n.engBus);
    n.engAmp = ctx.createGain(); n.engAmp.gain.value = 0.7; n.engAmp.connect(n.engF);
    const puls = ctx.createOscillator(), pg = ctx.createGain();
    puls.frequency.value = 0.14; pg.gain.value = 0.3; puls.connect(pg); pg.connect(n.engAmp.gain); puls.start();
    n.eng = [0, 12].map((o, i) => {
      const x = ctx.createOscillator(); x.type = i ? 'triangle' : 'sine';
      x.frequency.value = mtof(droneRoot + o); x.connect(n.engAmp); x.start(); return x;
    });
    n.sources.push(puls, ...n.eng);

    N = n;
    layerBudget(0);
    for (const k of LAYERS) busOf(k).gain.value = layerLevel(k);
    loadStyle(T.S);
    for (const pl of plugs) setupPlugin(pl);
    n.leadDry.gain.value = 1 - 0.5 * T.S.echo; n.leadEcho.gain.value = 0.55 * T.S.echo; n.wow.gain.value = T.S.wow * 9;
  }

  // A new target: glide the colour at once; harmony and tempo follow at their own pace.
  function applyColour(t, tc) {
    const S = T.S;
    layerBudget(t, Math.max(tc, 2));
    setRoom(t);
    loadStyle(S);
    N.makeup.gain.setTargetAtTime(MAKEUP * S.gain, t, tc);
    N.droneBus.gain.setTargetAtTime(layerLevel('drone'), t, tc);
    N.padBus.gain.setTargetAtTime(layerLevel('pad'), t, tc);
    N.arpBus.gain.setTargetAtTime(layerLevel('pulse'), t, 3);
    N.crackleBus.gain.setTargetAtTime(layerLevel('texture'), t, 3);
    N.loopBus.gain.setTargetAtTime(layerLevel('loops'), t, 4);
    N.otBus.gain.setTargetAtTime(layerLevel('overtones'), t, 4);
    N.wow.gain.setTargetAtTime(S.wow * 9, t, 3);
    N.leadDry.gain.setTargetAtTime(1 - 0.5 * S.echo, t, 2);
    N.leadEcho.gain.setTargetAtTime(0.55 * S.echo, t, 2);
    N.droneF.frequency.setTargetAtTime(cutoff('drone'), t, tc);
    N.tone.frequency.setTargetAtTime(cutoff('master'), t, tc);
    N.windBus.gain.setTargetAtTime(layerLevel('wind'), t, tc);
    N.revOut.gain.setTargetAtTime(revLevel(), t, tc);
    N.side.gain.setTargetAtTime(sideLevel(), t, tc);
    N.engBus.gain.setTargetAtTime(layerLevel('motion'), t, 4);
  }
  // `tr` is a transition starting at time t (see transition()); without one, the change starts now.
  function commit(t = ctx ? ctx.currentTime : 0, tr = null) {
    const from = { ...scene };
    scene = pending.s; over = pending.o; sceneKey = pending.key; pending = null;
    const placeChanged = from.place !== scene.place;
    T = target(scene, over);
    route = modulationPath(H, T);
    keyGap = tr && tr.over != null && route.length ? tr.over / route.length : KEY_STEP;
    travel = null;
    if (N) { applyColour(t, tr && tr.over != null ? Math.max(0.3, tr.over / 3) : placeChanged ? 6 : 9); lastApply = t; keyNext = Math.min(keyNext, t); }
    else if (route.length) { H = { ...route[route.length - 1], modeName: T.modeName }; route = []; droneRoot = 36 + H.root; }
    if (plugs.length) pluginsSync(t, tr && tr.over != null ? Math.max(0.3, tr.over / 3) : 3);
    emit('change', { description: api.describe(), target: describeKey(T), scene: { ...scene }, from: from.place, steps: route.length, time: t });
    if (tr) {
      travel = { from: from.place, to: scene.place, cue: tr.cue, cueOpts: tr.cueOpts };
      emit('transition', { stage: 'start', time: t, from: from.place, to: scene.place, steps: route.length, at: tr.at });
      if (!route.length) arrive(t);
    }
  }
  // A transition lands: the new key has arrived (or there was none to travel to).
  function arrive(t) {
    const tv = travel;
    travel = null;
    const cueAt = tv.cue && N && running ? playCue(tv.cue, { at: 'beat', ...tv.cueOpts }, t) : null;
    emit('transition', { stage: 'arrive', time: t, from: tv.from, to: tv.to, ...(cueAt != null ? { cue: cueAt } : {}) });
  }
  const describeKey = (k) => NOTE_NAMES[k.root] + ' ' + (k.modeName || MODE_NAMES[k.mode] || 'custom scale');

  // One step of a key or mode change: only one note differs from the last step.
  function keyStep(t) {
    const prev = H;
    const s = route.shift();
    H = { root: s.root, mode: s.mode, scale: s.scale, modeName: MODE_NAMES[s.mode] || (s.mode === T.mode ? T.modeName : 'custom scale') };
    fitRoot();
    if (!tmpl.every(inScale)) { const v = validTemplates(); tmpl = v[(R() * v.length) | 0]; }
    // a progression in the old key is left behind; borrowed notes and the pedal go home
    prog = null; colourTones = null; pedal = 0;
    retune(t, 4);
    // pad notes that no longer belong are released, not left to clash
    for (const v of padVoices) if (v.end > t && !inScale(v.note - H.root)) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.8); v.end = t + 4; }
    // mark the arrival, and big moves, with a fresh chord in the new key (the loops follow on their own)
    if (!route.length || t - lastPad > 8 + EPS) padNext = Math.min(padNext, t);
    if (!route.length) homeNext = true; // arriving in a new key: confirm it with the home chord
    keyNext = t + keyGap;
    emit('key', { time: t, from: describeKey(prev), to: describeKey(H), remaining: route.length });
    harmonyOut(t, 'key');
    if (!route.length && travel) arrive(t);
  }

  // Tempo eases towards the target by at most 4% a step, then the echoes are retimed by cross-fade.
  function tempoStep(t) {
    const want = 30 / T.tempo;
    if (Math.abs(stepLen - want) > 1e-4) {
      stepLen = stepLen < want ? Math.min(want, stepLen * 1.04) : Math.max(want, stepLen / 1.04);
      if (Math.abs(stepLen - want) < 1e-4) emit('tempo', { time: t, tempo: Math.round(30 / stepLen) });
    }
    const a = N.delays[N.activeDelay], b = N.delays[1 - N.activeDelay], mode = T.echoes;
    const due = a.mode !== mode || (mode === 'beat' && Math.abs(a.step - stepLen) / stepLen > 0.03);
    if (due && t - a.at > 1.5 && t - b.at > 6) {
      const free = mode === 'free';
      b.dl.delayTime.setValueAtTime(free ? FREE_ECHO.l : stepLen * 1.5, t); b.dr.delayTime.setValueAtTime(free ? FREE_ECHO.r : stepLen * 2.25, t);
      b.fb.gain.setValueAtTime(free ? 0.58 : 0.42, t); b.dlp.frequency.setValueAtTime(free ? 1700 : 2600, t);
      b.step = stepLen; b.mode = mode; b.at = t;
      // free echoes fade across slowly, so the old beat-timed echoes die away under them
      a.inG.gain.setTargetAtTime(0, t, free || a.mode === 'free' ? 1.5 : 0.25); b.inG.gain.setTargetAtTime(1, t, free || a.mode === 'free' ? 1.5 : 0.25);
      N.activeDelay = 1 - N.activeDelay;
    }
  }

  // The drone never sits still: every 15–35 s one voice swoops slowly to a neighbouring scale tone,
  // and every 60–100 s the whole chord drifts to a new voicing. Glides take 20–40 s to land.
  function droneMove(t) {
    droneNext = t + 15 + R() * 20;
    const i = R() < 0.15 ? 0 : 1 + ((R() * 2) | 0);
    const cur = tmpl[i], cand = [];
    // (never into the shape of the dominant pedal, the fifth with its own fifth above it, which would
    // sound like a dominant under the tonic)
    const pedalShape = (iv) => { const x = tmpl.slice(); x[i] = iv; return pc(x[0]) === 7 && pc(x[1]) === 2; };
    for (let d = -5; d <= 5; d++) { const iv = cur + d; if (d && Math.abs(d) >= 2 && inScale(iv) && iv >= -12 && iv <= 21 && !pedalShape(iv)) cand.push(iv); }
    if (cand.length) { tmpl = tmpl.slice(); tmpl[i] = cand[(R() * cand.length) | 0]; retune(t, 10 + R() * 4); }
  }
  function revoice(t) {
    revoiceNext = t + 60 + R() * 40;
    const v = validTemplates().filter((x) => x.join() !== tmpl.join());
    if (v.length) { tmpl = v[(R() * v.length) | 0]; retune(t, 12); }
    const c = cutoff('drone');
    N.droneF.frequency.setTargetAtTime(c * (1.2 + R() * 0.3), t, 8);
    N.droneF.frequency.setTargetAtTime(c, t + 20, 10);
  }

  // Harmonic rhythm: each pad chord is built on a scale degree. Home (the tonic) is where the music
  // rests; the subdominant, relative and dominant degrees lead away and back. Away chords mostly
  // return home next time, so tension always resolves.
  function nextChordDegree() {
    const L = H.scale.length;
    if (homeNext) { homeNext = false; return 0; }
    // tension stays away from home longer
    if (chordDeg !== 0) return R() < 0.65 - 0.35 * intensity ? 0 : [3, 5, 4, 1].filter((d) => d < L && d !== chordDeg)[(R() * 3) | 0] ?? 0;
    const away = [3, 5, 4, 1].filter((d) => d < L);
    return R() < 0.25 * (1 - intensity) ? 0 : away[(R() * away.length) | 0];
  }
  function pad(t) {
    if (T.harmony === 'colour') {
      const cs = chordScale();
      if (cs) {
        // the deep composer lands its authentic and plagal cadences home
        if (DEEP && harmonyBegun && chordSlot(formNow) === 'last' && (cadence === 'authentic' || cadence === 'plagal')) homeNext = true;
        return colourPad(t, cs);
      }
    }
    if (DEEP) return deepPad(t);
    if (colourTones || pedal) { colourTones = null; pedal = 0; retune(t, 8); }
    lastPad = t;
    chordDeg = nextChordDegree();
    const sc = scaleNotes(52, 79);
    const want = pc(H.root + H.scale[chordDeg]);
    // hums sing in open voicing on seven-note scales: root, fifth, octave, and the third above it
    const open = T.S.pad === 'hum' && H.scale.length === 7, span = open ? 9 : 7;
    const roots = sc.map((m, k) => k).filter((k) => pc(sc[k]) === want && k + span < sc.length);
    const i = roots.length ? roots[(R() * roots.length) | 0] : 0;
    const top = R() < 0.5 ? 6 : 7;
    const notes = (open ? [sc[i], sc[i + 4], sc[i + 7], sc[i + 9]] : [sc[i], sc[i + 2], sc[i + 4], sc[i + top]]).filter((x) => x != null);
    const dur = 30, v = 0.05;
    for (let k = padVoices.length - 1; k >= 0; k--) if (padVoices[k].end < t) padVoices.splice(k, 1);
    const kind = T.S.pad;
    // a slight strum: voices enter a few tens of milliseconds apart, as a player's hands would
    notes.forEach((m, k) => padVoice(t + k * 0.035, kind === 'dark' ? m - 12 : m, dur, v, kind));
    chordOut({ time: t, notes, duration: dur, degree: chordDeg, root: pc(notes[0]) });
    // now and then a reversed note swells in on the chord's root (its own random stream)
    if (T.S.reverse && TR() < T.S.reverse) reverseSwell(t, notes[0] + 12);
  }

  // ---------- colour harmony (0.7) ----------
  // The seven-note scale chords are built from: the scale itself, or a pentatonic's parent. Null for
  // custom scales, which keep plain harmony.
  function chordScale() {
    if (H.scale.length === 7) { const k = parentOf(H.scale); return k == null ? null : { scale: H.scale, k }; }
    if (H.mode === 'majpenta') return { scale: SCALES.ionian, k: 0 };
    if (H.mode === 'minpenta') return { scale: SCALES.aeolian, k: 5 };
    return null;
  }
  // the scale degree a chord root sits on (or just below), for the melody's questions and the arpeggio
  const degreeOf = (semi) => { let d = 0; H.scale.forEach((x, i) => { if (x <= semi) d = i; }); return d; };
  // a chord in key: thirds stacked on mode degree d, with the sixth, fourth and second it could add
  function diatonic(cs, d) {
    const S = cs.scale, at = (n) => S[(d + n) % 7] + 12 * Math.floor((d + n) / 7) - S[d];
    return { root: S[d], iv: { 3: at(2), 5: at(4), 7: at(6), 9: at(8), 6: at(5), 4: at(3), 2: at(1) }, colour: false };
  }
  // a chord from a colour progression: [semitones above home, chord]; colour if it leaves the key
  function borrowed([semi, q], cs) {
    const iv = { ...QUAL[q] };
    const colour = ![0, iv[3], iv[5], iv[7]].filter((x) => x != null).every((x) => cs.scale.includes(pc(semi + x)));
    return { root: semi, iv, colour };
  }
  // Under a borrowed chord, a note a semitone from one of its new notes moves onto it, so the melody,
  // arpeggio, loops and drone take on the chord's colour instead of rubbing against it.
  function borrow(m) {
    if (!colourTones || colourTones.has(pc(m))) return m;
    for (const d of [-1, 1]) if (colourTones.has(pc(m + d)) && !inScale(m + d - H.root)) return m + d;
    return m;
  }
  const pickW = (w) => {
    const ks = Object.keys(w);
    let r = HR() * ks.reduce((a, k) => a + w[k], 0);
    for (const k of ks) if ((r -= w[k]) < 0) return k;
    return ks[ks.length - 1];
  };
  function startProg(cs, colour, offTonic) {
    const B = BANKS[T.style] || BANK_DEFAULT, minor = H.scale.includes(3) && !H.scale.includes(4);
    const name = pickW(colour ? B.colour : B.banks), P_ = PROGRESSIONS[name];
    const chords = P_.colour ? P_.colour[minor ? 'minor' : 'major'].map((c) => borrowed(c, cs))
      : P_.degrees.map((p) => diatonic(cs, (((p - cs.k) % 7) + 7) % 7));
    // starting away from home: begin at the progression's first chord that isn't the tonic
    const i = offTonic ? Math.max(0, chords.findIndex((c) => c.root !== 0)) : 0;
    return { name, chords, i };
  }
  function nextColourChord(cs) {
    // the mood is rising: tension has gone up since the last chord, or is still on its way up
    const f = feel(), rising = f > lastChordAt + 0.1 || f > intensity + 0.05;
    lastChordAt = f;
    const home = () => { prog = null; return diatonic(cs, 0); };
    if (!harmonyBegun) { harmonyBegun = true; homeNext = false; prog = startProg(cs, false, true); }
    else if (homeNext) { homeNext = false; return home(); }
    else if (!prog || prog.i >= prog.chords.length) {
      prog = null;
      const r = HR();
      // after a progression, mostly come home (less often under tension); rest there now and then
      if (lastRoot !== 0 && r < 0.5 - 0.3 * intensity) return home();
      if (lastRoot === 0 && r < 0.2 * (1 - intensity)) return home();
      const colour = HR() < 0.1 + (rising ? 0.5 : 0) + 0.3 * intensity + (DEEP ? 0.3 * tensS * persona.adventure : 0);
      prog = startProg(cs, colour, lastRoot === 0);
    }
    return prog.chords[prog.i++];
  }
  // Open voicing: a bass note, then three upper voices at least a minor third and at most an octave
  // apart, never a semitone (or minor ninth) against each other or the bass, chosen to move as little
  // as possible from the last chord.
  function voiceUppers(bass, pcs, lo, hi) {
    const spots = pcs.map((p) => { const a = []; for (let m = lo; m <= hi; m++) if (pc(m) === p) a.push(m); return a; });
    let best = null;
    const tryV = (ns) => {
      const v = ns.slice().sort((a, b) => a - b), all = [bass, ...v];
      for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] < 3 || v[i] - v[i - 1] > 12) return;
      if (v[0] - bass > 19) return;
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (pc(all[j] - all[i]) === 1) return;
      const s = (lastUpper ? v.reduce((a, n, i) => a + Math.abs(n - lastUpper[i]), 0) : Math.abs(v[1] - (lo + hi) / 2)) + Math.max(0, v[2] - hi + 2) * 2 + HR() * 2;
      if (!best || s < best.s) best = { v, s };
    };
    for (const a of spots[0]) for (const b of spots[1]) for (const c of spots[2]) tryV([a, b, c]);
    return best && best.v;
  }
  function colourPad(t, cs) {
    lastPad = t;
    const ch = nextColourChord(cs), B = BANKS[T.style] || BANK_DEFAULT, kind = T.S.pad, iv = ch.iv;
    chordDeg = degreeOf(ch.root);
    const rootPc = pc(H.root + ch.root), landing = ch.root === 0 && !prog;
    // which tones sound over the bass: sevenths and ninths, sixths and ninths, or a plain triad
    const ok9 = iv[9] != null && pc(iv[9]) === 2;
    const ok7 = iv[7] != null && !(ch.root === 0 && iv[3] === 4 && iv[7] === 10); // no dominant seventh on home
    const choices = [];
    if (ok7 && ok9) choices.push([['3', '7', '9'], 3]);
    if (ok9) choices.push([['3', '5', '9'], 2]);
    if (iv[6] === 9 && ok9) choices.push([['3', '6', '9'], 1.5]);
    if (ok7) choices.push([['3', '5', '7'], 1.5]);
    choices.push([['3', '5', '8'], 0.5]);
    let ups = choices[+pickW(Object.fromEntries(choices.map((c, i) => [i, c[1]])))][0].slice();
    // a suspension: the fourth (or the second) in place of the third, resolving to it
    let sus = null;
    const susRoll = HR();
    if (!lastSus && susRoll < B.sus * (1 - 0.4 * intensity) && !(DEEP && ch.colour)) {
      const s4 = ch.colour ? 5 : iv[4], s2 = ch.colour ? 2 : iv[2];
      if (s4 === 5) sus = { key: '4', iv: 5 };
      else if (s2 === 2 && !ups.includes('9')) sus = { key: '2', iv: 2 };
    }
    // the bass: the root, or the third or fifth if that moves less; the root when landing home
    const dark = kind === 'dark', [bLo, bHi] = dark ? [36, 47] : [43, 55], [uLo, uHi] = dark ? [48, 72] : [55, 81];
    const kinds = landing ? ['root'] : sus ? ['root', '5'] : ['root', '3', '5'];
    let bass = null;
    for (const k of kinds) {
      const off = k === 'root' ? 0 : iv[k];
      for (let m = bLo; m <= bHi; m++) if (pc(m - rootPc - off) === 0) {
        const s = Math.abs(m - (lastBass || (bLo + bHi) / 2)) + (k === 'root' ? 0 : k === '3' ? 2.5 : 3.5) + HR() * 1.5;
        if (!bass || s < bass.s) bass = { m, s, k };
      }
    }
    if (bass.k !== 'root') ups = ups.map((k) => (k === bass.k ? '8' : k));
    if (sus) ups = ups.map((k) => (k === '3' ? sus.key : k));
    const ivOf = (k) => (k === '8' ? 0 : k === sus?.key ? sus.iv : iv[k]);
    let v = voiceUppers(bass.m, ups.map((k) => pc(rootPc + ivOf(k))), Math.max(uLo, bass.m + 5), uHi);
    if (!v) { ups = sus ? [sus.key, '5', '8'] : ['3', '5', '8']; v = voiceUppers(bass.m, ups.map((k) => pc(rootPc + ivOf(k))), Math.max(uLo, bass.m + 5), uHi + 4); }
    if (!v) { sus = null; ups = ['3', '5', '8']; v = ups.map((k) => { let m = bass.m + 12; while (pc(m) !== pc(rootPc + ivOf(k))) m++; return m; }).sort((a, b) => a - b); }
    const notes = [bass.m, ...v];
    lastBass = bass.m; lastUpper = v;
    const susNote = sus ? v.find((m) => pc(m) === pc(rootPc + sus.iv)) : null, resNote = sus ? susNote + iv[3] - sus.iv : null;
    // sound it: a slight strum, the suspension fading into its resolution ten seconds in
    const dur = DEEP ? chordDur(formNow) : 30, lvl = 0.05;
    for (let k = padVoices.length - 1; k >= 0; k--) if (padVoices[k].end < t) padVoices.splice(k, 1);
    if (DEEP) { fadePads(t, 8 / 3); chordTens = (ch.root === 0 ? 0.1 : ch.root === 7 || ch.root === 11 ? 0.8 : 0.45) + (ch.colour ? 0.2 : 0); }
    notes.forEach((m, k) => (m === susNote ? padVoice(t + k * 0.035, m, 14, lvl, kind, { attack: 8, release: 3 }) : padVoice(t + k * 0.035, m, dur, lvl, kind)));
    if (sus) padVoice(t + 10, resNote, 20, lvl, kind, { attack: 3, release: 10 });
    // borrowed notes, and the pedal: up to the fifth under the dominant, home with the tonic
    const wasColour = colourTones, wasPedal = pedal;
    colourTones = ch.colour ? new Set([0, iv[3], iv[5], iv[7], iv[9]].filter((x) => x != null).map((x) => pc(rootPc + x))) : null;
    if (ch.root === 0) pedal = 0;
    else if (!ch.colour && ch.root === 7 && HR() < 0.6) pedal = 1;
    if (pedal !== wasPedal || colourTones || wasColour) retune(t, 8);
    // its name, as a Roman numeral over home
    let name = ROMAN_NUM[ch.root];
    if (iv[3] === 3) name = name.toLowerCase();
    if (ups.includes('7')) name += (iv[7] === 11 ? 'maj' : '') + (ups.includes('9') ? '9' : '7');
    else if (ups.includes('6') && ups.includes('9')) name += '6/9';
    else if (ups.includes('9')) name += 'add9';
    if (sus) name += 'sus' + sus.key;
    if (bass.k === '3') name += '/3'; else if (bass.k === '5') name += '/5';
    chordName = name; lastRoot = ch.root; lastSus = !!sus;
    chordOut({
      time: t, notes, duration: dur, degree: chordDeg, root: rootPc, name, bass: bass.m, colour: ch.colour,
      progression: prog ? PROGRESSIONS[prog.name].name : null,
      ...(sus ? { sus: { note: susNote, resolves: resNote, at: t + 10 } } : {}),
      ...(DEEP && chordSlot(formNow) === 'last' && (ch.root === 0) === (cadence === 'authentic' || cadence === 'plagal') ? { cadence } : {}),
    });
    if (T.S.reverse && TR() < T.S.reverse) reverseSwell(t, notes[0] + 12);
  }

  // ---------- instruments ----------
  // A pad voice: an 8 s swell, held, then a 10 s release. The kind sets the timbre.
  function padVoice(t, m, dur, v, kind, env) {
    const att = env ? env.attack : 8, rel = env ? env.release : 10;
    const g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), oscs = [];
    const osc = (type, freq, det, lvl, dest) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = freq; o.detune.value = det; og.gain.value = lvl;
      N.wow.connect(o.detune); o.connect(og); og.connect(dest); oscs.push(o); return o;
    };
    f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = cutoff('pad');
    // random draws happen here, before any branch, so quality and samples never change the music
    // (a pad taken up again part way through, by start({ from }), brings the draws it was made with)
    const hz = mtof(m), pan = env?.pan ?? R() * 1.2 - 0.6, vibRate = env?.vibRate ?? (kind === 'choir' ? 4.6 + R() * 0.8 : kind === 'hum' ? 4.1 + R() * 0.6 : 0), name = T.S.padSample, rec = ready(name);
    if (rec) {
      // a sampled pad: the recorded note looped through its steady part, under the same swell and release
      p.pan.value = pan;
      const lvl = v * PLAY[name].level * 1.4;
      playSample(rec, name, t, m, lvl, f, dur, (gp) => {
        gp.setValueAtTime(0, t); gp.linearRampToValueAtTime(lvl, t + att);
        gp.setValueAtTime(lvl, t + dur - rel); gp.linearRampToValueAtTime(0, t + dur);
      });
      g.gain.value = 1; f.connect(g); g.connect(p); p.connect(N.padBus);
      padVoices.push({ note: m, g, sampled: true, end: t + dur, at: t, v, kind, att, rel, pan, vibRate });
      return;
    }
    if (LOW) {
      // one oscillator per voice on weak devices
      const soft = kind === 'organ' || kind === 'choir' || kind === 'hum';
      osc(soft ? 'triangle' : 'sawtooth', hz, 0, soft ? 1.3 : 1.6, f);
    } else if (kind === 'organ') {
      osc('sine', hz, -3, 0.9, f); osc('sine', hz * 2, 3, 0.25, f); osc('triangle', hz, 0, 0.3, f);
    } else if (kind === 'choir') {
      // two detuned saws through the formants of an open 'ah', with a singer's vibrato
      const mixG = ctx.createGain(); mixG.gain.value = 1;
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = vibRate; vg.gain.value = 9; vib.connect(vg);
      [[-9, 0.5], [9, 0.5]].forEach(([det, lvl]) => vg.connect(osc('sawtooth', hz, det, lvl, mixG).detune));
      [[750, 6, 1], [1150, 7, 0.55], [2800, 9, 0.25]].forEach(([fq, q, lvl]) => {
        const bp = ctx.createBiquadFilter(), bg = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; bg.gain.value = lvl * 2.2;
        mixG.connect(bp); bp.connect(bg); bg.connect(f);
      });
      oscs.push(vib);
    } else if (kind === 'hum') {
      // a closed-mouth hum: two singers a few cents apart, a warm nasal resonance near 270 Hz,
      // the 'mm' dip near 1 kHz, almost nothing above, and a slow vibrato that only comes in late
      const mixG = ctx.createGain(), nasal = ctx.createBiquadFilter(), dip = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
      nasal.type = 'peaking'; nasal.frequency.value = 270; nasal.Q.value = 1.1; nasal.gain.value = 6;
      dip.type = 'notch'; dip.frequency.value = 1000; dip.Q.value = 1.6;
      lp.type = 'lowpass'; lp.frequency.value = Math.min(1700, hz * 5); lp.Q.value = 0.4;
      mixG.connect(nasal); nasal.connect(dip); dip.connect(lp); lp.connect(f);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = vibRate; vib.connect(vg);
      vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(0, t + 4); vg.gain.linearRampToValueAtTime(6, t + 10);
      [[-6, 0.75], [6, 0.75]].forEach(([det, lvl]) => vg.connect(osc('triangle', hz, det, lvl, mixG).detune));
      osc('sine', hz, 0, 0.5, mixG);
      oscs.push(vib);
    } else {
      const dz = DEEP ? 0.7 + 0.9 * tensS : 1; // the voices spread wider as the tension rises
      osc('sawtooth', hz, -7 * dz, 1, f); osc('triangle', hz, 7 * dz, 1, f);
    }
    p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att);
    g.gain.setValueAtTime(v, t + dur - rel); g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g); g.connect(p); p.connect(N.padBus);
    oscs.forEach((o) => { o.start(t); o.stop(t + dur + 0.1); });
    oscs[0].onended = () => p.disconnect();
    padVoices.push({ note: m, g, end: t + dur, at: t, v, kind, att, rel, pan, vibRate });
  }

  // The melody instrument for the current style.
  // Gentle: pull every melody level towards a typical one, so no note stands out (a phrase's swell,
  // a louder B section, a cue), and soften the high notes that carry furthest in a quiet room.
  const GENTLE_REF = 0.032;
  function gentleLevel(level, m, g) {
    const ref = GENTLE_REF * T.S.leadLevel;
    let l = ref + (level - ref) * (1 - 0.75 * g);
    l = Math.min(l, ref * (1.6 - 0.45 * g));
    return l * (1 - 0.45 * g * clamp((m - 79) / 14, 0, 1));
  }
  function lead(t, m, level, rnd = R) {
    const S = T.S;
    level *= S.leadLevel;
    const f = mtof(m), out = ctx.createGain(), p = ctx.createStereoPanner(), oscs = [];
    let pan = rnd() * 1.6 - 0.8;
    // the deep composer leans each note away from where the last few sat in the stereo field
    // (cues leave it alone, so the music after a cue is the music there would have been)
    if (DEEP && rnd !== CR) { pan = +clamp(pan * 0.7 - panC * 0.45, -0.85, 0.85).toFixed(3); panC = panC * 0.75 + pan * 0.25; }
    // a player is never exactly on the grid: up to 12 ms either way, and a little variation in touch
    const nudge = (rnd() - 0.5) * 0.024, touch = 0.85 + rnd() * 0.3;
    t = Math.max(ctx.currentTime, t + nudge);
    const gent = T.gentle || 0;
    level *= 1 + (touch - 1) * (1 - 0.7 * gent);
    if (gent) level = gentleLevel(level, m, gent);
    // voice budget: if too many notes are still ringing, fade the oldest out quickly
    for (let k = voices.length - 1; k >= 0; k--) if (voices[k].end <= t) voices.splice(k, 1);
    while (voices.length >= MAX_VOICES) { const v = voices.shift(); v.out.gain.cancelScheduledValues(t); v.out.gain.setTargetAtTime(0, t, 0.04); stolen++; }
    p.pan.value = pan; out.connect(p); p.connect(N.leadDry); p.connect(N.leadEcho);
    const rec = ready(S.leadSample);
    if (rec) {
      const P = PLAY[S.leadSample];
      out.gain.value = 1;
      const { end } = playSample(rec, S.leadSample, t, m, level * P.level, out, P.hold, null, gent ? { soft: 0.025 * gent } : undefined);
      voices.push({ end, out });
      emit('bell', { time: t, note: m, level, pan, instrument: S.leadSample });
      return;
    }
    const kind = S.lead;
    const osc = (type, freq, dest) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; N.wow.connect(o.detune); o.connect(dest); oscs.push(o); return o; };
    let end;
    if (kind === 'piano') {
      // felt piano: a few slightly stretched partials, a soft attack and a filter that closes as the note dies
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.connect(out);
      lp.frequency.setValueAtTime(Math.min(9000, f * 7), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), t + 2.5);
      const decay = clamp(5 - (m - 60) * 0.06, 2.5, 6);
      (LOW ? [[1, 1], [2.002, 0.35]] : [[1, 1], [2.002, 0.35], [3.006, 0.14], [4.013, 0.06]]).forEach(([r, lvl]) => {
        const g = ctx.createGain(); osc('sine', f * r, g); g.connect(lp);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + decay / r ** 0.4);
      });
      out.gain.value = level * 1.1; end = t + decay + 0.2;
    } else if (kind === 'whistle') {
      // a breathy sine with vibrato that arrives late, like a held voice
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(10, t + 1.2);
      vib.connect(vg); oscs.push(vib);
      const g = ctx.createGain(); vg.connect(osc('sine', f, g).detune); if (!LOW) vg.connect(osc('triangle', f, g).detune);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6, t + 0.35); g.gain.setTargetAtTime(0, t + 1.4, 0.9);
      g.connect(out); out.gain.value = level; end = t + 6;
    } else if (kind === 'gamelan') {
      // metal bars: inharmonic partials, and a second bar tuned a few hertz apart so they beat (ombak)
      (LOW ? [0] : [0, 3.2]).forEach((beat) => [[1, 1], [2.76, 0.45], [5.4, 0.2], [8.93, 0.08]].forEach(([r, lvl]) => {
        const g = ctx.createGain(); osc('sine', f * r + beat, g); g.connect(out);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl * 0.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5 / r ** 0.6);
      }));
      out.gain.value = level; end = t + 4.8;
    } else {
      // glass bell: two-operator FM, the brightness falling away as it rings
      const mg = ctx.createGain(), g = ctx.createGain();
      const c = osc('sine', f, g), mo = ctx.createOscillator(); mo.frequency.value = f * 2; oscs.push(mo);
      const bz = DEEP ? 0.8 + 0.5 * tensS : 1; // more shimmer as the tension rises
      mg.gain.setValueAtTime(f * 1.1 * bz, t); mg.gain.exponentialRampToValueAtTime(f * 0.04, t + 2.5);
      mo.connect(mg); mg.connect(c.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.01 + 0.03 * gent); g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
      g.connect(out); out.gain.value = 1; end = t + 5.2;
    }
    oscs.forEach((o) => { o.start(t); o.stop(end); });
    oscs[0].onended = () => p.disconnect();
    voices.push({ end, out });
    emit('bell', { time: t, note: m, level, pan, instrument: kind });
  }

  // PULSE: a sequenced arpeggio over the current chord, one note a step, accented on the beat.
  const ARP = [0, 2, 4, 7, 4, 2, 0, 4];
  function arp(t) {
    const S = T.S;
    if (!arpAmount() || !mix.pulse) return;
    const k = stepNo % ARP.length, deg = chordDeg + ARP[k], m = borrow(degreeToNote(deg) - 12);
    const accent = (stepNo % 2 === 0 ? 1 : 0.6) * (1 - (T.gentle || 0) * 0.3) + (stepNo % 2 === 0 ? 0 : 0.2 * (T.gentle || 0));
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = mtof(m); N.wow.connect(o.detune);
    f.type = 'lowpass'; f.Q.value = 4;
    const top = 500 + T.bright * 2600;
    f.frequency.setValueAtTime(top * accent, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.25);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022 * accent, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.7, stepLen * 1.4));
    o.connect(f); f.connect(g); g.connect(N.arpBus);
    o.start(t); o.stop(t + 0.8); o.onended = () => g.disconnect();
    emit('pulse', { time: t, note: m });
  }

  function blip(t) {
    [96, 103].forEach((m, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * 0.09;
      o.frequency.value = mtof(m);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.012 * (1 - 0.7 * (T.gentle || 0)), s + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.07);
      o.connect(g); g.connect(N.blipBus); o.start(s); o.stop(s + 0.1);
      o.onended = () => g.disconnect();
    });
    emit('blip', { time: t });
  }

  // LOOPS: one note of a tape loop. Its pitch is a chord tone of home in the key sounding now, so
  // the loops follow every key change. A recording if the style has one (now and then slowed to half
  // speed), otherwise a soft sung tone that swells in and fades, like the voices on Music for Airports.
  function loopDegree(v) { const L = H.scale.length; return v.tone + v.oct * L; }
  function loopNote(t, v, i) {
    const S = T.S, m = borrow(degreeToNote(loopDegree(v)) - 12), level = 0.03 * v.level;
    const slow = TR() < S.slow; // drawn every time, so the treatments never shift the loops' own choices
    for (let k = voices.length - 1; k >= 0; k--) if (voices[k].end <= t) voices.splice(k, 1);
    while (voices.length >= MAX_VOICES) { const old = voices.shift(); old.out.gain.cancelScheduledValues(t); old.out.gain.setTargetAtTime(0, t, 0.04); stolen++; }
    const out = ctx.createGain(), p = ctx.createStereoPanner();
    p.pan.value = v.pan; out.connect(p); p.connect(N.loopBus);
    const name = S.loopSample, rec = ready(name);
    let end;
    if (rec) {
      out.gain.value = 1;
      ({ end } = playSample(rec, name, t, m, level * PLAY[name].level * 1.6, out, null, null, { slow }));
    } else {
      const g = ctx.createGain(), hz = mtof(m), oscs = [];
      [['sine', hz, 1], ['triangle', hz * 2, LOW ? 0 : 0.18]].forEach(([type, f, lvl]) => {
        if (!lvl) return;
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = f; og.gain.value = lvl;
        N.wow.connect(o.detune); o.connect(og); og.connect(g); oscs.push(o);
      });
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * 1.3, t + 1.4); g.gain.setTargetAtTime(0, t + 2.2, 1.4);
      g.connect(out); end = t + 9;
      oscs.forEach((o) => { o.start(t); o.stop(end); });
      oscs[0].onended = () => p.disconnect();
    }
    voices.push({ end, out });
    v.plays++;
    emit('loop', { time: t, voice: i, note: m, period: v.period, slow: !!(rec && slow) });
  }
  // Schedule every loop up to the horizon. Loops run on their own clocks, not the beat; while the
  // layer is off they keep turning silently, so bringing it back in keeps their phase.
  function loops(now, ahead) {
    const on = T.loops > 0 && mix.loops > 0;
    for (let i = 0; i < loopV.length; i++) {
      const v = loopV[i];
      while (v.next < ahead) {
        if (on && v.next >= now - 0.05) loopNote(Math.max(v.next, now), v, i);
        v.next += v.period;
      }
    }
  }

  // A reversed note swelling into a new chord: a recording played backwards if one is loaded,
  // otherwise a tone that rises and stops short, as a backwards note does.
  function reverseSwell(t, m) {
    const S = T.S, name = S.leadSample, rec = ready(name), level = 0.022;
    const out = ctx.createGain(), p = ctx.createStereoPanner();
    p.pan.value = TR() * 0.8 - 0.4; out.connect(p); p.connect(N.padBus); out.gain.value = 1 / BASE.pad;
    let played = null;
    if (rec) played = playSample(rec, name, t, m, level * PLAY[name].level, out, null, (gp) => { gp.setValueAtTime(level * PLAY[name].level, t); }, { reverse: true });
    if (!played) {
      const o = ctx.createOscillator(), g = ctx.createGain(), len = 3.2;
      o.type = 'triangle'; o.frequency.value = mtof(m); N.wow.connect(o.detune);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.06);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.1); o.onended = () => p.disconnect();
    }
    emit('swell', { time: t, note: m });
  }

  // Drift: once each full form has gone by, the motifs move on a little. A note steps up or down, or
  // one moves to another beat; now and then a motif is retired for a new one of the same length. The
  // count of notes never changes, so the composer's own choices (which notes play, chords, sections)
  // stay exactly as they were: only the pitches and placements evolve. Leitmotifs are left alone.
  function driftAll(t) {
    drifts++;
    const changed = [];
    for (const letter of Object.keys(motifs).sort()) {
      const m = motifs[letter], r = DR(), k = 1 + ((DR() * (m.deg.length - 1)) | 0), dir = DR() < 0.5 ? -1 : 1, r2 = DR();
      if (r < drift * 0.25) {
        motifs[letter] = DEEP ? deepMotif(m.at.length, DR) : makeMotif(DR, m.at.length);
        changed.push({ letter, how: 'new' });
      } else if (r < drift) {
        if (r2 < 0.6 || m.at.length < 2) {
          // a step or two, kept within the motif's usual range so hours of drift never wander off
          const deg = m.deg.slice(); deg[k] = clamp(deg[k] + dir * (r2 < 0.45 ? 1 : 2), -3, 9);
          motifs[letter] = { at: m.at, deg };
          changed.push({ letter, how: 'note' });
        } else {
          // move one note to a free slot, keeping the first note on the downbeat
          const free = [2, 3, 4, 6, 8, 10, 11, 12].filter((s) => !m.at.includes(s));
          if (free.length) {
            const at = m.at.slice(); at[k] = free[(DR() * free.length) | 0];
            const order = at.map((s, i) => [s, m.deg[i]]).sort((a, b) => a[0] - b[0]);
            motifs[letter] = { at: order.map((x) => x[0]), deg: order.map((x) => x[1]) };
            changed.push({ letter, how: 'beat' });
          }
        }
      }
    }
    // and one loop wears a little: it moves to another tone of the home chord
    if (loopV.length && DR() < drift * 0.6) {
      const v = loopV[(DR() * loopV.length) | 0], tones = [0, 2, 4].filter((x) => x !== v.tone);
      v.tone = tones[(DR() * tones.length) | 0];
      changed.push({ letter: 'loop', how: 'note' });
    }
    emit('drift', { time: t, cycle: drifts, changed });
  }

  // ---------- the composer ----------
  // Meter: a bar is 8 steps (four beats of eighths); a phrase is two bars. Phrases come in
  // question-and-answer pairs, eight phrases make a section, and sections follow a form.
  // The composer always writes on this 4/4 grid; in 3/4 and 5/4 the phrase is fitted to the bar
  // afterwards (see fitMeter), so the random choices, and so the notes in 4/4, never change.
  const BAR = 8, PHRASE = 16, SECTION = 8;
  // Where each eighth note of a 4/4 bar lands in a bar of 3 or 5. In 3/4 the fourth beat folds onto
  // the third; in 5/4, counted 3 + 2, the second half of the bar moves onto the accent on beat four.
  const METER_MAP = { 3: [0, 1, 2, 3, 4, 5, 4, 5], 5: [0, 1, 2, 3, 6, 7, 8, 9] };
  function fitMeter(ps) {
    const map = METER_MAP[meter];
    if (!map) return ps;
    const seen = new Set(), out = [];
    for (const p of ps) {
      const at = Math.floor(p.at / BAR) * 2 * meter + map[p.at % BAR];
      if (!seen.has(at)) { seen.add(at); out.push({ ...p, at }); }
    }
    return out;
  }
  const FORM = ['A', 'A', 'B', 'A', 'C', 'A'];
  const sectionOf = (p) => FORM[Math.floor(p / SECTION) % FORM.length];

  // A motif is a short shape of 3–5 notes: rhythm (which steps) and contour (scale-degree moves).
  // Mostly steps to the next note of the scale, sometimes a leap; it rises, then falls back.
  function makeMotif(rnd = R, count) {
    const n = count ?? 3 + ((rnd() * 3) | 0);
    const slots = [0, 2, 3, 4, 6, 8, 10, 11, 12];
    const at = [0];
    while (at.length < n) { const s = slots[1 + ((rnd() * (slots.length - 1)) | 0)]; if (!at.includes(s)) at.push(s); }
    at.sort((a, b) => a - b);
    const deg = [[0, 2, 4][(rnd() * 3) | 0]];
    for (let k = 1; k < n; k++) {
      const up = k < n / 2 ? 0.7 : 0.3; // arch: up first, then down
      const r = rnd(), size = r < 0.65 ? 1 : r < 0.88 ? 2 : 3 + ((rnd() * 2) | 0);
      deg.push(deg[k - 1] + (rnd() < up ? size : -size));
    }
    return { at, deg };
  }
  const motifFor = (letter) => (motifs[letter] ||= makeMotif());

  // Themes (see THEMES), on their own random stream: which fragment, which variation.
  const MR = mulberry(seed ^ 0x91a0);
  const themeNow = () => (T.theme === true ? THEMES[T.style] || themeFrom(T.style) : T.theme || null);
  function themeMotif(th, letter, answer, k = phraseNo % SECTION, forms = Math.floor(phraseNo / (SECTION * FORM.length))) {
    // how far the theme has been developed: more variation, and more of it changed, as forms go by
    const dev = Math.min(0.9, 0.3 + 0.2 * forms);
    const src = (letter === 'A' && answer ? th.tail : th.head).map((n) => n.slice());
    const r = MR(), r2 = MR(), r3 = MR(), r4 = MR();
    let notes, how;
    const fragment = () => {
      const len = Math.min(src.length, 2 + ((r2 * 3) | 0)), from = r3 < 0.6 ? 0 : (r3 * (src.length - len + 1)) | 0;
      const f = src.slice(from, from + len), at0 = f[0][0];
      return f.map(([at, d]) => [at - at0, d]);
    };
    const invert = (ns) => ns.map(([at, d]) => [at, 2 * ns[0][1] - d]);
    if (letter === 'A' && (k < 2 || r > dev)) {
      // a statement: the head or tail itself, after the first form with a note moved a step
      notes = src; how = 'statement';
      if (forms > 0 && r4 < dev && notes.length > 2) { const i = 1 + ((r2 * (notes.length - 2)) | 0); notes[i][1] += r3 < 0.5 ? 1 : -1; how = 'varied'; }
    } else if (letter === 'C') {
      // augmentation: a fragment at half speed, lower, sometimes upside down
      let f = fragment().map(([at, d]) => [at * 2, d - 2]).filter(([at]) => at <= 14);
      if (r4 < 0.35) f = invert(f);
      notes = f; how = 'augmented';
    } else {
      // a sequence: the fragment, then again a step or two higher or lower; in B sometimes inverted
      let f = fragment();
      if (letter === 'B' && r4 < 0.4) f = invert(f);
      const span = f[f.length - 1][0] + 2, gap = span <= 8 ? 8 : span, step = (r < 0.5 ? 1 : -1) * (r4 < 0.7 ? 1 : 2);
      notes = f.concat(f.map(([at, d]) => [at + gap, d + step])).filter(([at]) => at <= 15);
      how = letter === 'B' && r4 < 0.4 ? 'inverted' : 'sequence';
    }
    // positions stay distinct and in order; at least two notes
    const seen = new Set(), out = notes.filter(([at]) => !seen.has(at) && seen.add(at)).sort((a, b) => a[0] - b[0]);
    if (out.length < 2) out.push([Math.min(15, out[0][0] + 4), out[0][1] - 1]);
    return { at: out.map((n) => n[0]), deg: out.map((n) => n[1]), how };
  }

  // Arcs: the mood follows a slow curve (calm, building, a peak, release) on top of setIntensity(),
  // the way a film cue follows a scene's feeling rather than each event in it. Its own stream.
  const AR = mulberry(seed ^ 0xa2b1);
  let arcV = 0, arcSeg = null;
  const feel = () => clamp(intensityTarget + arcV, 0, 1);
  function arcStep(t) {
    if (!T.arc) { if (arcSeg) { arcSeg = null; emit('arc', { time: t, stage: 'off', level: 0 }); } arcV = 0; return; }
    if (!arcSeg || t >= arcSeg.t1) {
      const stage = arcSeg ? { calm: 'building', building: 'peak', peak: 'release', release: 'calm' }[arcSeg.stage] : 'calm';
      const len = { calm: 60 + AR() * 120, building: 120 + AR() * 120, peak: 30 + AR() * 40, release: 40 + AR() * 50 }[stage];
      const top = 0.4 + AR() * 0.5, from = arcSeg ? arcSeg.to : 0;
      const to = stage === 'building' ? top : stage === 'peak' ? from : 0;
      arcSeg = { stage, t0: t, t1: t + len, from, to };
      emit('arc', { time: t, stage, level: +(to * T.arc).toFixed(3), seconds: +len.toFixed(1) });
    }
    const x = clamp((t - arcSeg.t0) / (arcSeg.t1 - arcSeg.t0), 0, 1);
    arcV = T.arc * (arcSeg.from + (arcSeg.to - arcSeg.from) * (0.5 - 0.5 * Math.cos(Math.PI * x)));
  }

  // Scale degree to a bell pitch: degree 0 is the tonic in the octave above middle C.
  function degreeToNote(d) {
    const L = H.scale.length;
    let base = 72 + 12 * T.S.octave; while (pc(base) !== H.root) base++;
    const o = Math.floor(d / L), k = ((d % L) + L) % L;
    return base + 12 * o + H.scale[k];
  }
  // Tension and resolution: a question ends on a tone of the current chord, often not home;
  // an answer comes home to a tone of the tonic chord.
  function resolve(d, answer) {
    const L = H.scale.length, root = answer ? 0 : chordDeg;
    const ok = (x) => { const k = ((x % L) + L) % L; return [root, root + 2, root + 4].some((c) => c % L === k); };
    for (let delta = 0; delta < L; delta++) { if (ok(d - delta)) return d - delta; if (ok(d + delta)) return d + delta; }
    return d;
  }

  // At the top of each phrase, decide what the bells play in it.
  // A leitmotif's rhythm: its notes spread over the phrase on the beat, the last one held.
  function motifPlan(deg) {
    const n = deg.length, out = [];
    deg.forEach((d, k) => out.push({ at: n === 1 ? 0 : 2 * Math.round((k * (PHRASE / 2 - 2)) / (n - 1)), deg: d, level: 0.045 }));
    return out;
  }
  // Polymeter: the phrase's opening notes become a short cell that repeats every `cycle` eighth notes,
  // counted from the start of the piece, so against the 16-step phrase it lands somewhere new each
  // time round. The cell changes with each phrase; the last note still resolves.
  function polymeter(base, answer) {
    const c = T.cycle, most = Math.max(2, Math.floor(c / 3)), cell = [];
    for (const p of base) { const pos = p.at % c; if (cell.length < most && !cell.some((x) => x.pos === pos)) cell.push({ ...p, pos }); }
    const out = [];
    for (let k = 0; k < 4 * meter; k++) { const pos = (stepNo + k) % c; for (const x of cell) if (x.pos === pos) out.push({ at: k, deg: x.deg, level: x.level }); }
    if (out.length) { const last = out[out.length - 1]; last.deg = resolve(last.deg, answer); }
    return out;
  }
  // Breath: at the top of a section, now and then (more often with more breath) the melody rests for
  // the whole section and the pads fall back, while the drone, wind and loops carry on. Never twice
  // running, never the opening section.
  function breathe(t) {
    const b = BR(), was = resting;
    resting = T.breath > 0 && phraseNo > 0 && phraseNo - lastRest > SECTION && b < T.breath;
    if (resting) lastRest = phraseNo;
    if (N && was !== resting) { layerBudget(t); N.padBus.gain.setTargetAtTime(layerLevel('pad'), t, 5); }
  }

  // ---------- the deep composer (1.0) ----------
  // Nine ideas that make the music deeper without a single new control. Everything here draws on
  // random streams of its own, or on hashed noise that uses no stream at all, so composer: 'classic'
  // plays exactly the notes 0.9 played; and none of it depends on quality, samples or the voice
  // budget, so the notes are the same on every device.
  const PR = mulberry(seed ^ 0xb3c2), KR = mulberry(seed ^ 0xc4d3);
  // Better randomness, 1: smooth noise. A seeded hash, so a value depends only on where it's asked
  // for, never on what was drawn before; two octaves of it, eased, give a slow wandering curve that
  // drives dynamics, tempo and how busy the melody is, so they lean one way for a while and then the
  // other, as a player's would, instead of jumping about on every note.
  const hash = (a, b) => {
    let h = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 0x51ed, 0x85ebca77)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (ch, x) => {
    let s = 0, tot = 0, a = 1, f = 1;
    for (let o = 0; o < 2; o++, a *= 0.5, f *= 2.3) {
      const xf = x * f, i = Math.floor(xf), w = 0.5 - 0.5 * Math.cos(Math.PI * (xf - i));
      s += a * (hash(ch * 8 + o, i) * (1 - w) + hash(ch * 8 + o, i + 1) * w); tot += a;
    }
    return s / tot;
  };
  // Seed personality: one seed is one composer, with its own favourite rhythms and intervals, how
  // much it swings and bends time, how adventurous its harmony is, how often it answers itself, how
  // much silence it likes, the cadences it reaches for and the shape of its forms.
  const persona = (() => {
    const r = PR;
    const rhythm = SLOTS.map((s) => 0.25 + r() * (s % 4 === 0 ? 1.6 : s % 2 === 0 ? 1.1 : 0.7));
    const steps = [3.2, 1.3, 0.6, 0.35, 0.2].map((w) => w * (0.6 + r() * 0.8));
    return {
      rhythm, steps, length: 3 + ((r() * 3) | 0),
      swing: r() < 0.45 ? 0 : +(0.06 + r() * 0.14).toFixed(3),
      rubato: +(0.35 + r() * 0.65).toFixed(3),
      adventure: +r().toFixed(3), answer: +(0.25 + r() * 0.55).toFixed(3), space: +r().toFixed(3),
      cadence: { authentic: 1 + r() * 2, plagal: 0.3 + r() * 1.2, half: 0.6 + r(), deceptive: 0.2 + r() * 0.6 },
      form: (r() * FORMS.length) | 0,
    };
  })();
  // Better randomness, 2: a Markov chain over the melody's steps (in scale degrees, -5 to 5), seeded
  // from the persona and then learned from what the melody actually plays, so new motifs grow out of
  // the music's own habits. The persona's prior is always mixed back in, so it never collapses.
  const prior = Array.from({ length: 11 }, (_, i) => (i === 5 ? 0.4 : persona.steps[Math.abs(i - 5) - 1]));
  const markov = prior.slice();
  let lastMel = null;
  function learn(d) {
    if (lastMel != null) {
      for (let i = 0; i < 11; i++) markov[i] *= 0.997;
      markov[clamp(d - lastMel, -5, 5) + 5] += 0.12;
    }
    lastMel = d;
  }
  // Orderliness, measured, after Xenakis's entropy: how unpredictable the shape of the next phrase
  // is, as the entropy of the last 8 played phrases' shapes, in bits (0: one shape over and over; 3:
  // all different). When the music is more disordered than its section wants, it plays its motifs
  // whole and brings back fewer changed memories; when more orderly, more. Calm sections settle into
  // a few shapes, storms wander.
  const shapesWin = [];
  let entropyNow = null;
  function heardShape(degs) {
    if (degs.length < 2) return;
    shapesWin.push(degs.slice(1).map((x, i) => x - degs[i]).join(','));
    if (shapesWin.length > 8) shapesWin.shift();
    if (shapesWin.length < 8) return;
    const c = {}; for (const x of shapesWin) c[x] = (c[x] || 0) + 1;
    entropyNow = Object.values(c).reduce((h, v) => h - (v / 8) * Math.log2(v / 8), 0);
  }
  const disorder = () => (entropyNow == null ? 0 : entropyNow - entropyWant());
  const entropyWant = () => ENTROPY[0] + (ENTROPY[1] - ENTROPY[0]) * clamp((formTension(formNow) - 0.1) / 0.6, 0, 1);
  function interval(rnd) {
    const sum = (a) => a.reduce((x, y) => x + y, 0), ps = sum(prior), ms = sum(markov);
    const w = prior.map((p, i) => 0.5 * p / ps + 0.5 * markov[i] / ms);
    let r = rnd() * sum(w);
    for (let i = 0; i < 11; i++) if ((r -= w[i]) < 0) return i - 5;
    return 1;
  }
  // Better randomness, 3: a surprise budget. Surprises (a wide leap, a deceptive cadence, a phrase an
  // octave up) cost from a budget that refills slowly, faster for an adventurous seed, so they come
  // now and then: never in clusters, never a long drought.
  let budget = 0.5;
  const surprise = (cost, p, rnd = KR) => { const r = rnd(); if (r >= p || budget < cost) return false; budget -= cost; return true; };

  // A motif in this seed's own language: its rhythms, its learned steps, a contour that rises to a
  // high point and falls away (now and then turning back on itself), a repeated note now and then but
  // never twice running, and after a leap a step back the other way, as a singer fills a gap. Wide
  // leaps are surprises.
  function deepMotif(count, rnd = KR) {
    const n = clamp(count ?? persona.length + (rnd() < 0.3 ? (rnd() < 0.5 ? -1 : 1) : 0), 2, 6);
    const at = [0];
    while (at.length < n) {
      let tot = 0; for (let i = 1; i < SLOTS.length; i++) if (!at.includes(SLOTS[i])) tot += persona.rhythm[i];
      let r = rnd() * tot;
      for (let i = 1; i < SLOTS.length; i++) if (!at.includes(SLOTS[i]) && (r -= persona.rhythm[i]) < 0) { at.push(SLOTS[i]); break; }
    }
    at.sort((a, b) => a - b);
    const deg = [[0, 2, 4][(rnd() * 3) | 0]], peak = 1 + ((rnd() * (n - 1)) | 0);
    let leap = 0, rep_ = false, struck = false;
    for (let k = 1; k < n; k++) {
      let iv, dir = k <= peak ? 1 : -1;
      const turn = rnd(), raw = interval(rnd);
      if (turn < 0.15) dir = -dir;
      if (leap) { iv = -leap * (turn < 0.7 ? 1 : 2); leap = 0; }
      else if (raw === 0 && !rep_) iv = 0;
      else {
        let size = Math.abs(raw) || 1;
        if (size >= 3 && !surprise(0.4, 0.9, rnd)) size = 2;
        iv = dir * size;
        if (size >= 3) { leap = dir; if (size >= 4) struck = true; }
      }
      rep_ = iv === 0;
      deg.push(wall(deg[k - 1] + iv, -3, 9));
    }
    return { at, deg, ...(struck ? { struck } : {}) };
  }

  // Memory: the cells the melody has played, so it can bring them back later, changed, and sound as
  // if it remembers itself.
  const memory = [];
  function remember(m, letter) {
    // a cell with a striking leap in it is marked, and comes back more often: the event leaves a trace
    memory.push({ at: m.at.slice(), deg: m.deg.slice(), letter, phrase: phraseNo, mark: m.struck ? 2.5 : 1 });
    if (memory.length > 24) memory.shift();
  }
  function recall(letter) {
    // older memories are likelier (something from a while ago coming back is what we notice), and
    // ones from another section a little more so
    const cands = memory.filter((x) => phraseNo - x.phrase >= 4);
    if (!cands.length) return null;
    const w = cands.map((x) => Math.min(1, (phraseNo - x.phrase) / 24) * (x.letter === letter ? 0.7 : 1) * x.mark);
    let r = KR() * w.reduce((a, b) => a + b, 0), src = cands[0];
    for (let i = 0; i < cands.length; i++) if ((r -= w[i]) < 0) { src = cands[i]; break; }
    const ns = src.at.map((a, i) => [a, src.deg[i]]);
    const how = ['transposed', 'augmented', 'fragment', 'retrograde', 'inverted'][(KR() * 5) | 0], r2 = KR();
    let out;
    if (how === 'transposed') { const d = (r2 < 0.5 ? 1 : -1) * (1 + ((KR() * 3) | 0)); out = ns.map(([a, x]) => [a, x + d]); }
    else if (how === 'augmented') out = ns.map(([a, x]) => [a * 2, x - 1]).filter(([a]) => a <= 14);
    else if (how === 'retrograde') { const ds = ns.map((n) => n[1]).reverse(); out = ns.map(([a], i) => [a, ds[i]]); }
    else if (how === 'inverted') out = ns.map(([a, x]) => [a, 2 * ns[0][1] - x]);
    else {
      // the last two or three notes, then again a step higher or lower
      const f = ns.slice(-Math.min(ns.length, 2 + ((r2 * 2) | 0))), a0 = f[0][0], g = f.map(([a, x]) => [a - a0, x]);
      const span = g[g.length - 1][0] + 2, gap = span <= 8 ? 8 : span, st = KR() < 0.5 ? 1 : -1;
      out = g.concat(g.map(([a, x]) => [a + gap, x + st])).filter(([a]) => a <= 15);
    }
    const seen = new Set();
    out = out.filter(([a]) => !seen.has(a) && seen.add(a)).sort((a, b) => a[0] - b[0]).map(([a, x]) => [a, wall(x, -4, 10)]);
    if (out.length < 2) return null;
    return { at: out.map((n) => n[0]), deg: out.map((n) => n[1]), how, ...(src.mark > 1 ? { struck: true } : {}) };
  }

  // Hierarchical form: phrases make sections, sections with roles (intro, statement, contrast,
  // swell, breakdown, return, coda) make a form, and each new form is the seed's favourite shape
  // again with variations. Computed from hashes, so any phrase's place in it can be looked up.
  const forms = [], stirs = {};
  const stir = (f) => { stirs[f.form] = (stirs[f.form] || 0) + 1; };
  function formPlan(i) {
    const alt = i > 0 && hash(91, i) < 0.45 ? 1 + ((hash(92, i) * 3) | 0) : 0;
    let roles = FORMS[(persona.form + alt) % FORMS.length].slice();
    if (i > 0) roles = roles.filter((r) => r !== 'intro');
    if (i > 0 && hash(93, i) < 0.5 && roles.length > 4) { const j = 1 + ((hash(94, i) * (roles.length - 3)) | 0); [roles[j], roles[j + 1]] = [roles[j + 1], roles[j]]; }
    // a form that was stirred by striking events (deceptive cadences, phrases thrown up an octave)
    // often enough (STIR a phrase) makes the next one stormier: an extra contrast after its first statement
    const tilt = i > 0 && (stirs[i - 1] || 0) / (forms[i - 1].end - forms[i - 1].start) >= STIR ? 'storm' : null;
    if (tilt) { const j = roles.indexOf('statement'); roles.splice(j >= 0 ? j + 1 : 1, 0, 'contrast'); }
    // section lengths in simple proportions to the one before, 3:2 or 2:3 (now and then the same),
    // whichever is nearest what the role wants, after Stockhausen's and Eigenfeldt's moment forms
    let prev = null;
    const out = roles.map((role, j) => {
      const R_ = ROLES[role], h = hash(95 + j, i);
      const want = Math.max(2, R_.len + (['statement', 'contrast', 'swell'].includes(role) && h < 0.3 ? (h < 0.15 ? -2 : 2) : 0));
      let len = want;
      if (prev != null) {
        const opts = [Math.round(prev * 1.5), Math.round(prev / 1.5)].filter((x) => x >= 2 && x <= 12);
        if (h > 0.75 || !opts.length) opts.push(prev);
        // the nearest; when two are about as near, the seed's hash chooses
        opts.sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
        len = opts.length > 1 && Math.abs(opts[1] - want) - Math.abs(opts[0] - want) <= 1 && hash(97 + j, i) < 0.5 ? opts[1] : opts[0];
      }
      prev = len;
      return { role, letter: R_.letter, len };
    });
    return Object.assign(out, { tilt });
  }
  // Moments (1.2), after Stockhausen's moment form and Eigenfeldt's tendency masks: five to seven
  // still states, each a few phrases long and in 3:2 or 2:3 to the one before. A moment doesn't
  // develop or head anywhere: its tension, density and register are drawn, phrase by phrase, between
  // the edges of a mask that drift slowly from where the moment starts to where it ends. No intro,
  // no cadences, no coda: it starts mid-stream and stops without arriving.
  function momentsPlan(i) {
    const n = 5 + ((hash(301, i) * 3) | 0), out = [];
    let len = [3, 4, 6][(hash(302, i) * 3) | 0];
    for (let j = 0; j < n; j++) {
      if (j > 0) {
        const opts = [Math.round(len * 1.5), Math.round(len / 1.5)].filter((x) => x >= 2 && x <= 12);
        if (hash(303 + j, i) > 0.8 || !opts.length) opts.push(len);
        len = opts[(hash(320 + j, i) * opts.length) | 0];
      }
      const h = (k) => hash(340 + j * 8 + k, i);
      const t0 = 0.08 + 0.27 * h(0), t1 = clamp(t0 + (h(1) - 0.5) * 0.2, 0.05, 0.4), w0 = 0.03 + 0.1 * h(2), w1 = 0.03 + 0.1 * h(3);
      const d0 = 0.35 + 0.6 * h(4), d1 = clamp(d0 + (h(5) - 0.5) * 0.4, 0.25, 1);
      out.push({
        role: 'moment', letter: 'ABC'[(h(6) * 3) | 0], len,
        mask: { tension: [[t0 - w0, t0 + w0], [t1 - w1, t1 + w1]], density: [[d0 - 0.1, d0 + 0.1], [d1 - 0.1, d1 + 0.1]], lift: [-2, -1, 0, 0, 1][(h(7) * 5) | 0] },
      });
    }
    return out;
  }
  // a value between the mask's edges at this point in the moment, the same each time it is asked for
  const maskAt = (f, k) => {
    const [[a0, b0], [a1, b1]] = f.mask[k], lo = a0 + (a1 - a0) * f.x, hi = b0 + (b1 - b0) * f.x;
    return lo + (hi - lo) * hash(360 + f.k, f.form * 64 + f.sec);
  };
  // a section's role, with a moment's mask drawn in
  const roleOf = (f) => (f.mask ? { ...ROLES.moment, density: maskAt(f, 'density'), lift: f.mask.lift } : ROLES[f.role]);
  // A change between a journey and moments waits for the next section, then starts a new form there.
  function reform(p) {
    const f = formAt(p), fm = forms[f.form];
    if (f.k !== 0 || fm.kind === T.form) return;
    if (f.sec === 0) forms.length = fm.i;
    else { fm.sections = fm.sections.slice(0, f.sec); fm.end = p; forms.length = fm.i + 1; }
  }
  function formAt(p) {
    p = Math.max(0, p);
    while (!forms.length || forms[forms.length - 1].end <= p) {
      const i = forms.length, start = i ? forms[i - 1].end : 0, kind = T.form, sections = kind === 'moments' ? momentsPlan(i) : formPlan(i);
      forms.push({ i, kind, start, end: start + sections.reduce((a, s) => a + s.len, 0), sections, tilt: sections.tilt || null });
      // finished forms are never looked at again: let their plans go, so weeks of music take no more room than an hour
      if (i >= 4) { forms[i - 4] = undefined; delete stirs[i - 4]; }
    }
    let fm = forms[forms.length - 1];
    for (let i = forms.length - 1; i > 0 && forms[i - 1] && forms[i].start > p; i--) fm = forms[i - 1];
    let q = p - fm.start, sec = 0;
    while (q >= fm.sections[sec].len) q -= fm.sections[sec++].len;
    const s = fm.sections[sec];
    return { ...s, k: q, sec, of: fm.sections.length, form: fm.i, last: q === s.len - 1, x: s.len > 1 ? q / (s.len - 1) : 1 };
  }
  let formNow = DEEP ? formAt(0) : null, cadence = 'authentic', tens = 0.25, tensS = 0.25, chordTens = 0.1, chordAt = -1;
  const formTension = (f) => { if (f.mask) return maskAt(f, 'tension'); const [a, b] = ROLES[f.role].tension; return a + (b - a) * f.x; };

  // Functional harmony: chords as tonic, predominant and dominant, walking by tension, and cadences
  // planned for the end of each section (authentic, plagal, half or deceptive, by role and seed).
  const FUNC = { 0: 'T', 5: 'T', 2: 'T', 3: 'PD', 1: 'PD', 4: 'D', 6: 'D' };
  const FUNC_DEG = { T: [0, 5, 2], PD: [3, 1], D: [4] };
  function pickCadence(role) {
    if (role === 'moment') return 'none';
    const opts_ = ROLES[role].cadence, w = opts_.map((c) => persona.cadence[c]);
    let r = KR() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts_.length; i++) if ((r -= w[i]) < 0) return opts_[i];
    return opts_[0];
  }
  // phrases per chord: about 26 seconds of music, fewer as a swell builds
  const phraseSecs = () => 4 * meter * stepLen;
  // (a moment's chords last twice as long, and never make a cadence)
  const harmonicRhythm = (f) => Math.max(1, clamp(Math.round(26 / phraseSecs()), 1, 4) - (f.role === 'swell' && f.x > 0.4 ? 1 : 0)) * (f.mask ? 2 : 1);
  const chordSlot = (f) => { if (f.mask) return 'walk'; const hr = harmonicRhythm(f); return f.last ? 'last' : f.k + hr >= f.len - 1 ? 'penult' : 'walk'; };
  function deepDegree(f) {
    const L = H.scale.length, ok = (d) => d < L, slot = chordSlot(f);
    if (homeNext) { homeNext = false; return 0; }
    const fine = (d) => ok(d) && (L !== 7 || pc(H.scale[(d + 4) % 7] - H.scale[d]) === 7);
    const pd = fine(3) ? 3 : fine(1) ? 1 : 0;
    if (slot === 'last') {
      if (cadence === 'deceptive' && !surprise(0.6, 0.85)) cadence = 'authentic';
      if (cadence === 'deceptive') stir(f);
      return { authentic: 0, plagal: 0, half: fine(4) ? 4 : pd, deceptive: fine(5) ? 5 : pd }[cadence];
    }
    if (slot === 'penult') return { authentic: fine(4) ? 4 : pd, plagal: pd, half: fine(1) && KR() < 0.5 ? 1 : pd, deceptive: fine(4) ? 4 : pd }[cadence];
    const fn = FUNC[chordDeg] || 'T', z = tensS;
    const w = { T: { T: 0.5 - 0.3 * z, PD: 0.35 + 0.15 * z, D: 0.15 + 0.2 * z }, PD: { T: 0.15, PD: 0.25, D: 0.6 }, D: { T: 0.7 - 0.3 * z, PD: 0.1, D: 0.2 + 0.3 * z } }[fn];
    let r = KR() * (w.T + w.PD + w.D), to = 'D';
    for (const k of ['T', 'PD', 'D']) if ((r -= w[k]) < 0) { to = k; break; }
    // (no diminished chords: in Lydian the fourth degree is one, so the predominant there is ii)
    const good = (d) => ok(d) && d !== chordDeg && (L !== 7 || pc(H.scale[(d + 4) % 7] - H.scale[d]) === 7);
    let cands = FUNC_DEG[to].filter(good);
    if (!cands.length) cands = [0, 3, 4, 1, 5].filter(good);
    return cands.length ? cands[(KR() * cands.length) | 0] : 0;
  }
  // how long a chord lasts: until the next one, plus a cross-fade
  const chordDur = (f) => clamp(harmonicRhythm(f) * phraseSecs() + 9, 14, 40);
  // the chord before fades under the new one, instead of ringing on against it
  // Where a pad's swell has got to. Worked out, not read from its gain: a gain made moments ago still
  // reads 1, twenty times the pad's level, and a chord change then burst out at full volume.
  const padLevelAt = (v, t) => (v.sampled ? 1 : v.v * clamp(Math.min((t - v.at) / v.att, (v.end - t) / v.rel), 0, 1));
  function fadePads(t, tc) {
    tc = Math.min(2, tc);
    for (const v of padVoices) if (v.end > t + tc * 3) { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(padLevelAt(v, t), t); v.g.gain.setTargetAtTime(0, t, tc); v.end = t + tc * 3; }
  }
  // Voice leading for plain harmony: the bass moves as little as it can (the root at cadences), and
  // three upper voices take the nearest chord tones, never a semitone apart.
  function deepPad(t) {
    const f = formNow, L = H.scale.length;
    lastPad = t;
    chordDeg = deepDegree(f);
    const slot = chordSlot(f), dpc = (x) => pc(H.root + H.scale[((x % L) + L) % L]);
    chordTens = { T: 0.1, PD: 0.5, D: 0.8 }[FUNC[chordDeg] || 'T'] + (chordDeg === 2 ? 0.15 : 0);
    const kind = T.S.pad, dark = kind === 'dark', open = kind === 'hum' && L === 7;
    // (hums sit where classic put them, an octave up: low hums are heavy)
    const [bLo, bHi] = dark ? [36, 47] : open ? [55, 66] : [43, 55], [uLo, uHi] = dark ? [48, 72] : [55, 81];
    const pcs = { root: dpc(chordDeg), 3: dpc(chordDeg + 2), 5: dpc(chordDeg + 4), 7: dpc(chordDeg + 6), 9: dpc(chordDeg + 8), 8: dpc(chordDeg) };
    let bass = null;
    // hums sing in open voicing on seven-note scales: root, fifth, octave, and the third above it
    for (const k of slot === 'last' || slot === 'penult' || open || chordDeg === 0 ? ['root'] : ['root', '3']) {
      for (let m = bLo; m <= bHi; m++) if (pc(m) === pcs[k]) {
        const s = Math.abs(m - (lastBass || (bLo + bHi) / 2)) + (k === 'root' ? 0 : 2.5) + KR() * 1.5;
        if (!bass || s < bass.s) bass = { m, s, k };
      }
    }
    const r = KR();
    let ups = L === 7 && r < 0.2 + 0.3 * persona.adventure ? (chordTens > 0.4 && r < 0.12 + 0.2 * tensS ? ['3', '5', '7'] : ['3', '5', '9']) : ['3', '5', '8'];
    if (bass.k === '3') ups = ups.map((k) => (k === '3' ? '8' : k));
    const up = (from, p_) => { let m = from; while (pc(m) !== p_) m++; return m; };
    let v = open ? [up(bass.m + 1, pcs[5]), bass.m + 12, up(bass.m + 13, pcs[3])] : voiceUppers(bass.m, ups.map((k) => pcs[k]), Math.max(uLo, bass.m + 5), uHi);
    if (open) ups = ['5', '8', '3'];
    if (!v) { ups = bass.k === '3' ? ['8', '5', '8'] : ['3', '5', '8']; v = voiceUppers(bass.m, ups.map((k) => pcs[k]), Math.max(uLo, bass.m + 5), uHi + 4); }
    if (!v) v = [3, 5, 8].map((k) => { let m = bass.m + 7; while (pc(m) !== pcs[k]) m++; return m; }).sort((a, b) => a - b);
    const notes = [bass.m, ...v];
    lastBass = bass.m; lastUpper = v;
    const dur = chordDur(f), att = Math.min(8, dur * 0.3), rel = Math.min(10, dur * 0.35);
    for (let k = padVoices.length - 1; k >= 0; k--) if (padVoices[k].end < t) padVoices.splice(k, 1);
    fadePads(t, att / 3);
    notes.forEach((m, k) => padVoice(t + k * 0.035, m, dur, 0.05, kind, { attack: att, release: rel }));
    // a dominant pedal in the drone under the second half of a swell, home again after
    const wasPedal = pedal;
    pedal = f.role === 'swell' && f.x >= 0.5 && L === 7 ? 1 : 0;
    if (colourTones || pedal !== wasPedal) { colourTones = null; retune(t, 8); }
    const third = pc(pcs[3] - pcs.root), fifth = pc(pcs[5] - pcs.root);
    let name = ROMAN_NUM[H.scale[chordDeg]];
    if (third === 3) name = name.toLowerCase();
    if (fifth === 6) name += '°';
    if (ups.includes('7')) name += '7'; else if (ups.includes('9')) name += 'add9';
    if (bass.k === '3') name += '/3';
    chordName = name;
    chordOut({ time: t, notes, duration: dur, degree: chordDeg, root: pcs.root, name, bass: bass.m, ...(slot === 'last' ? { cadence } : {}) });
    if (T.S.reverse && TR() < T.S.reverse) reverseSwell(t, notes[0] + 12);
  }

  // Space and density awareness: how many notes the last ten seconds held, and where the melody sat
  // in the stereo field. A crowded mix thins out (fewer phrases, more notes left out, no answering
  // voices; the tape loops keep their own periods, as tape does); a sparse one gets a note; and each
  // melody note leans away from where the last few sat. Notes are counted on the composer's grid, as it writes them, and the loops by their
  // rate, so the count never depends on when the clock happened to tick: a render and a live engine
  // hear the same thing.
  const onsets = [];
  let panC = 0, lastOnset = -99;
  function noteOn(t) { onsets.push(t); if (onsets.length > 96) onsets.shift(); lastOnset = t; }
  const comfort = () => 0.3 + 0.8 * T.density * T.S.density * (1.15 - 0.5 * persona.space);
  const loopRate = () => (T.loops > 0 && mix.loops > 0 ? loopV.reduce((a, v) => a + 1 / v.period, 0) * 0.5 : 0);
  const busy = (t) => { let c = 0; for (const x of onsets) if (x > t - 10 + EPS && x <= t) c++; return c / 10; };
  const crowd = (t) => (busy(t) + loopRate()) / comfort();

  // Humanised time. The clock itself stays exact, so cues, transitions and anything a game syncs to
  // land on the beat; the melody floats around it. Its time breathes on a slow curve (a few percent
  // ahead or behind over several phrases, which is what a tempo that breathes sounds like), pushes on
  // in a swell, settles back in a breakdown and broadens into the end of a section; offbeats swing by
  // the seed's amount (less in 3 and 5); and within a phrase it leans forward in the middle and holds
  // back before a cadence.
  let swingNow = 0, timeLean = 0;
  function humanTime(f) {
    const x = inPh / (4 * meter), ph = phraseNo + x;
    const wave = (noise(5, ph / 3) - 0.5) * 0.5;
    const roleM = f.role === 'swell' ? -0.08 * f.x : f.role === 'breakdown' || f.role === 'coda' ? 0.1 : 0;
    const rit = f.last ? 0.35 * x * x : 0;
    timeLean = stepLen * persona.rubato * (wave + roleM + rit);
    swingNow = persona.swing * roleOf(f).swing * (meter === 4 ? 1 : meter === 3 ? 0.7 : 0.5);
  }
  const offbeat = (at) => (at % 2 === 1 ? swingNow * stepLen : 0);
  // (a phrase's downbeat stays on the beat: the lean grows into the phrase and comes back for the next)
  const rubato = (p) => { const x = p.at / (4 * meter); return Math.sin(Math.PI * Math.min(1, x * 1.25)) * (timeLean - 0.05 * stepLen * persona.rubato) + (p.end ? stepLen * persona.rubato * (formNow.last ? 0.3 : 0.12) : 0); };

  // Melodic voice leading: a phrase ends on the chord tone nearest to where the melody is, not just
  // the nearest to where the motif happened to land.
  function resolveNear(d, answer, prev) {
    const L = H.scale.length, root = answer ? 0 : chordDeg;
    const ok = (x) => { const k = ((x % L) + L) % L; return [root, root + 2, root + 4].some((c) => c % L === k); };
    let best = d, bs = Infinity;
    for (let x = d - L; x <= d + L; x++) if (ok(x)) { const s = Math.abs(x - d) + (prev != null ? 0.5 * Math.abs(x - prev) + (x === prev ? 0.8 : 0) : 0); if (s < bs) { bs = s; best = x; } }
    return best;
  }
  // Voice leading between layers, 1: no parallel octaves or fifths between the melody's first note
  // and the bass when the chord changes under it; move it to the third instead.
  let prevPair = null;
  function avoidParallels(d) {
    const L = H.scale.length, m = degreeToNote(d), iv = pc(m - lastBass);
    const bad = prevPair && (iv === 0 || iv === 7) && iv === prevPair.iv && Math.sign(m - prevPair.m) === Math.sign(lastBass - prevPair.b) && lastBass !== prevPair.b;
    if (bad) { for (const x of [d + 1, d - 1, d + 2, d - 2]) { const k = (((x - chordDeg) % L) + L) % L; if (k === 2 % L) { d = x; break; } } }
    prevPair = { m: degreeToNote(d), b: lastBass, iv: pc(degreeToNote(d) - lastBass) };
    return d;
  }
  // Voice leading between layers, 2: an answer. When the melody stops early, a lower, softer voice
  // replies with the phrase's tail turned upside down, landing on a chord tone.
  function answerLine(plan_, answer) {
    const last = plan_[plan_.length - 1];
    if (!last || last.at > 9 || plan_.length < 2) return [];
    const L = H.scale.length, tail = plan_.slice(-Math.min(3, plan_.length)), pivot = tail[0].deg - L;
    const gap = Math.max(2, 12 - last.at > 5 ? 4 : 2), out = [];
    tail.forEach((p, i) => { const at = last.at + gap + 2 * i; if (at <= 15) out.push({ at, deg: 2 * pivot - (p.deg - L), level: p.level * 0.55, voice: 'answer' }); });
    if (out.length) out[out.length - 1].deg = resolveNear(out[out.length - 1].deg, answer, out.length > 1 ? out[out.length - 2].deg : pivot);
    return out;
  }
  // Voice leading between layers, 3: a counter-melody under a swell or return, on the strong beats,
  // moving against the melody (up when it falls, down when it rises), a third to an octave and a half
  // below, and never a semitone or unison against it.
  function counterLine(plan_) {
    const L = H.scale.length, out = [];
    let c = chordDeg - L + 2, prev = null;
    for (const p of plan_) {
      if (p.at % 4 !== 0 || p.voice) continue;
      if (prev) c += p.deg > prev.deg ? -1 : p.deg < prev.deg ? 1 : 0;
      while (p.deg - c < 2) c -= 1;
      while (p.deg - c > 10) c += 1;
      const sem = pc(degreeToNote(p.deg) - degreeToNote(c));
      if (sem === 1 || sem === 11 || sem === 0) c -= 1;
      out.push({ at: p.at, deg: c, level: p.level * 0.5, voice: 'counter' });
      prev = p;
    }
    return out.length >= 2 ? out : [];
  }

  function composeDeep(t) {
    phraseNo++;
    const f = formAt(phraseNo), role = roleOf(f), letter = f.letter, answer = phraseNo % 2 === 1, L = H.scale.length;
    formNow = f;
    budget = Math.min(2, budget + 0.12 + 0.3 * persona.adventure);
    if (f.k === 0) {
      if (f.sec === 0) {
        // once each whole form has gone by, the motifs move on a little
        if (f.form > 0 && drift > 0) driftAll(t);
        emit('form', { time: t, form: f.form, kind: forms[f.form].kind, sections: forms[f.form].sections.map((s) => ({ role: s.role, section: s.letter, phrases: s.len })), ...(forms[f.form].tilt ? { tilt: forms[f.form].tilt } : {}) });
      }
      // breath: as in classic, but never in a swell or a return, which carry the form
      const b = BR(), was = resting;
      resting = T.breath > 0 && phraseNo > 0 && phraseNo - lastRest > 8 && !was && b < T.breath && f.role !== 'swell' && f.role !== 'return';
      if (resting) lastRest = phraseNo;
      if (N && was !== resting) { layerBudget(t); N.padBus.gain.setTargetAtTime(layerLevel('pad'), t, 5); }
      emit('section', { time: t, section: letter, phrase: phraseNo, rest: resting, role: f.role });
    }
    const own = P[scene.place].motif;
    const motif = quoteNext || (own && letter === 'A' && f.k === 0 && !resting ? own : null);
    if (motif) {
      quoteNext = null;
      plan = fitMeter(motifPlan(motif));
      emit('motif', { time: t, place: scene.place, degrees: motif.slice() });
      emit('phrase', { time: t, section: letter, phrase: phraseNo, answer, played: true, degrees: plan.map((p) => p.deg), motif: true, role: f.role });
      return;
    }
    // the motif: a theme's fragment or variation; or now and then a remembered cell, changed; or the
    // section's own motif, in this seed's language
    const th = themeNow();
    let m = null, how = null, recalled = false;
    if (th) { m = themeMotif(th, letter, answer, f.k, f.form); how = m.how; }
    else {
      // (more disordered than the section wants: fewer changed memories; more orderly: more)
      const want = { intro: 0.3, statement: 0.12, contrast: 0.35, swell: 0.4, breakdown: 0.45, return: 0.15, coda: 0.5, moment: 0.2 }[f.role] * (0.6 + 0.8 * persona.answer) * clamp(1 - 2 * disorder(), 0.2, 2);
      if (memory.length >= 3 && KR() < want) { m = recall(letter); if (m) { how = m.how; recalled = true; } }
      // (each section's first motif from a stream of its own, so it is the same whatever the mood)
      if (!m) m = (motifs[letter] ||= deepMotif(undefined, mulberry((seed ^ 0xd5e4) + letter.charCodeAt(0) * 7919)));
    }
    const stated = !!th && (how === 'statement' || how === 'varied');
    const seq = answer || stated ? 0 : [0, 1, -1, 2][(KR() * 4) | 0];
    let shift = Math.round(role.lift * (f.role === 'swell' ? 0.5 + f.x : 1)) + seq + Math.round(2 * intensity);
    const top = Math.max(...m.deg) + shift;
    if (!f.mask && top + L <= 11 && surprise(1.2, 0.12 + 0.1 * persona.adventure)) { shift += L; stir(f); } // a phrase an octave up
    const crowdNow = crowd(t), over_ = clamp(crowdNow - 1, 0, 1);
    const heard = th ? (stated ? 2.2 : 1.3) : recalled ? 1.25 : 1;
    const pPlay = clamp(T.density * T.S.density * 1.0 * role.density * (1 + 1.4 * intensity) * heard * clamp(1.35 - 0.45 * crowdNow, 0.55, 1.3) * (0.8 + 0.4 * noise(3, phraseNo / 6)), 0.06, 0.97);
    const play = KR() < pPlay || (stated && f.k < 2) || (f.role === 'return' && f.k === 0);
    plan = [];
    if (play) {
      m.at.forEach((at, k) => {
        const last = k === m.at.length - 1, fill = KR(), drop = KR();
        if (!last && m.at[k + 1] - at >= 4 && fill < (intensity * 0.8 + tensS * 0.25) * clamp(1 - 2 * disorder(), 0.2, 1.8)) {
          plan.push({ at: at + 2, deg: m.deg[k] + shift + (m.deg[k + 1] > m.deg[k] ? 1 : -1), level: 0.022 + 0.01 * intensity });
        }
        if (!last && k > 0 && drop < (0.2 * (1 - intensity) + 0.3 * over_) * (stated ? 0.3 : 1) * clamp(1 - 2 * disorder(), 0.2, 1.8)) return;
        let d = m.deg[k] + shift;
        if (k === 0 && at === 0) d = avoidParallels(d);
        if (last) d = resolveNear(d, answer, plan.length ? plan[plan.length - 1].deg : lastMel);
        // dynamics: the phrase's swell, the section's weight, and a slow curve in place of a dice roll
        const arc = 0.8 + 0.35 * Math.sin(Math.PI * (at + 1) / PHRASE), sec = role.sec * (f.role === 'swell' ? 0.9 + 0.35 * f.x : 1);
        plan.push({ at, deg: d, level: (0.028 + 0.02 * noise(4, phraseNo * 0.37 + k * 0.11)) * arc * sec * (1 + 0.3 * intensity), ...(last ? { end: true } : {}) });
      });
      plan.sort((a, b) => a.at - b.at);
      remember(m, letter);
      let extra = [];
      if (KR() < persona.answer * (1 - over_) * (f.role === 'swell' ? 0.5 : 1)) extra = extra.concat(answerLine(plan, answer));
      if (['swell', 'return', 'contrast'].includes(f.role) && tensS > 0.35 && KR() < 0.3 + 0.35 * persona.answer - 0.3 * over_) extra = extra.concat(counterLine(plan));
      // a ceiling at G6: above it bells and glass turn shrill
      for (const p of plan.concat(extra)) while (degreeToNote(p.deg) > 91) p.deg -= L;
      plan = fitMeter(plan);
      if (T.cycle) plan = polymeter(plan, answer);
      // the other voices are fitted on their own, so polymeter shapes only the melody
      else if (extra.length) plan = plan.concat(fitMeter(extra)).sort((a, b) => a.at - b.at);
    }
    if (resting) plan = [];
    if (play && !resting) heardShape(plan.filter((p) => !p.voice).map((p) => p.deg));
    emit('phrase', {
      time: t, section: letter, phrase: phraseNo, answer, played: play && !resting, degrees: plan.filter((p) => !p.voice).map((p) => p.deg), role: f.role,
      ...(resting ? { rest: true } : {}), ...(th ? { theme: how } : {}), ...(recalled ? { recall: how } : {}),
      ...(plan.some((p) => p.voice) ? { voices: [...new Set(plan.filter((p) => p.voice).map((p) => p.voice))] } : {}),
    });
  }

  // One step of the deep composer: the chord and the phrase at the top of each phrase, the melody with
  // its timing, a note when things have gone quiet, and the tension that the timbre follows.
  function stepDeep(t, inPhrase) {
    if (inPhrase === 0) {
      if (T.meter !== meter) { meter = T.meter; emit('meter', { time: t, meter: `${meter}/4`, beats: meter }); }
      reform(phraseNo + 1);
      const f = formAt(phraseNo + 1);
      formNow = f;
      if (f.k === 0) cadence = pickCadence(f.role);
      if ((f.k === 0 || chordAt < 0 || phraseNo + 1 - chordAt >= harmonicRhythm(f) || (f.last && !f.mask) || t >= padNext) && t - lastPad >= 6 - EPS) {
        chordAt = phraseNo + 1; padNext = Infinity; pad(t);
      }
      composeDeep(t);
    } else if (t >= padNext && t - lastPad >= 6 - EPS) { padNext = Infinity; pad(t); }
    const f = formNow;
    humanTime(f);
    tens = clamp(0.55 * formTension(f) + 0.3 * chordTens + 0.15 * feel(), 0, 1);
    tensS += (tens - tensS) * Math.min(1, stepLen / 6);
    // the timbre follows the tension: brighter and drier as it builds, darker and roomier as it settles
    if (N && inPh % (2 * meter) === 0) { N.tone.frequency.setTargetAtTime(cutoff('master'), t, 3); N.revOut.gain.setTargetAtTime(revLevel(), t, 5); }
    for (const p of plan) if (p.at === inPhrase) {
      if (!p.voice) learn(p.deg);
      noteOn(t);
      // (never late enough to cross into the next phrase, and its chord)
      const late = Math.min(0.6, 4 * meter - 1 - p.at + 0.35) * stepLen;
      // (and a downbeat never slips in ahead of the chord that changes under it)
      lead(clamp(t + offbeat(p.at) + rubato(p), p.at === 0 ? t + 0.013 : t - stepLen * 0.4, t + late), borrow(degreeToNote(p.deg)), p.level * (p.voice ? 1 + 0.8 * (T.gentle || 0) : 1), p.voice ? KR : R);
    }
    if (!resting) arp(t + (stepNo % 2 ? swingNow * stepLen : 0));
    // a note when it has gone quiet for longer than this seed likes (not in a rest)
    if (!resting && inPhrase % 2 === 0 && t - lastOnset > 7 + 8 * persona.space && KR() < 0.5) {
      let d = resolveNear(lastMel ?? (KR() * L2()) | 0, false, lastMel);
      while (degreeToNote(d) > 91) d -= H.scale.length;
      lead(t, borrow(degreeToNote(d)), 0.02 + KR() * 0.015, KR);
      noteOn(t);
    }
    if (T.blips && inPh % (2 * meter) === 4 && KR() < 0.15) blip(t);
  }
  const L2 = () => H.scale.length * 2;

  function compose(t) {
    phraseNo++;
    const letter = sectionOf(phraseNo), answer = phraseNo % 2 === 1;
    // Drift: once each whole form (six sections) has gone by, the motifs move on a little.
    if (phraseNo > 0 && phraseNo % (SECTION * FORM.length) === 0 && drift > 0) driftAll(t);
    if (phraseNo % SECTION === 0) { breathe(t); emit('section', { time: t, section: letter, phrase: phraseNo, rest: resting }); }
    // Leitmotifs: a place's motif opens every A section; quote() asks for one in the next phrase.
    const own = P[scene.place].motif;
    const motif = quoteNext || (own && letter === 'A' && phraseNo % SECTION === 0 && !resting ? own : null);
    if (motif) {
      quoteNext = null;
      plan = fitMeter(motifPlan(motif));
      emit('motif', { time: t, place: scene.place, degrees: motif.slice() });
      emit('phrase', { time: t, section: letter, phrase: phraseNo, answer, played: true, degrees: plan.map((p) => p.deg), motif: true });
      return;
    }
    // Repetition and contrast: A sections restate their motif, B and C bring a new one.
    // Repeats are varied by sequence (moving the shape up or down the scale) and by leaving notes out.
    // With a theme, the motif is a fragment or variation of it instead (the random one is still made,
    // so the composer's own stream is unchanged).
    const th = themeNow(), drawn = motifFor(letter), tm = th ? themeMotif(th, letter, answer) : null, m = tm || drawn;
    // intensity: more phrases, a higher register, fewer notes left out, and passing notes in the gaps
    const seq = answer ? 0 : [0, 1, -1, 2][(R() * 4) | 0];
    const shift = (tm ? (letter === 'B' ? 1 : 0) : (letter === 'B' ? 2 : letter === 'C' ? -2 : 0) + seq) + Math.round(2 * intensity);
    // a theme is heard: its statements play far more often than a random motif would, its fragments a little more
    const stated = tm && (tm.how === 'statement' || tm.how === 'varied'), heard = tm ? (stated ? 2.2 : 1.3) : 1;
    const play = R() < clamp(T.density * T.S.density * (letter === 'C' ? 0.9 : 1.6) * (1 + 1.4 * intensity) * heard, 0.06, 0.97)
      || (stated && phraseNo % SECTION < 2); // and every A section opens with it
    plan = [];
    if (play) {
      m.at.forEach((at, k) => {
        const last = k === m.at.length - 1;
        const fill = R(); // drawn every time, so intensity changes which notes play, not the random sequence
        if (!last && k + 1 < m.at.length && m.at[k + 1] - at >= 4 && fill < intensity * 0.8) {
          plan.push({ at: at + 2, deg: m.deg[k] + shift + (m.deg[k + 1] > m.deg[k] ? 1 : -1), level: 0.022 + 0.01 * intensity });
        }
        if (!last && k > 0 && R() < 0.2 * (1 - intensity) * (stated ? 0.3 : 1)) return; // leave a note out now and then (rarely from a theme)
        let d = m.deg[k] + shift;
        if (last) d = resolve(d, answer);
        // dynamics: the phrase swells towards its middle, the B section is a touch louder, C softer
        const arc = 0.8 + 0.35 * Math.sin(Math.PI * (at + 1) / PHRASE);
        const sec = letter === 'B' ? 1.15 : letter === 'C' ? 0.8 : 1;
        plan.push({ at, deg: d, level: (0.028 + R() * 0.02) * arc * sec * (1 + 0.3 * intensity) });
      });
      plan.sort((a, b) => a.at - b.at);
      plan = fitMeter(plan);
      if (T.cycle) plan = polymeter(plan, answer);
    }
    // a resting section still makes its choices (so what follows is unchanged), then lets them go
    if (resting) plan = [];
    emit('phrase', { time: t, section: letter, phrase: phraseNo, answer, played: play && !resting, degrees: plan.map((p) => p.deg), ...(resting ? { rest: true } : {}), ...(tm ? { theme: tm.how } : {}) });
  }

  function step(t) {
    overtoneStep(t);
    // a transition waiting for its boundary starts on it, before anything else in the step
    if (trans && !(t < trans.after) && (trans.at === 'phrase' ? inPh === 0 : inPh % (trans.at === 'bar' ? 2 * meter : trans.at === 'beat' ? 2 : 1) === 0)) startTransition(t);
    tempoStep(t);
    arcStep(t);
    const want = feel();
    if (intensity !== want) {
      const d = stepLen / Math.max(0.05, intensityRamp);
      intensity = intensity < want ? Math.min(want, intensity + d) : Math.max(want, intensity - d);
      if (intensity === want && !arcV) emit('intensity', { time: t, intensity });
    }
    if (route.length && t >= keyNext - EPS) keyStep(t);
    if (!DEEP && t >= padNext) { pad(t); padNext = t + (18 + R() * 10) * (1 - 0.4 * intensity); }
    const inPhrase = inPh;
    // (the deep composer's chord comes first, so a drone move in the same step hears it)
    if (DEEP) stepDeep(t, inPhrase);
    if (t >= droneNext) droneMove(t);
    if (t >= revoiceNext) revoice(t);
    if (!DEEP) classicStep(t, inPhrase);
    stepNo++;
    if (++inPh >= 4 * meter) { inPh = 0; phPos++; }
  }
  function classicStep(t, inPhrase) {
    if (inPhrase === 0) {
      // a new meter starts with a new phrase, never in the middle of a bar
      if (T.meter !== meter) { meter = T.meter; emit('meter', { time: t, meter: `${meter}/4`, beats: meter }); }
      compose(t);
    }
    // degrees become pitches only when played, so a phrase stays in key through a modulation
    for (const p of plan) if (p.at === inPhrase) lead(t, borrow(degreeToNote(p.deg)), p.level);
    if (!resting) arp(t);
    // a stray note between phrases, on a beat, keeps sparse places from going silent (but not a rest)
    if (!plan.length && !resting && inPhrase % 2 === 0 && R() < T.density * 0.03) {
      const L = H.scale.length;
      lead(t, borrow(degreeToNote(resolve((R() * L * 2) | 0, false))), 0.02 + R() * 0.015);
    }
    if (T.blips && inPh % (2 * meter) === 4 && R() < 0.15) blip(t);
  }

  function tick(horizon) {
    if (!running) return;
    const now = ctx.currentTime;
    lastTick = now;
    if (duckSrc) followDuck();
    if (pending && now - pendingAt >= pending.settle && now - lastApply > pending.gap) commit();
    // If the page stalled (a long frame, a breakpoint, a sleeping laptop) and steps were missed, skip
    // them instead of playing them all at once. The bar count moves on, so the meter stays in place.
    if (nextT < now - 0.1) {
      const missed = Math.ceil((now + 0.05 - nextT) / stepLen), before = phPos, len = 4 * meter;
      stepNo += missed; nextT += missed * stepLen; skipped += missed;
      phPos += Math.floor((inPh + missed) / len); inPh = (inPh + missed) % len;
      const after = phPos;
      // phraseNo counts composed phrases: the phrase we landed in stays silent unless it starts right now
      if (after !== before) { phraseNo = inPh === 0 ? after - 1 : after; plan = []; }
      emit('skip', { time: now, steps: missed });
    }
    // Hidden tabs get fewer timer calls, so schedule further ahead while hidden.
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const ahead = now + Math.max(+horizon || 0, hidden && !ghost ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
    while (nextT < ahead) { step(nextT); nextT += stepLen; }
    loops(now, ahead);
    weather(now);
    releaseRoom(now);
    glideStep(now);
  }

  // Joining part way through (1.5). The composer never listens to the sound, only to the clock and its
  // own random streams, so the music gone by can be composed against a silent stand-in for the audio
  // graph, with a clock that runs from t0 (when the music began) up to now. Then the real graph is
  // brought to where the music is, and the pads that would be sounding are taken up part way through.
  function catchUp(t0, now, timeline, history, offline) {
    const real = ctx, graph = N, G = ghostAudio(t0), wall = () => (offline ? 0 : (globalThis.performance ?? Date).now() / 1000), w0 = wall();
    // sentinels written for a clock that starts at zero, moved to one that started at t0
    lastPad = lastApply = lastOnset = otNext = t0 - 99;
    const stand = {
      activeRoom: 0, rooms: [0, 1].map((i) => ({ inG: G.node, c: G.node, g: G.node, room: i ? null : T.room, fed: !i, idleAt: 0 })),
      activeDelay: 0, delays: graph.delays.map((d) => ({ ...d, inG: G.node, dl: G.node, dr: G.node, fb: G.node, dlp: G.node, at: t0 - 99 })),
      drones: graph.drones.map((os) => os.map(() => G.node)), eng: [G.node, G.node], otOsc: [G.node, G.node], otBP: [G.node, G.node],
    };
    const todo = timeline.map(([at, fn]) => [t0 + at, fn]).sort((a, b) => a[0] - b[0]);
    ghost = { since: now - history }; ctx = G.ctx; N = new Proxy(stand, { get: (o, k) => (k in o ? o[k] : G.node) });
    try {
      // Stop a lookahead short of now, so the first notes still to come are left for the real graph.
      // On a live clock, composing takes a moment too: go on to where the clock will have got to.
      for (let end = now; ; end = now + wall() - w0) {
        const stop = end + 0.1 - LOOKAHEAD;
        while (G.ctx.currentTime < stop) {
          while (todo.length && todo[0][0] <= G.ctx.currentTime) { const [at, fn] = todo.shift(); fn(api, at); }
          tick(0);
          G.ctx.currentTime = Math.min(stop, G.ctx.currentTime + TICK_MS / 1000);
        }
        tick(0);
        if (now + wall() - w0 - end < 0.05) break;
      }
      while (todo.length && todo[0][0] <= now) { const [at, fn] = todo.shift(); fn(api, at); }
    } finally { ghost = null; ctx = real; N = graph; }
    voices.length = 0; skipped = 0; stolen = 0;
    const t = now, tc = 0.05;
    applyColour(t, tc);
    for (const k of LAYERS) { const g = busOf(k).gain; g.cancelScheduledValues(t); g.setTargetAtTime(layerLevel(k), t, tc); }
    retune(t, tc); otMove(t, otH, tc);
    // the chord sounding, from here to its end
    const held = padVoices.splice(0).filter((v) => v.end - t > 4);
    for (const v of held) {
      const at = Math.max(t, v.at), left = v.end - at;
      padVoice(at, v.note, left, v.v, v.kind, { attack: Math.min(3, left / 3), release: Math.min(v.rel, left / 2), pan: v.pan, vibRate: v.vibRate });
    }
  }

  // One step of a long glide: the fields move to where they should be by now, and the sound follows
  // over the next couple of seconds, so the whole glide is smooth.
  function glideStep(now) {
    if (!glide || (now - glide.last < GLIDE_STEP && now < glide.t1)) return;
    glide.last = now;
    const k = clamp((now - glide.t0) / Math.max(1e-6, glide.t1 - glide.t0), 0, 1);
    const ease = k * k * (3 - 2 * k);
    const vals = {};
    for (const [f, [a, b]] of Object.entries(glide.fields)) vals[f] = f === 'tempo' ? Math.round(a + (b - a) * ease) : a + (b - a) * ease;
    if (k >= 1) { emit('glide', { time: now, done: true, fields: Object.keys(glide.fields) }); glide = null; }
    over = { ...over, ...vals };
    if (pending) pending.o = { ...pending.o, ...vals };
    const blips = T.blips;
    T = target(scene, over); T.blips = blips;
    sceneKey = keyOf(scene, over);
    applyColour(now, GLIDE_STEP);
  }

  // Every 30–60 s the weather takes a step of its random walk (pulled gently back towards the middle),
  // and light, reverb and width glide there over about a minute. A place with weather 0 holds still.
  function weather(now) {
    if (now < weatherNext) return;
    // timed from when the last step was due, not from this tick, so it keeps time however often tick() runs
    weatherNext = (now - weatherNext < 30 ? weatherNext : now) + 30 + WR() * 30;
    const step = WR() * 2 - 1;
    weatherV = clamp(weatherV * 0.75 + step * 0.55, -1, 1);
    if (!T.weather) return;
    const tc = 20;
    N.tone.frequency.setTargetAtTime(cutoff('master'), now, tc);
    N.revOut.gain.setTargetAtTime(revLevel(), now, tc);
    N.side.gain.setTargetAtTime(sideLevel(), now, tc);
    emit('weather', { time: now, value: +weatherV.toFixed(3), amount: T.weather });
  }

  // The clock. A tiny Web Worker keeps time: its timer keeps firing when a page's own timers are
  // slowed down (background tabs, power saving). Where workers can't be made (some content
  // security policies, Node), a page timer does the job.
  function startClock() {
    stopClock();
    if (!AUTO) return;
    if (opts.worker !== false && typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined' && URL.createObjectURL) {
      try {
        const url = URL.createObjectURL(new Blob(['let t=0;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}'], { type: 'text/javascript' }));
        clock = new Worker(url);
        URL.revokeObjectURL(url);
        clock.onmessage = () => tick();
        clock.onerror = () => { stopClock(); timer = setInterval(() => tick(), TICK_MS); };
        clock.postMessage(TICK_MS);
        return;
      } catch (e) { clock = null; }
    }
    timer = setInterval(() => tick(), TICK_MS);
  }
  function stopClock() {
    clearInterval(timer); timer = null;
    if (clock) { try { clock.postMessage(0); clock.terminate(); } catch (e) { /* gone */ } clock = null; }
  }
  // Coming back to a tab, or after an interruption (a phone call on iOS), wake the audio up again.
  function onVisible() {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible' || !running || !ctx || !ownCtx) return;
    if (ctx.state !== 'running' && ctx.resume) ctx.resume().catch(() => {});
    tick();
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', onVisible);

  // ---------- stingers and cues ----------
  // The first step at or after `from` that starts a run of `unit` steps on the composer's own grid:
  // 2 is the next beat, 2 × meter the next bar, 4 × meter the next phrase.
  function nextOn(from, unit) {
    const n = Math.max(0, Math.floor((nextT - from) / stepLen));
    let j = stepNo - n, tj = nextT - n * stepLen;
    if (tj < from) { j++; tj += stepLen; }
    const pos = (((inPh + j - stepNo) % unit) + unit) % unit;
    if (pos) tj += (unit - pos) * stepLen;
    return tj;
  }
  function cueOf(name, o, who) {
    if (Array.isArray(name)) {
      if (!name.length || name.length > 16) throw new TypeError(`Hush Engine: a ${who} is 1–16 whole scale degrees (0 is home).`);
      return { deg: () => name, spacing: o.spacing ?? 1, level: 1, custom: true };
    }
    const def = STINGERS[name] || STINGERS[CUE_ALIASES[name]];
    if (!def) throw new TypeError(`Hush Engine: unknown ${who} "${name}". Use one of ${Object.keys(STINGERS).join(', ')}, or an array of scale degrees.`);
    return def;
  }
  function checkCueOptions(o, who) {
    for (const k of Object.keys(o)) if (!['at', 'when', 'spacing', 'level', 'over'].includes(k)) throw new TypeError(`Hush Engine: ${who} has no option "${k}". Use at, spacing, level or over.`);
    if (o.at != null && !CUE_TIMES.includes(o.at)) throw new TypeError(`Hush Engine: ${who} at must be one of ${CUE_TIMES.join(', ')}.`);
    if (o.over != null && o.over !== 'chord' && o.over !== 'home') throw new TypeError(`Hush Engine: ${who} over must be 'chord' or 'home'.`);
    if (o.spacing != null) num(who, 'spacing', o.spacing, 0.25, 8);
    if (o.level != null) num(who, 'level', o.level, 0, 2);
  }
  // stinger() (0.4): over home, from the next beat (or now), humanised from the composer's stream.
  function playStinger(name, o = {}) {
    alive();
    if (!N || !running) return null;
    const L = H.scale.length;
    const def = Array.isArray(name) ? { deg: () => name, spacing: o.spacing ?? 1, level: 1 } : STINGERS[name];
    if (!def) throw new TypeError(`Hush Engine: unknown stinger "${name}". Use one of ${Object.keys(STINGERS).join(', ')}, or an array of scale degrees.`);
    const degs = def.deg(L);
    if (!degs.every((d) => Number.isInteger(d))) throw new TypeError('Hush Engine: a stinger is whole scale degrees (0 is home).');
    const now = ctx.currentTime, t0 = o.when === 'now' ? now + 0.02 : nextOn(now + 0.03, 2);
    const gap = (o.spacing ?? def.spacing) * stepLen, lvl = 0.05 * def.level * (o.level ?? 1) * (1 - 0.5 * (T.gentle || 0)), oct = (def.octave || 0) * L;
    degs.forEach((d, k) => lead(t0 + k * gap, degreeToNote(d + oct), lvl * (k === degs.length - 1 ? 1.15 : 1)));
    // cues that land home are confirmed with a soft tonic chord under the last note
    if (def.home) [0, 2, 4].forEach((d) => lead(t0 + (degs.length - 1) * gap, degreeToNote(d - L), lvl * 0.45));
    emit('stinger', { time: t0, name: Array.isArray(name) ? 'custom' : name, degrees: degs.slice() });
    return t0;
  }
  // cue() (0.8): on the next beat, bar or phrase; over the chord sounding (cues that land home stay
  // over home), borrowing a colour chord's notes as the melody does; humanised from its own stream,
  // so the music that follows is unchanged. `from` is the earliest time it may start.
  function playCue(name, o = {}, from = null) {
    const L = H.scale.length;
    const def = cueOf(name, o, 'cue');
    const degs = def.deg(L);
    if (!degs.every((d) => Number.isInteger(d) && Math.abs(d) <= 28)) throw new TypeError('Hush Engine: a cue is whole scale degrees (0 is home).');
    const at = o.at ?? (o.when === 'now' ? 'now' : 'beat');
    const now = ctx.currentTime, start = Math.max(from ?? now, now + 0.03);
    const t0 = at === 'now' ? start - 0.01 : nextOn(start, at === 'bar' ? 2 * meter : at === 'phrase' ? 4 * meter : 2);
    const shift = (o.over ?? (def.home || def.custom ? 'home' : 'chord')) === 'chord' ? ((chordDeg % L) + L) % L : 0;
    const gap = (o.spacing ?? def.spacing) * stepLen, lvl = 0.05 * def.level * (o.level ?? 1) * (1 - 0.5 * (T.gentle || 0)), oct = (def.octave || 0) * L;
    const notes = degs.map((d) => borrow(degreeToNote(d + shift + oct)));
    // a cue over a high chord would climb out of the instrument's sweet spot: bring it down an octave
    const drop = shift && Math.max(...notes) > 96 ? 12 : 0;
    notes.forEach((m, k) => lead(t0 + k * gap, m - drop, lvl * (k === notes.length - 1 ? 1.15 : 1), CR));
    if (def.home) [0, 2, 4].forEach((d) => lead(t0 + (degs.length - 1) * gap, degreeToNote(d - L), lvl * 0.45, CR));
    const label = Array.isArray(name) ? 'custom' : STINGERS[name] ? name : CUE_ALIASES[name];
    const info = { time: t0, name: label, degrees: degs.map((d) => d + shift), notes: notes.map((m) => m - drop), at, end: t0 + (degs.length - 1) * gap };
    emit('cue', info);
    return t0;
  }
  function startTransition(t) {
    const tr = trans;
    trans = null;
    pending = { s: tr.s, o: tr.o, key: tr.key, settle: 0, gap: 0 };
    commit(t, tr);
  }

  // ---------- ducking ----------
  function setDuck(level, attack, release) {
    const target = clamp(level, 0, 1), t = ctx.currentTime;
    if (target === duckLevel) return;
    const tc = (target < duckLevel ? attack : release) / 3;
    duckLevel = target;
    N.duck.gain.cancelScheduledValues(t); N.duck.gain.setValueAtTime(N.duck.gain.value, t); N.duck.gain.setTargetAtTime(target, t, Math.max(0.005, tc));
    emit('duck', { time: t, level: target });
  }
  // Follow a dialogue signal: dip while it's above the threshold, recover after a short hold.
  function followDuck() {
    const { analyser: an, buf, threshold, level, attack, release, hold } = duckOpts;
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const db = 10 * Math.log10(sum / buf.length + 1e-12), now = ctx.currentTime;
    if (db > threshold) { duckedAt = now; setDuck(level, attack, release); }
    else if (now - duckedAt > hold) setDuck(1, attack, release);
  }

  const alive = () => { if (disposed) throw new Error('Hush Engine: this engine has been disposed.'); };

  // Queue a new scene and overrides. They commit after `settle` seconds without further change.
  function queue(s, o, settle, gap) {
    if (!P[s.place]) throw new TypeError(`Hush Engine: unknown place "${s.place}". Known: ${Object.keys(P).join(', ')}.`);
    target(s, o); // validates overrides now, so a mistake throws at the call
    trans = null; // the latest call wins over a transition still waiting for its boundary
    T.blips = s.near ? 1 : 0; // nearness only toggles the faint blips, at once
    const key = keyOf(s, o);
    if (pending && key === pending.key) { pending.s.near = s.near; pending.settle = Math.min(pending.settle, settle); return false; }
    if (key === sceneKey) { pending = null; scene.near = s.near; return false; }
    pending = { s, o, key, settle, gap }; pendingAt = ctx ? ctx.currentTime : 0;
    if (!running) commit();
    return true;
  }

  // setMood fields over a base set of overrides, checked; null hands a field back to the place.
  function moodOver(m, base) {
    const o = { ...base };
    for (const [k, v] of Object.entries(m || {})) {
      if (!['key', 'mode', 'bright', 'density', 'noise', 'space', 'tempo', 'style', 'room', 'loops', 'overtones', 'echoes', 'cycle', 'breath', 'width', 'weather', 'harmony', 'theme', 'arc', 'meter', 'gentle', 'form'].includes(k)) throw new TypeError(`Hush Engine: setMood has no "${k}". Use key, mode, style, room, bright, density, noise, space, tempo, loops, overtones, echoes, cycle, breath, width, weather, harmony, theme, arc, meter, gentle or form.`);
      if (v == null) { delete o[k]; continue; }
      if (k === 'key') o.key = rootOf(v, 'setMood key');
      else if (k === 'mode') { scaleOf(v, 'setMood mode'); o.mode = v; }
      else if (k === 'style') o.style = styleOf(v, 'setMood');
      else if (k === 'room') o.room = roomOf(v, 'setMood');
      else if (k === 'echoes') o.echoes = echoesOf(v, 'setMood');
      else if (k === 'cycle') o.cycle = cycleOf(v, 'setMood');
      else if (k === 'meter') o.meter = meterOf(v, 'setMood');
      else if (k === 'form') o.form = formOf(v, 'setMood');
      else if (k === 'harmony') o.harmony = harmonyOf(v, 'setMood');
      else if (k === 'theme') o.theme = themeOf(v, 'setMood');
      else if (k === 'tempo') o.tempo = num('setMood', k, v, ...TEMPO_RANGE);
      else if (k === 'width') o.width = num('setMood', k, v, 0, 2);
      else o[k] = num('setMood', k, v);
    }
    return o;
  }


  // ---------------------------------------------------------------------------------------------
  // Plug-ins (1.3): instruments and effects that live outside the engine and follow its music.
  //
  // A plug-in is a plain object, so a tool like Hush Studio can list it and draw its controls:
  //   { id, name, params: { drive: { value: 0.7, min: 0, max: 1, label: 'Distortion' } },
  //     room: 0–1 (send to Hush's reverb, default 0), echo: 0–1 (send to its echoes, default 0),
  //     setup(host) → instance or a promise of one }
  // The instance can have set(changes, time), start(time), stop(time) and dispose(). The host hands
  // it the audio context, an output to connect to (its own bus into Hush's mix, so volume, ducking,
  // fades and the limiter all apply), the engine's events, the harmony as numbers, and a random
  // stream of its own so the same seed always plays the same. Nothing in the engine knows what any
  // plug-in is.
  const plugs = [];
  const PLUGIN_ID = /^[a-z][a-z0-9-]{0,31}$/;
  // The harmony as numbers: key root and chord root as pitch classes (0 = C), the scale as the
  // pitch classes that are in key, the chord's tones likewise. Emitted as 'harmony' with every
  // chord and every key step, so a plug-in never has to work it out from names.
  let lastChord = null, harmonyNow = null;
  const keyInfo = () => ({ root: H.root, name: NOTE_NAMES[H.root], mode: H.mode, modeName: H.modeName, scale: H.scale.map((x) => pc(H.root + x)).sort((a, b) => a - b) });
  function harmonyOut(t, reason) {
    const key = keyInfo();
    let chord = lastChord;
    if (!chord) chord = { root: H.root, degree: 0, tones: [H.root, pc(H.root + H.scale[Math.min(2, H.scale.length - 1)]), pc(H.root + 7)].filter((x, i, a) => key.scale.includes(x) && a.indexOf(x) === i), name: 'I' };
    else if (reason === 'key') {
      // after a key step the pads let go of any tone that left the key; so does the harmony
      const tones = chord.tones.filter((x) => key.scale.includes(x));
      chord = { ...chord, tones: tones.length ? tones : [key.root], root: key.scale.includes(chord.root) ? chord.root : key.root };
      lastChord = chord;
    }
    harmonyNow = { time: t, reason, key, chord };
    emit('harmony', harmonyNow);
  }
  function chordOut(data) {
    emit('chord', data);
    lastChord = { root: data.root, degree: data.degree, tones: [...new Set((data.bass != null ? [data.bass, ...data.notes] : data.notes).map(pc))], name: data.name ?? null, duration: data.duration };
    harmonyOut(data.time, 'chord');
  }
  // What a plug-in plays with: its defaults, then the place's settings, then any set by hand.
  function pluginParams(pl) {
    const place = P[scene.place]?.plugins?.[pl.id], out = { ...pl.defaults };
    // a place's settings are clamped to each parameter's range; names the plug-in doesn't have are left out
    for (const [k, v] of Object.entries(place || {})) { const d = pl.def.params?.[k]; if (d) out[k] = clamp(v, d.min ?? 0, d.max ?? 1); }
    return Object.assign(out, pl.manual);
  }
  function pluginLevel(pl) {
    const place = P[scene.place]?.plugins?.[pl.id];
    return place === false ? 0 : (mix[pl.id] ?? 1) * gate(pl.id);
  }
  function checkParams(pl, values, who) {
    const out = {};
    for (const [k, v] of Object.entries(values || {})) {
      const d = pl.def.params?.[k];
      if (!d) throw new TypeError(`Hush Engine: plug-in "${pl.id}" has no "${k}". Use ${Object.keys(pl.def.params || {}).join(', ') || 'none'}.`);
      out[k] = num(who, k, v, d.min ?? 0, d.max ?? 1);
    }
    return out;
  }
  // Send any parameters that changed to a ready plug-in, and glide its level.
  function pluginSync(pl, t, tc = 2) {
    const want = pluginParams(pl), changes = {};
    for (const [k, v] of Object.entries(want)) if (pl.sent[k] !== v) changes[k] = v;
    if (pl.inst && Object.keys(changes).length) { Object.assign(pl.sent, changes); try { pl.inst.set?.(changes, t); } catch (e) { setTimeout(() => { throw e; }); } }
    if (pl.bus) pl.bus.gain.setTargetAtTime(pluginLevel(pl), t, tc);
  }
  function pluginsSync(t, tc) { for (const pl of plugs) pluginSync(pl, t, tc); }
  function addPlugin(def) {
    if (!def || typeof def !== 'object') throw new TypeError('Hush Engine: a plug-in must be an object with an id and a setup(host) function.');
    if (!PLUGIN_ID.test(def.id || '')) throw new TypeError(`Hush Engine: a plug-in id must be lower case letters, digits and dashes (got "${def.id}").`);
    if (LAYERS.includes(def.id) || plugs.some((x) => x.id === def.id)) throw new TypeError(`Hush Engine: there is already a layer or plug-in called "${def.id}".`);
    if (typeof def.setup !== 'function') throw new TypeError(`Hush Engine: plug-in "${def.id}" needs a setup(host) function.`);
    const defaults = {};
    for (const [k, d] of Object.entries(def.params || {})) {
      if (!d || typeof d !== 'object') throw new TypeError(`Hush Engine: plug-in "${def.id}" param "${k}" must be { value, min, max }.`);
      defaults[k] = num(`plug-in "${def.id}"`, k, d.value ?? d.min ?? 0, d.min ?? 0, d.max ?? 1);
    }
    let h = 2166136261; for (const c of def.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const pl = { id: def.id, def, defaults, manual: {}, sent: {}, state: 'waiting', inst: null, bus: null, ready: null, offs: [], error: null, rnd: mulberry(seed ^ (h >>> 0)) };
    pl.loaded = new Promise((r) => { pl.done = r; });
    plugs.push(pl);
    if (!(def.id in mix)) mix[def.id] = 1;
    if (N) setupPlugin(pl);
    return pl;
  }
  function setupPlugin(pl) {
    if (pl.ready) return pl.ready;
    const def = pl.def;
    pl.bus = ctx.createGain(); pl.bus.gain.value = pluginLevel(pl); pl.bus.connect(N.master);
    if (def.room) { const g = ctx.createGain(); g.gain.value = clamp(+def.room, 0, 1); pl.bus.connect(g); g.connect(N.rev); }
    if (def.echo) { const g = ctx.createGain(); g.gain.value = clamp(+def.echo, 0, 1); pl.bus.connect(g); g.connect(N.dIn); }
    pl.state = 'loading';
    const host = {
      id: pl.id, context: ctx, output: pl.bus, seed,
      /** The plug-in's own seeded random stream, 0–1. */
      random: pl.rnd,
      /** Its parameters as they are now. */
      get params() { return pluginParams(pl); },
      /** The latest harmony (see the 'harmony' event), or null before the first one. */
      get harmony() { return harmonyNow; },
      get playing() { return running; },
      get state() { return api.state; },
      /** Listen to any engine event; removed for you when the engine is disposed. */
      on(ev, fn) { const off = api.on(ev, fn); pl.offs.push(off); return off; },
      mtof, NOTE_NAMES,
    };
    pl.ready = Promise.resolve().then(() => def.setup(host)).then((inst) => {
      if (disposed) { try { inst?.dispose?.(); } catch (e) { /* ignore */ } pl.done(null); return null; }
      pl.inst = inst || {}; pl.state = 'ready';
      const t = ctx.currentTime;
      pl.sent = {}; pluginSync(pl, t, 0.05);
      if (running) { try { pl.inst.start?.(t); } catch (e) { setTimeout(() => { throw e; }); } }
      emit('load', { plugin: pl.id });
      pl.done(pl.inst);
      return pl.inst;
    }, (e) => {
      pl.state = 'failed'; pl.error = String(e && e.message || e);
      emit('loaderror', { plugin: pl.id, error: pl.error });
      pl.done(null);
      return null;
    });
    return pl.ready;
  }
  const pluginCall = (fn, t) => { for (const pl of plugs) if (pl.inst) { try { pl.inst[fn]?.(t); } catch (e) { setTimeout(() => { throw e; }); } } };

  const api = {
    /**
     * Load the sampled instruments for some styles (default: the current one) before they're needed,
     * and build their reverbs. Resolves when they're ready or have failed; until then those styles play
     * their synth fallback. Useful before an offline render, behind a loading screen, or a little
     * before switching to a style, so the switch has no heavy work to do.
     */
    preload(styles) {
      alive();
      if (!N) build();
      const list = [].concat(styles ?? T.style).map((st) => { styleOf(st, 'preload'); return STYLES[st]; });
      // build each style's reverb now too, so switching to it later doesn't stop to compute one
      for (const st of list) roomImpulse(st.room ?? 'hall');
      // plug-ins load here too (an AudioWorklet module, say), so a render waits for them
      return Promise.all([...list.map(loadStyle), ...plugs.map(setupPlugin)]).then(() => api.state.samples);
    },
    /**
     * Fade in and start playing. Call from a user gesture (browser autoplay rules).
     * options.unfold: seconds over which the layers come in, drone first (default: the engine's unfold
     * option on the first start, otherwise 0).
     * options.from: join the music this many seconds in (first start only): the same notes, at the same
     * moments, as an engine with the same seed and calls that has been playing that long. What went by is
     * composed silently, in a fraction of the time; the chord sounding fades in. There is no unfolding.
     * options.timeline: [[seconds, (engine, time) => {}], ...]: calls that were made on the way, each at
     * its second of the music (time is that moment on the audio clock), e.g. transitions with `after`.
     * options.history: also send the events of the last so many seconds, with their times in the past,
     * so a display can fill in (default 0).
     */
    start(options = {}) {
      alive();
      const first = !N, from = options.from == null ? 0 : num('start', 'from', options.from, 0, 7 * 86400);
      if (from && begun) throw new Error('Hush Engine: start({ from }) only works the first time an engine starts. Create a new one to join somewhere else.');
      const timeline = options.timeline ?? [];
      if (!Array.isArray(timeline) || timeline.some((e) => !Array.isArray(e) || !Number.isFinite(e[0]) || typeof e[1] !== 'function')) throw new TypeError('Hush Engine: start() timeline must be a list of [seconds, (engine, time) => {}].');
      begun = true;
      if (!N) build();
      const offline = typeof ctx.startRendering === 'function';
      // iOS 16.4+: 'playback' lets the music play with the ringer switch on silent, like any music app
      if (!offline && ownCtx && opts.audioSession !== false && nav.audioSession) { try { nav.audioSession.type = 'playback'; } catch (e) { /* not allowed here */ } }
      if (ctx.state !== 'running' && ctx.resume && !offline) ctx.resume().catch?.(() => {});
      running = true; parkTok++;
      if (parked) { N.master.connect(N.widthIn); parked = false; }
      const t = ctx.currentTime, t0 = t - from; // t0: when the music began
      nextT = t0 + 0.1; padNext = t0 + 0.1; droneNext = t0 + 15 + R() * 15; revoiceNext = t0 + 50 + R() * 30; keyNext = t0;
      // the loops start turning from the beginning, each from its own point in its cycle
      for (const v of loopV) if (v.next < t0 || from) v.next = t0 + ((v.next % v.period) + v.period) % v.period;
      if (!weatherNext) weatherNext = t0 + 20 + WR() * 20;
      if (from) catchUp(t0, t, timeline, Math.max(0, +options.history || 0), offline);
      // Unfold: each layer waits its turn, then fades in; the notes are chosen all along, unheard.
      const unfold = from ? 0 : clamp(+(options.unfold ?? (first ? opts.unfold : 0)) || 0, 0, 600);
      if (unfold) {
        const ORDER = { drone: 0, wind: 0, motion: 0, blips: 0, pad: 0.12, texture: 0.2, overtones: 0.25, loops: 0.35, bells: 0.5, pulse: 0.7 };
        const fade = Math.max(4, unfold * 0.3);
        for (const k of LAYERS) {
          const e = busOf(k).entry.gain, at = t + ORDER[k] * unfold;
          e.cancelScheduledValues(t); e.setValueAtTime(ORDER[k] ? 0 : 1, t);
          if (ORDER[k]) { e.setValueAtTime(0, at); e.linearRampToValueAtTime(1, at + fade); }
        }
        unfoldEnd = t + 0.7 * unfold + fade;
      }
      if (pending) commit();
      N.master.gain.cancelScheduledValues(t);
      N.master.gain.setValueAtTime(N.master.gain.value, t);
      N.master.gain.linearRampToValueAtTime(vol, t + 4);
      startClock();
      harmonyOut(t, 'start');
      pluginCall('start', t); // after the harmony, so a plug-in starting has it to play
      tick();
      emit('start', { time: t });
    },
    /** Fade out over two seconds. Afterwards an engine-owned audio context is suspended, and on a shared one the engine is cut off from its output so it costs nothing until start(). */
    stop() {
      if (!N || !running) return;
      running = false; stopClock();
      const t = ctx.currentTime;
      N.master.gain.cancelScheduledValues(t);
      N.master.gain.setValueAtTime(N.master.gain.value, t);
      N.master.gain.linearRampToValueAtTime(0, t + 2);
      pluginCall('stop', t);
      if (ownCtx) setTimeout(() => { if (!running && !disposed && ctx.suspend) ctx.suspend(); }, 2300);
      else if (typeof ctx.startRendering !== 'function') {
        const tok = ++parkTok;
        setTimeout(() => { if (tok === parkTok && !running && !disposed && !parked) { N.master.disconnect(N.widthIn); parked = true; } }, 2300);
      }
      emit('stop', { time: t });
    },
    /**
     * Schedule the next stretch of music. Only needed with autoUpdate: false: call it every frame, or at
     * least every 250 ms. update(seconds) schedules that far ahead in one go, e.g. a whole offline
     * render in a browser whose OfflineAudioContext can't suspend (Firefox).
     */
    update(seconds) { tick(seconds); },
    /**
     * Describe where the listener is: { place, tint (-1 darker … 1 brighter), motion, near }.
     * Changes wait until the scene settles, so a fast pan across a border gives one gentle shift.
     * Cheap to call every frame. Returns true if the scene changed.
     */
    setScene(s) {
      alive();
      const base = pending ? pending.s : scene;
      const next = {
        place: s.place ?? base.place,
        tint: clamp(+(s.tint ?? base.tint) || 0, -1, 1),
        motion: !!(s.motion ?? base.motion),
        near: !!(s.near ?? base.near),
      };
      return queue(next, pending ? pending.o : over, SETTLE, MIN_GAP);
    },
    /** Shorthand for setScene({ place }). Keeps any setMood() overrides. */
    setPlace(place) { return api.setScene({ place }); },
    /**
     * Steer the music directly, over the current place: { key, mode, bright, density, noise, space, tempo, harmony, … }.
     * Pass null for a field to hand it back to the place. Key and mode move one note at a time; tempo eases in.
     * options.settle (default 0.6 s) is how long it waits for more changes, e.g. while a slider is being dragged.
     * options.over (0.9): seconds to glide the number fields there (bright, density, noise, space, tempo,
     * loops, breath, width, weather, arc, gentle), a small step every two seconds on the audio clock, e.g.
     * setMood({ bright: 0.2, density: 0.08, tempo: 36 }, { over: 2700 }) to wind down over 45 minutes.
     * Other fields change as usual. Setting a field again stops its glide.
     */
    setMood(m, options = {}) {
      alive();
      const base = pending ? pending.o : over;
      const o = moodOver(m, base);
      // fields set now take over from any glide still moving them
      if (glide) for (const k of Object.keys(m || {})) delete glide.fields[k];
      const secs = clamp(+options.over || 0, 0, 24 * 3600);
      if (secs > 0) {
        const cur = target(pending ? pending.s : scene, base), fields = {};
        for (const k of GLIDE_FIELDS) {
          if (!(k in (m || {})) || m[k] == null) continue;
          const from = +cur[k] || 0, to = o[k];
          if (Math.abs(to - from) > 1e-6) { fields[k] = [from, to]; o[k] = from; }
        }
        if (Object.keys(fields).length) {
          const t0 = ctx ? ctx.currentTime : 0;
          glide = { fields: { ...(glide ? glide.fields : {}), ...fields }, t0, t1: t0 + secs, last: t0 };
        }
      }
      if (glide && !Object.keys(glide.fields).length) glide = null;
      return queue({ ...(pending ? pending.s : scene) }, o, options.settle ?? 0.6, 0);
    },
    /**
     * Travel to a place the way a score would: starting on the next bar (or beat, or phrase, or now),
     * moving through the keys between over `over` seconds, and playing a cue when the new key lands.
     * place: a place id, or null to stay. Options: { at: 'bar' | 'beat' | 'phrase' | 'now',
     * over (seconds for the whole key journey; default 3 s a step), cue (a cue name or degrees, or
     * true for 'arrive'), cueOptions, mood (setMood fields to change on the way; null hands every
     * field back to the place), after (an audio time: wait for the first such boundary from then on, to
     * plan a change well ahead) }. A later setScene, setMood or transition replaces one still waiting.
     */
    transition(place, options = {}) {
      alive();
      for (const k of Object.keys(options)) if (!['at', 'over', 'cue', 'cueOptions', 'mood', 'after'].includes(k)) throw new TypeError(`Hush Engine: transition has no option "${k}". Use at, after, over, cue, cueOptions or mood.`);
      const at = options.at ?? 'bar';
      if (!CUE_TIMES.includes(at)) throw new TypeError(`Hush Engine: transition at must be one of ${CUE_TIMES.join(', ')}.`);
      const overS = options.over == null ? null : num('transition', 'over', options.over, 0, 600);
      const after = options.after == null ? null : num('transition', 'after', options.after, -Infinity, Infinity);
      const cue = options.cue === true ? 'arrive' : options.cue || null;
      const cueOpts = { ...(options.cueOptions || {}) };
      if (cue) { cueOf(cue, cueOpts, 'cue'); checkCueOptions(cueOpts, 'transition cueOptions'); }
      const base = trans || pending || { s: scene, o: over };
      const s = { ...base.s, place: place ?? base.s.place };
      if (!P[s.place]) throw new TypeError(`Hush Engine: unknown place "${s.place}". Known: ${Object.keys(P).join(', ')}.`);
      const o = options.mood === null ? {} : moodOver(options.mood, base.o);
      target(s, o);
      pending = null;
      trans = { s, o, key: keyOf(s, o), at, after: after ?? -Infinity, over: overS, cue, cueOpts };
      if (!running || !N || (at === 'now' && after == null)) startTransition(ctx ? ctx.currentTime : 0);
      return api;
    },
    /**
     * A short cue for a game moment, in the current key and on the current instrument: 'discover',
     * 'arrive', 'success', 'reward', 'danger', 'fail', 'pickup', 'levelup', 'secret' (or 'discovery',
     * 'arrival', 'failure', 'item', 'level-up'), or your own scale degrees. It is played over the chord
     * sounding, and lands on the next beat. Options: { at: 'beat' | 'bar' | 'phrase' | 'now',
     * over: 'chord' | 'home', spacing (eighth notes), level }. Returns the audio time it starts, or
     * null if the music isn't playing. Unlike stinger(), it never changes the music that follows.
     */
    cue(name, options = {}) {
      alive();
      checkCueOptions(options, 'cue');
      cueOf(name, options, 'cue');
      if (!N || !running) return null;
      return playCue(name, options);
    },
    /**
     * Tension, 0 (calm) to 1 (full). The melody gets busier and climbs, passing notes fill the gaps,
     * chords stay away from home longer, filters open, layers fill out and an arpeggio rises in from
     * about halfway. It eases there over `ramp` seconds (default 2) and never changes the key or place.
     */
    setIntensity(value, options = {}) {
      alive();
      intensityTarget = clamp(+value || 0, 0, 1);
      intensityRamp = Math.max(0, options.ramp ?? 2);
      if (!intensityRamp) intensity = intensityTarget;
      if (N) { const t = ctx.currentTime; applyColour(t, Math.max(0.3, intensityRamp / 3)); }
      return intensityTarget;
    },
    get intensity() { return intensity; },
    /**
     * Play a short cue in the current key, on the current instrument, starting on the next beat:
     * 'discover', 'arrive', 'success', 'reward', 'danger', 'fail', or your own scale degrees.
     * Options: { when: 'beat' | 'now', spacing (eighth notes), level }. Returns the audio time it starts.
     */
    stinger(name, options) { return playStinger(name, options); },
    /** Play a leitmotif as the next phrase: the current place's own (default) or the scale degrees given. */
    quote(motif) {
      alive();
      const m = motif == null ? P[scene.place].motif : motifOf(motif, 'quote', 'quote()');
      if (!m) throw new TypeError(`Hush Engine: place "${scene.place}" has no motif. Give it one with motif: true or degrees, or pass degrees to quote().`);
      quoteNext = m;
      return m.slice();
    },
    /**
     * Dip the music under dialogue: duck(0.35) lowers it to 35%, duck(false) or duck(1) brings it back.
     * Options: { attack (s, default 0.12), release (s, default 0.8) }.
     */
    duck(level = 0.35, options = {}) {
      alive();
      if (!N) build();
      setDuck(level === false ? 1 : level === true ? 0.35 : +level, options.attack ?? 0.12, options.release ?? 0.8);
    },
    /**
     * Duck automatically whenever an audio node carries sound, e.g. your dialogue bus. duckFrom(null) stops.
     * Options: { threshold (dB, default -45), level (default 0.35), attack, release, hold (s, default 0.4) }.
     */
    duckFrom(node, options = {}) {
      alive();
      if (!N) build();
      if (duckSrc) { try { duckSrc.disconnect(duckOpts.analyser); } catch (e) { /* already gone */ } clearInterval(duckTimer); duckSrc = null; }
      if (!node) { setDuck(1, 0.12, 0.8); return; }
      const an = ctx.createAnalyser(); an.fftSize = 1024;
      node.connect(an);
      duckSrc = node;
      duckOpts = { analyser: an, buf: new Float32Array(an.fftSize), threshold: options.threshold ?? -45, level: options.level ?? 0.35, attack: options.attack ?? 0.12, release: options.release ?? 0.8, hold: options.hold ?? 0.4 };
      if (AUTO) duckTimer = setInterval(() => { if (running) followDuck(); }, 50);
    },
    /**
     * How much the motifs change after each full form, 0 (never: the same themes all session) to 1
     * (a lot). Default 0.3. Takes effect at the next form boundary.
     */
    setDrift(value) { alive(); drift = clamp(+value || 0, 0, 1); return drift; },
    get drift() { return drift; },
    /**
     * Retime the tape loops: 2–8 lengths in seconds, or null for lengths chosen from the seed again.
     * They restart from now. Lengths in simple ratios (3, 4, 6) line up again quickly and sound like a
     * loop; lengths like 23.5, 25.875 and 29.9375 almost never do.
     */
    setLoopLengths(lengths) {
      alive();
      makeLoops(lengths ?? null, ctx ? ctx.currentTime + 0.1 : 0);
      return api.loops;
    },
    /** The tape loops: each one's length in seconds, the scale degree it holds, and how often it has played. */
    get loops() { return loopV.map((v) => ({ period: v.period, degree: loopDegree(v), pan: v.pan, plays: v.plays, next: v.next })); },
    /** Hand every setMood() field back to the place. */
    clearMood() { alive(); glide = null; return queue({ ...(pending ? pending.s : scene) }, {}, 0.6, 0); },
    /** Add or replace a place at runtime. */
    addPlace(id, place) { P[id] = definePlace(id, place); if (scene.place === id) T = target(scene, over); return api; },
    /**
     * 0–1. options.over (0.9): seconds to get there on a smooth curve, e.g. setVolume(0, { over: 300 })
     * for a five-minute fade at the end of a sleep timer; otherwise it moves in about a second.
     */
    setVolume(v, options = {}) {
      vol = clamp(v, 0, 1);
      if (!N || !running) return;
      const t = ctx.currentTime, secs = clamp(+options.over || 0, 0, 24 * 3600), g = N.master.gain;
      if (secs < 0.05) { g.setTargetAtTime(vol, t, 0.3); return; }
      const from = g.value, n = Math.max(2, Math.min(512, Math.ceil(secs * 4))), c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i / (n - 1), e = (1 - Math.cos(Math.PI * x)) / 2; c[i] = from + (vol - from) * e; }
      g.cancelScheduledValues(t); g.setValueAtTime(from, t); g.setValueCurveAtTime(c, t, secs);
    },
    /** Per-layer levels, 0–2 (1 is the default): { drone, pad, bells, wind, motion, blips }. Glides over about a second. */
    setMix(levels) {
      for (const [k, v] of Object.entries(levels || {})) {
        if (!(k in mix)) throw new TypeError(`Hush Engine: unknown layer "${k}". Layers: ${LAYERS.join(', ')}${plugs.length ? `; plug-ins: ${plugs.map((x) => x.id).join(', ')}` : ''}.`);
        mix[k] = clamp(+v || 0, 0, 2);
        const pl = plugs.find((x) => x.id === k);
        if (pl) { if (pl.bus) pl.bus.gain.setTargetAtTime(pluginLevel(pl), ctx.currentTime, 0.4); }
        else if (N) busOf(k).gain.setTargetAtTime(layerLevel(k), ctx.currentTime, 0.4);
      }
      layerBudget(ctx ? ctx.currentTime : 0, 1);
    },
    /** Listen for 'change', 'key', 'tempo', 'room', 'load', 'loaderror', 'skip', 'intensity', 'stinger', 'cue', 'transition', 'motif', 'duck', 'section', 'phrase', 'chord', 'bell', 'loop', 'swell', 'drift', 'weather', 'pulse', 'drone', 'blip', 'arc', 'harmony', 'overtone', 'start' or 'stop'. Returns an unsubscribe function. */
    on(event, fn) { (listeners[event] ||= []).push(fn); return () => api.off(event, fn); },
    /**
     * Add a plug-in (an instrument or effect that follows the music; see "Plug-ins" in the README).
     * Resolves with its instance once it has loaded (it loads at the first start() or preload()), or
     * null if it failed ('loaderror' says why). Given an id, the promise of a plug-in already added,
     * e.g. one given up front: create({ plugins: [drone()] }), then use('drone').
     */
    use(plugin) {
      alive();
      if (typeof plugin === 'string') {
        const pl = plugs.find((x) => x.id === plugin);
        if (!pl) throw new TypeError(`Hush Engine: no plug-in called "${plugin}".`);
        return pl.loaded;
      }
      return addPlugin(plugin).loaded;
    },
    /**
     * Set a plug-in's parameters by hand, e.g. setParams('drone', { drive: 0.9 }). These win over the
     * place's own settings until you hand them back with null: setParams('drone', { drive: null }).
     */
    setParams(id, values) {
      alive();
      const pl = plugs.find((x) => x.id === id);
      if (!pl) throw new TypeError(`Hush Engine: no plug-in called "${id}".`);
      const clear = Object.keys(values || {}).filter((k) => values[k] == null);
      const set = Object.fromEntries(Object.entries(values || {}).filter(([, v]) => v != null));
      Object.assign(pl.manual, checkParams(pl, set, `setParams("${id}")`));
      for (const k of clear) { if (!pl.def.params?.[k]) checkParams(pl, { [k]: 0 }, ''); delete pl.manual[k]; }
      if (N) pluginSync(pl, ctx.currentTime, 0.3);
      return pluginParams(pl);
    },
    /** Every plug-in: its id, name, whether it has loaded, its parameters (with their ranges) and level. */
    get plugins() {
      return plugs.map((pl) => ({
        id: pl.id, name: pl.def.name || pl.id, state: pl.state, ...(pl.error ? { error: pl.error } : {}),
        params: pluginParams(pl), ranges: Object.fromEntries(Object.entries(pl.def.params || {}).map(([k, d]) => [k, { min: d.min ?? 0, max: d.max ?? 1, value: pl.defaults[k], ...(d.label ? { label: d.label } : {}) }])),
        level: pluginLevel(pl),
      }));
    },
    /** The latest harmony as numbers: { time, reason, key: { root, name, mode, scale }, chord: { root, degree, tones, name } }. */
    get harmony() { return harmonyNow; },
    off(event, fn) { listeners[event] = (listeners[event] || []).filter((f) => f !== fn); },
    /** An AnalyserNode on the output, for drawing a scope or driving visuals. Available once started. */
    analyser() {
      if (!N) return null;
      if (!analyser) { analyser = ctx.createAnalyser(); analyser.fftSize = 2048; N.out.connect(analyser); }
      return analyser;
    },
    /** What is sounding now, and where it is heading. */
    get state() {
      return {
        key: NOTE_NAMES[H.root], mode: H.modeName, tempo: Math.round(30 / stepLen), style: T.style, room: T.room,
        samples: Object.fromEntries(Object.entries(inst).map(([k, v]) => [k, v.state])),
        target: { key: NOTE_NAMES[T.root], mode: T.modeName, tempo: T.tempo, style: T.style, room: T.room, bright: T.bright, density: T.density, noise: T.noise, space: T.space, loops: T.loops, overtones: T.overtones, echoes: T.echoes, cycle: T.cycle, breath: T.breath, width: T.width, weather: T.weather, harmony: T.harmony, theme: !!T.theme, arc: T.arc, meter: T.meter, gentle: T.gentle, form: T.form },
        glide: glide && ctx ? { fields: Object.fromEntries(Object.entries(glide.fields).map(([k, [, b]]) => [k, b])), progress: +clamp((ctx.currentTime - glide.t0) / Math.max(1e-6, glide.t1 - glide.t0), 0, 1).toFixed(3), ends: glide.t1 } : null,
        overtone: { harmonic: otH, note: +(droneRoot + 12 * Math.log2(otH)).toFixed(2) },
        resting, drifts, weather: +weatherV.toFixed(3), width: T.width, unfolding: !!ctx && ctx.currentTime < unfoldEnd,
        echoes: N ? N.delays[N.activeDelay].mode : T.echoes,
        stepsToGo: route.length, waiting: !!pending,
        transition: trans ? { stage: 'waiting', to: trans.s.place, at: trans.at } : travel ? { stage: 'travelling', from: travel.from, to: travel.to } : null,
        section: DEEP ? formNow.letter : sectionOf(Math.max(0, phraseNo)), bar: 2 * phPos + Math.floor(inPh / (2 * meter)) + 1, meter: `${meter}/4`, chord: chordDeg, chordName, harmony: T.harmony,
        arc: { stage: arcSeg ? arcSeg.stage : 'off', value: +arcV.toFixed(3) },
        quality: QUALITY, clock: clock ? 'worker' : timer ? 'timer' : 'manual',
        intensity: +intensity.toFixed(3), duck: duckLevel,
        composer: COMPOSER,
        layers: { sounding: sounding.filter((k) => !back.has(k)), back: LAYERS.filter((k) => back.has(k)), budget: BUDGET },
        form: DEEP ? { role: formNow.role, section: formNow.sec + 1, of: formNow.of, phrase: formNow.k + 1, phrases: formNow.len, number: formNow.form + 1, kind: forms[formNow.form].kind, cadence: formNow.mask ? null : cadence } : null,
        tension: DEEP ? +tensS.toFixed(3) : null,
        entropy: DEEP && entropyNow != null ? { now: +entropyNow.toFixed(2), want: +entropyWant().toFixed(2) } : null,
        persona: DEEP ? { swing: persona.swing, rubato: persona.rubato, adventure: persona.adventure, answer: persona.answer, space: persona.space, form: FORMS[persona.form].join(' ') } : null,
      };
    },
    get output() { return N ? N.out : null; },
    get context() { return ctx; },
    get playing() { return running; },
    /** Housekeeping figures, for tests and for keeping an eye on a long-running game. */
    get stats() {
      const now = ctx ? ctx.currentTime : 0;
      return {
        voices: voices.filter((v) => v.end > now).length, maxVoices: MAX_VOICES, stolen, skipped,
        padVoices: padVoices.length, listeners: Object.values(listeners).reduce((a, l) => a + l.length, 0),
        scheduledAhead: ctx ? +(nextT - now).toFixed(3) : 0, lastTick,
      };
    },
    get scene() { return { ...scene }; },
    get mood() { return { ...over }; },
    get pending() { return pending ? { ...pending.s } : null; },
    get places() { return Object.fromEntries(Object.entries(P).map(([k, v]) => [k, { ...v, scale: [...v.scale] }])); },
    get mix() { return { ...mix }; },
    /** e.g. "Harbour · D Dorian": the place and the key actually sounding. */
    describe() { return T.label + ' · ' + describeKey(H); },
    /** Stop immediately and release every audio node. An engine-owned context is closed. */
    dispose() {
      if (disposed) return;
      running = false; stopClock(); disposed = true; clearInterval(duckTimer);
      if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', onVisible);
      pluginCall('dispose');
      for (const pl of plugs) { pl.offs.forEach((off) => off()); if (pl.bus) { try { pl.bus.disconnect(); } catch (e) { /* ignore */ } } }
      if (N) {
        for (const s of N.sources) { try { s.stop(); } catch (e) { /* already stopped */ } }
        try { N.out.disconnect(); } catch (e) { /* ignore */ }
      }
      if (ownCtx && ctx && ctx.close) ctx.close();
      Object.keys(listeners).forEach((k) => delete listeners[k]);
    },
  };
  for (const d of [].concat(opts.plugins || [])) { const pl = addPlugin(d); if (opts.mix?.[pl.id] != null) mix[pl.id] = clamp(+opts.mix[pl.id] || 0, 0, 2); }
  if (SOLO != null && !LAYERS.includes(SOLO) && !plugs.some((x) => x.id === SOLO)) throw new TypeError(`Hush Engine: solo must be a layer (${LAYERS.join(', ')}) or a plug-in's id.`);
  return api;
}

/*
 * Simple mode: a handful of controls over the whole engine, for anyone who just wants
 * ambient music on a page. Each sound is a ready-made place with its own instruments, key,
 * tempo and room; switching glides there the way every change does.
 *
 *   const h = simple();
 *   button.onclick = () => h.play();   // from a user gesture
 *   h.sound('harp');                   // or h.next()
 *   h.mood(0.6);                       // 0 calm … 1 lively
 *   h.volume(0.4);
 */
const SOUNDS = {
  piano:   { name: 'Piano',   root: 'D', mode: 'dorian',  style: 'felt',    tempo: 54, bright: 0.45, density: 0.28, noise: 0.20, harmony: 'colour', theme: true, arc: 0.5 },
  harp:    { name: 'Harp',    root: 'E', mode: 'dorian',  style: 'harp',    tempo: 54, bright: 0.50, density: 0.28, noise: 0.25, harmony: 'colour', theme: true, arc: 0.5 },
  glass:   { name: 'Glass',   root: 'G', mode: 'lydian',  style: 'glass',   tempo: 50, bright: 0.55, density: 0.24, noise: 0.30, harmony: 'colour', theme: true, arc: 0.5 },
  choir:   { name: 'Choir',   root: 'C', mode: 'ionian',  style: 'choir',   tempo: 44, bright: 0.40, density: 0.20, noise: 0.30, harmony: 'colour', theme: true, arc: 0.5 },
  crystal: { name: 'Crystal', root: 'A', mode: 'lydian',  style: 'crystal', tempo: 42, bright: 0.60, density: 0.18, noise: 0.35, harmony: 'colour', theme: true, arc: 0.5 },
  deep:    { name: 'Deep',    root: 'E', mode: 'aeolian', style: 'deep',    tempo: 40, bright: 0.30, density: 0.20, noise: 0.45, harmony: 'colour', theme: true, arc: 0.5 },
};

function simple(opts = {}) {
  const { sound: first = 'piano', mood: m0 = 0, volume: v0 = 0.5, ...rest } = opts;
  const ids = Object.keys(SOUNDS);
  const check = (id) => {
    if (!SOUNDS[id]) throw new TypeError(`Hush Engine: unknown sound "${id}". Use one of ${ids.join(', ')}.`);
    return id;
  };
  const places = Object.fromEntries(ids.map((id) => [id, { ...SOUNDS[id] }]));
  // A sound is picked by hand, so follow it quickly instead of waiting for a camera to settle.
  const engine = create({ settle: 0.25, minGap: 1, ...rest, places, place: check(first), volume: clamp(+v0 || 0, 0, 1) });
  let current = first, level = clamp(+v0 || 0, 0, 1), feel = clamp(+m0 || 0, 0, 1);
  engine.setIntensity(feel, { ramp: 0 });
  // Fetch a sound's recorded instruments once audio is allowed; until then the engine builds nothing.
  const load = () => { if (engine.playing) engine.preload(SOUNDS[current].style).catch(() => {}); };
  const h = {
    /** Start playing. Call from a user gesture (a click or a key press). */
    play() { engine.start(); load(); return h; },
    stop() { engine.stop(); return h; },
    /** Play if stopped, stop if playing. Returns whether it is now playing. */
    toggle() { if (engine.playing) h.stop(); else h.play(); return engine.playing; },
    /**
     * Switch to a sound, gliding there; with no argument, the current sound. With options, it travels
     * as engine.transition() does: sound('deep', { at: 'bar', over: 8, cue: 'arrive' }).
     */
    sound(id, options) {
      if (id === undefined) return current;
      check(id);
      if (options) engine.transition(id, options); else engine.setPlace(id);
      current = id;
      load();
      return current;
    },
    /** A short cue in key for a game moment, on the next beat: 'discovery', 'success', 'danger', … See engine.cue(). */
    cue(name, options) { return engine.cue(name, options); },
    /** The next sound in the list, round to the first again. */
    next() { return h.sound(ids[(ids.indexOf(current) + 1) % ids.length]); },
    /** 0 calm to 1 lively, easing there over a couple of seconds; with no argument, the current mood. */
    mood(v) { if (v === undefined) return feel; feel = engine.setIntensity(v, { ramp: 2 }); return feel; },
    /** 0–1; with no argument, the current volume. */
    volume(v) { if (v === undefined) return level; level = clamp(+v || 0, 0, 1); engine.setVolume(level); return level; },
    /** Every sound's id, in order. */
    sounds: ids.slice(),
    get playing() { return engine.playing; },
    /** The full engine underneath, for anything simple mode leaves out. */
    engine,
    dispose() { engine.dispose(); },
  };
  return h;
}

/*
 * Export: render the music offline, faster than real time, and save it as a WAV file, for trailers,
 * videos, or as a fallback where Web Audio struggles. Same seed and options, same notes.
 *
 *   const wav = await renderWav({ seed: 7, seconds: 180, places: { p: { root: 'F', style: 'tape' } } });
 *   const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
 */
const RENDER_STEP = 0.25;

/**
 * Render `seconds` of music offline and resolve with an AudioBuffer. Takes every create() option, plus:
 *   seconds     length (default 60, up to 3600)
 *   sampleRate  default 44100
 *   channels    1 or 2 (default 2)
 *   fadeOut     seconds of fade at the end (default 4, or a quarter of a short render)
 *   setup       (engine) => {}: called before the music starts, e.g. to setScene(), setMood() or setIntensity()
 *   timeline    [[seconds, (engine) => {}], ...]: calls made at those times into the render, e.g. a place change
 *   onProgress  (fraction) => {}: called about once a second of music
 *   context     your own OfflineAudioContext (its length sets the length)
 * Quality is 'high' unless you say otherwise, so the device doesn't change the sound. The recorded
 * instruments for the starting style are loaded first; pass preload: [...] to load more.
 */
async function render(opts = {}) {
  const { seconds: s0 = 60, sampleRate = 44100, channels = 2, fadeOut, setup, timeline = [], onProgress, preload, context, ...rest } = opts;
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!context && !OAC) throw new Error('Hush Engine: render() needs OfflineAudioContext (a browser), or pass your own as context.');
  if (!context && !(Number.isFinite(+s0) && +s0 > 0)) throw new TypeError('Hush Engine: render() seconds must be a positive number.');
  if (channels !== 1 && channels !== 2) throw new TypeError('Hush Engine: render() channels must be 1 or 2.');
  if (!Array.isArray(timeline) || timeline.some((e) => !Array.isArray(e) || !Number.isFinite(+e[0]) || typeof e[1] !== 'function')) {
    throw new TypeError('Hush Engine: render() timeline must be a list of [seconds, (engine) => {}].');
  }
  const ctx = context || new OAC(channels, Math.round(sampleRate * Math.min(+s0, 3600)), sampleRate);
  if (typeof ctx.startRendering !== 'function') throw new TypeError('Hush Engine: render() context must be an OfflineAudioContext.');
  const secs = ctx.length / ctx.sampleRate;
  const canSuspend = typeof ctx.suspend === 'function';
  const events = timeline.map(([at, fn]) => [+at, fn]).sort((a, b) => a[0] - b[0]);
  if (!canSuspend && events.some(([at]) => at > 0)) throw new Error('Hush Engine: this browser can\'t pause an offline render, so render() timeline can only use time 0.');
  const engine = create({ quality: 'high', ...rest, context: ctx, autoUpdate: false, worker: false, audioSession: false });
  let failed = null;
  try {
    await engine.preload(preload);
    if (setup) setup(engine);
    while (events.length && events[0][0] <= 0) events.shift()[1](engine);
    engine.start();
    if (canSuspend) {
      let lastReport = 0;
      // A throw in a timeline call or onProgress mustn't leave the render paused for ever:
      // keep it, carry on, and reject with it at the end.
      const at = (t) => ctx.suspend(t).then(() => {
        try {
          if (failed) return;
          while (events.length && events[0][0] <= t + 1e-9) events.shift()[1](engine);
          engine.update();
          if (onProgress && t - lastReport >= 1) { lastReport = t; onProgress(t / secs); }
        } catch (e) { failed = { error: e }; } finally { ctx.resume(); }
      });
      const n = Math.ceil(secs / RENDER_STEP) - 1;
      for (let i = 1; i <= n; i++) at(+(i * RENDER_STEP).toFixed(6));
    } else engine.update(secs); // Firefox can't suspend an offline render: schedule it all up front
    const buffer = await ctx.startRendering();
    if (failed) throw failed.error;
    const fade = Math.min(Math.max(0, fadeOut ?? Math.min(4, secs / 4)), secs);
    fadeTail(buffer, fade);
    if (onProgress) onProgress(1);
    return buffer;
  } finally {
    engine.dispose();
  }
}

// A cosine fade over the last `secs` of every channel.
function fadeTail(buffer, secs) {
  const len = Math.round(secs * buffer.sampleRate);
  if (!len) return;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c), from = d.length - len;
    for (let i = Math.max(0, from); i < d.length; i++) d[i] *= 0.5 + 0.5 * Math.cos(Math.PI * (i - from) / len);
  }
}

/**
 * Encode an AudioBuffer (or { sampleRate, numberOfChannels, getChannelData }) as a WAV file.
 * options.bits: 16 (default, with a little seeded dither), 24, or 32 (float). Returns an ArrayBuffer.
 */
function toWav(buffer, options = {}) {
  const bits = options.bits ?? 16;
  if (bits !== 16 && bits !== 24 && bits !== 32) throw new TypeError('Hush Engine: toWav() bits must be 16, 24 or 32.');
  if (!buffer || typeof buffer.getChannelData !== 'function') throw new TypeError('Hush Engine: toWav() needs an AudioBuffer.');
  const ch = buffer.numberOfChannels, sr = buffer.sampleRate, frames = buffer.length, bytes = bits / 8;
  const data = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  const size = frames * ch * bytes, out = new ArrayBuffer(44 + size), v = new DataView(out);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + size, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, bits === 32 ? 3 : 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * bytes, true); v.setUint16(32, ch * bytes, true); v.setUint16(34, bits, true);
  str(36, 'data'); v.setUint32(40, size, true);
  const rnd = mulberry(0x5eed), dither = bits === 16 && options.dither !== false;
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++, o += bytes) {
      let x = data[c][i];
      if (!Number.isFinite(x)) x = 0;
      if (bits === 32) { v.setFloat32(o, x, true); continue; }
      x = x < -1 ? -1 : x > 1 ? 1 : x;
      if (bits === 16) {
        // triangular dither of one bit: hides the quantisation in the quiet tails of a reverb
        const s = Math.round(x * 32767 + (dither ? rnd() - rnd() : 0));
        v.setInt16(o, s < -32768 ? -32768 : s > 32767 ? 32767 : s, true);
      } else {
        const s = Math.round(x * 8388607);
        v.setUint8(o, s & 0xff); v.setUint8(o + 1, (s >> 8) & 0xff); v.setUint8(o + 2, (s >> 16) & 0xff);
      }
    }
  }
  return out;
}

/** render(), then toWav(): resolves with the WAV file as an ArrayBuffer. options.bits as for toWav(). */
async function renderWav(opts = {}) {
  const { bits, dither, ...rest } = opts;
  return toWav(await render(rest), { bits, dither });
}


/**
 * Stems (1.4): the same render, one AudioBuffer per layer (and per plug-in), for mixing in a DAW.
 * Takes render()'s options. Each layer is rendered on its own with every decision made as in the
 * full mix, and with the compressor and limiter flat (dynamics: false), so the stems add up to the
 * full render with dynamics: false. options.layers chooses which (default: all, and every plug-in);
 * layers that stay silent are left out unless asked for by name. Resolves with { [layer]: AudioBuffer }.
 */
async function renderStems(opts = {}) {
  const { layers, onProgress, ...rest } = opts;
  if (rest.context) throw new TypeError('Hush Engine: renderStems() makes its own contexts; give seconds and sampleRate instead of context.');
  const plugIds = [].concat(rest.plugins || []).map((p) => p && p.id);
  const all = [...LAYERS, ...plugIds];
  const list = layers == null ? all : [].concat(layers);
  for (const k of list) if (!all.includes(k)) throw new TypeError(`Hush Engine: renderStems() has no layer "${k}". Use ${all.join(', ')}.`);
  const out = {};
  for (let i = 0; i < list.length; i++) {
    const k = list[i];
    const buf = await render({ ...rest, solo: k, dynamics: false, onProgress: onProgress && ((x) => onProgress((i + x) / list.length)) });
    if (layers == null && peakOf(buf) < 1e-5) continue;
    out[k] = buf;
  }
  if (onProgress) onProgress(1);
  return out;
}
const peakOf = (b) => { let p = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > p) p = x; } } return p; };

/** renderStems(), each stem encoded as a WAV file: { [layer]: ArrayBuffer }. options.bits and dither as toWav(). */
async function renderStemsWav(opts = {}) {
  const { bits, dither, ...rest } = opts;
  const stems = await renderStems(rest);
  return Object.fromEntries(Object.entries(stems).map(([k, b]) => [k, toWav(b, { bits, dither })]));
}

/*
 * MIDI out (1.4): the notes Hush plays, for a DAW or a synth. One MIDI channel per layer:
 *   1 drone · 2 pad · 3 melody (bells, cues and stingers) · 4 pulse · 5 loops · 6 swells · 7 overtones
 * Notes come from the engine's own events, so they are exactly what it plays, with lengths chosen per
 * layer (a pad chord holds until the next, a drone until it moves). Overtones and other notes outside
 * twelve-tone tuning are rounded to the nearest key.
 */
const MIDI_CHANNELS = { drone: 1, pad: 2, bells: 3, pulse: 4, loops: 5, swell: 6, overtones: 7 };
function midiNotes(engine, sink, options = {}) {
  const ch = { ...MIDI_CHANNELS, ...(options.channels || {}) };
  const step = () => 30 / (engine.state.tempo || 50);
  const vel = (level, base) => clamp(Math.round(level != null ? 30 + 97 * clamp(level / base, 0, 1) : 80), 1, 127);
  const held = {}; // layer -> [{ note, ch }] for notes that last until the next
  const hold = (layer, notes, t, v) => {
    for (const n of held[layer] || []) sink(t, 0x80 | (n.ch - 1), n.note, 0);
    held[layer] = [];
    if (!ch[layer]) return;
    for (const m of notes) { const note = clamp(Math.round(m), 0, 127); sink(t, 0x90 | (ch[layer] - 1), note, v); held[layer].push({ note, ch: ch[layer] }); }
  };
  const once = (layer, m, t, len, v) => {
    if (!ch[layer]) return;
    const note = clamp(Math.round(m), 0, 127), c = ch[layer] - 1;
    sink(t, 0x90 | c, note, v); sink(t + len, 0x80 | c, note, 0);
  };
  const offs = [
    engine.on('drone', (e) => hold('drone', e.notes, e.time, 70)),
    engine.on('chord', (e) => hold('pad', e.bass != null ? [e.bass, ...e.notes] : e.notes, e.time, 64)),
    engine.on('overtone', (e) => hold('overtones', [e.note], e.time, 72)),
    engine.on('bell', (e) => once('bells', e.note, e.time, Math.max(0.4, 4 * step()), vel(e.level, 0.09))),
    engine.on('pulse', (e) => once('pulse', e.note, e.time, step() * 0.9, 70)),
    engine.on('loop', (e) => once('loops', e.note, e.time, 4, 72)),
    engine.on('swell', (e) => once('swell', e.note, e.time, 3.2, 60)),
    engine.on('stop', (e) => { for (const k of Object.keys(held)) hold(k, [], e.time + 2, 0); }),
  ];
  return () => offs.forEach((off) => off());
}

/**
 * Play the notes on a Web MIDI output (a MIDIOutput from navigator.requestMIDIAccess(), or anything
 * with send(bytes, timestamp)) as the engine plays them, sent ahead with timestamps so they land in
 * time with the audio. options.channels changes the channel per layer (0 leaves a layer out);
 * options.latency (seconds) nudges them all. Returns a function that stops and sends notes off.
 */
function midiOut(engine, output, options = {}) {
  if (!output || typeof output.send !== 'function') throw new TypeError('Hush Engine: midiOut() needs a MIDI output with send().');
  const ctx = engine.context;
  const sounding = new Set();
  const when = (t) => {
    const perf = globalThis.performance?.now?.() ?? 0;
    const o = ctx && typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
    const base = o && o.performanceTime ? o.performanceTime + (t - o.contextTime) * 1000 : perf + (t - (ctx ? ctx.currentTime : 0)) * 1000;
    return Math.max(perf, base + (options.latency || 0) * 1000);
  };
  const stop = midiNotes(engine, (t, status, note, v) => {
    const key = ((status & 0x0f) << 8) | note;
    if ((status & 0xf0) === 0x90) sounding.add(key); else sounding.delete(key);
    output.send([status, note, v], when(t));
  }, options);
  return () => {
    stop();
    for (const key of sounding) output.send([0x80 | (key >> 8), key & 0xff, 0]);
    sounding.clear();
  };
}

/**
 * Record the notes an engine plays as a Standard MIDI File (type 1: a tempo track and a track per
 * layer). const rec = recordMidi(engine); … rec.stop(); rec.toFile() → ArrayBuffer. Note times are
 * exact in seconds; the tempo map follows the engine's tempo, so bars line up as closely as they can.
 */
function recordMidi(engine, options = {}) {
  const events = [], tempos = [[0, engine.state.tempo || 50]];
  let t0 = null;
  const offT = engine.on('tempo', (e) => tempos.push([e.time, e.tempo]));
  const stopNotes = midiNotes(engine, (t, status, note, v) => { if (t0 == null) t0 = engine.context ? Math.min(t, engine.context.currentTime) : t; events.push([t, status, note, v]); }, options);
  const rec = {
    stop() { offT(); stopNotes(); return rec; },
    get notes() { return events.filter((e) => (e[1] & 0xf0) === 0x90).length; },
    toFile() { return smf(events, tempos, t0 ?? 0, options); },
  };
  return rec;
}

/** render() with the notes recorded: resolves with { buffer, midi } (midi an ArrayBuffer, a .mid file). */
async function renderMidi(opts = {}) {
  const { channels, setup, ...rest } = opts;
  let rec = null;
  const buffer = await render({ ...rest, setup: (e) => { rec = recordMidi(e, { channels }); if (setup) setup(e); } });
  rec.stop();
  return { buffer, midi: rec.toFile() };
}

function smf(events, tempos, t0, options) {
  const PPQ = 480, names = Object.fromEntries(Object.entries({ ...MIDI_CHANNELS, ...(options.channels || {}) }).map(([k, c]) => [c, k]));
  // the tempo map, in seconds from the start: [time, quarter notes a minute]
  const map = tempos.map(([t, bpm]) => [Math.max(0, t - t0), bpm]).sort((a, b) => a[0] - b[0]);
  const ticks = (sec) => {
    let tk = 0, at = 0, bpm = map[0][1];
    for (const [t, b] of map) { if (t >= sec) break; tk += (t - at) * bpm / 60 * PPQ; at = t; bpm = b; }
    return Math.round(tk + (sec - at) * bpm / 60 * PPQ);
  };
  const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
  const track = (evs) => { // evs: [tick, bytes], sorted
    const out = []; let last = 0;
    for (const [tk, bytes] of evs) { out.push(...vlq(Math.max(0, tk - last)), ...bytes); last = Math.max(last, tk); }
    out.push(0, 0xff, 0x2f, 0);
    return [0x4d, 0x54, 0x72, 0x6b, (out.length >>> 24) & 255, (out.length >>> 16) & 255, (out.length >>> 8) & 255, out.length & 255, ...out];
  };
  const text = (type, str) => { const b = [...new TextEncoder().encode(str)]; return [0xff, type, ...vlq(b.length), ...b]; };
  const tempoTrack = [[0, text(0x03, 'Hush Engine')], ...map.map(([t, bpm]) => { const us = Math.round(60e6 / bpm); return [ticks(t), [0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255]]; })];
  const byCh = {};
  // offs before ons at the same tick, so a repeated note isn't cut off at its start
  const sorted = events.map((e, i) => [ticks(Math.max(0, e[0] - t0)), e, i]).sort((a, b) => a[0] - b[0] || ((a[1][1] & 0xf0) === 0x90) - ((b[1][1] & 0xf0) === 0x90) || a[2] - b[2]);
  for (const [tk, [, status, note, v]] of sorted) {
    const c = (status & 0x0f) + 1;
    (byCh[c] ||= [[0, text(0x03, names[c] || `channel ${c}`)]]).push([tk, [status, note, v]]);
  }
  const tracks = [tempoTrack, ...Object.keys(byCh).sort((a, b) => a - b).map((c) => byCh[c])];
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >> 8) & 255, PPQ & 255];
  return new Uint8Array([...head, ...tracks.flatMap(track)]).buffer;
}



const HushEngine = { create, simple, render, renderWav, renderStems, renderStemsWav, renderMidi, recordMidi, midiOut, MIDI_CHANNELS, toWav, SOUNDS, HARMONIES, PROGRESSIONS, THEMES, definePlace, modulationPath, longestRepeat, PRESETS, SCALES, METERS, FORM_KINDS, STYLES, ROOMS, STINGERS, DEFAULT_SAMPLES, LAYERS, NOTE_NAMES, TEMPO_RANGE, VERSION };
if (typeof module !== 'undefined' && module.exports) module.exports = HushEngine;
global.HushEngine = HushEngine;
})(typeof window !== 'undefined' ? window : globalThis);
