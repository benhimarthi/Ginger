import type { Vec } from './math';

/** Ground height at x. */
export type Ground = (x: number) => number;

/** Test course: flat in the middle; stairs, a ramp and one long hill to the right; small hills to the left. */
export const course: Ground = x => {
  if (x > 3 && x < 9) {
    if (x < 4.8) return .14 * Math.min(4, Math.floor((x - 3) / .45) + 1);
    if (x < 6) return .56;
    return .56 * (1 - (x - 6) / 3);
  }
  if (x > 11 && x < 20) return .5 * (1 - Math.cos((x - 11) * Math.PI * 2 / 9));
  if (x < -3 && x > -11) return .16 * (1 - Math.cos((x + 3) * Math.PI * 2 / 2.667));
  return 0;
};

/** Shortest way out for a point under the ground: straight up, or sideways through a stair's face. */
export function wayOut(ground: Ground, p: Vec): Vec {
  const up = ground(p.x) - p.y;
  if (up <= 0) return { x: 0, y: 0 };
  for (let d = .02; d < Math.min(up, .3); d += .02) for (const s of [-1, 1]) if (ground(p.x + s * d) <= p.y) return { x: s * d, y: 0 };
  return { x: 0, y: up };
}

/** The course runs from -EDGE to EDGE. */
export const EDGE = 22;
/** The same ground as a line of points, with exact stair risers. Used for drawing and for collisions. */
export function outline(ground: Ground): Vec[] {
  const pts: Vec[] = [];
  for (let i = 0; i <= EDGE * 40; i++) { const x = -EDGE + i * .05; pts.push({ x, y: ground(x) }); }
  for (let i = pts.length - 1; i > 0; i--) {
    if (Math.abs(pts[i].y - pts[i - 1].y) < .06) continue;
    let lo = pts[i - 1].x, hi = pts[i].x;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (Math.abs(ground(m) - pts[i].y) < .03) hi = m; else lo = m; }
    pts.splice(i, 0, { x: hi, y: pts[i - 1].y }, { x: hi, y: pts[i].y });
  }
  return pts;
}
