/**
 * Sliding through a low gap, after a recorded tackle: a flat hop with the front leg reaching and an arm thrown up, a hand
 * down behind, then on the side with one leg straight and the other folded under it. Out on the other side it draws
 * itself up over the folded knee, kneels, and steps up into the run.
 */
import { clamp, lerp, smooth, type Facing } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { blend, build, moved, resting, shapeOf, type Shape } from './figure';

/** One frame of the recording, every angle in degrees from hanging straight down, + = forward; the trunk and the neck from upright. Pairs are [straight leg's side, folded leg's side]. */
interface Key { at: number; trunk: [number, number]; neck: number; thigh: number[]; shin: number[]; sole: number[]; arm: number[]; fore: number[] }
const KEYS: Key[] = [
  { at: 2, trunk: [2, 14], neck: 12, thigh: [98, 4], shin: [26, -68], sole: [30, -70], arm: [70, 16], fore: [118, 58] },
  { at: 5, trunk: [-6, 10], neck: 10, thigh: [98, 38], shin: [48, -84], sole: [44, -120], arm: [140, 18], fore: [168, 52] },
  { at: 7, trunk: [-28, -12], neck: 2, thigh: [88, 62], shin: [58, -82], sole: [58, -140], arm: [160, -8], fore: [178, 16] },
  { at: 9, trunk: [-50, -34], neck: -8, thigh: [80, 72], shin: [74, -79], sole: [70, -150], arm: [150, -34], fore: [166, -16] },
  { at: 13, trunk: [-62, -46], neck: -20, thigh: [82, 74], shin: [79, -78], sole: [76, -150], arm: [106, -56], fore: [92, -32] },
  { at: 16, trunk: [-70, -54], neck: -28, thigh: [86, 74], shin: [83, -78], sole: [80, -150], arm: [42, -64], fore: [18, -44] },
  { at: 20, trunk: [-72, -54], neck: -28, thigh: [90, 74], shin: [87, -78], sole: [82, -150], arm: [30, -66], fore: [10, -46] },
  { at: 24, trunk: [-52, -30], neck: -10, thigh: [100, 70], shin: [84, -80], sole: [70, -145], arm: [26, -54], fore: [16, -36] },
  { at: 28, trunk: [-10, 12], neck: 8, thigh: [104, 46], shin: [40, -84], sole: [28, -130], arm: [30, -34], fore: [48, -20] },
  { at: 33, trunk: [4, 22], neck: 12, thigh: [97, 20], shin: [16, -86], sole: [4, -112], arm: [38, -30], fore: [84, -12] },
  { at: 37, trunk: [10, 26], neck: 14, thigh: [86, 4], shin: [-2, -82], sole: [0, -86], arm: [30, -16], fore: [90, 14] },
  { at: 42, trunk: [24, 50], neck: 24, thigh: [66, -8], shin: [-26, -80], sole: [0, -62], arm: [-10, 24], fore: [58, 84] },
];
const shapes = KEYS.map(({ trunk: [low, high], neck, thigh, shin, sole, arm, fore }): Shape => {
  const bow = (high - low) / 3;
  return { tilt: low, rel: [bow, bow, bow], head: neck - high, thigh: thigh.map(a => a + low), knee: thigh.map((a, i) => a - shin[i]), foot: sole.map((a, i) => a - shin[i]), arm: arm.map(a => a + high), elbow: fore.map((a, i) => a - arm[i]) };
});
/** The recording at any moment, without a halt at every frame that was read off. */
function recorded(at: number): Shape {
  let k = 1; while (k < KEYS.length - 1 && at > KEYS[k].at) k++;
  const a = KEYS[k - 1].at, b = KEYS[k].at, u = clamp((at - a) / (b - a), 0, 1), straight = blend(shapes[k - 1], shapes[k], u);
  // Bent towards where the frames before and after are heading.
  const before = shapes[Math.max(0, k - 2)], after = shapes[Math.min(shapes.length - 1, k + 1)], ta = (b - a) / (b - KEYS[Math.max(0, k - 2)].at), tb = (b - a) / (KEYS[Math.min(shapes.length - 1, k + 1)].at - a);
  const h1 = u * (1 - u) ** 2, h2 = -u * u * (1 - u), s = u * u * (3 - 2 * u);
  const mix = (p: number, q: number, x: number, y: number) => p + (q - p) * s + h1 * (q - x) * ta + h2 * (y - p) * tb, each = (g: (s: Shape) => number[]) => g(straight).map((_, i) => mix(g(shapes[k - 1])[i], g(shapes[k])[i], g(before)[i], g(after)[i]));
  const one = (g: (s: Shape) => number) => mix(g(shapes[k - 1]), g(shapes[k]), g(before), g(after));
  return { tilt: one(s => s.tilt), rel: each(s => s.rel), head: one(s => s.head), thigh: each(s => s.thigh), knee: each(s => s.knee).map(v => clamp(v, 0, 154)), foot: each(s => s.foot), arm: each(s => s.arm), elbow: each(s => s.elbow).map(v => clamp(v, 0, 150)) };
}
/** Frames: in the hop, on its side, and drawing itself up. */
const HOP = 2, DOWNS = 14, LIES = 20, ENDS = 42;
/** Seconds until it is low enough, to settle on its side, and to get up again. */
export const DOWN = .34;
const SETTLES = .25, RISING = .56;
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
  get low() { return this.up < .3 && this.s > this.down * .6; }
  step(dt: number, f: Facing): Pose {
    this.s += dt; const k = clamp(this.s / this.down, 0, 1), out = (this.x - this.end) * f > CLEAR && k >= 1;
    if (out) this.up = Math.min(1, this.up + dt / RISING);
    if (k >= 1 && !out) this.speed = Math.max(LEAST, this.speed - DRAG * dt);
    this.x += f * this.speed * dt;
    const at = lerp(lerp(HOP, DOWNS, k) + (LIES - DOWNS) * clamp((this.s - this.down) / SETTLES, 0, 1), ENDS, this.up), shape = recorded(at), chest = shape.tilt + shape.rel.reduce((x, y) => x + y, 0);
    // Close to the wall already there is no room to throw the arm up.
    shape.arm[0] -= Math.max(0, shape.arm[0] - chest - 62) * (1 - clamp((this.down - .22) / .1, 0, 1));
    const p = build(k < .5 ? blend(this.from, shape, smooth(k * 2)) : shape, this.lead, 0, f), want = resting(p, this.x, this.ground);
    this.y = lerp(this.y, want, k >= 1 ? 1 : k ** 2.2); // flat through the air, and down onto the ground
    return moved(p, this.x, Math.max(want, this.y));
  }
}
