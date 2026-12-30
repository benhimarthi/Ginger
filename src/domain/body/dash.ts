/**
 * A dash: closing the distance to something in front, or getting away from it, faster than any run. Forwards it
 * slides on both feet, a little crouched; backwards it springs off and skims just above the ground.
 * Its speed follows a strong ease in and out: a moment of gathering, a burst, and a long settling. The gathering is
 * kept very short, because the player is waiting for it.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

/** Forwards: sinking with the weight back, then leaning into the slide with one foot ahead of the other, then braking: the hips stop, the chest and arms carry on. */
const GATHER: Shape = { tilt: 14, rel: [9, 12, 10], head: -30, thigh: [88, 34], knee: [98, 84], foot: [0, 0], arm: [-52, -64], elbow: [34, 34] };
const SLIDE: Shape = { tilt: 22, rel: [8, 8, 6], head: -28, thigh: [82, 0], knee: [64, 34], foot: [0, 0], arm: [-38, 48], elbow: [34, 74] };
export const BRAKE: Shape = { tilt: -4, rel: [9, 13, 12], head: -14, thigh: [52, 6], knee: [40, 64], foot: [0, 0], arm: [46, 62], elbow: [30, 40] };
/** Backwards: chest over the hips, front leg left behind, guard up. */
const RETREAT: Shape = { tilt: 8, rel: [6, 8, 8], head: -14, thigh: [58, 14], knee: [22, 72], foot: [6, -26], arm: [58, 36], elbow: [84, 96] };
/** Setting down, one foot in front of the other. */
export const STANCE: Shape = { tilt: 16, rel: [5, 5, 4], head: -16, thigh: [54, 6], knee: [52, 40], foot: [0, 0], arm: [22, 8], elbow: [50, 46] };
/** Seconds to change from one of these to the next, and height above the ground. */
const CHANGE = .08, SKIM = .045;
/** Share of the top speed it starts with, and below which it is braking. */
const START = .08, BRAKING = .3;

/** How far, how long until the burst is at its fastest, how quickly that dies down again (1/s), and how long in all. */
export interface Burst { far: number; gather: number; fade: number; time: number }

export class Dash {
  private s = 0;
  private from: Shape; private high: number;
  /** Where the current push began, its top speed, and how it gets there. + = the way it goes. */
  private x0: number; private burst!: Burst; private top = 0; private rise = 0;
  private into = 0; private lean = 0; private brake = 0; private out = 0; private x: number;
  /** Speed over the ground, + = the way it faces. */
  speed: number;
  /** The second, longer push: so fast that it leaves shadows. */
  twice = false;
  /** From one combination into the next. */
  links = false;
  /** After somebody he has sent flying. */
  chases = false;
  /** Still gathering when it was pushed on. */
  private waiting = false;
  constructor(pose: Pose, /** 1 = forwards, -1 = backwards. */ readonly way: 1 | -1, readonly lead: number, burst: Burst, speed: number, private leave: number, private ground: Ground) {
    this.from = shapeOf(pose, lead); this.x0 = this.x = pose.com.x; this.high = pose.pelvis.y - ground(pose.pelvis.x);
    this.speed = speed; this.push(burst);
  }
  get done() { return this.s >= this.burst.time; }
  /** How far it still has to go, m. */
  get left() { return this.burst.far - this.gone(this.s); }
  /** Past its fastest. */
  get fading() { return this.s > this.burst.gather + .02; }
  /** Moving fast enough to leave shadows. */
  get streaking() { return this.twice && this.way > 0 && this.speed > 4; }

  /** The top speed that covers exactly this distance in this time, starting from the speed it has. */
  private push(b: Burst) {
    this.burst = b; this.s = 0; this.x0 = this.x;
    let low = 0, high = 80;
    for (let i = 0; i < 40; i++) { this.top = (low + high) / 2; this.rise = Math.log(this.top / Math.max(this.speed * this.way, START * this.top)) / b.gather; if (this.gone(b.time) < b.far) low = this.top; else high = this.top; }
  }
  private gone(s: number) {
    const { top, rise, leave, burst: { gather, fade, time } } = this, up = Math.min(s, gather), u = clamp(s / time, 0, 1);
    const first = Math.abs(rise) < 1e-6 ? up : (Math.exp(rise * (up - gather)) - Math.exp(-rise * gather)) / rise, then = s > gather ? (1 - Math.exp(-fade * (s - gather))) / fade : 0;
    return top * (first + then) + leave * time * (u ** 3 - u ** 4 / 2);
  }
  /** Ran into somebody: he stops, there. */
  halted = false;
  halt() { this.halted = true; this.push({ far: .1, gather: .01, fade: 18, time: .14 }); this.twice = false; }
  /** Pushed on from here. */
  further(burst: Burst) {
    const wait = this.burst.gather - this.s, gather = Math.max(burst.gather, wait); // pressed twice at once: it still gathers first
    this.push({ ...burst, gather, time: burst.time + gather - burst.gather }); this.twice = true; this.waiting = wait > 0;
  }

  step(dt: number, f: Facing): Pose {
    const { burst: b, ground, lead } = this; this.s = Math.min(b.time, this.s + dt);
    const slides = this.way > 0, turn = dt / CHANGE, last = b.time - this.s <= CHANGE + dt, x = this.x0 + f * this.way * this.gone(this.s);
    const to = (v: number, on: boolean, pace = 1) => clamp(v + (on ? turn : -turn) * pace, 0, 1);
    this.speed = this.done ? this.leave * this.way : dt ? (x - this.x) * f / dt : this.speed; this.x = x;
    this.into = to(this.into, true, 1.5); this.lean = to(this.lean, this.twice && !this.waiting || this.s > b.gather * .72, 1.6); this.out = to(this.out, last);
    this.brake = to(this.brake, this.s > b.gather && Math.abs(this.speed) < BRAKING * this.top, .9);
    const k = smooth(this.into), o = this.done ? 1 : smooth(this.out), down = slides ? Math.max(k, o) : o; // how firmly the feet are on the ground
    const own = slides ? blend(blend(GATHER, SLIDE, smooth(this.lean)), BRAKE, smooth(this.brake)) : RETREAT;
    const p = build(blend(blend(this.from, own, k), STANCE, o), lead, 0, f), q0 = moved(p, x - p.com.x, 0);
    const floor = Math.max(...q0.ankles.map((a, i) => ground(a.x) + SIZE.foot.height + SKIM * k * (1 - down) - p.ankles[i].y));
    const q = moved(q0, 0, lerp(ground(q0.pelvis.x) + this.high, floor, k));
    for (const i of [0, 1]) {
      const low = ground(q.ankles[i].x) + SIZE.foot.height, at: Vec = { x: q.ankles[i].x, y: Math.max(low, lerp(q.ankles[i].y, low, down)) };
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], at, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = lerp(q.soles[i], 0, down);
    }
    return q;
  }
}
