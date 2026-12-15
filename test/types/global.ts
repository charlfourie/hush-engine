// Types for <script src="hush.js">, which sets window.HushEngine. A script, not a module.
/// <reference path="../../hush.d.ts" />

const engine: HushEngine.Engine = HushEngine.create({ meter: 3, harmony: 'colour' });
engine.start();
HushEngine.simple({ sound: 'glass' }).play();
