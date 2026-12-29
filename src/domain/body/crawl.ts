/** Getting about without legs: on the elbows, one arm reaching while the other pulls. With one arm it goes in jerks, with none it can only wriggle. It backs up rather than turning round. */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';
import type { Wish } from './hop';

/** Height of the hips lying down, how far ahead of the shoulder a hand is put down and how far it is pulled in, and seconds to get into it. */
const LOW = .125, FAR = .5, NEAR = .27, SETTLE = .55;
/** Speeds with two arms, one and none; what falls short of a fall it can take lying down, m/s. */
const PACE = [.12, .42, .75], HOLDS = 4.5;
const prone: Shape = { tilt: 84, rel: [-8, -14, -14], head: -34, thigh: [0, 0], knee: [4, 4], foot: [-70, -70], arm: [40, 40], elbow: [80, 80] };
const flat: Shape = { ...prone, tilt: 87, rel: [-2, -3, -5], head: -30 };

export class Crawl {
  x: number; vx: number; y: number; vy = 0;
  air = false; hit = 0; buckled = false;
  private age = 0; private pitch = 0; private phase = 0; private from: Shape; private hands: { x: number; to: number; from: number; t: number }[]; private start: Vec[];

  constructor(pose: Pose, private arms: readonly number[], vx: number, private ground: Ground, private g: number) {
    this.x = pose.pelvis.x; this.y = pose.pelvis.y; this.vx = vx; this.from = shapeOf(pose, 0); this.from.tilt = prone.tilt + wrap((this.from.tilt - prone.tilt) * RAD) / RAD;
    this.start = pose.hands.map(h => ({ ...h })); const s = pose.shoulders[0].x; this.hands = [0, 1].map(i => { const x = s + pose.facing * (i ? FAR : (FAR + NEAR) / 2); return { x, to: x, from: x, t: 1 }; });
    this.pitch = 0;
  }
  step(dt: number, w: Wish, f: Facing): Pose {
    const { ground, arms } = this, two = arms.length, pace = PACE[two] * lerp(.8, 1.15, w.control) * (Math.max(w.run, w.sprint) > .5 ? 1.35 : 1) / Math.sqrt(w.heavy);
    this.age += dt; this.hit = 0; this.buckled = false;
    let want = this.air || this.age < SETTLE ? 0 : w.move * pace; const way = Math.sign(want || this.vx), room = way * f > 0 ? .95 : .3;
    for (let u = .1; way && u <= room; u += .1) if (ground(this.x + way * u) > ground(this.x + way * (u - .1)) + .3) { want = 0; if (this.vx * way > 0) this.vx = 0; break; }
    // It moves while a hand that holds is pulling: all the time with two, half the time with one.
    this.phase = want ? this.phase + dt * 1.25 * Math.sign(want) * f : this.phase; const pulse = two === 2 ? 1 : 1 + Math.sin(this.phase * 2 * Math.PI);
    this.vx += (want * pulse - this.vx) * Math.min(1, (this.air ? .3 : 9) * dt); this.x += this.vx * dt;
    const low = ground(this.x) + LOW;
    if (this.air) { this.vy -= this.g * dt; this.y += this.vy * dt; if (this.y <= low) { this.hit = -this.vy; this.air = false; this.vy = 0; this.buckled = this.hit > HOLDS; } }
    else if (low < this.y - .3 && this.age > SETTLE) this.air = true; else this.y += (low - this.y) * Math.min(1, 12 * dt);
    const rise = Math.atan(clamp((ground(this.x + f * .5) - ground(this.x - f * .05)) / .55, -1.2, 1.2)); this.pitch += (rise - this.pitch) * Math.min(1, 8 * dt);
    const s = blend(this.from, two ? prone : flat, smooth(this.age / SETTLE)); if (!two) { const k = Math.sin(this.phase * 2 * Math.PI) * 12; s.rel = [s.rel[0] + k, s.rel[1], s.rel[2] - k * .8]; } else s.rel = [s.rel[0], s.rel[1] + 3 * Math.sin(this.phase * 2 * Math.PI), s.rel[2]];
    const p = moved(build(s, 0, -this.pitch, f), this.x, this.y), k = smooth(this.age / SETTLE);
    this.hands.forEach((h, i) => {
      const sh = p.shoulders[i], ahead = (h.to - sh.x) * f, other = this.hands[1 - i];
      if (h.t >= 1 && (ahead < NEAR || ahead > FAR + .06) && (two < 2 || other.t >= .9 || ahead < NEAR - .1 || ahead > FAR + .12)) { h.from = h.to; h.to = sh.x + f * (ahead < NEAR ? FAR : NEAR + .03); h.t = 0; }
      h.t = Math.min(1, h.t + dt / .22); h.x = lerp(h.from, h.to, smooth(h.t));
      const goal = this.air ? { x: sh.x + f * .4, y: sh.y - .15 } : { x: h.x, y: ground(h.x) + .035 + .09 * Math.sin(Math.PI * h.t) };
      [p.elbows[i], p.hands[i]] = bend(sh, { x: lerp(this.start[i].x, goal.x, k), y: lerp(this.start[i].y, goal.y, k) }, SIZE.upper, SIZE.fore, -1, f);
    });
    return p;
  }
}
