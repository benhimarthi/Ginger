/**
 * The big jump, after a reference video: off one foot at a run, headlong with the legs flying up behind, onto the hands,
 * over the shoulders and the rounded back, and up on the feet again. The centre of mass flies a plain arc until the hands are down;
 * from there on whichever part is lowest rests on the ground.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend, blend, build, moved, resting, shapeOf, type Shape } from './figure';

/** `tilt` keeps counting through the whole turn. Pairs are [the leg that flew up first, the one that pushed]. */
const key = (tilt: number, rel: number, head: number, thigh: number[], knee: number[], foot: number, arm: number[], elbow: number[]): Shape => ({ tilt, rel: [rel, rel, rel], head, thigh, knee, foot: [foot, foot], arm, elbow });
type Keys = [number, Shape][];
const AIR: Keys = [
  [0, key(36, 6, -18, [-4, 16], [45, 10], -45, [128, 112], [12, 50])],
  [.25, key(68, 6, -28, [-12, 46], [26, 44], -45, [146, 128], [12, 30])],
  [.55, key(97, 5, -30, [-28, 58], [8, 52], -45, [136, 130], [12, 14])],
  [.8, key(120, 5, -22, [-38, 36], [10, 52], -40, [146, 142], [8, 8])],
  [1, key(148, 4, -6, [-22, 0], [16, 55], -35, [158, 154], [6, 6])],
];
/** Into water, after "Run To Dive": over the front foot while the other leg kicks up behind and the arms swing through, off flat with the arms stretched ahead, the free knee bent, then the legs close and it goes in along one line. */
const PUSHED = key(93, 2, -26, [-34, 52], [14, 14], -40, [168, 160], [8, 12]);
const OFF: Keys = [[0, key(48, 6, -20, [4, 30], [30, 46], -10, [40, 30], [20, 26])], [.55, key(74, 5, -26, [-8, 40], [10, 34], -30, [112, 102], [18, 22])], [1, PUSHED]];
const DIVE: Keys = [
  [0, PUSHED],
  [.28, key(101, 2, -24, [-6, 26], [82, 12], -42, [166, 158], [5, 8])],
  [.52, key(119, 2, -14, [-8, 6], [66, 14], -46, [170, 163], [4, 6])],
  [.76, key(140, 1, -4, [-8, -5], [36, 20], -50, [174, 167], [3, 4])],
  [1, key(158, 0, 0, [-7, -4], [9, 14], -55, [176, 170], [2, 3])],
];
const GROUND: Keys = [
  AIR[4],
  [.08, key(174, 5, 30, [12, 2], [48, 60], -30, [160, 156], [50, 54])],
  [.17, key(192, 11, 46, [46, 22], [90, 84], -25, [140, 136], [92, 96])],
  [.28, key(232, 19, 44, [86, 64], [106, 94], -20, [100, 96], [88, 90])],
  [.4, key(288, 18, 38, [106, 98], [102, 98], -15, [96, 90], [40, 44])],
  [.54, key(332, 13, 20, [92, 84], [82, 80], -10, [108, 100], [14, 16])],
  [.68, key(354, 12, 0, [106, 98], [104, 104], 4, [104, 96], [14, 18])],
  [.8, key(374, 12, -16, [114, 104], [120, 118], 20, [44, 36], [20, 24])],
  [.92, key(392, 8, -26, [112, 92], [104, 96], 26, [0, -10], [22, 26])],
  [1, key(390, 7, -24, [92, 62], [82, 74], 22, [10, -24], [40, 40])],
];
const at = (keys: Keys, t: number): Shape => { let k = 1; while (k < keys.length - 1 && t > keys[k][0]) k++; const [t0, a] = keys[k - 1], [t1, b] = keys[k]; return blend(a, b, clamp((t - t0) / (t1 - t0), 0, 1)); };

/** Seconds from the hands to the feet, and the speed kept. */
const PUSH = .17, OVER = .95, KEEP = .72, LEAST = 2.4;

export class Plunge {
  private s = 0;
  private from: Shape; private com: Vec; private x: number; private y = 0;
  private hands: Vec[] | null = null; /** Seconds before it leaves the ground, over the foot that stands there. */ private push = 0; private foot: Vec | null = null;
  /** Time in the air. */
  readonly air: number;
  /** Speed over the ground, + = the way it faces. */
  speed: number;
  constructor(pose: Pose, readonly lead: number, private run: number, private up: number, private g: number, private ground: Ground, private wet = false) {
    const f = pose.facing, end = build(wet ? DIVE[4][1] : AIR[4][1], lead, 0, f);
    this.from = shapeOf(pose, lead); this.com = { ...pose.com }; this.x = pose.com.x; this.speed = run;
    const foot = pose.ankles[1 - lead]; if (wet && lead >= 0 && foot.y - SIZE.foot.height < ground(foot.x) + .08) { this.push = PUSH; this.foot = { ...foot }; this.com.x += f * run * PUSH; this.com.y += up * PUSH / 2; }
    let t = up / g; const low = (T: number) => { const x = this.com.x + f * run * T - end.com.x; return resting(end, x, ground) + end.com.y; };
    while (t < 3 && this.com.y + up * t - g * t * t / 2 > low(t)) t += 1 / 240;
    this.air = t;
  }
  /** How far it goes altogether. */
  get far() { return this.run * (this.push + this.air) + (this.run + this.leave) / 2 * OVER; }
  get done() { return this.s >= this.push + this.air + OVER; }
  /** Hands or back on the ground. */
  get down() { return this.s >= this.push + this.air; }
  /** Speed downwards at which it comes down. */
  get hit() { return Math.max(0, this.g * this.air - this.up); }
  private get leave() { return Math.min(this.run, Math.max(LEAST, this.run * KEEP)); }
  step(dt: number, f: Facing): Pose {
    this.s = Math.min(this.push + this.air + OVER, this.s + dt);
    const { air, com, up, g, run, push } = this, s = this.s - push;
    if (s < 0) {
      const u = this.s / push, p = build(blend(this.from, at(OFF, u), smooth(u / .5)), this.lead, 0, f), i = 1 - this.lead, foot = this.foot!;
      this.x = com.x + f * run * s; const q = moved(p, this.x - p.com.x, com.y - up * push / 2 * (1 - u * u) - p.com.y); this.speed = run;
      // The standing foot stays, up onto its toes, for as long as the leg reaches.
      const hip = q.hips[i], heel = { x: foot.x + f * .05 * u, y: foot.y + .13 * smooth(u) }, far = Math.hypot(heel.x - hip.x, heel.y - hip.y), most = (SIZE.thigh + SIZE.shin) * .995, k = Math.min(1, most / far);
      [q.knees[i], q.ankles[i]] = bend(hip, { x: hip.x + (heel.x - hip.x) * k, y: hip.y + (heel.y - hip.y) * k }, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = -f * .9 * smooth(u); return q;
    }
    if (s < air) {
      const t = s / air, p = build(this.wet && push ? at(DIVE, t) : blend(this.from, at(this.wet ? DIVE : AIR, t), smooth(t / .22)), this.lead, 0, f);
      this.x = com.x + f * run * s; const px = this.x - p.com.x;
      this.y = Math.max(com.y + up * s - g * s * s / 2 - p.com.y, resting(p, px, this.ground)); this.speed = run;
      return moved(p, px, this.y);
    }
    const t = (s - air) / OVER, p = build(at(GROUND, t), this.lead, 0, f);
    this.speed = lerp(run, this.leave, smooth(t)); this.x += f * this.speed * dt;
    const px = this.x - p.com.x, want = resting(p, px, this.ground);
    this.y = clamp(want, this.y - 6 * dt, this.y + 8 * dt);
    const q = moved(p, px, this.y); this.hands ??= q.hands.map(h => ({ x: h.x, y: this.ground(h.x) + .035 }));
    // The hands stay where they came down while the arms give way.
    const grip = 1 - smooth((t - .1) / .08);
    if (grip) for (const i of [0, 1]) { const h = this.hands[i]; [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], { x: lerp(q.hands[i].x, h.x, grip), y: lerp(q.hands[i].y, h.y, grip) }, SIZE.upper, SIZE.fore, -1, f); }
    return q;
  }
}
