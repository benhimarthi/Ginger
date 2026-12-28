/** A running leap from one platform to the next: how the last steps meet the edge, and the arc over the gap. */
import { clamp } from '../math';
import { edgeAhead, wallAhead, type Ground } from '../terrain';

/** Between two platforms: the edge to leave from, and where the other one begins and how high it is. */
export interface Gap { edge: number; far: number; top: number }

/** Widest gap that is looked across, and how much lower or higher the other side may be, m. */
const WIDE = 7, DOWN = 2.6, UP = .9;
/** Ankle of the last step before the edge: the toes are just on it. */
const TOES = .16;
/** Hips over the other platform when the feet get there, and how far they are past its edge. */
const LANDING = .8, PAST = .14;
const LOWEST = .28, FASTER = 1.18, SLOWER = .85;

/** A gap that starts within `reach` and has another side to land on. */
export function gapAhead(ground: Ground, x: number, way: number, reach: number): Gap | null {
  const d = edgeAhead(ground, x, way, reach); if (d === Infinity) return null;
  const edge = x + way * (d + .02), { d: w, top } = wallAhead(ground, edge + way * .04, way, WIDE);
  if (w === Infinity || top - ground(x) > UP || ground(x) - top > DOWN) return null;
  const far = edge + way * (w + .06);
  return [.2, .5, .8].every(u => Math.abs(ground(far + way * u) - top) < .15) ? { edge, far, top } : null;
}
export const mark = (gap: Gap, way: number) => gap.edge - way * TOES;

/** How much quicker (< 1) or longer (> 1) the strides must be for a foot to come down on the mark. */
export function strideTo(gap: Gap, way: number, x: number, speed: number, next: number, cycle: number, duty: number): number {
  const d = (mark(gap, way) - x) * way + .1; let best = 1, off = 9;
  for (let n = 0; n < 4; n++) { const k = d / (speed * (next + (n + duty) * cycle / 2)); if (Math.abs(Math.log(Math.max(.01, k))) < off) { best = k; off = Math.abs(Math.log(Math.max(.01, k))); } }
  return clamp(best, .75, 1.35);
}

/** Speeds for the lowest arc that gets across, and its duration. Too wide a gap gets everything there is, and falls short. */
export function arc(ground: Ground, gap: Gap, way: number, x: number, hips: number, speed: number, g: number, highest: number): { vx: number; vy: number; time: number } {
  const need = (gap.far - x) * way + PAST, dy = gap.top + LANDING - hips;
  let vy = 0, time = 1;
  for (let rise = Math.max(LOWEST, dy + .15); ; rise += .04) {
    vy = Math.sqrt(2 * g * Math.min(rise, highest)); time = (vy + Math.sqrt(Math.max(0, vy * vy - 2 * g * dy))) / g;
    if (need / time <= speed * FASTER || rise >= highest) break;
  }
  // A small gap at speed: land further in, rather than brake in the air.
  const far = Math.max(need, speed * SLOWER * time), clear = Math.abs(ground(x + way * (far + .5)) - gap.top) < .15;
  return { vx: Math.min((clear ? far : need) / time, speed * FASTER), vy, time };
}
