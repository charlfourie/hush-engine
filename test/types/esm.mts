// Types for `import ... from 'hush-engine'`. Not run: only type-checked (npm run test:types).
// Each @ts-expect-error line must be an error, so the types stay strict as well as complete.
import HushEngine, { create, simple, SOUNDS, PRESETS, METERS, HARMONIES, THEMES, PROGRESSIONS, STYLES, VERSION, definePlace } from 'hush-engine';
import type { Engine, Events, Mood, Options, Place, Simple, SoundName, State, Theme } from 'hush-engine';

const theme: Theme = { head: [[0, 0], [2, 2], [4, 4]], tail: [[0, 4], [4, 0]] };
const cave: Place = { name: 'Cave', root: 'C#', mode: 'aeolian', style: 'deep', room: 'cave', meter: '3/4', harmony: 'colour', theme, arc: 0.4, motif: true };
const options: Options = {
  seed: 7,
  places: { cave, town: { root: 2, mode: [0, 2, 4, 7, 9], meter: 5, harmony: 'color' }, ...PRESETS.hush },
  place: 'cave',
  harmony: 'colour',
  meter: 4,
  theme: true,
  arc: 0.5,
  mix: { bells: 0.8, wind: 0 },
  quality: 'auto',
  samples: { baseUrl: '/samples/', fetch: (url) => fetch(url) },
};
const h: Engine = create(options);
h.start({ unfold: 20 });
h.start({ from: 3600, history: 60, timeline: [[1800, (e, time) => e.transition('cave', { at: 'phrase', after: time })]] });
h.setScene({ place: 'town', tint: 0.5 });
h.setIntensity(0.8, { ramp: 3 });
h.stinger('discover');
h.stinger([0, 2, 4], { when: 'now' });
h.cue('discovery', { at: 'bar', over: 'chord', level: 0.8 });
const cueAt: number | null = h.cue([0, 4, 7]);
h.transition('cave', { at: 'bar', over: 8, cue: true, mood: { bright: 0.6 } }).transition(null, { at: 'now', mood: null });
h.on('cue', (e) => e.notes.length + e.end);
h.on('transition', (e) => e.stage === 'arrive' ? e.cue : e.steps);
// @ts-expect-error not a cue
h.cue('kazoo');
// @ts-expect-error not a time
h.transition('cave', { at: 'soon' });
h.duck(0.35); h.duck(false);
const mood: Mood = { key: 'Eb', mode: 'lydian', tempo: 60, meter: '5/4', harmony: 'plain', arc: null, theme: false };
h.setMood(mood, { settle: 1 });
h.setMood({ bright: 0.2, tempo: 36, gentle: 1 }, { over: 2700 });
h.setVolume(0, { over: 60 });
h.on('glide', (e) => e.fields.length);
const g: number = h.state.target.gentle; void g;
const deep: Engine = create({ composer: 'classic' }); void deep;
// @ts-expect-error not a composer
create({ composer: 'fancy' });
h.on('form', (e) => e.sections.map((s) => s.role + s.phrases));
h.on('chord', (e) => e.cadence === 'deceptive');
h.on('phrase', (e) => e.recall ?? e.voices?.includes('counter'));
const where = h.state.form?.role, tense: number | null = h.state.tension, swing = h.state.persona?.swing; void where; void tense; void swing;
const orderly: number | undefined = h.state.entropy?.now; void orderly;
h.on('form', (f) => { const t: 'storm' | undefined = f.tilt; void t; });
h.clearMood();
h.addPlace('tower', { style: 'cathedral' }).setPlace('tower');
const off = h.on('chord', (e) => { const n: string | undefined = e.name; const at: number | undefined = e.sus?.resolves; void n; void at; });
off();
h.on('meter', (e) => { const beats: 3 | 4 | 5 = e.beats; void beats; });
h.on('arc', (e) => { if (e.stage === 'peak') void e.level; });
const state: State = h.state;
const meter: '3/4' | '4/4' | '5/4' = state.meter;
const chord: string = state.chordName;
void meter; void chord;
const phrase: Events['phrase']['theme'] = undefined;
void phrase;

const s: Simple = simple({ sound: 'harp', mood: 0.3, harmony: 'colour', meter: 3 });
const now: SoundName = s.play().sound('crystal');
s.sound('deep', { at: 'bar', over: 6, cue: 'arrival' });
s.cue('levelup');
s.mood(0.9); s.volume(0.5); s.next(); s.toggle();
s.engine.setIntensity(1);
void now;

const sounds: SoundName[] = Object.keys(SOUNDS) as SoundName[];
const meters: (3 | 4 | 5)[] = METERS;
const still = create({ form: 'moments', budget: 4 });
still.setMood({ form: 'journey' });
const kinds: ('journey' | 'moments')[] = HushEngine.FORM_KINDS;
const back: string[] = still.state.layers.back;
const kind: 'journey' | 'moments' | undefined = still.state.form?.kind;
const harmonies: ('plain' | 'colour')[] = HARMONIES;
void sounds; void meters; void harmonies; void THEMES.glass; void PROGRESSIONS.royal.name; void STYLES.felt.lead;
const v: string = VERSION;
void v;
definePlace('x', cave).scale.map((n) => n + 1);
HushEngine.create({ seed: 1 }).dispose();
HushEngine.simple().dispose();

// @ts-expect-error 6/8 is not a meter
create({ meter: 6 });
// @ts-expect-error no such harmony
create({ harmony: 'jazz' });
// @ts-expect-error no such sound
simple({ sound: 'kazoo' });
// @ts-expect-error simple() sets places itself
simple({ places: {} });
// @ts-expect-error no such style
h.setMood({ style: 'polka' });
// @ts-expect-error no such event
h.on('explode', () => {});
// @ts-expect-error tempo is a number
h.setMood({ tempo: 'fast' });

// export to audio
import { render, renderWav, toWav } from 'hush-engine';
import type { RenderOptions } from 'hush-engine';
const ro: RenderOptions = { seed: 3, seconds: 90, places: { cave }, setup: (e) => e.setIntensity(0.4), timeline: [[30, (e) => e.setScene({ place: 'cave' })]], onProgress: (f) => void f, preload: ['deep'] };
void render(ro).then((buf: AudioBuffer) => { const wav: ArrayBuffer = toWav(buf, { bits: 24 }); void wav; });
void renderWav({ ...ro, bits: 16, dither: false }).then((wav: ArrayBuffer) => void wav);
// @ts-expect-error 8-bit WAVs aren't offered
toWav(new AudioBuffer({ length: 1, sampleRate: 44100 }), { bits: 8 });
// @ts-expect-error a render drives itself
render({ autoUpdate: true });
