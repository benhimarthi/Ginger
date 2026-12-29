/**
 * Holding on to a bare surface that the grappling hook pulled him to, by hands and feet, for as long as the strength lasts. Off a ceiling
 * the feet come first, and he hangs from his hands for a moment before he drops; down a wall he slides, faster and faster.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

export type Surface = 'wall' | 'roof';
/** From the surface to the shoulders. */
export const OFF = { wall: .43, roof: .42 };
/** Belly to the ceiling; hanging from the hands once the feet are off; and against a wall, holding on and sliding. */
const FLAT: Shape = { tilt: 0, rel: [4, 5, 4], head: 16, thigh: [104, 84], knee: [96, 70], foot: [0, 0], arm: [90, 90], elbow: [40, 40] };
const HANG: Shape = { tilt: 0, rel: [0, -1, -2], head: 10, thigh: [30, 6], knee: [30, 38], foot: [-28, -34], arm: [165, 165], elbow: [10, 10] };
const HOLD: Shape = { tilt: 0, rel: [4, 5, 5], head: -14, thigh: [92, 50], knee: [104, 84], foot: [0, 0], arm: [120, 100], elbow: [40, 40] };
const SLIP: Shape = { tilt: 0, rel: [2, 2, 3], head: 14, thigh: [62, 26], knee: [84, 58], foot: [0, 0], arm: [150, 130], elbow: [30, 30] };
/** Seconds to get all four onto the surface, and to come off a ceiling. */
const SETTLE = .3, COMES_OFF = .42;
/** Sliding down a wall: how quickly it speeds up, m/s², and the most, m/s. */
const SLIDE = 3.2, FASTEST = 3.4;

export class Cling {
  t = 0; v: Vec = { x: 0, y: 0 };
  /** 0 = holding fast, 1 = off the ceiling, or sliding freely down the wall. */
  loose = 0;
  private from: Shape; private off: Vec; private offV: Vec; private hands: Vec[]; private ankles: Vec[]; private soles: number[]; private last: Vec; private speed = 0; private at: Vec;
  /** `at`: where on the surface; `lasts`: seconds he can hold on. */
  constructor(pose: Pose, v: Vec, readonly surface: Surface, at: Vec, private f: Facing, private lasts: number) {
    this.at = { ...at }; const s = mix(pose.shoulders[0], pose.shoulders[1], .5), to = this.shoulder(); this.off = { x: s.x - to.x, y: s.y - to.y }; this.offV = v;
    this.from = shapeOf(pose, 0); this.hands = pose.hands.map(h => ({ ...h })); this.ankles = pose.ankles.map(a => ({ ...a })); this.soles = [...pose.soles]; this.last = { ...pose.pelvis };
  }
  get sliding() { return this.surface === 'wall' && this.loose > 0; }
  /** Nothing holds him any longer. */
  get off_() { return this.surface === 'roof' && this.loose >= 1; }
  /** How much of the strength is left, 1 to 0. */
  get left() { return clamp(1 - this.t / this.lasts, 0, 1); }
  /** Gives up now. */
  tire() { this.t = Math.max(this.t, this.lasts); }
  private shoulder(): Vec { return this.surface === 'wall' ? { x: this.at.x - this.f * OFF.wall, y: this.at.y } : { x: this.at.x, y: this.at.y - lerp(OFF.roof, .53, smooth(this.loose)) }; }
  step(dt: number, heavy: number): Pose {
    this.t += dt; const { f, at } = this, wall = this.surface === 'wall';
    if (this.t > this.lasts) {
      this.loose = Math.min(1, this.loose + dt / COMES_OFF);
      if (wall) { this.speed = Math.min(FASTEST, this.speed + SLIDE * Math.sqrt(heavy) * dt); at.y -= this.speed * dt; this.hands.forEach(h => { h.y -= this.speed * dt; }); this.ankles.forEach(a => { a.y -= this.speed * dt; }); }
    }
    const k = smooth(this.t / SETTLE), l = smooth(this.loose), weak = smooth((this.t - this.lasts + .8) / .8) * (1 - l), shake = weak * Math.sin(this.t * 55) * .007; // the strength goes
    const s = blend(this.from, wall ? blend(HOLD, SLIP, l) : blend(FLAT, HANG, l), k); s.tilt = 0;
    const lean = wall ? lerp(.24, .14, l) : lerp(-1.5, .03, l), own = build(s, 0, 0, f), sh = mix(own.shoulders[0], own.shoulders[1], .5), slant = Math.atan2(sh.x * f, sh.y);
    const p = build(s, 0, lerp(slant + this.from.tilt * Math.PI / 180, lean, k) - slant, f), r = mix(p.shoulders[0], p.shoulders[1], .5), to = this.shoulder(), rest = 1 - k, fade = this.t * Math.max(0, 1 - this.t / SETTLE) ** 2;
    const q = moved(p, to.x + this.off.x * rest + this.offV.x * fade - r.x, to.y + this.off.y * rest + this.offV.y * fade + shake - r.y), c = mix(q.shoulders[0], q.shoulders[1], .5);
    [0, 1].forEach(i => {
      const hand = wall ? { x: at.x - f * .035, y: at.y + (i ? .12 : .38) + l * .1 } : { x: at.x + (i ? -.17 : .19) * f, y: at.y - .035 }, soon = smooth(this.t / .12); [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], mix(this.hands[i], hand, soon), SIZE.upper, SIZE.fore, -1, f);
      const foot = wall ? { x: at.x - f * .1, y: at.y - (i ? 1.12 : .82) - l * .12 } : { x: c.x + f * (i ? .42 : .74), y: at.y - .08 }, holds = wall ? k : k * (1 - smooth(this.loose * 1.6));
      const free = q.ankles[i], start = mix(this.ankles[i], free, wall ? 0 : k), to = wall ? mix(this.ankles[i], foot, k) : mix(start, foot, holds);
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], to, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = lerp(wall ? this.soles[i] : lerp(this.soles[i], q.soles[i], k), wall ? .9 : Math.PI, holds);
    });
    this.v = { x: (q.pelvis.x - this.last.x) / dt, y: (q.pelvis.y - this.last.y) / dt }; this.last = { ...q.pelvis }; return q;
  }
}
