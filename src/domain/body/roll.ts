/**
 * Rolling, out of a hard landing or on purpose from a run: fold up, go once round over the back, come up on the feet.
 * The body is posed by joint angles and turned as a whole; whichever part is lowest rests on the ground,
 * so it rolls over its own shape, on a slope as well.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, rotate, smooth, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { centreOfMass, chestLean, shoulderOf, spinePoints, type Trunk } from './trunk';

/** Joint angles in degrees, + = forward, each measured from the part it hangs on. Pairs are [leading, trailing]. */
interface Shape { tilt: number; rel: number[]; head: number; thigh: number[]; knee: number[]; foot: number[]; arm: number[]; elbow: number[] }

const REACH: Shape = { tilt: 12, rel: [20, 22, 22], head: 34, thigh: [98, 78], knee: [104, 96], foot: [8, -10], arm: [138, 120], elbow: [38, 50] };
const TUCK: Shape = { tilt: 8, rel: [28, 30, 30], head: 46, thigh: [128, 120], knee: [134, 138], foot: [-12, -16], arm: [84, 72], elbow: [92, 100] };
const RISE: Shape = { tilt: 26, rel: [10, 11, 11], head: -30, thigh: [84, 18], knee: [78, 54], foot: [20, 22], arm: [40, -10], elbow: [70, 70] };

const blend = (a: Shape, b: Shape, t: number): Shape => {
  const each = (p: number[], q: number[]) => p.map((v, i) => lerp(v, q[i], t));
  return { tilt: lerp(a.tilt, b.tilt, t), rel: each(a.rel, b.rel), head: lerp(a.head, b.head, t), thigh: each(a.thigh, b.thigh), knee: each(a.knee, b.knee), foot: each(a.foot, b.foot), arm: each(a.arm, b.arm), elbow: each(a.elbow, b.elbow) };
};
/** The joint angles of a pose. */
function shapeOf(p: Pose, lead: number): Shape {
  const f = p.facing, order = [lead, 1 - lead], hang = (a: Vec, b: Vec) => Math.atan2((b.x - a.x) * f, a.y - b.y), deg = (a: number) => wrap(a) / RAD;
  const up = [0, 1, 2].map(i => Math.atan2((p.spine[i + 1].x - p.spine[i].x) * f, p.spine[i + 1].y - p.spine[i].y)), chest = up[2];
  const neck = Math.atan2((p.head.x - p.spine[3].x) * f - .02, p.head.y - p.spine[3].y);
  const legs = order.map(i => ({ a: hang(p.hips[i], p.knees[i]), b: hang(p.knees[i], p.ankles[i]), sole: p.soles[i] })), arms = order.map(i => ({ a: hang(p.shoulders[i], p.elbows[i]), b: hang(p.elbows[i], p.hands[i]) }));
  return {
    tilt: deg(p.tilt), rel: up.map((a, i) => deg(a - (i ? up[i - 1] : p.tilt))), head: deg(neck - chest),
    thigh: legs.map(l => deg(l.a + p.tilt)), knee: legs.map(l => deg(l.a - l.b)), foot: legs.map(l => deg(l.sole - l.b)),
    arm: arms.map(l => deg(l.a + chest)), elbow: arms.map(l => deg(l.b - l.a)),
  };
}

export class Roll {
  /** 0 to 1. */
  t = 0;
  private from: Shape;
  private start: number;
  private middle: [number, number];
  private y: number;
  constructor(pose: Pose, x: number, readonly lead: number, private seconds: number, private ground: Ground) {
    this.from = shapeOf(pose, lead); this.start = pose.pelvis.x - x; this.y = pose.pelvis.y;
    this.middle = [this.centre(this.build(this.from, 0, pose.facing)), this.centre(this.build(RISE, 2 * Math.PI, pose.facing))];
  }
  get done() { return this.t >= 1; }

  step(x: number, f: Facing, dt: number): Pose {
    this.t = Math.min(1, this.t + dt / this.seconds);
    const t = this.t, q = clamp((t - .05) / .9, 0, 1), turned = 2 * Math.PI * (.55 * smooth(q) + .45 * q);
    const shape = t < .2 ? blend(this.from, REACH, smooth(t / .2)) : t < .44 ? blend(REACH, TUCK, smooth((t - .2) / .24)) : blend(TUCK, RISE, smooth((t - .66) / .34));
    const p = this.build(shape, turned, f), s = smooth(t);
    // Turn around the middle of the body, not around the hips.
    const px = x + this.start * (1 - s) - f * (this.centre(p) - lerp(this.middle[0], this.middle[1], s));
    const want = this.rest(p, px);
    this.y = clamp(want, this.y - 6 * dt, this.y + 8 * dt);
    const move = (v: Vec): Vec => ({ x: v.x + px, y: v.y + this.y }), all = (v: Vec[]) => v.map(move);
    return { ...p, pelvis: move(p.pelvis), spine: all(p.spine), head: move(p.head), hips: all(p.hips), knees: all(p.knees), ankles: all(p.ankles), shoulders: all(p.shoulders), elbows: all(p.elbows), hands: all(p.hands), com: move(p.com) };
  }

  /** Pose around a pelvis at (0, 0), turned forward as a whole. */
  private build(s: Shape, turned: number, f: Facing): Pose {
    const trunk: Trunk = { pelvis: { x: 0, y: 0 }, tilt: s.tilt * RAD + turned, rel: s.rel.map(a => a * RAD) }, spine = spinePoints(trunk, f), chest = chestLean(trunk);
    const limb = (root: Vec, a: number, b: number, l1: number, l2: number) => {
      const mid = { x: root.x + f * Math.sin(a) * l1, y: root.y - Math.cos(a) * l1 };
      return [mid, { x: mid.x + f * Math.sin(b) * l2, y: mid.y - Math.cos(b) * l2 }];
    };
    const headAngle = chest + s.head * RAD, len = SIZE.neck + SIZE.head * .8, sh = shoulderOf(spine), of = (i: number) => (i === this.lead ? 0 : 1);
    const thigh = [0, 1].map(i => s.thigh[of(i)] * RAD - trunk.tilt), shin = thigh.map((a, i) => a - s.knee[of(i)] * RAD), arm = [0, 1].map(i => s.arm[of(i)] * RAD - chest);
    const legs = thigh.map((a, i) => limb(trunk.pelvis, a, shin[i], SIZE.thigh, SIZE.shin)), arms = arm.map((a, i) => limb(sh, a, a + s.elbow[of(i)] * RAD, SIZE.upper, SIZE.fore));
    return {
      facing: f, pelvis: { x: 0, y: 0 }, tilt: trunk.tilt, spine, head: { x: spine[3].x + f * (Math.sin(headAngle) * len + .02), y: spine[3].y + Math.cos(headAngle) * len }, headAngle,
      hips: [{ x: 0, y: 0 }, { x: 0, y: 0 }], knees: legs.map(l => l[0]), ankles: legs.map(l => l[1]), soles: shin.map((a, i) => a + s.foot[of(i)] * RAD),
      shoulders: [sh, sh], elbows: arms.map(l => l[0]), hands: arms.map(l => l[1]),
      com: centreOfMass(trunk, f, arms.map(l => l[1]), legs.map(l => l[1])), support: null,
    };
  }
  /** How far the middle of the rolled-up body is in front of the hips. */
  private centre(p: Pose) { return (p.spine[3].x + p.pelvis.x + (p.knees[0].x + p.knees[1].x) / 2) / 3 * p.facing; }
  /** Hip height at which the lowest part just touches the ground. */
  private rest(p: Pose, px: number) {
    const F = SIZE.foot, f = p.facing;
    let y = -99;
    const touch = (v: Vec, r: number) => { y = Math.max(y, this.ground(px + v.x) - v.y + r); };
    p.spine.forEach(v => touch(v, .1)); touch(p.head, SIZE.head); p.knees.forEach(v => touch(v, .06)); p.elbows.forEach(v => touch(v, .04)); p.hands.forEach(v => touch(v, .035));
    p.ankles.forEach((a, i) => [-F.heel, F.toe].forEach(lx => { const s = rotate(lx, -F.height, p.soles[i]); touch({ x: a.x + f * s.x, y: a.y + s.y }, 0); }));
    return y;
  }
}
