import assert from 'node:assert/strict';
import { StreetDriveEngine } from '../src/street-engine.js';
import { StreetCarPhysics } from '../src/street-car-physics.js';

let nextFrameId = 1;
globalThis.requestAnimationFrame = () => nextFrameId++;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = { google: { maps: { event: { removeListener() {} } } } };

const carPhysics = new StreetCarPhysics();
for (let i = 0; i < 120; i++) carPhysics.update({ throttle: true }, 1 / 120);
assert.ok(carPhysics.speedMps > 2, 'engine force should accelerate the car');
const beforeBrake = carPhysics.speedMps;
for (let i = 0; i < 30; i++) carPhysics.update({ brake: true }, 1 / 120);
assert.ok(carPhysics.speedMps < beforeBrake, 'brakes should reduce speed');
const beforeTurn = carPhysics.headingRad;
for (let i = 0; i < 30; i++) carPhysics.update({ steer: 1 }, 1 / 120);
assert.ok(carPhysics.headingRad > beforeTurn, 'right steering should create positive yaw');
assert.ok(Math.abs(carPhysics.lateralAccel) <= 0.96 * 9.80665 + 1e-6,
  'tyre grip should cap lateral acceleration');

const pov = { heading: 90, pitch: 0 };
const zooms = [];
const panoIds = [];
const headings = [];
const pano = {
  getPov: () => ({ ...pov }),
  setPov: (next) => { Object.assign(pov, next); headings.push(next.heading); },
  getZoom: () => zooms.at(-1) ?? 0,
  setZoom: (value) => zooms.push(value),
  getLinks: () => [{ pano: 'next-pano', heading: 90 }],
  setPano: (id) => panoIds.push(id),
};
const engine = new StreetDriveEngine(() => pano);
engine.start();
engine.setInput({ throttle: true, steer: 1 });

let now = performance.now();
for (let i = 0; i < 30; i++) {
  now += 34;
  engine._tick(now);
}

assert.ok(engine.speed > 0, 'throttle should increase speed');
assert.equal(zooms.length, 0, 'driving should not animate Street View zoom');
assert.ok(headings.length >= 30, 'steering should update the camera heading on each 30 Hz simulation step');
assert.ok(pov.heading > 90, 'right steering should rotate the panorama heading');

engine.distance = engine.checkpointMeters;
engine.last = now;
now += 1000 / 30;
engine._tick(now);
assert.ok(panoIds.includes('next-pano'), 'checkpoint should switch directly to the next panorama');
assert.equal(zooms.length, 0, 'checkpoint switching should not add a zoom-through effect');

engine.reset();
console.log('StreetDriveEngine tests passed');
