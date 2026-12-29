/**
 * Sliding through a low gap: the legs shoot out in front, the body lies back over the bent rear leg with one hand
 * trailing, and once the head is out on the other side it swings up over the front foot and runs on.
 */
import { clamp, lerp, smooth, type Facing } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { blend, build, moved, resting, shapeOf, type Shape } from './figure';

/** Sitting back into it, lying in it, sitting up again, and over the front foot. */
const SIT: Shape = { tilt: -28, rel: [6, 8, 8], head: 6, thigh: [56, 66], knee: [24, 112], foot: [-6, 6], arm: [40, -62], elbow: [40, 24] };
const LIE: Shape = { tilt: -64, rel: [4, 6, 7], head: 8, thigh: [20, 66], knee: [4, 138], foot: [-14, 12], arm: [8, -74], elbow: [30, 16] };
const UP: Shape = { tilt: 4, rel: [13, 14, 14], head: -18, thigh: [92, 112], knee: [52, 128], foot: [-10, 0], arm: [62, 20], elbow: [40, 40] };
const RISE: Shape = { tilt: 26, rel: [10, 11, 11], head: -30, thigh: [92, 18], knee: [88, 74], foot: [22, 22], arm: [36, -14], elbow: [70, 70] };
/** Seconds to get down and up again. */
export const DOWN = .24;
const RISING = .42;
/** Speed lost to the ground, m/s in a second, and what the hand and heel still push it along at. */
const DRAG = 1.4, LEAST = 2.3;
/** How far the hips are past the edge when the head is out as well. */
const CLEAR = .72;

export class Slide {
  private s = 0; private up = 0; private from: Shape; private x: number; private y: number;
  /** Speed over the ground, + = the way it faces. */
  speed: number;
  constructor(pose: Pose, readonly lead: number, speed: number, /** Where the gap ends. */ private end: number, /** It gets down in this time. */ private down: number, private ground: Ground) {
    this.from = shapeOf(pose, lead); this.x = pose.pelvis.x; this.y = pose.pelvis.y; this.speed = Math.max(speed, LEAST);
  }
  get done() { return this.up >= 1; }
  /** On the ground, not yet getting up. */
  get low() { return this.up < .15 && this.s > this.down * .6; }
  step(dt: number, f: Facing): Pose {
    this.s += dt; const out = (this.x - this.end) * f > CLEAR, k = clamp(this.s / this.down, 0, 1);
    if (out) this.up = Math.min(1, this.up + dt / RISING);
    if (k >= 1 && !out) this.speed = Math.max(LEAST, this.speed - DRAG * dt);
    this.x += f * this.speed * dt;
    const { up } = this, shape = up ? up < .5 ? blend(LIE, UP, smooth(up * 2)) : blend(UP, RISE, smooth(up * 2 - 1)) : k < .5 ? blend(this.from, SIT, smooth(k * 2)) : blend(SIT, LIE, smooth(k * 2 - 1));
    const p = build(shape, this.lead, 0, f), want = resting(p, this.x, this.ground);
    this.y = lerp(this.y, want, k >= 1 ? 1 : 1 - (1 - k) ** 2); // off its feet, down onto the ground
    return moved(p, this.x, Math.max(want, this.y));
  }
}
