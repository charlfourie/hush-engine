// Regions on a map: the places from The Charted Dark, the slow space-trading game Hush Engine
// was first written for. Each faction's space has its own key, so crossing a border is a change
// in light, not a new track. Copy this as a starting point for your own world.
//
//   import { create } from 'hush-engine';
//   import { places } from './charted-dark.mjs';
//   const hush = create({ places });
//   setInterval(() => hush.setScene({ place: regionAt(camera), near: camera.zoom > 8, motion: ship.moving }), 500);

export const places = {
  deep:      { name: 'Deep dark',          root: 'G', mode: 'lydian',   bright: 0.50, density: 0.18, noise: 0.55 },
  halvard:   { name: 'Halvard Collective', root: 'D', mode: 'dorian',   bright: 0.45, density: 0.30, noise: 0.30 },
  kell:      { name: 'Kell Compact',       root: 'A', mode: 'majpenta', bright: 0.55, density: 0.28, noise: 0.25 },
  blacktide: { name: 'Black Tide',         root: 'E', mode: 'aeolian',  bright: 0.30, density: 0.20, noise: 0.45 },
  unclaimed: { name: 'Unclaimed space',    root: 'B', mode: 'minpenta', bright: 0.40, density: 0.20, noise: 0.40 },
};
