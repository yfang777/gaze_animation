// Angles follow the course model frame, with +yaw right and +pitch down.
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const intervals = [4.8, 3.7, 5.6, 4.2, 3.2];
const eased = (t) => t * t * (3 - 2 * t);

export class GazeMotion {
  constructor() {
    this.fixation = [0, 0];
    this.head = [0, 0];
    this.velocity = [0, 0];
    this.target = [0, 0];
    this.inverseDistance = 0.5;
    this.time = 0;
    this.nextBlink = 3.4;
    this.blinkIndex = 0;
    this.closure = 0;
  }

  update(yaw, pitch, distance, elapsed) {
    const dt = clamp(elapsed, 0, 0.08);
    this.time += dt;
    this.target[0] = clamp(yaw, -54, 54);
    this.target[1] = clamp(pitch, -31, 36);
    const dx = this.target[0] - this.fixation[0];
    const dy = this.target[1] - this.fixation[1];
    const error = Math.hypot(dx, dy);
    const gain = Math.min(-Math.expm1(-dt / 0.044), error ? (460 * dt) / error : 1);
    this.fixation[0] += dx * gain;
    this.fixation[1] += dy * gain;
    this.inverseDistance +=
      (1 / Math.max(0.35, distance) - this.inverseDistance) * -Math.expm1(-dt / 0.095);

    const decay = Math.exp(-7 * dt);
    for (let i = 0; i < 2; i++) {
      const angle = this.target[i];
      const threshold = i === 0 ? 6 : 5;
      const share = i === 0 ? 0.73 : 0.68;
      const goal = Math.sign(angle) * share * Math.max(0, Math.abs(angle) - threshold);
      const offset = this.head[i] - goal;
      const drive = this.velocity[i] + 7 * offset;
      this.head[i] = goal + (offset + drive * dt) * decay;
      this.velocity[i] = (this.velocity[i] - 7 * drive * dt) * decay;
    }

    const age = this.time - this.nextBlink;
    if (age < 0) this.closure = 0;
    else if (age < 0.087) this.closure = eased(age / 0.087);
    else if (age < 0.108) this.closure = 1;
    else if (age < 0.26) this.closure = 1 - eased((age - 0.108) / 0.152);
    else {
      this.closure = 0;
      this.nextBlink = this.time + intervals[this.blinkIndex++ % intervals.length];
    }
  }
}

// The 8-second experiment holds each target long enough for the head to settle.
export const duration = 8;
export function stepYaw(time, amplitude) {
  if (time >= 1 && time < 3) return amplitude;
  if (time >= 4 && time < 6) return -amplitude;
  return 0;
}
