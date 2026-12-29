/** Pelvis and spine. Lean angles: 0 = upright, + = forward. */
import { SIZE } from '../anatomy';
import { clamp, mix, RAD, rotate, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';

export interface Trunk { pelvis: Vec; tilt: number; rel: number[] }

const SPINE_MIN = -12 * RAD, SPINE_MAX = 32 * RAD, TILT_MIN = -15 * RAD, TILT_MAX = 65 * RAD;

export const sideOf = (i: number) => (i ? -1 : 1);
/** Move a left/right pair apart to suggest a twist in depth. */
export const spread = (p: Vec, i: number, twist: number, width: number, f: Facing): Vec => ({ x: p.x + f * sideOf(i) * twist * width, y: p.y });

/** Pelvis, then the end of each spine segment. */
export function spinePoints(t: Trunk, f: Facing): Vec[] {
  const out = [{ ...t.pelvis }];
  let a = t.tilt, p = t.pelvis;
  SIZE.spine.forEach((len, i) => {
    a += t.rel[i];
    p = { x: p.x + f * Math.sin(a) * len, y: p.y + Math.cos(a) * len };
    out.push(p);
  });
  return out;
}
export const shoulderOf = (spine: Vec[]) => mix(spine[2], spine[3], .8);
export const chestLean = (t: Trunk) => t.tilt + t.rel[0] + t.rel[1] + t.rel[2];

/** Bend the pelvis and the three spine joints so the shoulders go towards a goal (CCD). */
export function bendSpine(t: Trunk, goal: Vec, f: Facing) {
  for (let k = 0; k < 5; k++) for (let j = 2; j >= -1; j--) {
    const pts = spinePoints(t, f), joint = pts[Math.max(0, j)], end = shoulderOf(pts);
    if (Math.hypot(goal.x - end.x, goal.y - end.y) < .001) return;
    const want = Math.atan2(f * (goal.x - joint.x), goal.y - joint.y);
    const have = Math.atan2(f * (end.x - joint.x), end.y - joint.y);
    const d = clamp(wrap(want - have), -.35, .35) * .5;
    if (j < 0) t.tilt = clamp(t.tilt + d, TILT_MIN, TILT_MAX);
    else t.rel[j] = clamp(t.rel[j] + d, SPINE_MIN, SPINE_MAX);
  }
}

export function centreOfMass(t: Trunk, f: Facing, hands: Vec[], ankles: Vec[]): Vec {
  const pts = spinePoints(t, f), sh = shoulderOf(pts);
  let x = 0, y = 0, m = 0;
  const add = (p: Vec, w: number) => { x += p.x * w; y += p.y * w; m += w; };
  add(t.pelvis, .14); add(pts[1], .12); add(mix(pts[2], pts[3], .4), .24); add({ x: pts[3].x, y: pts[3].y + .15 }, .08);
  hands.forEach(h => add(mix(sh, h, .45), .05));
  ankles.forEach(a => add(mix(t.pelvis, a, .42), .16));
  return { x: x / m, y: y / m };
}

/** The same pose with the back bent forward by `by` rad, a third at each joint. Hips and legs stay where they are. `peers`: the head comes forward and down, rad. */
export function leaned(p: Pose, by: number, peers = 0): Pose {
  const f = p.facing, spine = [p.spine[0]], was = shoulderOf(p.spine);
  for (const i of [0, 1, 2]) { const d = rotate(p.spine[i + 1].x - p.spine[i].x, p.spine[i + 1].y - p.spine[i].y, -f * by * (i + 1) / 3); spine.push({ x: spine[i].x + d.x, y: spine[i].y + d.y }); }
  const now = shoulderOf(spine), up = (a: Vec) => ({ x: a.x + now.x - was.x, y: a.y + now.y - was.y }), neck = rotate(p.head.x - p.spine[3].x, p.head.y - p.spine[3].y, -f * (by * .5 + peers));
  return { ...p, spine, head: { x: spine[3].x + neck.x, y: spine[3].y + neck.y }, headAngle: p.headAngle + by * .5, shoulders: p.shoulders.map(up), elbows: p.elbows.map(up), hands: p.hands.map(up) };
}
