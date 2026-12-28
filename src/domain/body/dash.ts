/**
 * A dash: closing the distance to something in front, or getting away from it, faster than any run. Forwards it
 * slides on both feet, a little crouched; backwards it springs off and skims just above the ground.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

/** Forwards: crouched and leaning into it, one foot ahead of the other, both on the ground. Backwards: chest over the hips, front leg left behind, guard up. */
const SLIDE: Shape = { tilt: 22, rel: [8, 8, 6], head: -28, thigh: [82, 0], knee: [64, 34], foot: [0, 0], arm: [-38, 48], elbow: [34, 74] };
const RETREAT: Shape = { tilt: 8, rel: [6, 8, 8], head: -14, thigh: [58, 14], knee: [22, 72], foot: [6, -26], arm: [58, 36], elbow: [84, 96] };
/** Setting down, one foot in front of the other. */
const STANCE: Shape = { tilt: 16, rel: [5, 5, 4], head: -16, thigh: [54, 6], knee: [52, 40], foot: [0, 0], arm: [22, 8], elbow: [50, 46] };
/** Seconds to change from one of these to the next, height above the ground, and how much faster than its average it starts. */
const CHANGE = .075, SKIM = .045, BURST = 1.6;

export class Dash {
  private s = 0;
  private from: Shape; private high: number;
  /** Where the current stretch began, how far it goes, how long it takes, and its speed at both ends; + = the way it faces. */
  private x0: number; private far: number; private v0: number;
  private into = 0; private out = 0; private x: number;
  /** Speed over the ground, + = the way it faces. */
  speed: number;
  /** The second, longer push: so fast that it leaves shadows. */
  twice = false;
  constructor(pose: Pose, /** 1 = forwards, -1 = backwards. */ readonly way: 1 | -1, readonly lead: number, far: number, private time: number, private leave: number, private ground: Ground) {
    this.from = shapeOf(pose, lead); this.x0 = this.x = pose.com.x; this.high = pose.pelvis.y - ground(pose.pelvis.x);
    this.far = far * way; this.v0 = this.speed = BURST * this.far / time;
  }
  get done() { return this.s >= this.time; }
  /** How far it still has to go, m. */
  get left() { return Math.abs(this.far - this.gone(this.s)); }
  private gone(s: number) {
    const u = clamp(s / this.time, 0, 1), u2 = u * u, u3 = u2 * u, T = this.time;
    return (u3 - 2 * u2 + u) * T * this.v0 + (3 * u2 - 2 * u3) * this.far + (u3 - u2) * T * this.leave * this.way;
  }
  /** Pushed on: from here this far, in this time. */
  further(far: number, time: number) {
    this.x0 = this.x; this.s = 0; this.far = far * this.way; this.time = time; this.twice = true;
    this.v0 = this.way * Math.max(Math.abs(this.speed), BURST * .85 * far / time);
  }
  step(dt: number, f: Facing): Pose {
    this.s = Math.min(this.time, this.s + dt);
    const { ground, lead } = this, slides = this.way > 0, last = this.time - this.s <= CHANGE + dt, turn = dt / CHANGE;
    this.into = Math.min(1, this.into + turn); this.out = clamp(this.out + (last ? turn : -turn), 0, 1);
    const k = smooth(this.into), o = this.done ? 1 : smooth(this.out), down = slides ? Math.max(k, o) : o; // how firmly the feet are on the ground
    const p = build(blend(blend(this.from, this.way > 0 ? SLIDE : RETREAT, k), STANCE, o), lead, 0, f), x = this.x0 + f * this.gone(this.s);
    const q0 = moved(p, x - p.com.x, 0), floor = Math.max(...q0.ankles.map((a, i) => ground(a.x) + SIZE.foot.height + SKIM * k * (1 - down) - p.ankles[i].y));
    const q = moved(q0, 0, lerp(ground(q0.pelvis.x) + this.high, floor, k));
    for (const i of [0, 1]) {
      const low = ground(q.ankles[i].x) + SIZE.foot.height, to: Vec = { x: q.ankles[i].x, y: Math.max(low, lerp(q.ankles[i].y, low, down)) };
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], to, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = lerp(q.soles[i], 0, down);
    }
    this.speed = this.done ? this.leave * this.way : dt ? (x - this.x) * f / dt : this.speed; this.x = x;
    return q;
  }
}
