/**
 * Rolling, out of a hard landing or on purpose from a run: fold up, go once round over the back, come up on the feet.
 * The body is posed by joint angles and turned as a whole; whichever part is lowest rests on the ground,
 * so it rolls over its own shape, on a slope as well.
 */
import { clamp, lerp, smooth, type Facing } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { blend, build, moved, resting, shapeOf, type Shape } from './figure';

const REACH: Shape = { tilt: 12, rel: [20, 22, 22], head: 34, thigh: [98, 78], knee: [104, 96], foot: [8, -10], arm: [138, 120], elbow: [38, 50] };
const TUCK: Shape = { tilt: 8, rel: [28, 30, 30], head: 46, thigh: [128, 120], knee: [134, 138], foot: [-12, -16], arm: [84, 72], elbow: [92, 100] };
export const RISE: Shape = { tilt: 26, rel: [10, 11, 11], head: -30, thigh: [84, 18], knee: [78, 54], foot: [20, 22], arm: [40, -10], elbow: [70, 70] };

export class Roll {
  /** 0 to 1. */
  t = 0;
  private from: Shape;
  private start: number;
  private middle: [number, number];
  private y: number;
  constructor(pose: Pose, x: number, readonly lead: number, private seconds: number, private ground: Ground) {
    this.from = shapeOf(pose, lead); this.start = pose.pelvis.x - x; this.y = pose.pelvis.y;
    this.middle = [this.centre(build(this.from, lead, 0, pose.facing)), this.centre(build(RISE, lead, 2 * Math.PI, pose.facing))];
  }
  get done() { return this.t >= 1; }

  step(x: number, f: Facing, dt: number): Pose {
    this.t = Math.min(1, this.t + dt / this.seconds);
    const t = this.t, q = clamp((t - .05) / .9, 0, 1), turned = 2 * Math.PI * (.55 * smooth(q) + .45 * q);
    const shape = t < .2 ? blend(this.from, REACH, smooth(t / .2)) : t < .44 ? blend(REACH, TUCK, smooth((t - .2) / .24)) : blend(TUCK, RISE, smooth((t - .66) / .34));
    const p = build(shape, this.lead, turned, f), s = smooth(t);
    // Turn around the middle of the body, not around the hips.
    const px = x + this.start * (1 - s) - f * (this.centre(p) - lerp(this.middle[0], this.middle[1], s));
    const want = resting(p, px, this.ground);
    this.y = clamp(want, this.y - 6 * dt, this.y + 8 * dt);
    return moved(p, px, this.y);
  }

  /** How far the middle of the rolled-up body is in front of the hips. */
  private centre(p: Pose) { return (p.spine[3].x + p.pelvis.x + (p.knees[0].x + p.knees[1].x) / 2) / 3 * p.facing; }
}
