// Types for `require('hush-engine')`, which returns the HushEngine object itself.
import HushEngine = require('hush-engine');

const options: HushEngine.Options = { seed: 3, harmony: 'colour', meter: '3/4' };
const h: HushEngine.Engine = HushEngine.create(options);
h.setMood({ meter: 5, harmony: 'plain' });
const s: HushEngine.Simple = HushEngine.simple({ sound: 'piano' });
s.mood(0.5);
const n: number = HushEngine.METERS.length + HushEngine.HARMONIES.length + Object.keys(HushEngine.SOUNDS).length;
void n;
// @ts-expect-error require() returns the object itself; there is no .default
HushEngine.default;
// @ts-expect-error 7/8 is not a meter
HushEngine.create({ meter: '7/8' });
void HushEngine.renderWav({ seconds: 30 }).then((wav: ArrayBuffer) => void wav);
