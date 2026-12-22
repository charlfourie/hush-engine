// Type definitions for Hush Engine 1.4.0, for require() and the HushEngine global.
// Written by build.mjs from hush.d.mts: edit that file instead.

export = HushEngine;
export as namespace HushEngine;

declare namespace HushEngine {
  export type ModeName = 'lydian' | 'ionian' | 'mixolydian' | 'dorian' | 'aeolian' | 'majpenta' | 'minpenta';
  export type NoteName = 'C' | 'C#' | 'Db' | 'D' | 'D#' | 'Eb' | 'E' | 'F' | 'F#' | 'Gb' | 'G' | 'G#' | 'Ab' | 'A' | 'A#' | 'Bb' | 'B';
  export type Layer = 'drone' | 'pad' | 'bells' | 'wind' | 'motion' | 'blips' | 'pulse' | 'texture' | 'loops' | 'overtones';
  export type StyleName = 'glass' | 'felt' | 'tape' | 'choir' | 'chime' | 'deep' | 'pulse' | 'kalimba' | 'harp' | 'vibes' | 'cathedral' | 'crystal' | 'nocturne' | 'airports';
  export type StingerName = 'discover' | 'arrive' | 'success' | 'reward' | 'danger' | 'fail' | 'pickup' | 'levelup' | 'secret';
  /** Cue names: every stinger, and the nouns people reach for first. */
  export type CueName = StingerName | 'discovery' | 'arrival' | 'failure' | 'item' | 'level-up';
  /** When a cue or transition starts: at once, or on the next beat, bar or phrase. */
  export type CueTime = 'now' | 'beat' | 'bar' | 'phrase';
  export interface CueOptions {
    /** Default 'beat'. */
    at?: CueTime;
    /** Play over the chord sounding (default for cues that don't land home) or over home. */
    over?: 'chord' | 'home';
    /** Eighth notes between its notes. */
    spacing?: number;
    /** 0–2, default 1. */
    level?: number;
  }
  export interface TransitionOptions {
    /** Default 'bar'. */
    at?: CueTime;
    /** An audio time: wait for the first such boundary from then on, to plan a change ahead. */
    after?: number;
    /** Seconds for the whole key journey (default 3 s a step). */
    over?: number;
    /** A cue to play when the new key lands; true for 'arrive'. */
    cue?: CueName | number[] | true;
    cueOptions?: CueOptions;
    /** setMood fields to change on the way; null hands every field back to the place. */
    mood?: Mood | null;
  }
  export type RoomName = 'chamber' | 'hall' | 'cathedral' | 'cave' | 'space';
  /** 'plain': the chords every version to 0.6 played. 'colour': progressions, borrowed chords, open voicings with 6ths, 7ths and 9ths, suspensions and a moving pedal. */
  export type Harmony = 'plain' | 'colour';
  export type ProgressionName = 'royal' | 'walk' | 'fifths' | 'cadence' | 'plagal' | 'float' | 'lift' | 'backdoor' | 'twoOfUs';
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
    /** How much of the tape-loop layer, 0–1. Default: the style's (0, or 1 for 'airports'). */
    loops?: number;
    /** How loud the harmonic voice is, 0–1: a line sung in the drone's upper harmonics. Default: the style's (0; 0.8 for 'deep', 0.5 for 'choir'). */
    overtones?: number;
    /** 'beat': echoes timed to the tempo; 'free': long tape echoes that drift against it. Default: the style's. */
    echoes?: 'beat' | 'free';
    /** Polymeter: the melody cell repeats every this many eighth notes (5–15), against the phrase. 0 is off. */
    cycle?: number;
    /** Beats in a bar: 3, 4 or 5 ('3/4', '4/4', '5/4' too). Changes wait for the next phrase. Default: create()'s, or 4. */
    meter?: Meter | MeterName;
    /** Deep composer: 'journey' (sections heading for cadences) or 'moments' (still states, no cadences). Changes wait for the next section. Default: create()'s, or 'journey'. */
    form?: FormKind;
    /** How often a whole section rests, 0–1. Default 0. */
    breath?: number;
    /** Stereo width, 0 (mono) to 2 (very wide). Default 1. */
    width?: number;
    /** How much the slow weather moves light, reverb and width, 0–1. Default 0.5. */
    weather?: number;
    /** The harmony ('color' is accepted too). Default: create()'s harmony, or 'plain'. */
    harmony?: Harmony | 'color';
    /** true for the style's theme (THEMES), stated, fragmented and varied through the form; or your own. Default: create()'s, or false. */
    theme?: boolean | Theme;
    /** How far the mood rises and falls on its own in slow arcs, 0–1. Default: create()'s, or 0. */
    arc?: number;
    /** 0–1: even, soft dynamics for sleep and quiet listening (no note much louder than the rest, softer high notes, attacks, accents and cues). Default: create()'s, or 0. */
    gentle?: number;
    /** Plug-in settings in this place: { drone: { drive: 0.9 } }, or { drone: false } to silence one here. Clamped to each parameter's range. */
    plugins?: Record<string, Record<string, number> | false>;
  }

  /** A theme: a head (question) and a tail (answer), each 2–8 [eighth-note position 0–15, scale degree] pairs. */
  export interface Theme { head: [number, number][]; tail: [number, number][] }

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
    loops?: number | null;
    overtones?: number | null;
    echoes?: 'beat' | 'free' | null;
    cycle?: number | null;
    meter?: Meter | MeterName | null;
    form?: FormKind | null;
    breath?: number | null;
    width?: number | null;
    weather?: number | null;
    harmony?: Harmony | 'color' | null;
    theme?: boolean | Theme | null;
    arc?: number | null;
    /** 0–1: even, soft dynamics for sleep and quiet listening (no note much louder than the rest, softer high notes, attacks, accents and cues). Default: create()'s, or 0. */
    gentle?: number | null;
  }

  export type Composer = 'deep' | 'classic';
  /** What a section does in the deep composer's form. */
  export type SectionRole = 'intro' | 'statement' | 'contrast' | 'swell' | 'breakdown' | 'return' | 'coda' | 'moment';
  /** The kind of form the deep composer writes: a journey heading for cadences, or moments (still states with no cadences, for sleep, focus and long listening). */
  export type FormKind = 'journey' | 'moments';
  export type Cadence = 'authentic' | 'plagal' | 'half' | 'deceptive';

  export interface Options {
    /** Same seed and same calls give the same music. Each seed is also its own composer, with its own favourite rhythms, intervals, swing, cadences and forms. */
    seed?: number;
    /** 'deep' (default): motifs it remembers and brings back changed, harmony that plans its cadences, a form of sections with roles, voices that answer each other, timbre that follows the tension, density and stereo awareness, and humanised time. 'classic': exactly the notes 0.9 played. */
    composer?: Composer;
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
    /** How much the motifs move on after each full form, 0–1. Default 0.3; 0 keeps them all session. */
    drift?: number;
    /** 2–8 tape-loop lengths in seconds (1–120 each). Default: chosen from the seed, no two in a simple ratio. */
    loopLengths?: number[];
    /** Seconds over which the layers come in on the first start, drone first. Default 0. */
    unfold?: number;
    /** 'plain' (default) or 'colour'; a place or setMood() can choose its own. */
    harmony?: Harmony | 'color';
    /** Themes for every place that doesn't choose: true for each style's own, or one of yours. Default false. */
    theme?: boolean | Theme;
    /** Slow arcs of mood for every place that doesn't choose, 0–1. Default 0. */
    arc?: number;
    /** 0–1: even, soft dynamics for sleep and quiet listening (no note much louder than the rest, softer high notes, attacks, accents and cues). Default: create()'s, or 0. */
    gentle?: number;
    /** Beats in a bar for every place that doesn't choose: 3, 4 (default) or 5. */
    meter?: Meter | MeterName;
    /** Only this layer or plug-in is heard; every decision is made as in the full mix (renderStems() uses it). */
    solo?: Layer | string;
    /** false: the compressor and limiter are left flat, so solo renders add up (renderStems() uses it). Nothing then stops clipping. */
    dynamics?: boolean;
    /** Plug-ins to add: instruments or effects that follow the music (see Plugin). Each one's level can be set in mix by its id. */
    plugins?: Plugin[];
    /** The deep composer's form for every place that doesn't choose: 'journey' (default) or 'moments'. */
    form?: FormKind;
    /** The layer budget: how many layers may sound at once before the least heard step back to a third (levels only, never notes). Default 5; 0 is no limit. */
    budget?: number;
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
    target: { key: string; mode: string; tempo: number; style: StyleName; room: RoomName; bright: number; density: number; noise: number; space: number; loops: number; overtones: number; echoes: 'beat' | 'free'; cycle: number; breath: number; width: number; weather: number; harmony: Harmony; theme: boolean; arc: number; meter: Meter; gentle: number; form: FormKind };
    /** A setMood(…, { over }) glide in progress: where its fields are going, how far along (0–1), and the audio time it ends. */
    glide: { fields: Partial<Record<'bright' | 'density' | 'noise' | 'space' | 'tempo' | 'loops' | 'overtones' | 'breath' | 'width' | 'weather' | 'arc' | 'gentle', number>>; progress: number; ends: number } | null;
    /** The melody is resting for this section. */
    resting: boolean;
    /** The harmonic voice: which harmonic of the drone's root it sings, and its pitch as a MIDI number (not a whole one: harmonics are in just intonation). */
    overtone: { harmonic: number; note: number };
    /** How many times the motifs have drifted. */
    drifts: number;
    /** The echoes sounding now. */
    echoes: 'beat' | 'free';
    /** Where the weather's walk is, -1 to 1. */
    weather: number;
    width: number;
    /** The layers are still coming in. */
    unfolding: boolean;
    stepsToGo: number;
    waiting: boolean;
    /** A transition waiting for its boundary, or travelling through the keys; null otherwise. */
    transition: { stage: 'waiting'; to: string; at: CueTime } | { stage: 'travelling'; from: string; to: string } | null;
    section: 'A' | 'B' | 'C';
    bar: number;
    /** The time signature the music is in now; a change waits for the next phrase. */
    meter: MeterName;
    /** Scale degree of the current pad chord (0 is home). */
    chord: number;
    /** The current chord as a Roman numeral over home, e.g. 'IVmaj9', '♭VIadd9', 'vi7/3' (colour harmony). */
    chordName: string;
    harmony: Harmony;
    /** Where the mood's slow arc is, and how much it adds to the intensity. */
    arc: { stage: 'off' | 'calm' | 'building' | 'peak' | 'release'; value: number };
    quality: 'high' | 'low';
    /** What keeps time: a Web Worker, a page timer, or your own update() calls. */
    clock: 'worker' | 'timer' | 'manual';
    intensity: number;
    /** The level the music is ducked to (1 is not ducked). */
    duck: number;
    composer: Composer;
    /** Deep composer: where the form is (section n of `of`, phrase n of `phrases`, form `number`) and the cadence the section is heading for. */
    form: { role: SectionRole; section: number; of: number; phrase: number; phrases: number; number: number; kind: FormKind; cadence: Cadence | null } | null;
    /** The layers sounding now, most heard first, the ones stepped back to keep within the budget, and the budget. */
    layers: { sounding: Layer[]; back: Layer[]; budget: number };
    /** Deep composer: the music's own tension, 0–1, from the form and the chord; the timbre follows it. */
    tension: number | null;
    /** Deep composer: how unpredictable the melody's phrase shapes have been (bits, over the last 8 phrases; 0 is one shape over and over, 3 all different) and what the section wants. The music steers towards it. Null until 8 phrases have played. */
    entropy: { now: number; want: number } | null;
    /** Deep composer: this seed's personality (read only; it comes from the seed). */
    persona: { swing: number; rubato: number; adventure: number; answer: number; space: number; form: string } | null;
  }

  export interface Events {
    change: { description: string; target: string; scene: Scene; from: string; steps: number; time: number };
    key: { time: number; from: string; to: string; remaining: number };
    tempo: { time: number; tempo: number };
    /** With the deep composer, `role` is what the section does in the form. */
    section: { time: number; section: 'A' | 'B' | 'C'; phrase: number; rest: boolean; role?: SectionRole };
    /** With the deep composer: the section's role, a remembered cell brought back changed (`recall`), and the other voices that join the melody (`voices`). `degrees` is the melody alone. */
    phrase: { time: number; section: 'A' | 'B' | 'C'; phrase: number; answer: boolean; played: boolean; degrees: number[]; motif?: boolean; rest?: boolean; theme?: 'statement' | 'varied' | 'sequence' | 'inverted' | 'augmented'; role?: SectionRole; recall?: 'transposed' | 'augmented' | 'fragment' | 'retrograde' | 'inverted'; voices?: ('answer' | 'counter')[] };
    /** The deep composer starts a new form: its sections, in order. */
    /** `tilt: 'storm'` when striking moments in the form before (deceptive cadences, phrases thrown up an octave) made this one stormier. */
    form: { time: number; form: number; kind: FormKind; sections: { role: SectionRole; section: 'A' | 'B' | 'C'; phrases: number }[]; tilt?: 'storm' };
    meter: { time: number; meter: MeterName; beats: Meter };
    arc: { time: number; stage: 'off' | 'calm' | 'building' | 'peak' | 'release'; level: number; seconds?: number };
    /** The harmonic voice moved to another harmonic of the drone's root. */
    overtone: { time: number; harmonic: number; note: number; frequency: number };
    loop: { time: number; voice: number; note: number; period: number; slow: boolean };
    swell: { time: number; note: number };
    /** A setMood(…, { over }) glide has arrived. */
    glide: { time: number; done: true; fields: string[] };
    weather: { time: number; value: number; amount: number };
    drift: { time: number; cycle: number; changed: { letter: string; how: 'note' | 'beat' | 'new' }[] };
    /** The chord's name (colour harmony, or the deep composer), its bass, and with colour harmony whether it is borrowed from outside the key, the progression it belongs to, and a suspension and the note it resolves to; with the deep composer, the cadence a section ends on. */
    chord: { time: number; notes: number[]; duration: number; degree: number; name?: string; bass?: number; colour?: boolean; progression?: string | null; sus?: { note: number; resolves: number; at: number }; cadence?: Cadence };
    bell: { time: number; note: number; level: number; pan: number; instrument: 'bell' | 'piano' | 'whistle' | 'gamelan' | InstrumentName };
    room: { time: number; room: RoomName };
    /** A sampled instrument, or a plug-in, has loaded. */
    load: { instrument?: InstrumentName; plugin?: string };
    skip: { time: number; steps: number };
    intensity: { time: number; intensity: number };
    stinger: { time: number; name: StingerName | 'custom'; degrees: number[] };
    cue: { time: number; end: number; name: StingerName | 'custom'; degrees: number[]; notes: number[]; at: CueTime };
    transition: { stage: 'start' | 'arrive'; time: number; from: string; to: string; steps?: number; at?: CueTime; cue?: number };
    motif: { time: number; place: string; degrees: number[] };
    duck: { time: number; level: number };
    loaderror: { instrument?: InstrumentName; plugin?: string; error: string };
    /** The harmony as numbers, with every chord, every key step and at start: what plug-ins follow. */
    harmony: HarmonyNow;
    pulse: { time: number; note: number };
    drone: { time: number; notes: number[] };
    blip: { time: number };
    start: { time: number };
    stop: { time: number };
  }

  export interface Loop { period: number; degree: number; pan: number; plays: number; next: number }

  /** The harmony as numbers: pitch classes, 0 = C. */
  export interface HarmonyNow {
    time: number;
    reason: 'chord' | 'key' | 'start';
    /** The key sounding: root, mode id (or a custom scale's semitones joined), its display name, and the pitch classes in key. */
    key: { root: number; name: string; mode: string; modeName: string; scale: number[] };
    /** The chord: its root, scale degree over home, its pitch classes, and its name when the composer gives one. */
    chord: { root: number; degree: number; tones: number[]; name: string | null; duration?: number };
  }

  /** What a plug-in is handed when it is set up. */
  export interface PluginHost {
    id: string;
    context: BaseAudioContext;
    /** Connect your sound here: a bus into Hush's mix, so volume, ducking, fades and the limiter apply. */
    output: AudioNode;
    seed: number;
    /** The plug-in's own seeded random stream, 0–1. */
    random: () => number;
    readonly params: Record<string, number>;
    readonly harmony: HarmonyNow | null;
    readonly playing: boolean;
    readonly state: State;
    /** Listen to an engine event; removed for you when the engine is disposed. */
    on<E extends keyof Events>(event: E, fn: (data: Events[E]) => void): () => void;
    mtof(midi: number): number;
    NOTE_NAMES: string[];
  }

  export interface PluginInstance {
    /** Parameters that changed, already clamped, and the audio time they change at. */
    set?(changes: Record<string, number>, time: number): void;
    start?(time: number): void;
    stop?(time: number): void;
    dispose?(): void;
  }

  /** An instrument or effect that follows the music. A plain object, so a tool can list it and draw its controls. */
  export interface Plugin {
    /** Lower case letters, digits and dashes; also its name in setMix() and in a place's plugins. */
    id: string;
    name?: string;
    params?: Record<string, { value?: number; min?: number; max?: number; label?: string }>;
    /** How much of it goes to Hush's own reverb and echoes, 0–1. Default 0: it brings its own. */
    room?: number;
    echo?: number;
    setup(host: PluginHost): PluginInstance | void | Promise<PluginInstance | void>;
  }

  export interface PluginInfo {
    id: string; name: string; state: 'waiting' | 'loading' | 'ready' | 'failed'; error?: string;
    params: Record<string, number>;
    ranges: Record<string, { min: number; max: number; value: number; label?: string }>;
    level: number;
  }

  export interface StartOptions {
    /** Seconds over which the layers come in, drone first. Default: create()'s on the first start, otherwise 0. */
    unfold?: number;
    /** First start only: join the music this many seconds in, with the notes someone there from the beginning would hear. */
    from?: number;
    /** With `from`: calls made on the way, [seconds into the music, (engine, that moment on the audio clock) => {}]. */
    timeline?: [number, (engine: Engine, time: number) => void][];
    /** With `from`: also send the events of the last so many seconds, their times in the past. Default 0. */
    history?: number;
  }

  export interface Engine {
    /** How much the motifs move on after each full form, 0–1, from the next form. */
    setDrift(value: number): number;
    readonly drift: number;
    /** Retime the tape loops: 2–8 lengths in seconds, or null for lengths from the seed. Given lengths start together. */
    setLoopLengths(lengths: number[] | null): Loop[];
    readonly loops: Loop[];
    /** Tension from 0 (calm) to 1 (full), easing there over `ramp` seconds (default 2). */
    setIntensity(value: number, options?: { ramp?: number }): number;
    readonly intensity: number;
    /** A short cue in key, on the current instrument, from the next beat. Returns the audio time it starts. */
    stinger(name: StingerName | number[], options?: { when?: 'beat' | 'now'; spacing?: number; level?: number }): number | null;
    /** A cue for a game moment, in key, over the chord sounding, from the next beat. Never changes the music after it. Returns the audio time it starts. */
    cue(name: CueName | number[], options?: CueOptions): number | null;
    /** Travel to a place (null: stay) on the next bar, through the keys between over `over` seconds, with a cue when the key lands. */
    transition(place: string | null, options?: TransitionOptions): Engine;
    /** Play a leitmotif as the next phrase: the current place's own, or the scale degrees given. */
    quote(motif?: number[]): number[];
    /** Dip the music, e.g. under dialogue: duck(0.35), then duck(false). */
    duck(level?: number | boolean, options?: { attack?: number; release?: number }): void;
    /** Duck automatically while a node (e.g. a dialogue bus) carries sound; duckFrom(null) stops. */
    duckFrom(node: AudioNode | null, options?: { threshold?: number; level?: number; attack?: number; release?: number; hold?: number }): void;
    /** Load the sampled instruments for some styles (default: the current one). Resolves with their loading states. */
    preload(styles?: StyleName | StyleName[]): Promise<State['samples']>;
    /** Fade in, or unfold layer by layer over `unfold` seconds. Call from a user gesture. */
    start(options?: StartOptions): void;
    stop(): void;
    /** Schedule ahead. update(seconds) schedules that far in one go (e.g. a whole offline render). */
    update(seconds?: number): void;
    setScene(scene: Partial<Scene>): boolean;
    setPlace(place: string): boolean;
    /** options.over: seconds to glide the number fields there, a step every 2 s on the audio clock (e.g. a 45-minute wind-down). */
    setMood(mood: Mood, options?: { settle?: number; over?: number }): boolean;
    clearMood(): boolean;
    addPlace(id: string, place: Place): Engine;
    /** options.over: seconds to get there on a smooth curve (e.g. a five-minute fade). */
    setVolume(volume: number, options?: { over?: number }): void;
    setMix(levels: Partial<Record<Layer, number>> & Record<string, number>): void;
    /** Add a plug-in, or name one already added. Resolves with its instance once loaded (at the first start() or preload()), or null if it failed. */
    use(plugin: Plugin | string): Promise<PluginInstance | null>;
    /** Set a plug-in's parameters by hand; null hands one back to the place. Returns them all. */
    setParams(id: string, values: Record<string, number | null>): Record<string, number>;
    readonly plugins: PluginInfo[];
    /** The latest harmony as numbers, or null before the first. */
    readonly harmony: HarmonyNow | null;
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
    readonly mix: Record<Layer, number> & Record<string, number>;
  }

  export interface PathStep { root: number; mode: string; scale: number[] }

  export function create(options?: Options): Engine;
  export function definePlace(id: string, place: Place): Required<Omit<Place, 'mode' | 'root'>> & { id: string; root: number; scale: number[]; mode: string; modeName: string };
  export function modulationPath(from: PathStep, to: PathStep): PathStep[];
  /** The longest run that occurs twice in a sequence, and where: length 0 if nothing repeats. */
  export function longestRepeat(seq: ArrayLike<unknown> | Iterable<unknown>): { length: number; first: number; second: number };
  export const PRESETS: {
    hush: Record<string, Place>;
    /** @deprecated Moved to `examples/charted-dark.mjs`; leaves `PRESETS` in 0.8. */
    chartedDark: Record<string, Place>;
  };
  export const SCALES: Record<ModeName, number[]>;
  export interface Style { lead: 'bell' | 'piano' | 'whistle' | 'gamelan'; pad: 'saw' | 'organ' | 'choir' | 'hum' | 'dark'; leadSample?: InstrumentName; padSample?: InstrumentName; loopSample?: InstrumentName; loops: number; overtones: number; echoes: 'beat' | 'free'; reverse: number; slow: number; room?: RoomName; gain: number; drone: number; padLevel: number; leadLevel: number; density: number; octave: number; echo: number; tone: number; wow: number; crackle: number; arp: number }
  export const STYLES: Record<StyleName, Style>;
  export const ROOMS: Record<RoomName, { secs: number; damp: number; pre: number; early: number }>;
  export const DEFAULT_SAMPLES: string;
  export const STINGERS: Record<StingerName, { deg(L: number): number[]; spacing: number; level: number; home?: boolean; octave?: number }>;
  export const LAYERS: Layer[];
  export const NOTE_NAMES: string[];
  export const TEMPO_RANGE: [number, number];
  export const VERSION: string;
  export const HARMONIES: Harmony[];
  export type Meter = 3 | 4 | 5;
  export type MeterName = '3/4' | '4/4' | '5/4';
  export const METERS: Meter[];
  export const FORM_KINDS: FormKind[];
  export const THEMES: Partial<Record<StyleName, Theme>>;
  export const PROGRESSIONS: Record<ProgressionName, { name: string; degrees?: number[]; colour?: { major: [number, string][]; minor: [number, string][] } }>;

  export type SoundName = 'piano' | 'harp' | 'glass' | 'choir' | 'crystal' | 'deep';
  /** Simple mode's sounds: each a ready-made place with its own instruments, key, tempo and room. */
  export const SOUNDS: Record<SoundName, Place>;

  /** Simple mode: a few controls over the whole engine. */
  export interface Simple {
    /** Start playing. Call from a user gesture. */
    play(): Simple;
    stop(): Simple;
    /** Play if stopped, stop if playing. Returns whether it is now playing. */
    toggle(): boolean;
    /** Switch to a sound, gliding there. With no argument, the current sound. */
    sound(name?: SoundName, options?: TransitionOptions): SoundName;
    /** A short cue in key for a game moment, on the next beat. */
    cue(name: CueName | number[], options?: CueOptions): number | null;
    /** The next sound in the list, round to the first again. */
    next(): SoundName;
    /** 0 calm to 1 lively, easing there over a couple of seconds. With no argument, the current mood. */
    mood(value?: number): number;
    /** 0–1. With no argument, the current volume. */
    volume(value?: number): number;
    /** Every sound's name, in order. */
    readonly sounds: SoundName[];
    readonly playing: boolean;
    /** The full engine underneath, for anything simple mode leaves out. */
    readonly engine: Engine;
    dispose(): void;
  }

  /** Simple mode. Any other option is passed to create(); `places` and `place` are set for you. */
  export function simple(options?: Omit<Options, 'places' | 'place' | 'volume'> & { sound?: SoundName; mood?: number; volume?: number }): Simple;

  export interface RenderOptions extends Omit<Options, 'context' | 'autoUpdate' | 'worker' | 'audioSession' | 'destination'> {
    /** Length in seconds (default 60, at most 3600). Ignored when you pass your own context. */
    seconds?: number;
    /** Default 44100. */
    sampleRate?: number;
    /** 1 or 2 (default 2). */
    channels?: 1 | 2;
    /** Seconds of fade at the end (default 4, or a quarter of a short render). */
    fadeOut?: number;
    /** Called before the music starts: setScene(), setMood(), setIntensity(), setMix()… */
    setup?: (engine: Engine) => void;
    /** Calls made at those times into the render, e.g. [[30, (h) => h.setScene({ place: 'cave' })]]. */
    timeline?: [number, (engine: Engine) => void][];
    /** Called about once a second of music with the fraction done, 0–1. */
    onProgress?: (fraction: number) => void;
    /** Styles whose recorded instruments to load first (default: the starting style). */
    preload?: StyleName | StyleName[];
    /** Your own OfflineAudioContext; its length sets the length. */
    context?: OfflineAudioContext;
  }
  export interface WavOptions {
    /** 16 (default, with seeded dither), 24, or 32 (float). */
    bits?: 16 | 24 | 32;
    /** false to turn off the 16-bit dither. */
    dither?: boolean;
  }
  /** Render the music offline, faster than real time. Same seed and options, same notes. */
  export function render(options?: RenderOptions): Promise<AudioBuffer>;
  /** Encode an AudioBuffer as a WAV file. */
  export function toWav(buffer: Pick<AudioBuffer, 'sampleRate' | 'numberOfChannels' | 'length' | 'getChannelData'>, options?: WavOptions): ArrayBuffer;
  /** render(), then toWav(). */
  export function renderWav(options?: RenderOptions & WavOptions): Promise<ArrayBuffer>;

  export interface StemOptions extends Omit<RenderOptions, 'context'> {
    /** Which layers (and plug-in ids) to render; default all of them, leaving out any that stay silent. */
    layers?: (Layer | string)[];
  }
  /** Stems (1.4): the same render, one AudioBuffer per layer and plug-in, with the compressor and limiter flat so they add up to the mix. */
  export function renderStems(options?: StemOptions): Promise<Partial<Record<Layer | string, AudioBuffer>>>;
  /** renderStems(), each encoded as a WAV file. */
  export function renderStemsWav(options?: StemOptions & WavOptions): Promise<Partial<Record<Layer | string, ArrayBuffer>>>;

  /** MIDI channel (1–16) per layer: drone 1, pad 2, bells (melody, cues) 3, pulse 4, loops 5, swell 6, overtones 7. 0 leaves a layer out. */
  export type MidiChannels = Partial<Record<'drone' | 'pad' | 'bells' | 'pulse' | 'loops' | 'swell' | 'overtones', number>>;
  export const MIDI_CHANNELS: Required<MidiChannels>;
  /** Play the notes on a Web MIDI output as the engine plays them. Returns a function that stops and sends notes off. */
  export function midiOut(engine: Engine, output: { send(data: number[], timestamp?: number): void }, options?: { channels?: MidiChannels; latency?: number }): () => void;
  export interface MidiRecorder {
    stop(): MidiRecorder;
    /** Notes recorded so far. */
    readonly notes: number;
    /** A Standard MIDI File (type 1), ready to save as .mid. */
    toFile(): ArrayBuffer;
  }
  /** Record the notes an engine plays, live or in a render, as a MIDI file. */
  export function recordMidi(engine: Engine, options?: { channels?: MidiChannels }): MidiRecorder;
  /** render() with its notes recorded: { buffer, midi }. */
  export function renderMidi(options?: RenderOptions & { channels?: MidiChannels }): Promise<{ buffer: AudioBuffer; midi: ArrayBuffer }>;
}
