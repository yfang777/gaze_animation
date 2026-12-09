import { GazeMotion, clamp, duration, stepYaw } from './dynamics.mjs';
import { createPortrait } from './portrait.js';
import { drawTrace } from './chart.js';

const $ = (id) => document.getElementById(id);
const pad = $('pad'),
  scene = $('scene'),
  trace = $('trace');
const stepButton = $('step'),
  freeButton = $('pointer');
const amplitudes = [...document.querySelectorAll('[data-angle]')];
const tick = 1 / 120;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let portrait,
  motion,
  input,
  samples = [],
  renderedGaze = 0;
let mode = 'step',
  amplitude = 30,
  running = false,
  frame = 0,
  accumulator = 0;
let lastTime,
  scheduled = false,
  redraw = true,
  steeringStage = false;

const time = () => frame * tick;
const degree = (value, precision) => {
  const rounded = Number(value.toFixed(precision));
  return (rounded > 0 ? '+' : '') + rounded.toFixed(precision) + '°';
};

function refreshControls() {
  const guided = mode === 'step';
  stepButton.setAttribute('aria-pressed', guided);
  freeButton.setAttribute('aria-pressed', !guided);
  for (const button of amplitudes) {
    button.disabled = !guided || !portrait;
    button.setAttribute('aria-pressed', Number(button.dataset.angle) === amplitude);
  }
  $('mode-hint').textContent = guided
    ? 'The target steps left and right. Try 4° to isolate eye movement.'
    : 'Move over the portrait or drag on the pad. Arrow keys also steer the target.';
  $('play-icon').setAttribute('href', running ? '#icon-pause' : '#icon-play');
  $('play-text').textContent = running ? 'Pause' : 'Play';
  $('replay-text').textContent = guided ? 'Replay' : 'Reset';
}

function record() {
  samples.push({
    time: time(),
    target: motion.target[0],
    gaze: renderedGaze,
    head: motion.head[0],
  });
  while (samples.length > 2 && samples[1].time < time() - duration) samples.shift();
}

function draw() {
  portrait.render();
  const [px, py] = portrait.targetOnScreen(input);
  const marker = $('aim-marker');
  marker.style.left = px * 100 + '%';
  marker.style.top = py * 100 + '%';
  marker.hidden = px < 0 || px > 1 || py < 0 || py > 1;
  $('pad-marker').style.left = 50 + (clamp(input.yaw, -54, 54) / 54) * 47 + '%';
  $('pad-marker').style.top =
    50 + (clamp(input.pitch, -31, 36) / (input.pitch >= 0 ? 36 : 31)) * 45 + '%';
  $('coordinates').textContent = degree(motion.target[0], 0) + ' / ' + degree(motion.target[1], 0);
  $('clock').textContent = time().toFixed(2) + ' s';
  $('target-number').textContent = degree(motion.target[0], 1);
  $('gaze-number').textContent = degree(renderedGaze, 1);
  $('head-number').textContent = degree(motion.head[0], 1);
  drawTrace(
    trace,
    samples,
    Math.max(duration, time()),
    mode === 'step' ? (amplitude === 4 ? 6 : 40) : 60,
  );
}

function requestDraw() {
  redraw = true;
  if (!scheduled && portrait && !document.hidden) {
    scheduled = true;
    requestAnimationFrame(animate);
  }
}

function animate(now) {
  scheduled = false;
  if (document.hidden) {
    lastTime = undefined;
    return;
  }
  if (running) {
    accumulator += lastTime === undefined ? 0 : Math.min((now - lastTime) / 1000, 0.25);
    while (accumulator >= tick) {
      frame++;
      if (mode === 'step') input = portrait.targetFromAngles(stepYaw(time(), amplitude), 0);
      motion.update(input.yaw, input.pitch, input.distance, tick);
      renderedGaze = portrait.pose(motion);
      if (frame % 2 === 0) record();
      accumulator -= tick;
      if (mode === 'step' && time() >= duration) {
        running = false;
        refreshControls();
        break;
      }
    }
    redraw = true;
  }
  lastTime = now;
  if (redraw) {
    draw();
    redraw = false;
  }
  if (running) requestDraw();
}

function restart(nextMode, play) {
  if (!portrait) return;
  mode = nextMode;
  frame = 0;
  accumulator = 0;
  lastTime = undefined;
  steeringStage = false;
  motion = new GazeMotion();
  input = portrait.targetFromAngles(0, 0);
  samples = [];
  renderedGaze = portrait.pose(motion);
  record();
  running = play;
  refreshControls();
  requestDraw();
}

function selectMode(nextMode) {
  if (nextMode !== mode) restart(nextMode, true);
}
stepButton.addEventListener('click', () => selectMode('step'));
freeButton.addEventListener('click', () => selectMode('free'));
for (const button of amplitudes)
  button.addEventListener('click', () => {
    amplitude = Number(button.dataset.angle);
    restart('step', true);
  });
$('replay').addEventListener('click', () => restart(mode, true));
$('playback').addEventListener('click', () => {
  if (mode === 'step' && time() >= duration) return restart(mode, true);
  running = !running;
  lastTime = undefined;
  refreshControls();
  requestDraw();
});

function aim(element, event) {
  if (!portrait || event.target.closest('button')) return;
  if (mode !== 'free' && event.type !== 'pointerdown') return;
  if (
    event.pointerType !== 'mouse' &&
    event.type !== 'pointerdown' &&
    !element.hasPointerCapture(event.pointerId)
  )
    return;
  const rect = element.getBoundingClientRect();
  const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
  const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
  if (event.type === 'pointerdown') {
    selectMode('free');
    element.focus({ preventScroll: true });
    if (event.pointerType !== 'mouse' || element === pad)
      element.setPointerCapture(event.pointerId);
  }
  if (!running) return;
  steeringStage = element === scene;
  input = steeringStage
    ? portrait.targetFromPointer(x, y)
    : portrait.targetFromAngles(
        clamp(((x - 0.5) * 108) / 0.94, -54, 54),
        clamp(((y - 0.5) * (y < 0.5 ? 31 : 36)) / 0.45, -31, 36),
      );
}
for (const element of [scene, pad]) {
  element.addEventListener('pointerdown', (event) => aim(element, event));
  element.addEventListener('pointermove', (event) => {
    if (element === scene || event.buttons || element.hasPointerCapture(event.pointerId))
      aim(element, event);
  });
  element.addEventListener('keydown', (event) => {
    const moves = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
    const move = moves[event.key];
    if (!move || !portrait || event.target.closest('button')) return;
    event.preventDefault();
    selectMode('free');
    if (!running) return;
    steeringStage = false;
    input = portrait.targetFromAngles(
      clamp(input.yaw + move[0], -54, 54),
      clamp(input.pitch + move[1], -31, 36),
    );
  });
}
scene.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && mode === 'free' && steeringStage && running)
    input = portrait.cameraTarget();
});
const expand = $('expand-scene');
expand.hidden = !document.fullscreenEnabled;
expand.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('viewport').requestFullscreen();
  } catch {
    expand.hidden = true;
  }
});
document.addEventListener('fullscreenchange', () => {
  expand.title = document.fullscreenElement ? 'Exit fullscreen' : 'Expand portrait';
  expand.setAttribute('aria-label', expand.title);
});
document.addEventListener('visibilitychange', () => {
  lastTime = undefined;
  requestDraw();
});
new ResizeObserver(() => {
  portrait?.resize();
  requestDraw();
}).observe(scene);
new ResizeObserver(requestDraw).observe(trace);
document.fonts.ready.then(requestDraw);

async function start() {
  stepButton.disabled = true;
  freeButton.disabled = true;
  refreshControls();
  try {
    portrait = await createPortrait($('portrait'));
    $('loading').hidden = true;
    stepButton.disabled =
      freeButton.disabled =
      $('playback').disabled =
      $('replay').disabled =
        false;
    restart('step', !reducedMotion.matches);
  } catch (error) {
    $('loading').textContent = 'The 3D portrait could not load. Enable WebGL and reload the page.';
    console.error(error);
  }
}
start();
