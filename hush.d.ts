// Type definitions for Hush Engine 0.4

export type ModeName = 'lydian' | 'ionian' | 'mixolydian' | 'dorian' | 'aeolian' | 'majpenta' | 'minpenta';
export type NoteName = 'C' | 'C#' | 'Db' | 'D' | 'D#' | 'Eb' | 'E' | 'F' | 'F#' | 'Gb' | 'G' | 'G#' | 'Ab' | 'A' | 'A#' | 'Bb' | 'B';
export type Layer = 'drone' | 'pad' | 'bells' | 'wind' | 'motion' | 'blips' | 'pulse' | 'texture';
export type StyleName = 'glass' | 'felt' | 'tape' | 'choir' | 'chime' | 'deep' | 'pulse' | 'kalimba' | 'harp' | 'vibes' | 'cathedral' | 'crystal';
export type StingerName = 'discover' | 'arrive' | 'success' | 'reward' | 'danger' | 'fail';
export type RoomName = 'chamber' | 'hall' | 'cathedral' | 'cave' | 'space';
export type InstrumentName = 'piano' | 'kalimba' | 'vibes' | 'bowedvibes' | 'harp' | 'glasses' | 'organ' | 'chimes';

/** A place: its key and character. Numbers are 0–1 unless noted. */
export interface Place {
  name?: string;
  /** The key: a note name, or semitones above C (0–11). Default 'D'. */
  root?: NoteName | number;
  /** A built-in mode, or your own scale as semitones above the root (must include 0). Default 'dorian'. */
  mode?: ModeName | number[];
  /** Muffled (0) to glassy (1). Default 0.45. */
  bright?: number;
  /** How busy the melody is. Default 0.25. */
  density?: number;
  /** How much wind. Default 0.35. */
  noise?: number;
  /** How much reverb. Default 0.85. */
  space?: number;
  /** Beats per minute, 30–120. Default 50. */
  tempo?: number;
  /** The instruments. Default 'glass'. */
  style?: StyleName;
  /** The reverb's space. Default: the style's, or 'hall'. */
  room?: RoomName;
  /** A leitmotif: up to 8 scale degrees (0 is home), or true for one made from the place's name. */
  motif?: number[] | true;
}

export interface Scene {
  place: string;
  /** -1 (warmer, darker) to 1 (brighter). */
  tint: number;
  /** Something is travelling: brings in a low hum. */
  motion: boolean;
  /** Up close: brings in faint beacons. */
  near: boolean;
}

export interface Mood {
  key?: NoteName | number | null;
  mode?: ModeName | number[] | null;
  style?: StyleName | null;
  room?: RoomName | null;
  bright?: number | null;
  density?: number | null;
  noise?: number | null;
  space?: number | null;
  tempo?: number | null;
}

export interface Options {
  /** Same seed and same calls give the same music. */
  seed?: number;
  places?: Record<string, Place>;
  /** Starting place id. Default: the first. */
  place?: string;
  /** 0–1. Default 0.5. */
  volume?: number;
  mix?: Partial<Record<Layer, number>>;
  /** Play inside your own AudioContext. */
  context?: BaseAudioContext;
  /** Connect to your own node, e.g. a music bus. Default: context.destination. */
  destination?: AudioNode;
  /** false: call update() from your game loop instead of the built-in timer. Default true. */
  autoUpdate?: boolean;
  /** Seconds a new scene must hold before the music follows. Default 2.5. */
  settle?: number;
  /** Minimum seconds between scene changes. Default 4. */
  minGap?: number;
  /** Seconds between the one-note steps of a key or mode change. Default 3. */
  keyStep?: number;
  /** 'low' for lighter instruments and fewer voices on weak devices; 'auto' (default) picks from the device. */
  quality?: 'high' | 'low' | 'auto';
  /** Most melody notes ringing at once; the oldest fades to make room. Default 16 (6 on 'low'). */
  maxVoices?: number;
  /** false: use a page timer instead of a tiny Web Worker as the clock. Default true. */
  worker?: boolean;
  /** false: leave the page's audio session alone. By default iOS 16.4+ is set to 'playback'. */
  audioSession?: boolean;
  /** Where the sampled instruments live (default DEFAULT_SAMPLES), false for synth only, or your own loader. */
  samples?: string | false | { baseUrl?: string; fetch?: (url: string) => Promise<{ ok: boolean; status?: number; json(): Promise<any>; arrayBuffer(): Promise<ArrayBuffer> }> };
}

export interface State {
  key: string;
  mode: string;
  tempo: number;
  style: StyleName;
  room: RoomName;
  /** Loading state of each sampled instrument asked for so far. */
  samples: Partial<Record<InstrumentName, 'loading' | 'ready' | 'failed' | 'off'>>;
  target: { key: string; mode: string; tempo: number; style: StyleName; room: RoomName; bright: number; density: number; noise: number; space: number };
  stepsToGo: number;
  waiting: boolean;
  section: 'A' | 'B' | 'C';
  bar: number;
  /** Scale degree of the current pad chord (0 is home). */
  chord: number;
  quality: 'high' | 'low';
  /** What keeps time: a Web Worker, a page timer, or your own update() calls. */
  clock: 'worker' | 'timer' | 'manual';
  intensity: number;
  /** The level the music is ducked to (1 is not ducked). */
  duck: number;
}

export interface Events {
  change: { description: string; target: string; scene: Scene; from: string; steps: number; time: number };
  key: { time: number; from: string; to: string; remaining: number };
  tempo: { time: number; tempo: number };
  section: { time: number; section: 'A' | 'B' | 'C'; phrase: number };
  phrase: { time: number; section: 'A' | 'B' | 'C'; phrase: number; answer: boolean; played: boolean; degrees: number[]; motif?: boolean };
  chord: { time: number; notes: number[]; duration: number; degree: number };
  bell: { time: number; note: number; level: number; pan: number; instrument: 'bell' | 'piano' | 'whistle' | 'gamelan' | InstrumentName };
  room: { time: number; room: RoomName };
  load: { instrument: InstrumentName };
  skip: { time: number; steps: number };
  intensity: { time: number; intensity: number };
  stinger: { time: number; name: StingerName | 'custom'; degrees: number[] };
  motif: { time: number; place: string; degrees: number[] };
  duck: { time: number; level: number };
  loaderror: { instrument: InstrumentName; error: string };
  pulse: { time: number; note: number };
  drone: { time: number; notes: number[] };
  blip: { time: number };
  start: { time: number };
  stop: { time: number };
}

export interface Engine {
  /** Tension from 0 (calm) to 1 (full), easing there over `ramp` seconds (default 2). */
  setIntensity(value: number, options?: { ramp?: number }): number;
  readonly intensity: number;
  /** A short cue in key, on the current instrument, from the next beat. Returns the audio time it starts. */
  stinger(name: StingerName | number[], options?: { when?: 'beat' | 'now'; spacing?: number; level?: number }): number | null;
  /** Play a leitmotif as the next phrase: the current place's own, or the scale degrees given. */
  quote(motif?: number[]): number[];
  /** Dip the music, e.g. under dialogue: duck(0.35), then duck(false). */
  duck(level?: number | boolean, options?: { attack?: number; release?: number }): void;
  /** Duck automatically while a node (e.g. a dialogue bus) carries sound; duckFrom(null) stops. */
  duckFrom(node: AudioNode | null, options?: { threshold?: number; level?: number; attack?: number; release?: number; hold?: number }): void;
  /** Load the sampled instruments for some styles (default: the current one). Resolves with their loading states. */
  preload(styles?: StyleName | StyleName[]): Promise<State['samples']>;
  start(): void;
  stop(): void;
  /** Schedule ahead. update(seconds) schedules that far in one go (e.g. a whole offline render). */
  update(seconds?: number): void;
  setScene(scene: Partial<Scene>): boolean;
  setPlace(place: string): boolean;
  setMood(mood: Mood, options?: { settle?: number }): boolean;
  clearMood(): boolean;
  addPlace(id: string, place: Place): Engine;
  setVolume(volume: number): void;
  setMix(levels: Partial<Record<Layer, number>>): void;
  on<E extends keyof Events>(event: E, fn: (data: Events[E]) => void): () => void;
  off<E extends keyof Events>(event: E, fn: (data: Events[E]) => void): void;
  analyser(): AnalyserNode | null;
  describe(): string;
  dispose(): void;
  readonly state: State;
  readonly stats: { voices: number; maxVoices: number; stolen: number; skipped: number; padVoices: number; listeners: number; scheduledAhead: number; lastTick: number };
  readonly output: AudioNode | null;
  readonly context: BaseAudioContext | null;
  readonly playing: boolean;
  readonly scene: Scene;
  readonly mood: Mood;
  readonly pending: Scene | null;
  readonly places: Record<string, Required<Omit<Place, 'mode' | 'root'>> & { id: string; root: number; scale: number[]; mode: string; modeName: string }>;
  readonly mix: Record<Layer, number>;
}

export interface PathStep { root: number; mode: string; scale: number[] }

export function create(options?: Options): Engine;
export function definePlace(id: string, place: Place): Required<Omit<Place, 'mode' | 'root'>> & { id: string; root: number; scale: number[]; mode: string; modeName: string };
export function modulationPath(from: PathStep, to: PathStep): PathStep[];
export const PRESETS: Record<'hush' | 'chartedDark', Record<string, Place>>;
export const SCALES: Record<ModeName, number[]>;
export interface Style { lead: 'bell' | 'piano' | 'whistle' | 'gamelan'; pad: 'saw' | 'organ' | 'choir' | 'dark'; leadSample?: InstrumentName; padSample?: InstrumentName; room?: RoomName; gain: number; drone: number; padLevel: number; leadLevel: number; density: number; octave: number; echo: number; tone: number; wow: number; crackle: number; arp: number }
export const STYLES: Record<StyleName, Style>;
export const ROOMS: Record<RoomName, { secs: number; damp: number; pre: number; early: number }>;
export const DEFAULT_SAMPLES: string;
export const STINGERS: Record<StingerName, { deg(L: number): number[]; spacing: number; level: number; home?: boolean; octave?: number }>;
export const LAYERS: Layer[];
export const NOTE_NAMES: string[];
export const TEMPO_RANGE: [number, number];
export const VERSION: string;

declare const HushEngine: {
  create: typeof create; definePlace: typeof definePlace; modulationPath: typeof modulationPath;
  PRESETS: typeof PRESETS; SCALES: typeof SCALES; STYLES: typeof STYLES; ROOMS: typeof ROOMS; STINGERS: typeof STINGERS; DEFAULT_SAMPLES: string; LAYERS: typeof LAYERS; NOTE_NAMES: typeof NOTE_NAMES; TEMPO_RANGE: typeof TEMPO_RANGE; VERSION: string;
};
export default HushEngine;
