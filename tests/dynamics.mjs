import assert from 'assert';
import { GazeMotion } from '../src/dynamics.mjs';

const tick = 1 / 120;

function hold(yaw, pitch, frames) {
  const motion = new GazeMotion();
  for (let i = 0; i < frames; i++) motion.update(yaw, pitch, 0.56, tick);
  return motion;
}

assert.deepStrictEqual(hold(4, -4, 480).head, [0, 0]);
assert.ok(Math.abs(hold(30, 0, 480).head[0] - 17.52) < 1e-7);
assert.ok(Math.abs(hold(-30, 0, 480).head[0] + 17.52) < 1e-7);

// The angular speed limit is shared across the two axes.
const first = hold(98, -99, 1);
assert.deepStrictEqual(first.target, [54, -31]);
assert.ok(Math.abs(Math.hypot(...first.fixation) - 460 * tick) < 1e-10);
assert.ok(first.fixation[0] > first.head[0]);

assert.strictEqual(hold(0, 0, 400).closure, 0);
assert.strictEqual(hold(0, 0, 420).closure, 1);
assert.strictEqual(hold(0, 0, 450).closure, 0);
console.log('Gaze controller checks passed.');
