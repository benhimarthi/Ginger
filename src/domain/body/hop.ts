/** Getting about on one leg: a hop for every step. The leg gives, pushes off, and is brought forward in the air; the arms keep the balance. */
import { SIZE, STAND } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

/** Seconds on the foot between two hops, height of an ordinary hop, the highest step it takes, how far from a wall it stops, and how far off its foot it can still balance. */
const STANCE = .25, LIFT = .07, STEP = .5, ROOM = .34, BALANCE = .2;
/** Speeds: walking, running, sprinting; and the speed of a landing one leg can still take, with no and with full mastery. */
const PACE = [1.1, 2, 2.6], HOLDS = [4.6, 6.4];
const still: Shape = { tilt: 3, rel: [1, 2, 2], head: 0, thigh: [10, 10], knee: [16, 16], foot: [0, 0], arm: [34, -30], elbow: [26, 22] };
const push: Shape = { tilt: 8, rel: [4, 5, 5], head: -8, thigh: [10, 10], knee: [16, 16], foot: [0, 0], arm: [-34, -48], elbow: [34, 30] };
const fly: Shape = { tilt: 5, rel: [2, 3, 3], head: -4, thigh: [20, 20], knee: [40, 40], foot: [0, 0], arm: [84, 62], elbow: [40, 44] };

export interface Wish { move: number; run: number; sprint: number; jump: boolean; control: number; heavy: number }

export class Hop {
  x: number; vx: number; y: number; vy = 0;
  air = false;
  /** Speed of the landing in this step, 0 = none; and whether the leg gave way under it. */
  hit = 0; buckled = false;
  private t = 0; private age = 0; private foot: Vec; private from: Shape; private off: Vec; private jump = 0; private clock = 0;
  private lean = new Spring(); private arms = new Spring(); private sole = 0;

  constructor(pose: Pose, readonly leg: number, vx: number, private ground: Ground, private g: number) {
    this.x = pose.pelvis.x; this.vx = vx; this.y = pose.pelvis.y; this.from = shapeOf(pose, 0);
    const fx = clamp(pose.ankles[leg].x, this.x - BALANCE, this.x + BALANCE); this.foot = { x: fx, y: ground(fx) }; this.off = { x: pose.ankles[leg].x - fx, y: pose.ankles[leg].y - this.foot.y - SIZE.foot.height };
  }
  private blocked(way: number, above: number) { return this.ground(this.x + way * ROOM) > above; }

  step(dt: number, w: Wish, f: Facing): Pose {
    const { ground, g } = this; this.age += dt; this.t += dt; this.clock += dt; this.hit = 0; this.buckled = false; this.jump = w.jump ? .25 : Math.max(0, this.jump - dt);
    const pace = (w.sprint > .5 ? PACE[2] : lerp(PACE[0], PACE[1], w.run)) * lerp(.8, 1.05, w.control) / Math.sqrt(w.heavy); let want = w.move * pace;
    const way = Math.sign(want || this.vx), feet = this.air ? this.y - STAND : this.foot.y;
    if (way && this.blocked(way, feet + (this.air ? .12 : STEP))) { if (want * way > 0) want = 0; if (this.vx * way > 0) this.vx = 0; }
    if (!this.air) {
      if (ground(this.foot.x) < this.foot.y - .12) { this.air = true; this.t = 0; } else this.foot.y = ground(this.foot.x);
      const off = this.x - this.foot.x, moving = Math.abs(want) > .1 || Math.abs(this.vx) > .5 || Math.abs(off) > BALANCE;
      this.vx += (want - this.vx) * Math.min(1, 6 * dt); if (!moving) this.vx -= off * 14 * dt;
      const deep = this.jump ? .2 : moving ? .11 : .05 + .012 * Math.sin(this.clock * 2.1), goal = this.foot.y + STAND - (moving && !this.jump && this.t > STANCE * .55 ? .01 : deep), s = 2 * Math.PI * 4;
      this.vy += (s * s * (goal - this.y) - 1.7 * s * this.vy) * dt; this.y += this.vy * dt;
      if (this.age > .3 && (this.jump ? this.t > .14 : moving && this.t > STANCE)) {
        let rise = 0; for (let u = 0; u < .8; u += .1) rise = Math.max(rise, ground(this.x + way * u) - this.foot.y); if (rise > STEP) rise = 0;
        const high = (this.jump ? lerp(.4, .62, w.control) / w.heavy : LIFT + .02 * Math.abs(this.vx)) + rise * 1.15; this.jump = 0; this.vy = Math.sqrt(2 * g * high); this.air = true; this.t = 0;
      }
    }
    this.x += this.vx * dt;
    if (this.air) {
      this.vx += (want - this.vx) * Math.min(1, 1.2 * dt); this.vy -= g * dt; this.y += this.vy * dt;
      let ahead = this.x + this.vx * STANCE * .5; if (ground(ahead) > this.y - STAND + .2) ahead = this.x;
      const low = ground(ahead), under = Math.max(low, this.y - STAND + .05 + .06 * smooth(this.t / .12));
      const k = 1 - Math.exp(-dt * 16); this.foot = { x: lerp(this.foot.x, ahead, k), y: Math.max(ground(this.foot.x), lerp(this.foot.y, under, k)) };
      if (this.vy < 0 && this.y <= low + STAND - .03) {
        this.hit = -this.vy; this.air = false; this.t = 0; this.foot = { x: ahead, y: low }; this.vy = Math.max(-2.2, this.vy * .7);
        if (this.hit > lerp(HOLDS[0], HOLDS[1], w.control)) this.buckled = true;
      }
    }
    // The trunk leans over the foot, the arms swing up with every hop and correct when it only stands.
    const wobble = this.air ? 0 : Math.sin(this.clock * 3.3) * .5 + Math.sin(this.clock * 5.1) * .3, up = this.arms.step(this.air ? 1 : this.t < STANCE * .6 && Math.abs(want) > .1 ? -1 : 0, 3, .8, dt);
    const s = up > 0 ? blend(still, fly, Math.min(1, up)) : blend(still, push, Math.min(1, -up)); s.tilt += this.lean.step(clamp(want * f * 4, -6, 12), 2, .9, dt) + wobble * 1.5; s.arm = [s.arm[0] + wobble * 14, s.arm[1] - wobble * 14];
    const k = smooth(this.age / .3), p = moved(build(blend(this.from, s, k), 0, 0, f), this.x, this.y), i = this.leg;
    const ankle = { x: this.foot.x + this.off.x * (1 - k), y: this.foot.y + SIZE.foot.height + this.off.y * (1 - k) };
    [p.knees[i], p.ankles[i]] = bend(p.hips[i], ankle, SIZE.thigh, SIZE.shin, 1, f);
    this.sole += ((this.air ? -28 * RAD * smooth(1 - this.t / .3) : f * Math.atan(clamp((ground(this.foot.x + .1) - ground(this.foot.x - .06)) / .16, -.8, .8))) - this.sole) * Math.min(1, 18 * dt); p.soles[i] = this.sole;
    // What is left of the other leg is held up, bent back.
    const o = 1 - i, a = (14 + 6 * wobble) * RAD, b = a - 78 * RAD, knee = { x: p.hips[o].x + f * Math.sin(a) * SIZE.thigh, y: p.hips[o].y - Math.cos(a) * SIZE.thigh }, end = { x: knee.x + f * Math.sin(b) * SIZE.shin, y: knee.y - Math.cos(b) * SIZE.shin };
    p.knees[o] = mix(p.knees[o], knee, k); p.ankles[o] = mix(p.ankles[o], end, k); p.soles[o] = lerp(p.soles[o], b, k);
    return p;
  }
}
