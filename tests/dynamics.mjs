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
// Sample the eyelid curve at 1 ms and verify an entire second blink at rest.
const still = new GazeMotion();
const closure = [];
for (let ms = 1; ms <= 9000; ms++) {
  still.update(0, 0, 0.56, .001);
  closure[ms] = still.closure;
}
assert.ok(closure[3444] > .49 && closure[3444] < .52);
assert.strictEqual(closure[3500], 1);
assert.ok(closure[3584] > .48 && closure[3584] < .52);
assert.strictEqual(closure[3661], 0);
assert.strictEqual(closure[8560], 1);
assert.strictEqual(closure[8740], 0);
console.log('Gaze controller checks passed.');
