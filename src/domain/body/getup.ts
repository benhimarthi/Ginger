/**
 * Getting up off the ground, after two filmed references: one from lying on the front, one from lying on the back.
 * The places of the hips, feet and hands are read off the film and scaled to this body; the limbs reach for them.
 * It starts from however the body really lies.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend } from './figure';
import { curve, type Key } from './moves';
import { centreOfMass, chestLean, shoulderOf, spinePoints, type Trunk } from './trunk';

/**
 * One moment: seconds, hips [ahead, up, tilt], bend of each spine joint, head against the chest, then each foot
 * [ahead, up, pitch] and each hand [ahead, up]. Metres ahead of where the hips lay and above the ground, degrees.
 */
type Row = [at: number, hips: number[], spine: number, head: number, foot0: number[], foot1: number[], hand0: number[], hand1: number[]];

const FRONT: Row[] = [
  [.3, [0, .11, 88], -2, -28, [-.86, .13, -85], [-.86, .13, -85], [.44, .035], [.5, .035]],     // hands pulled in under the shoulders
  [.7, [0, .13, 72], -8, -14, [-.85, .13, -80], [-.85, .13, -80], [.44, .035], [.5, .035]],     // chest pushed up, hips still down
  [.98, [.01, .525, 95], 2, -38, [-.66, .14, -66], [-.74, .14, -68], [.45, .035], [.53, .035]],   // hips up, on hands and toes
  [1.14, [.03, .53, 97], 2, -42, [-.38, .19, -52], [-.7, .14, -66], [.46, .035], [.54, .035]],   // one knee coming through
  [1.34, [.06, .53, 94], 3, -44, [.2, .08, 0], [-.6, .15, -62], [.46, .035], [.54, .035]],       // that foot planted under the chest
  [1.57, [.08, .6, 88], 5, -46, [.2, .08, 0], [-.28, .2, -50], [.42, .2], [.52, .035]],         // weight over it, one hand off the ground
  [1.8, [.1, .76, 64], 7, -36, [.2, .08, 0], [.06, .08, 0], [.42, .42], [.44, .34]],            // the other foot beside it, still bent over
  [2.1, [.12, .88, 24], 6, -18, [.2, .08, 0], [.06, .08, 0], [.36, .68], [.32, .7]],            // unfolding
];
/** The part of it left to do when one knee, or both, are under the body already. */
const PLANTED = 4, SOONER = .75;
const BACK: Row[] = [
  [.36, [0, .11, -70], 13, 18, [.74, .1, 24], [.7, .1, 24], [.42, .44], [.45, .36]],            // head and shoulders curled up, arms reaching
  [.7, [0, .11, -28], 13, 8, [.54, .08, 0], [.42, .08, 0], [.4, .52], [-.26, .035]],            // sitting, knees bent, a hand behind
  [.95, [.02, .12, -8], 14, 4, [.54, .08, 0], [.42, .08, 0], [.52, .44], [-.22, .035]],         // chest over the knees
  [1.2, [.16, .27, 24], 12, -8, [.54, .08, 0], [.42, .08, 0], [.66, .32], [-.12, .04]],         // pushed off the ground, tipping forward
  [1.45, [.32, .45, 46], 9, -20, [.54, .08, 0], [.42, .08, 0], [.76, .26], [.2, .18]],          // squatting, weight over the feet
  [1.71, [.38, .72, 44], 7, -20, [.54, .08, 0], [.42, .08, 0], [.72, .45], [.64, .42]],
  [2, [.43, .88, 22], 6, -14, [.54, .08, 0], [.42, .08, 0], [.67, .68], [.62, .7]],             // unfolding
];
/** Lowest a knee or elbow may be, m; and room kept to a wall when standing. */
const JOINT = .055, ROOM = .6;

/** Seconds until the limbs have found their places, and the middle of the range of each joint, radians, + = forward. */
const SETTLE = .7, FOLDED = 60 * RAD, THIGH = 40 * RAD, KNEE = -76 * RAD, SHOULDER = 42 * RAD, ELBOW = 73 * RAD;
/** Angles of a limb's two joints: against the body, and against each other. */
function joints(root: Vec, m: Vec, e: Vec, body: number, mid1: number, mid2: number, f: Facing) {
  const hang = (a: Vec, b: Vec) => Math.atan2((b.x - a.x) * f, a.y - b.y), near = (a: number, to: number) => to + wrap(a - to), a = hang(root, m);
  return [near(a + body, mid1), near(hang(m, e) - a, mid2)];
}

/** How fast it goes with no mastery, and with all of it. Halfway between, the times above are as they are. */
const HEAVY = .65, NIMBLE = 1 / HEAVY;

/** Lying on its back, rather than on its front? */
export const onItsBack = (p: Pose) => (p.spine[3].x - p.pelvis.x) * p.facing < 0;

export class GetUp {
  private s = 0;
  private rows: Row[]; private first: Row; private shift = 0; private x0: number;
  /** The foot that is planted first. */
  readonly lead: number; readonly speed = 0;
  constructor(from: Pose, private ground: Ground, /** Metres free this way from x, up to `far`. */ free: (x: number, way: number, far: number) => number, /** Mastery of movement, 0 to 1. */ mastery: number) {
    this.rate = HEAVY * (NIMBLE / HEAVY) ** mastery;
    const f = from.facing, back = onItsBack(from), deg = (a: number, near: number) => near + wrap(a - near * RAD) / RAD;
    this.x0 = from.pelvis.x;
    const lean = [0, 1, 2].map(i => Math.atan2((from.spine[i + 1].x - from.spine[i].x) * f, from.spine[i + 1].y - from.spine[i].y));
    this.legs = from.knees.map((m, i) => joints(from.hips[i], m, from.ankles[i], from.tilt, THIGH, KNEE, f)); this.arms = from.elbows.map((m, i) => joints(from.shoulders[i], m, from.hands[i], lean[2], SHOULDER, ELBOW, f));
    // One leg caught behind a sitting body: up through one knee.
    const behind = this.legs.map((l, i) => back && l[0] < 0 && (from.knees[i].x - this.x0) * f < -.1), kneel = behind.some(b => b), under = this.legs.map((l, i) => (kneel ? !behind[i] : l[0] > FOLDED)); this.lead = under[1] && !under[0] ? 1 : 0;
    this.rows = back && !kneel ? BACK : !under[this.lead] ? FRONT : FRONT.slice(PLANTED).map(([t, hips, spine, head, foot0, foot1, ...hands]) => [t - SOONER, hips, spine, head, foot0, under[0] && under[1] ? [.06, .08, 0] : foot1, ...hands]);
    const at = (v: Vec) => [(v.x - this.x0) * f, v.y - ground(v.x)], tilt = deg(from.tilt, back ? -90 : 90);
    this.bends = lean.map((a, i) => deg(a - (i ? lean[i - 1] : from.tilt), 0));
    const foot = (i: number) => [...at(from.ankles[i]), deg(from.soles[i], back ? 45 : -80)];
    this.first = [0, [...at(from.pelvis), tilt], 0, clamp(deg(from.headAngle - lean[2], 0), -65, 65), foot(this.lead), foot(1 - this.lead), at(from.hands[0]), at(from.hands[1])];
    // Lying against a wall: shuffle away from it while getting the feet down.
    const stand = this.x0 + f * this.rows[this.rows.length - 1][1][0];
    for (const way of [-1, 1]) this.shift -= way * (ROOM - free(stand, way, ROOM));
  }
  private rate: number; private bends: number[]; private legs: number[][]; private arms: number[][];
  private get end() { return this.rows[this.rows.length - 1][0]; }
  get done() { return this.s >= this.end; }

  step(dt: number, f: Facing): Pose {
    this.s = Math.min(this.end, this.s + dt * this.rate);
    const t = this.s, { first, rows, ground } = this, at = (get: (r: Row) => number, start = get(first)) => curve([[0, start], ...rows.map((r): Key => [r[0], get(r)])], t);
    const shift = this.shift * smooth(clamp(t / .6, 0, 1));
    const place = (k: 1 | 4 | 5 | 6 | 7): Vec => { const x = this.x0 + f * at(r => r[k][0]) + shift; return { x, y: ground(x) + at(r => r[k][1]) }; };
    const pelvis = place(1), slope = Math.atan((ground(pelvis.x + .3) - ground(pelvis.x - .3)) / .6) * f, lying = smooth(clamp(t / .3, 0, 1)) * (1 - smooth(clamp((t - .7) / .7, 0, 1)));
    const trunk: Trunk = { pelvis, tilt: at(r => r[1][2]) * RAD - clamp(slope, -.7, .7) * lying, rel: this.bends.map(b => at(r => r[2], b) * RAD) };
    const spine = spinePoints(trunk, f), headAngle = chestLean(trunk) + at(r => r[3]) * RAD, len = SIZE.neck + SIZE.head * .8, sh = shoulderOf(spine);
    // Knees and elbows rest on the ground rather than going through it.
    const limb = (root: Vec, to: Vec, l1: number, l2: number, way: number): [Vec, Vec] => {
      const [m, e] = bend(root, to, l1, l2, way, f), low = ground(m.x) + JOINT;
      if (m.y >= low) return [m, e];
      const drop = clamp(root.y - low, -l1, l1), mid = { x: root.x + (Math.sign(m.x - root.x) || 1) * Math.sqrt(l1 * l1 - drop * drop), y: root.y - drop };
      const dx = to.x - mid.x, dy = Math.max(to.y, ground(to.x) + .03) - mid.y, d = Math.hypot(dx, dy) || 1;
      return [mid, { x: mid.x + dx / d * l2, y: mid.y + dy / d * l2 }];
    };
    const legs = (this.lead ? [5, 4] as const : [4, 5] as const).map(k => limb(pelvis, place(k), SIZE.thigh, SIZE.shin, 1)), arms = ([6, 7] as const).map(k => limb(sh, place(k), SIZE.upper, SIZE.fore, -1));
    const ankles = legs.map(l => l[1]), hands = arms.map(l => l[1]);
    const p: Pose = {
      facing: f, pelvis, tilt: trunk.tilt, spine, head: { x: spine[3].x + f * (Math.sin(headAngle) * len + .02), y: spine[3].y + Math.cos(headAngle) * len }, headAngle,
      hips: [pelvis, pelvis], knees: legs.map(l => l[0]), ankles, soles: [at(r => r[this.lead ? 5 : 4][2]) * RAD, at(r => r[this.lead ? 4 : 5][2]) * RAD],
      shoulders: [sh, sh], elbows: arms.map(l => l[0]), hands, com: centreOfMass(trunk, f, hands, ankles), support: null,
    };
    // The limbs may lie in ways a reach cannot make: turn each joint from how it really was, the way that joint can turn.
    const k = smooth(clamp(t / SETTLE, 0, 1));
    if (k < 1) for (const i of [0, 1]) {
      [p.knees[i], p.ankles[i]] = this.turned(pelvis, p.knees[i], p.ankles[i], trunk.tilt, this.legs[i], THIGH, KNEE, SIZE.thigh, SIZE.shin, k, f);
      [p.elbows[i], p.hands[i]] = this.turned(sh, p.elbows[i], p.hands[i], chestLean(trunk), this.arms[i], SHOULDER, ELBOW, SIZE.upper, SIZE.fore, k, f);
    }
    return p;
  }
  /** Part of the way from the joint angles it had to those of a limb that reaches its place. */
  private turned(root: Vec, m: Vec, e: Vec, body: number, was: number[], mid1: number, mid2: number, l1: number, l2: number, k: number, f: Facing): [Vec, Vec] {
    const now = joints(root, m, e, body, mid1, mid2, f), a = lerp(was[0], now[0], k) - body, b = a + lerp(was[1], now[1], k);
    const { ground } = this, up = (v: Vec, r: number): Vec => ({ x: v.x, y: Math.max(v.y, ground(v.x) + r) });
    const q = up({ x: root.x + f * Math.sin(a) * l1, y: root.y - Math.cos(a) * l1 }, JOINT);
    return [q, up({ x: q.x + f * Math.sin(b) * l2, y: q.y - Math.cos(b) * l2 }, .035)];
  }
}
