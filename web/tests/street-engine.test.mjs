import assert from 'node:assert/strict';
import { CubeStreetEngine } from '../src/cube-street-engine.js';

const passed = (name) => console.log('PASS', name);

{
  const engine = new CubeStreetEngine({ maxForwardSpeed: 10 });
  engine.setControls({ throttle: 1 });
  for (let i = 0; i < 30; i++) engine.update(1 / 30);
  assert.ok(engine.snapshot().speed > 7);
  assert.ok(engine.snapshot().speed <= 10);
  passed('30 Hz throttle accelerates and respects speed limit');
}
{
  const engine = new CubeStreetEngine();
  engine.setControls({ throttle: 1 });
  for (let i = 0; i < 30; i++) engine.update(1 / 30);
  const before = engine.snapshot().speed;
  engine.setControls({ throttle: 0, brake: 1 });
  for (let i = 0; i < 30; i++) engine.update(1 / 30);
  assert.ok(engine.snapshot().speed < before);
  passed('brake reduces forward speed');
}
{
  const engine = new CubeStreetEngine({ route: [{ id: 'pano-1', distance: 1 }, { id: 'pano-2', distance: 50 }] });
  const reached = [];
  engine.onCheckpoint = (point) => reached.push(point.id);
  engine.setControls({ throttle: 1 });
  for (let i = 0; i < 30; i++) engine.update(1 / 30);
  assert.deepEqual(reached, ['pano-1']);
  passed('route checkpoint callback fires once when distance is reached');
}
{
  const engine = new CubeStreetEngine();
  assert.equal(engine.toggleCamera(), 'third-person');
  assert.equal(engine.toggleCamera(), 'first-person');
  engine.setCameraMode('third-person');
  assert.equal(engine.snapshot().camera, 'third-person');
  passed('first-person and third-person camera modes toggle');
}
{
  const engine = new CubeStreetEngine();
  engine.setControls({ throttle: 1 });
  engine.update(1);
  const speed = engine.snapshot().speed;
  engine.pause();
  engine.update(1 / 30);
  assert.equal(engine.snapshot().speed, speed);
  engine.resume();
  engine.update(1 / 30);
  assert.ok(engine.snapshot().speed < speed);
  passed('pause stops simulation updates and resume restores them');
}
