import type { Vec } from './math';

/** Ground height at x. */
export type Ground = (x: number) => number;

/** The mountain, corner by corner: foot, steep part, a face too steep to stand on, summit, long slide, run-out. Then a 53 degree slope, close to the limit, below a 70 degree wall nobody gets up. */
const MOUNTAIN: Vec[] = [{ x: 11, y: 0 }, { x: 14, y: 1.2 }, { x: 17, y: 3.3 }, { x: 19, y: 5.4 }, { x: 21.5, y: 5.4 }, { x: 26, y: 1.3 }, { x: 29.5, y: 0 }, { x: 33, y: 0 }, { x: 35, y: 2.7 }, { x: 36.4, y: 6.5 }, { x: 40, y: 6.5 }];
/** Metres either side of a corner over which it is rounded. */
const ROUND = .7;
function mountain(x: number): number {
  const m = MOUNTAIN, slope = (i: number) => (i < 0 || i > m.length - 2 ? 0 : (m[i + 1].y - m[i].y) / (m[i + 1].x - m[i].x));
  let y = 0;
  for (let i = 0; i < m.length; i++) {
    if (x >= m[i].x && i < m.length - 1 && x < m[i + 1].x) y += m[i].y + (x - m[i].x) * slope(i);
    const d = ROUND - Math.abs(x - m[i].x);
    if (d > 0) y += (slope(i) - slope(i - 1)) * d * d / (4 * ROUND);
  }
  return y;
}

/** Test course: flat in the middle; stairs, a ramp and the mountain to the right; small hills to the left. */
export const course: Ground = x => {
  if (x > 3 && x < 9) {
    if (x < 4.8) return .14 * Math.min(4, Math.floor((x - 3) / .45) + 1);
    if (x < 6) return .56;
    return .56 * (1 - (x - 6) / 3);
  }
  if (x > 10) return mountain(x);
  if (x < -3 && x > -11) return .16 * (1 - Math.cos((x + 3) * Math.PI * 2 / 2.667));
  return 0;
};

/** Slope of the ground as the feet feel it, + = rising to the right. Wide enough that stairs are not a cliff. */
export const slopeOf = (ground: Ground, x: number) => (ground(x + .3) - ground(x - .3)) / .6;

/** Shortest way out for a point under the ground: straight up, or sideways through a stair's face. */
export function wayOut(ground: Ground, p: Vec): Vec {
  const up = ground(p.x) - p.y;
  if (up <= 0) return { x: 0, y: 0 };
  for (let d = .02; d < Math.min(up, .3); d += .02) for (const s of [-1, 1]) if (ground(p.x + s * d) <= p.y) return { x: s * d, y: 0 };
  return { x: 0, y: up };
}

/** The course runs from -EDGE to EDGE. */
export const EDGE = 42;
/** The same ground as a line of points, with exact stair risers. Used for drawing and for collisions. */
export function outline(ground: Ground): Vec[] {
  const pts: Vec[] = [];
  for (let i = 0; i <= EDGE * 40; i++) { const x = -EDGE + i * .05; pts.push({ x, y: ground(x) }); }
  for (let i = pts.length - 1; i > 0; i--) {
    if (Math.abs(pts[i].y - pts[i - 1].y) < .06) continue;
    let lo = pts[i - 1].x, hi = pts[i].x;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (Math.abs(ground(m) - pts[i].y) < .03) hi = m; else lo = m; }
    if (Math.abs(ground(hi + 1e-4) - ground(hi - 1e-4)) < .03) continue; // steep, but not a step
    pts.splice(i, 0, { x: hi, y: pts[i - 1].y }, { x: hi, y: pts[i].y });
  }
  return pts;
}
