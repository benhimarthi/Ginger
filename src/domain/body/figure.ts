/** The whole body posed by joint angles and turned as one piece, for moves in which it goes head over heels. */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, rotate, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { centreOfMass, chestLean, shoulderOf, spinePoints, type Trunk } from './trunk';

/** Joint angles in degrees, + = forward, each measured from the part it hangs on. Pairs are [leading, trailing]. */
export interface Shape { tilt: number; rel: number[]; head: number; thigh: number[]; knee: number[]; foot: number[]; arm: number[]; elbow: number[] }

export const blend = (a: Shape, b: Shape, t: number): Shape => {
  const each = (p: number[], q: number[]) => p.map((v, i) => lerp(v, q[i], t));
  return { tilt: lerp(a.tilt, b.tilt, t), rel: each(a.rel, b.rel), head: lerp(a.head, b.head, t), thigh: each(a.thigh, b.thigh), knee: each(a.knee, b.knee), foot: each(a.foot, b.foot), arm: each(a.arm, b.arm), elbow: each(a.elbow, b.elbow) };
};
/** The joint angles of a pose. */
export function shapeOf(p: Pose, lead: number): Shape {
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

/** Pose around a pelvis at (0, 0), turned forward as a whole. */
export function build(s: Shape, lead: number, turned: number, f: Facing): Pose {
  const trunk: Trunk = { pelvis: { x: 0, y: 0 }, tilt: s.tilt * RAD + turned, rel: s.rel.map(a => a * RAD) }, spine = spinePoints(trunk, f), chest = chestLean(trunk);
  const limb = (root: Vec, a: number, b: number, l1: number, l2: number) => {
    const mid = { x: root.x + f * Math.sin(a) * l1, y: root.y - Math.cos(a) * l1 };
    return [mid, { x: mid.x + f * Math.sin(b) * l2, y: mid.y - Math.cos(b) * l2 }];
  };
  const headAngle = chest + s.head * RAD, len = SIZE.neck + SIZE.head * .8, sh = shoulderOf(spine), of = (i: number) => (i === lead ? 0 : 1);
  const thigh = [0, 1].map(i => s.thigh[of(i)] * RAD - trunk.tilt), shin = thigh.map((a, i) => a - s.knee[of(i)] * RAD), arm = [0, 1].map(i => s.arm[of(i)] * RAD - chest);
  const legs = thigh.map((a, i) => limb(trunk.pelvis, a, shin[i], SIZE.thigh, SIZE.shin)), arms = arm.map((a, i) => limb(sh, a, a + s.elbow[of(i)] * RAD, SIZE.upper, SIZE.fore));
  return {
    facing: f, pelvis: { x: 0, y: 0 }, tilt: trunk.tilt, spine, head: { x: spine[3].x + f * (Math.sin(headAngle) * len + .02), y: spine[3].y + Math.cos(headAngle) * len }, headAngle,
    hips: [{ x: 0, y: 0 }, { x: 0, y: 0 }], knees: legs.map(l => l[0]), ankles: legs.map(l => l[1]), soles: shin.map((a, i) => a + s.foot[of(i)] * RAD),
    shoulders: [sh, sh], elbows: arms.map(l => l[0]), hands: arms.map(l => l[1]),
    com: centreOfMass(trunk, f, arms.map(l => l[1]), legs.map(l => l[1])), support: null,
  };
}
/** The pose as a whole moved by (x, y). */
export function moved(p: Pose, x: number, y: number): Pose {
  const move = (v: Vec): Vec => ({ x: v.x + x, y: v.y + y }), all = (v: Vec[]) => v.map(move);
  return { ...p, pelvis: move(p.pelvis), spine: all(p.spine), head: move(p.head), hips: all(p.hips), knees: all(p.knees), ankles: all(p.ankles), shoulders: all(p.shoulders), elbows: all(p.elbows), hands: all(p.hands), com: move(p.com) };
}
/** Hip height at which the lowest part of a pose built around (0, 0) just touches the ground, with the hips at px. */
export function resting(p: Pose, px: number, ground: Ground): number {
  const F = SIZE.foot, f = p.facing;
  let y = -99;
  const touch = (v: Vec, r: number) => { y = Math.max(y, ground(px + v.x) - v.y + r); };
  p.spine.forEach(v => touch(v, .1)); touch(p.head, SIZE.head); p.knees.forEach(v => touch(v, .06)); p.elbows.forEach(v => touch(v, .04)); p.hands.forEach(v => touch(v, .035));
  p.ankles.forEach((a, i) => [-F.heel, F.toe].forEach(lx => { const s = rotate(lx, -F.height, p.soles[i]); touch({ x: a.x + f * s.x, y: a.y + s.y }, 0); }));
  return y;
}
/** Middle joint and end of a limb reaching for a point. `way` 1 bends like a knee, -1 like an elbow, however the body is turned. */
export function bend(root: Vec, to: Vec, l1: number, l2: number, way: number, f: Facing): [Vec, Vec] {
  const dx = (to.x - root.x) * f, dy = root.y - to.y, d = clamp(Math.hypot(dx, dy), .1, (l1 + l2) * .999), a = Math.atan2(dx, dy);
  const up = a + way * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [{ x: root.x + f * Math.sin(up) * l1, y: root.y - Math.cos(up) * l1 }, { x: root.x + f * Math.sin(a) * d, y: root.y - Math.cos(a) * d }];
}
