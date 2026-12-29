/**
 * Rolling: fold up, go once round over the back, come up on the feet. Four ways to do it, each after a filmed reference: low over
 * one hand at a sprint or out of a slide, tucked with a hand on the ground at a run, off both hands at a slower pace, and small and
 * tight out of a landing. The body is posed by joint angles; whichever part is lowest rests on the ground, so it rolls over its own
 * shape, on a slope as well.
 */
import { clamp, lerp, smooth, type Facing } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { blend, build, moved, resting, shapeOf, type Shape } from './figure';

export const RISE: Shape = { tilt: 26, rel: [10, 11, 11], head: -30, thigh: [84, 18], knee: [78, 54], foot: [20, 22], arm: [40, -10], elbow: [70, 70] };
/** `tilt` keeps counting through the whole turn. Pairs are [leading, trailing]. */
const key = (tilt: number, rel: number, head: number, thigh: number[], knee: number[], foot: number, arm: number[], elbow: number[]): Shape => ({ tilt, rel: [rel, rel, rel], head, thigh, knee, foot: [foot, foot], arm, elbow });
type Keys = [number, Shape][];
const UP: Shape = { ...RISE, tilt: RISE.tilt + 360 };

export type Manner = 'sprint' | 'run' | 'stand' | 'land';
const MANNERS: Record<Manner, { keys: Keys; pace: number; least: number; most: number }> = {
  /** "Sprinting Forward Roll": a flat push off both feet, one hand down and the other reaching, over the shoulder with the legs long, sitting up on one hand and straight on over a knee. */
  sprint: { pace: 3, least: .62, most: .8, keys: [
    [0, key(48, 6, -22, [62, 44], [104, 96], -24, [70, 50], [40, 60])],
    [.12, key(70, 5, -26, [26, 12], [50, 44], -30, [118, 96], [14, 24])],
    [.24, key(94, 7, -10, [22, 6], [56, 48], -34, [138, 88], [10, 14])],
    [.35, key(138, 13, 34, [32, 8], [54, 48], -34, [96, 74], [70, 64])],
    [.44, key(178, 14, 42, [34, 22], [18, 50], -28, [70, 60], [70, 76])],
    [.54, key(226, 13, 40, [78, 74], [12, 46], -18, [60, 62], [60, 74])],
    [.65, key(292, 11, 22, [88, 80], [54, 92], -8, [34, -34], [40, 14])],
    [.76, key(342, 8, -6, [98, 58], [94, 128], -4, [6, -30], [30, 20])],
    [.88, key(368, 8, -20, [102, 48], [106, 108], 6, [34, -40], [70, 70])],
    [1, UP]] },
  /** "Run To Rolling": both arms thrown ahead over the front foot, into a small ball, and out of it low with the hands on the ground and a long push from the back leg. */
  run: { pace: 2.8, least: .72, most: .92, keys: [
    [0, key(34, 8, -18, [76, 14], [84, 62], -6, [96, 120], [40, 20])],
    [.11, key(56, 9, 0, [82, 6], [72, 34], -16, [128, 118], [20, 24])],
    [.2, key(92, 14, 30, [88, 14], [92, 44], -26, [118, 108], [36, 40])],
    [.29, key(144, 20, 46, [92, 50], [104, 66], -26, [112, 104], [84, 88])],
    [.37, key(192, 23, 46, [104, 82], [108, 74], -22, [96, 90], [84, 86])],
    [.46, key(246, 24, 44, [118, 110], [112, 96], -16, [84, 80], [70, 74])],
    [.56, key(302, 24, 42, [126, 118], [112, 108], -10, [80, 74], [54, 60])],
    [.67, key(346, 20, 26, [128, 120], [124, 128], -2, [64, 20], [40, 24])],
    [.8, key(388, 14, -4, [110, 72], [106, 96], 8, [44, 30], [12, 14])],
    [.91, key(396, 9, -24, [92, 6], [76, 24], 18, [30, 8], [30, 34])],
    [1, UP]] },
  /** "Stand To Roll": a deep bend, a low dive off both feet onto both hands, round, and up over one foot with the other shin on the ground. */
  stand: { pace: 2.6, least: .84, most: 1, keys: [
    [0, key(36, 7, -20, [72, 58], [92, 84], -10, [30, 22], [20, 24])],
    [.13, key(60, 6, -24, [42, 34], [64, 58], -24, [102, 94], [12, 16])],
    [.25, key(88, 6, -12, [14, 22], [16, 24], -34, [118, 112], [12, 14])],
    [.34, key(112, 10, 16, [8, 16], [26, 34], -34, [104, 98], [30, 34])],
    [.43, key(150, 17, 46, [44, 34], [72, 66], -30, [118, 112], [84, 88])],
    [.52, key(192, 19, 48, [82, 70], [78, 66], -26, [100, 96], [88, 92])],
    [.6, key(238, 19, 46, [104, 98], [90, 84], -18, [82, 70], [70, 60])],
    [.7, key(298, 17, 34, [108, 100], [76, 112], -10, [84, 76], [24, 28])],
    [.8, key(340, 13, 8, [108, 84], [92, 140], -2, [84, 72], [20, 24])],
    [.9, key(366, 10, -14, [98, 40], [92, 112], 8, [58, 34], [40, 40])],
    [1, UP]] },
  /** "Falling To Roll": straight down into the knees, over the bent neck in a tight ball, sitting up with the hands at the knees and one leg folded underneath. */
  land: { pace: 2.7, least: .8, most: .98, keys: [
    [0, key(36, 9, -8, [78, 66], [96, 88], 0, [48, 36], [30, 34])],
    [.18, key(72, 17, 26, [108, 100], [126, 120], -8, [78, 70], [40, 46])],
    [.31, key(118, 23, 46, [108, 102], [120, 114], -20, [112, 106], [84, 88])],
    [.4, key(160, 24, 48, [94, 100], [88, 100], -24, [104, 98], [92, 96])],
    [.49, key(212, 23, 46, [100, 108], [72, 92], -22, [84, 78], [70, 74])],
    [.58, key(268, 21, 42, [108, 110], [82, 104], -14, [76, 72], [26, 30])],
    [.68, key(318, 19, 28, [110, 106], [74, 130], -6, [74, 68], [20, 24])],
    [.79, key(350, 15, 4, [114, 84], [100, 142], 0, [62, 54], [24, 28])],
    [.9, key(370, 11, -16, [98, 44], [92, 104], 10, [44, 20], [44, 48])],
    [1, UP]] },
};
const at = (keys: Keys, t: number): Shape => { let k = 1; while (k < keys.length - 1 && t > keys[k][0]) k++; const [t0, a] = keys[k - 1], [t1, b] = keys[k]; return blend(a, b, clamp((t - t0) / (t1 - t0), 0, 1)); };
/** How far before and after the drawn poses are mixed, so that nothing jerks from one to the next. */
const SOFT = .03;

export class Roll {
  /** 0 to 1. */
  t = 0;
  private from: Shape; private keys: Keys; private seconds: number;
  private start: number;
  private middle: [number, number];
  private y: number;
  constructor(pose: Pose, x: number, readonly lead: number, speed: number, private ground: Ground, readonly manner: Manner, /** So fast that it leaves shadows. */ readonly streaking = false) {
    const m = MANNERS[manner]; this.keys = m.keys; this.seconds = clamp(m.pace / speed, m.least, m.most);
    this.from = shapeOf(pose, lead); this.start = pose.pelvis.x - x; this.y = pose.pelvis.y;
    this.middle = [this.centre(build(this.from, lead, 0, pose.facing)), this.centre(build(UP, lead, 0, pose.facing))];
  }
  get done() { return this.t >= 1; }

  step(x: number, f: Facing, dt: number): Pose {
    this.t = Math.min(1, this.t + dt / this.seconds);
    const t = this.t, soft = Math.min(SOFT, t, 1 - t), shape = blend(this.from, blend(at(this.keys, t - soft), at(this.keys, t + soft), .5), smooth(t / .16));
    const p = build(shape, this.lead, 0, f), s = smooth(t);
    // Turn around the middle of the body, not around the hips.
    const px = x + this.start * (1 - s) - f * (this.centre(p) - lerp(this.middle[0], this.middle[1], s));
    const want = resting(p, px, this.ground);
    this.y = clamp(want, this.y - 6 * dt, this.y + 8 * dt);
    return moved(p, px, this.y);
  }

  /** How far the middle of the rolled-up body is in front of the hips. */
  private centre(p: Pose) { return (p.spine[3].x + p.pelvis.x + (p.knees[0].x + p.knees[1].x) / 2) / 3 * p.facing; }
}
