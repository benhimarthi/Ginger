/** Turn a wanted pose into a place and an angle for each part. Angle 0 = standing straight. */
import { wrap, type Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { HEAD } from './parts';

export interface Goal { pos: Vec; ang: number }

export function goalsOf(p: Pose): Goal[] {
  const f = p.facing, dir = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, b.x - a.x);
  const up = (a: Vec, b: Vec) => wrap(dir(a, b) - Math.PI / 2), down = (a: Vec, b: Vec) => wrap(dir(a, b) + Math.PI / 2);
  const s = p.spine, g: Goal[] = [{ pos: p.pelvis, ang: -p.tilt * f }];
  for (let i = 0; i < 3; i++) g.push({ pos: s[i], ang: up(s[i], s[i + 1]) });
  g.push({ pos: s[3], ang: up(s[3], { x: p.head.x - f * .02, y: p.head.y }) });
  for (const i of [0, 1]) g.push(
    { pos: p.hips[i], ang: down(p.hips[i], p.knees[i]) }, { pos: p.knees[i], ang: down(p.knees[i], p.ankles[i]) },
    { pos: p.ankles[i], ang: p.soles[i] * f },
    { pos: p.shoulders[i], ang: down(p.shoulders[i], p.elbows[i]) }, { pos: p.elbows[i], ang: down(p.elbows[i], p.hands[i]) });
  return g;
}

/** How far the face is turned away from the line of the neck. */
export const faceTurn = (p: Pose, g: Goal[]) => -p.headAngle * p.facing - g[HEAD].ang;
