import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import type { Ground } from '../domain/terrain';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** Bones, centre of mass and the ground span that supports it. */
export function skeletonView(S: Shapes, ground: Ground) {
  const boneLines = Array.from({ length: 12 }, () => S.box(COLOR.white, .3));
  const jointDots = Array.from({ length: 13 }, () => S.circle(COLOR.white, .25, .016));
  const comDot = S.circle(COLOR.info, .1, .035), comLine = S.box(COLOR.info, .15), supportBar = S.box(COLOR.info, .15);
  const draw = (p: Pose, on: boolean) => {
    [...boneLines, ...jointDots, comDot, comLine, supportBar].forEach(m => m.setEnabled(on));
    if (!on) return;
    const segs: [Vec, Vec][] = [];
    for (let i = 0; i < 3; i++) segs.push([p.spine[i], p.spine[i + 1]]);
    segs.push([p.spine[3], p.head]);
    for (const i of [0, 1]) segs.push([p.hips[i], p.knees[i]], [p.knees[i], p.ankles[i]], [p.shoulders[i], p.elbows[i]], [p.elbows[i], p.hands[i]]);
    segs.forEach(([a, b], i) => span(boneLines[i], a, b, .012));
    [...p.spine, p.head, ...p.hips, ...p.knees, ...p.shoulders, ...p.elbows].forEach((q, i) => put(jointDots[i], q));
    const y = ground(p.com.x);
    put(comDot, p.com); span(comLine, p.com, { x: p.com.x, y }, .01);
    supportBar.setEnabled(!!p.support);
    if (p.support) span(supportBar, { x: p.support[0], y: y - .04 }, { x: p.support[1], y: y - .04 }, .035);
  };
  return { draw };
}
