/** Poses in the air. Angles in degrees: 0 = hanging straight down, + = forward. */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, type Vec } from '../math';

export interface Flight {
  /** Flung or flown: nothing holds him back. */
  free?: boolean;
  /** Seconds since take-off, and until touching down. */
  since: number; left: number;
  /** Leaping off one foot, this leg goes first and lands first. -1 = a jump off both feet. */
  lead: number;
  /** Leaping from platform to platform: how long the whole flight takes. */
  over?: number;
  /** The kind of jump, after a reference of its own, and how far it dares to go into it, 0 to 1. */
  how?: How; bold?: number;
  /** Stepping off an edge, the leg that steps out. */
  first?: number;
}
/** Running: a hurdling leap, or feet first and leaning back. Down from a height: stepping off, a longer fall after stepping off, or a jump off both feet. */
export type How = 'hurdle' | 'feet' | 'step' | 'fall' | 'drop';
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
/** From take-off (0) to touch-down (1): the leg that goes first, the other one, the arms (the one on the side of the first leg first), the lean. */
type Moment = [number, Leg, Leg, Arm, Arm, number];
const KINDS: Record<How, Moment[]> = {
  // The front leg shoots out, the other one folds up under the body and comes through in front as the first one lands.
  hurdle: [
    [0, [74, 56, -10], [-34, 8, -55], [-40, 60], [45, 100], 10],
    [.24, [88, 22, -5], [-36, 38, -50], [-15, 70], [70, 70], 6],
    [.45, [82, 20, 0], [22, 128, -30], [35, 60], [60, 50], 20],
    [.65, [62, 22, 4], [50, 122, -20], [30, 60], [35, 50], 22],
    [.86, [32, 12, 6], [62, 92, -10], [50, 60], [-35, 35], 14],
    [1, [14, 14, 6], [66, 76, -6], [55, 60], [-62, 28], 9],
  ],
  // Knees up, both legs thrown out in front while the back drops behind them, then one foot after the other comes down.
  feet: [
    [0, [84, 92, -15], [-22, 8, -55], [-20, 60], [60, 80], 5],
    [.17, [90, 38, -5], [8, 95, -35], [15, 55], [45, 60], 0],
    [.3, [88, 30, 0], [56, 132, -20], [20, 40], [25, 40], 0],
    [.5, [100, 30, 5], [108, 46, 0], [-20, 12], [-10, 12], -15],
    [.64, [82, 14, 5], [103, 24, 5], [-14, 14], [-4, 14], -50],
    [.75, [60, 46, 0], [87, 10, 5], [-24, 16], [-12, 16], -56],
    [.88, [32, 36, 0], [64, 8, 5], [-45, 16], [-32, 16], -36],
    [1, [14, 16, 8], [46, 12, 5], [-28, 20], [-16, 20], -18],
  ],
  // One foot steps out into the air, the other one follows, and both land together.
  step: [
    [0, [40, 44, -6], [-10, 26, -45], [25, 40], [35, 40], 9],
    [.28, [54, 16, 4], [-14, 50, -42], [58, 24], [50, 24], 4],
    [.6, [30, 15, 2], [4, 46, -28], [60, 30], [52, 30], 4],
    [.82, [20, 20, 4], [12, 28, -4], [22, 70], [14, 70], 4],
    [1, [34, 36, 8], [26, 34, 10], [-15, 70], [-22, 70], 10],
  ],
  // The same step into the air, but there is time to fall: the arms fly up, the shins trail and the legs pass each other, then everything reaches for the ground.
  fall: [
    [0, [40, 44, -6], [-10, 26, -45], [25, 40], [35, 40], 9],
    [.2, [60, 20, 4], [-16, 46, -42], [82, 30], [66, 30], 3],
    [.42, [34, 56, -22], [6, 64, -48], [138, 38], [118, 44], -8],
    [.6, [4, 62, -46], [34, 50, -20], [158, 28], [142, 34], -9],
    [.8, [24, 22, 0], [18, 30, -8], [92, 50], [80, 50], 3],
    [1, [34, 36, 8], [26, 34, 10], [0, 65], [-10, 65], 12],
  ],
  // The arms throw the body up and stretch it like a bow, shins trailing; the legs come forward again for the landing.
  drop: [
    [0, [38, 70, -30], [30, 72, -34], [30, 60], [24, 60], 40],
    [.16, [2, 40, -50], [-6, 44, -52], [85, 30], [76, 30], 24],
    [.32, [4, 48, -50], [-6, 52, -52], [135, 45], [126, 45], 6],
    [.5, [10, 60, -45], [0, 64, -48], [165, 22], [155, 22], -7],
    [.68, [26, 44, -25], [10, 52, -32], [150, 38], [142, 38], 2],
    [.84, [18, 14, 0], [2, 20, -8], [110, 55], [100, 55], 8],
    [1, [36, 44, 8], [26, 42, 10], [45, 35], [36, 35], 22],
  ],
};
/** Row `k` of the flight, a little ahead of time to make up for how late the body follows. */
function moment<T extends number[]>(f: Flight, ahead: number, k: (m: Moment) => T): T {
  const keys = KINDS[f.how!], s = clamp((f.since + ahead) / Math.max(.1, f.since + f.left), 0, 1), i = Math.max(0, keys.slice(1).findIndex(m => s <= m[0])), [a, b] = [keys[i], keys[i + 1]], t = smooth((s - a[0]) / (b[0] - a[0]));
  const to = k(b); return k(a).map((v, j) => lerp(v, to[j], t)) as T;
}
function along<T extends number[]>(keys: T[], f: Flight): T {
  const s = clamp(f.since / f.over!, 0, 1), i = Math.max(0, MOMENT.slice(1).findIndex(m => s <= m)), t = smooth((s - MOMENT[i]) / (MOMENT[i + 1] - MOMENT[i]));
  return keys[i].map((a, k) => lerp(a, keys[i + 1][k], t)) as T;
}

function blend<T extends number[]>(k: T[], f: Flight): T {
  // Jumping off both feet, the body stays stretched for a moment before it tucks.
  const mid = f.lead < 0 ? smooth((f.since - .07) / .26) : smooth(f.since / .2), down = smooth(1 - f.left / (f.lead < 0 ? .42 : .5));
  return k[0].map((a, i) => lerp(lerp(a, k[1][i], mid), k[2][i], down)) as T;
}
/** In a long fall the limbs never hold still: they feel for a balance that is not there. */
const flail = (f: Flight, i: number, by: number) => f.how === 'fall' ? by * Math.sin(f.since * 11 + i * 2.4) * smooth((Math.min(f.since, f.left) - .12) / .25) : 0;
/** Ankle from the hip for a body facing right, and the angle of the sole. */
export function airLeg(f: Flight, i: number): { ankle: Vec; sole: number } {
  const own = f.how && moment(f, .045, m => m[i === (f.first ?? Math.max(0, f.lead)) ? 1 : 2]);
  const [thigh, knee, foot] = own || (f.over ? along(i === f.lead ? OVER_LEAD : OVER_TRAIL, f) : blend(f.lead < 0 ? BOTH : i === f.lead ? LEAD : TRAIL, f));
  // Off both feet the legs are never quite together.
  const a = (thigh + flail(f, i, 9) + (f.lead < 0 && !own ? (i ? -7 : 7) : 0)) * RAD, b = a - knee * RAD;
  return { ankle: { x: Math.sin(a) * SIZE.thigh + Math.sin(b) * SIZE.shin, y: -Math.cos(a) * SIZE.thigh - Math.cos(b) * SIZE.shin }, sole: b + foot * RAD };
}
/** Shoulder and elbow angles, in radians. The arms work against the legs in a leap and throw the body up in a jump. */
export function airArm(f: Flight, i: number): [number, number] {
  if (f.how) { const [a, b] = moment(f, .04, m => m[i === (f.first ?? Math.max(0, f.lead)) ? 3 : 4]); return [(a + flail(f, i, 16)) * RAD, (b + flail(f, i + 1, 10)) * RAD]; }
  const [a, b] = f.over ? along(i === f.lead ? OVER_LEAD_ARM : OVER_TRAIL_ARM, f) : blend(f.lead < 0 ? BOTH_ARM : i === f.lead ? LEAD_ARM : TRAIL_ARM, f);
  return [(a + (f.lead < 0 ? (i ? -9 : 6) : 0)) * RAD, b * RAD];
}
/** Forward lean: tall at take-off, folding over the knees, ready to absorb the landing. */
export const airLean = (f: Flight) => f.how ? moment(f, .1, m => [m[5]])[0] * RAD * (f.how === 'feet' ? f.bold ?? 1 : 1) : f.over ? along(OVER_LEAN.map(a => [a]), f)[0] : f.lead < 0 ? lerp(lerp(-.08, .24, smooth(f.since / .25)), .3, smooth(1 - f.left / .3)) : .14;
/** Time until a falling body has dropped by `h`. */
export const fallTime = (v: number, h: number, g: number) => (v + Math.sqrt(Math.max(0, v * v + 2 * g * clamp(h, 0, 25)))) / g;
