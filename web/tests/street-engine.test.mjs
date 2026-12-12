import assert from 'node:assert/strict';
import { StreetDriveEngine } from '../src/street-engine.js';

let nextFrameId = 1;
globalThis.requestAnimationFrame = () => nextFrameId++;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = { google: { maps: { event: { removeListener() {} } } } };

const pov = { heading: 90, pitch: 0 };
const zooms = [];
const headings = [];
const pano = {
  getPov: () => ({ ...pov }),
  setPov: (next) => { Object.assign(pov, next); headings.push(next.heading); },
  getZoom: () => zooms.at(-1) ?? 0,
  setZoom: (value) => zooms.push(value),
  getLinks: () => [],
};
const engine = new StreetDriveEngine(() => pano);
engine.start();
engine.setInput({ throttle: true, steer: 1 });

let now = performance.now();
for (let i = 0; i < 30; i++) {
  now += 1000 / 30;
  engine._tick(now);
}

assert.ok(engine.speed > 0, 'throttle should increase speed');
assert.ok(zooms.length > 0, 'speed control should update panorama zoom');
assert.ok(zooms.at(-1) > engine.zoomMin && zooms.at(-1) < engine.zoomMax,
  'zoom should smoothly settle inside the configured speed range');
assert.ok(headings.length >= 30, 'steering should update the camera heading on each 30 Hz simulation step');
assert.ok(pov.heading > 90, 'right steering should rotate the panorama heading');

const slowerZoom = zooms.at(-1);
engine.speed = engine.maxSpeed;
engine.last = now;
now += 1000 / 30;
engine._tick(now);
assert.ok(zooms.at(-1) < slowerZoom, 'higher speed should widen the view by reducing zoom');

engine.reset();
console.log('StreetDriveEngine tests passed');
