export function drawTrace(canvas, samples, end, limit) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  const scale = Math.min(window.devicePixelRatio, 2);
  if (!width || !height) return;
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const left = 39,
    top = 10,
    right = width - 13,
    bottom = height - 25;
  const start = end - 8;
  const x = (t) => left + ((t - start) / 8) * (right - left);
  const y = (angle) => (top + bottom) / 2 - ((angle / limit) * (bottom - top)) / 2;
  ctx.font = '11px "IBM Plex Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#616e7d';
  ctx.lineWidth = 1;

  for (const value of [limit, limit / 2, 0, -limit / 2, -limit]) {
    ctx.textAlign = 'right';
    ctx.fillText(value + '°', left - 8, y(value));
    ctx.strokeStyle = value === 0 ? '#c2cbd6' : '#e7eaf0';
    ctx.beginPath();
    ctx.moveTo(left, y(value));
    ctx.lineTo(right, y(value));
    ctx.stroke();
  }
  const tick = width < 540 ? 2 : 1;
  for (let t = Math.ceil(start / tick) * tick; t <= end; t += tick) {
    ctx.textAlign = 'center';
    ctx.fillText(t + 's', x(t), bottom + 15);
    ctx.strokeStyle = '#e7eaf0';
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(x(t), top);
    ctx.lineTo(x(t), bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (!samples.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left - 1, top - 2, right - left + 2, bottom - top + 4);
  ctx.clip();
  // Draw the command last. Its dashed line stays visible when gaze settles on it.
  for (const [key, color, dashed] of [
    ['gaze', '#3f58e4', false],
    ['head', '#13887e', false],
    ['target', '#667385', true],
  ]) {
    ctx.setLineDash(dashed ? [5, 4] : []);
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 1.4 : 2.2;
    ctx.beginPath();
    let last;
    for (const sample of samples) {
      if (!last) ctx.moveTo(x(sample.time), y(sample[key]));
      else {
        if (dashed) ctx.lineTo(x(sample.time), y(last[key]));
        ctx.lineTo(x(sample.time), y(sample[key]));
      }
      last = sample;
    }
    ctx.stroke();
  }
  ctx.restore();
}
