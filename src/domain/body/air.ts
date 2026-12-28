/** Poses in the air. Angles in degrees: 0 = hanging straight down, + = forward. */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, type Vec } from '../math';

export interface Flight {
  /** Seconds since take-off, and until touching down. */
  since: number; left: number;
  /** Leaping off one foot, this leg goes first and lands first. -1 = a jump off both feet. */
  lead: number;
  /** Leaping from platform to platform: how long the whole flight takes. */
  over?: number;
}
/** thigh, knee bend, sole against the shin */
type Leg = [number, number, number];
/** upper arm, elbow bend */
type Arm = [number, number];

/** Each move goes from take-off, through the middle of the flight, to touch-down. */
const LEAD: Leg[] = [[62, 95, -20], [80, 72, -15], [40, 22, -6]];
const TRAIL: Leg[] = [[-32, 8, -55], [-40, 42, -45], [-42, 62, -25]];
const BOTH: Leg[] = [[-4, 10, -55], [74, 104, -25], [14, 26, 8]];
const LEAD_ARM: Arm[] = [[-60, 60], [-72, 35], [-58, 55]];
const TRAIL_ARM: Arm[] = [[70, 80], [98, 40], [55, 70]];
const BOTH_ARM: Arm[] = [[95, 25], [122, 28], [52, 42]];

/** From one roof to the next, after a photo sequence: push off with the front knee up and both arms thrown forward, tuck with one shin reaching out, reach down with both legs while the arms swing back, and meet the ledge low on both feet. */
const MOMENT = [0, .2, .5, .78, 1];
const OVER_LEAD: Leg[] = [[58, 92, -15], [82, 68, -8], [94, 48, 6], [50, 44, 2], [50, 68, 12]];
const OVER_TRAIL: Leg[] = [[-32, 8, -55], [-34, 58, -45], [70, 112, -20], [36, 50, -6], [42, 72, 10]];
const OVER_LEAD_ARM: Arm[] = [[20, 60], [92, 30], [84, 18], [-48, 12], [-62, 22]];
const OVER_TRAIL_ARM: Arm[] = [[70, 70], [112, 26], [98, 24], [38, 42], [-30, 40]];
const OVER_LEAN = [.08, .22, .3, .42, .66];
function along<T extends number[]>(keys: T[], f: Flight): T {
  const s = clamp(f.since / f.over!, 0, 1), i = Math.max(0, MOMENT.slice(1).findIndex(m => s <= m)), t = smooth((s - MOMENT[i]) / (MOMENT[i + 1] - MOMENT[i]));
  return keys[i].map((a, k) => lerp(a, keys[i + 1][k], t)) as T;
}

function blend<T extends number[]>(k: T[], f: Flight): T {
  // Jumping off both feet, the body stays stretched for a moment before it tucks.
  const mid = f.lead < 0 ? smooth((f.since - .07) / .26) : smooth(f.since / .2), down = smooth(1 - f.left / (f.lead < 0 ? .42 : .5));
  return k[0].map((a, i) => lerp(lerp(a, k[1][i], mid), k[2][i], down)) as T;
}
/** Ankle from the hip for a body facing right, and the angle of the sole. */
export function airLeg(f: Flight, i: number): { ankle: Vec; sole: number } {
  const [thigh, knee, foot] = f.over ? along(i === f.lead ? OVER_LEAD : OVER_TRAIL, f) : blend(f.lead < 0 ? BOTH : i === f.lead ? LEAD : TRAIL, f);
  // Off both feet the legs are never quite together.
  const a = (thigh + (f.lead < 0 ? (i ? -7 : 7) : 0)) * RAD, b = a - knee * RAD;
  return { ankle: { x: Math.sin(a) * SIZE.thigh + Math.sin(b) * SIZE.shin, y: -Math.cos(a) * SIZE.thigh - Math.cos(b) * SIZE.shin }, sole: b + foot * RAD };
}
/** Shoulder and elbow angles, in radians. The arms work against the legs in a leap and throw the body up in a jump. */
export function airArm(f: Flight, i: number): [number, number] {
  const [a, b] = f.over ? along(i === f.lead ? OVER_LEAD_ARM : OVER_TRAIL_ARM, f) : blend(f.lead < 0 ? BOTH_ARM : i === f.lead ? LEAD_ARM : TRAIL_ARM, f);
  return [(a + (f.lead < 0 ? (i ? -9 : 6) : 0)) * RAD, b * RAD];
}
/** Forward lean: tall at take-off, folding over the knees, ready to absorb the landing. */
export const airLean = (f: Flight) => f.over ? along(OVER_LEAN.map(a => [a]), f)[0] : f.lead < 0 ? lerp(lerp(-.08, .24, smooth(f.since / .25)), .3, smooth(1 - f.left / .3)) : .14;
/** Time until a falling body has dropped by `h`. */
export const fallTime = (v: number, h: number, g: number) => (v + Math.sqrt(Math.max(0, v * v + 2 * g * clamp(h, 0, 9)))) / g;
