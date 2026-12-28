/**
 * A movement measured from a video, kept as joint angles over one stride. It never plays back by itself:
 * the body blends its own procedural movement towards it, so the difference between the two acts as an offset.
 */
import { SIZE } from '../anatomy';
import { RAD, type Vec } from '../math';

/** Angles in degrees at equal steps of one leg's stride, starting as its foot lands. 0 = hanging straight down, + = forward. */
export interface Style {
  /** Seconds per stride, and the part of it a foot spends on the ground. */
  cycle: number; duty: number;
  thigh: number[]; knee: number[];
  /** The arm on the same side as the leg. */
  upperArm: number[]; elbow: number[];
  /** Lean from vertical: pelvis, the three spine segments, neck. */
  lean: number[];
  /** How much lower the hips ride than in the procedural run, in metres. */
  low: number;
}

/** Smooth value of a repeating curve, in radians. */
export function sample(curve: number[], phase: number): number {
  const n = curve.length, x = (phase % 1 + 1) % 1 * n, i = Math.floor(x), t = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map(k => curve[(i + k + n) % n]);
  return (b + t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))) / 2) * RAD;
}
/** Where a stride of any rhythm is in the measured one: landing and lift-off are made to coincide. */
export const stridePhase = (s: Style, turn: number, duty: number) =>
  turn < duty ? turn / duty * s.duty : s.duty + (turn - duty) / (1 - duty) * (1 - s.duty);

/** Styles in play right now, with their weights. */
export type Mix = [Style, number][];
/** Weighted mean of something each style has its own value for. */
export function blended(mix: Mix, value: (s: Style) => number): number {
  let sum = 0, all = 0;
  for (const [s, w] of mix) if (w > 0) { sum += w * value(s); all += w; }
  return all ? sum / all : 0;
}
/** Ankle of a swinging leg, from its hip, for a body facing right. `t` runs from lift-off to landing. */
export function swingAnkle(s: Style, t: number): Vec {
  const p = s.duty + t * (1 - s.duty), a = sample(s.thigh, p), b = a - sample(s.knee, p);
  return { x: Math.sin(a) * SIZE.thigh + Math.sin(b) * SIZE.shin, y: -Math.cos(a) * SIZE.thigh - Math.cos(b) * SIZE.shin };
}
