import { GazeMotion, clamp } from './dynamics.mjs';
import { createPortrait } from './portrait.js';

const canvas = document.querySelector('canvas');
let pointer = null;

// Capture hover immediately, even while the rig and its textures are loading.
function track(event) {
  if (!event.isPrimary) return;
  pointer = { x: event.clientX / canvas.clientWidth, y: event.clientY / canvas.clientHeight };
}
canvas.addEventListener('pointerenter', track);
canvas.addEventListener('pointermove', track);
canvas.addEventListener('pointerdown', track);
canvas.addEventListener('pointerleave', () => { pointer = null; });
canvas.addEventListener('pointercancel', () => { pointer = null; });
window.addEventListener('blur', () => { pointer = null; });

window.addEventListener('keydown', event => {
  const offset = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, -.04], ArrowDown: [0, .04] }[event.key];
  if (!offset) return;
  event.preventDefault();
  pointer = {
    x: clamp((pointer?.x ?? .5) + offset[0], 0, 1),
    y: clamp((pointer?.y ?? .5) + offset[1], 0, 1),
  };
});

async function start() {
  const portrait = await createPortrait(canvas);
  const motion = new GazeMotion();
  let lastTime, lastPose = [], frame;
  const resize = new ResizeObserver(() => {
    portrait.resize();
    lastPose = [];
  });
  resize.observe(canvas);

  function animate(now) {
    if (document.hidden) return;
    const target = pointer ? portrait.targetFromPointer(pointer.x, pointer.y) : portrait.cameraTarget();
    // Substep slow frames so blink timing follows elapsed time on mobile too.
    let elapsed = lastTime === undefined ? 0 : Math.min((now - lastTime) / 1000, .5);
    lastTime = now;
    while (elapsed > 0) {
      const dt = Math.min(elapsed, 1 / 120);
      motion.update(target.yaw, target.pitch, target.distance, dt);
      elapsed -= dt;
    }

    const pose = [...motion.fixation, ...motion.head, motion.inverseDistance, motion.closure];
    if (!lastPose.length || pose.some((value, i) => Math.abs(value - lastPose[i]) > .0005)) {
      portrait.pose(motion);
      portrait.render();
      if (!lastPose.length) canvas.classList.add('ready');
      lastPose = pose;
    }
    frame = requestAnimationFrame(animate);
  }
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    lastTime = undefined;
    if (!document.hidden) frame = requestAnimationFrame(animate);
  });
  frame = requestAnimationFrame(animate);
}

// A still from the same renderer fills the viewport during loading or WebGL failure.
start().catch(console.error);
