/**
 * Swinging on a rope. The body is the weight of a pendulum; its legs kick forward on the way forward and fold up on the way back.
 * Pushing left or right does the same work as those kicks: along with the swing it builds up, and from a standstill it starts one.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, wrap, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Rope } from '../rope';
import type { Ground } from '../terrain';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

/** Hanging loosely, legs kicked forward, and folded up behind. The arms are placed by hand. */
const HANG: Shape = { tilt: 0, rel: [0, -1, -2], head: 8, thigh: [16, -4], knee: [26, 34], foot: [-28, -34], arm: [165, 165], elbow: [10, 10] };
const KICK: Shape = { tilt: 0, rel: [6, 7, 6], head: 14, thigh: [84, 66], knee: [22, 40], foot: [-18, -24], arm: [165, 165], elbow: [10, 10] };
const FOLD: Shape = { tilt: 0, rel: [-5, -6, -5], head: -6, thigh: [-14, -30], knee: [74, 92], foot: [-40, -44], arm: [165, 165], elbow: [10, 10] };

/** Climbing with the legs ("Climbing A Rope"): knees drawn up to the chest, then pushed long. With the arms alone ("Rope Climb") the legs just hang and tread. */
const TUCK: Shape = { tilt: 0, rel: [7, 9, 8], head: 10, thigh: [104, 88], knee: [112, 98], foot: [-6, -12], arm: [165, 165], elbow: [10, 10] };
const LONG: Shape = { tilt: 0, rel: [0, 1, 1], head: 16, thigh: [24, 6], knee: [20, 16], foot: [-26, -34], arm: [165, 165], elbow: [10, 10] };
const TREAD: Shape[] = [[26, -14], [-12, 24]].map((thigh, i) => ({ tilt: 0, rel: [1, 2, 2], head: 16, thigh, knee: i ? [30, 18] : [18, 30], foot: [-24, -30], arm: [165, 165], elbow: [10, 10] }));
/** How much higher one round of it gets, how near the top it goes, and how fast it slides down. */
const ROUND = .42, HIGHEST = .7, SLIDE = 1.5;

/** From the upper hand down to the shoulders and to the middle of the body, and from hand to hand. */
const DROP = .52, BODY = .82, HANDS = .15;
/** How far the shoulders stay behind the rope, so that it passes in front of the face. */
const BEHIND = .2;
/** Turning speed a push adds each second, rad/s²; the widest swing it can build up; and how the air slows it. */
const PUSH = .7, WIDEST = 66 * RAD, AIR = .1;
/** Hands at least this high above the ground, so that the feet swing clear of it, and how fast it climbs to get there. */
const CLEAR = 2.45, CLIMB = .9;
/** Seconds it takes to go from the flight into the swing. */
const SETTLE = .28;
/** On the line of the grappling hook: how fast it winds itself in to get the feet clear, and in and out as asked, m/s. */
const YANK = 4.5, REEL = 2.6, LOOK = 13;

export class Swing {
  /** Angle of the rope from straight down, + = to the right, and its speed. */
  angle: number; turning: number;
  t = 0;
  private lean: Spring;
  private kick = new Spring();
  private from: Shape; private off: Vec; private start: Vec[];
  private grips: { s: number; from: number; t: number }[];
  private top: number;
  private f: number;
  /** Climbing: how far through a round, where the round began, and how much of the pose it has taken over. */
  private round = -1; private base = 0; private busy = 0; private tread = 0; private armsOnly = false;
  /** Speed of the body, m/s. */
  v: Vec;

  constructor(readonly rope: Rope, private s: number, pose: Pose, v: Vec, ground: Ground, private g: number, /** Set on the line of the grappling hook, which winds itself in and out: is this point inside something solid? */ private bar: ((p: Vec) => boolean) | null = null) {
    const { spec } = rope, f = this.f = pose.facing, at = rope.at(s), shoulder = mix(pose.shoulders[0], pose.shoulders[1], .5);
    this.angle = Math.atan2(at.x - spec.x, spec.y - at.y); this.v = v;
    this.turning = (v.x * Math.cos(this.angle) + v.y * Math.sin(this.angle)) / this.arm;
    this.lean = new Spring(-f * wrap(Math.atan2((shoulder.x - pose.pelvis.x) * f, shoulder.y - pose.pelvis.y))); this.lean.v = this.turning;
    this.from = shapeOf(pose, 0); this.start = pose.hands.map(h => ({ ...h }));
    this.grips = [0, 1].map(i => ({ s: s + i * HANDS, from: s + i * HANDS, t: 1 }));
    const hang = this.shoulder(); this.off = { x: shoulder.x - hang.x, y: shoulder.y - hang.y };
    let high = -Infinity; const wide = bar ? LOOK : 4.4; for (let d = -wide; d <= wide; d += .2) high = Math.max(high, ground(spec.x + d));
    this.top = Math.max(1, Math.min(s, spec.y - high - CLEAR));
  }
  /** Hanging as low as it can. */
  get lowest() { return this.s >= this.top - .02; }
  /** Up hand over hand for as long as it is asked to, a round at a time; or sliding down. */
  private climb(dt: number, way: number, seconds: number, armsOnly: boolean, slips: number) {
    const { grips, top } = this;
    if (this.round < 0 && way > 0 && this.s <= top + .001 && this.s - ROUND >= HIGHEST && grips.every(h => h.t >= 1)) { this.round = 0; this.base = this.s; this.armsOnly = armsOnly; }
    this.busy = clamp(this.busy + (this.round >= 0 ? dt : -dt) / .16, 0, 1);
    if (this.round < 0) {
      const down = way < 0 ? SLIDE : way > 0 ? 0 : slips; if (down && this.s < top) { const to = Math.min(top, this.s + down * dt * smooth(this.t / .2)); grips.forEach((h, i) => { h.s = h.from = to + i * HANDS; h.t = 1; }); this.s = to; }
      return;
    }
    const q = this.round = Math.min(1, this.round + dt / seconds), up = (from: number, until: number) => this.base - ROUND * smooth((q - from) / (until - from));
    const [body, high, low] = this.armsOnly ? [this.base - ROUND * q, up(.5, 1), up(0, .5)] : [up(.36, .72), up(.64, .82), up(.8, 1)];
    this.s = body; [high, low + HANDS].forEach((s, i) => { grips[i].s = grips[i].from = s; grips[i].t = 1; });
    if (this.armsOnly) this.tread += dt / seconds;
    if (q >= 1) { this.round = -1; if (way > 0) this.climb(0, way, seconds, armsOnly, slips); }
  }
  private blocked() { for (let d = .3; d < this.s; d += .12) if (this.bar!(this.point(d))) return true; const way = Math.sign(this.turning) * .2; for (let d = .1; d < 1.35; d += .12) { const p = this.point(this.s + d); if (this.bar!({ x: p.x + way, y: p.y })) return true; } return false; }
  /** From the fixed point to the weight. */
  private get arm() { return this.s + BODY; }
  /** The widest angle it reaches with what speed it has now. */
  get reach() { return Math.acos(clamp(Math.cos(this.angle) - this.turning ** 2 * this.arm / (2 * this.g), -1, 1)); }
  private point(s: number): Vec { const { spec } = this.rope; return { x: spec.x + Math.sin(this.angle) * s, y: spec.y - Math.cos(this.angle) * s }; }
  private shoulder(): Vec { const p = this.point(this.s), a = this.lean.x; return { x: p.x + Math.sin(a) * DROP - this.f * Math.cos(a) * BEHIND, y: p.y - Math.cos(a) * DROP - this.f * Math.sin(a) * BEHIND }; }
  shove(dv: number) { this.turning += dv * Math.cos(this.angle) / this.arm; }

  /** `climb`: 1 = up, -1 = down. `control` = mastery: from `skilled` on the arms alone do it, and the more of it the quicker. With one arm the legs must help, it takes longer, and without great mastery the hand slips slowly down. */
  step(dt: number, move: number, pose: Pose, heavy: number, climb = 0, control = 0, skilled = false, oneArm = false): Pose {
    const f = pose.facing, long = this.arm, before = this.s; this.t += dt;
    if (this.s > this.top) { this.s = Math.max(this.top, this.s - (this.bar ? YANK * smooth(this.t / .15 + .2) : CLIMB) * dt); this.turning *= (long / this.arm) ** (this.bar ? 1 : 2); } // shorter, it turns faster
    else if (this.bar) { const to = clamp(this.s - climb * REEL / Math.sqrt(heavy) * dt, Math.min(this.s, HIGHEST), this.top); this.s = to; this.turning *= long / this.arm; }
    else { this.climb(dt, climb, (skilled ? lerp(.5, .35, clamp((control - .4) / .6, 0, 1)) : lerp(.7, .55, control / .4)) * Math.sqrt(heavy) * (oneArm ? 1.9 : 1), skilled && !oneArm, oneArm ? lerp(.3, 0, clamp(control / .8, 0, 1)) : 0); this.turning *= long / this.arm; } // on a short rope it would soon go round and round: it keeps its speed, not more
    if (this.bar) this.grips.forEach((h, i) => { h.s = h.from = this.s + i * HANDS; h.t = 1; });
    const slow = Math.abs(this.turning) < .12, along = move * this.turning >= 0 || slow;
    if (move && along) this.turning += move * PUSH * Math.max(0, 1 - (this.reach / WIDEST) ** 4) * dt / Math.sqrt(heavy);
    this.turning += (-this.g / this.arm * Math.sin(this.angle) - this.turning * (AIR + (this.reach > 80 * RAD ? 1.5 : 0))) * dt;
    const was = this.angle; this.angle = clamp(this.angle + this.turning * dt, -1.6, 1.6);
    if (this.bar && this.blocked()) { this.angle = was; if (this.blocked()) this.s = before; this.turning *= -.3; } // against a wall or the side of a platform it swings back
    this.v = { x: Math.cos(this.angle) * this.turning * this.arm, y: Math.sin(this.angle) * this.turning * this.arm };

    // Kicking while there is a swing to work on; pushing from a standstill, the legs go first.
    const go = clamp(this.turning * f / .9, -1, 1), work = move ? 1 : .45, idle = slow && move ? move * f * .8 : 0;
    const kick = this.kick.step(clamp(go * work + idle * (1 - Math.abs(go)), -1, 1), 1.5, .9, dt);
    const legs = this.armsOnly ? 0 : this.round < 0 ? 0 : smooth(this.round / .34) * (1 - smooth((this.round - .38) / .34));
    this.lean.step(this.angle + f * (kick * .2 * (1 - this.busy) + this.busy * (.1 + .24 * legs)), 1.7, .7, dt);
    const k = smooth(this.t / SETTLE), swing = kick > 0 ? blend(HANG, KICK, kick) : blend(HANG, FOLD, -kick);
    const climbing = this.armsOnly ? blend(TREAD[0], TREAD[1], .5 - .5 * Math.cos(Math.PI * this.tread)) : blend(LONG, TUCK, legs), want = this.busy ? blend(swing, climbing, smooth(this.busy)) : swing, s = blend(this.from, want, k);
    s.tilt = 0;
    const own = build(s, 0, 0, f), sh = mix(own.shoulders[0], own.shoulders[1], .5), slant = Math.atan2(sh.x * f, sh.y); // the back as a whole follows the lean, however it is bent
    const p = build(s, 0, -f * this.lean.x - slant, f), to = this.shoulder(), r = mix(p.shoulders[0], p.shoulders[1], .5), rest = 1 - k;
    const q = moved(p, to.x + this.off.x * rest - r.x, to.y + this.off.y * rest - r.y);
    // Climbing, one hand lets go and takes hold higher up while the other carries.
    this.grips.forEach((h, i) => {
      const goal = this.s + i * HANDS, other = this.grips[1 - i];
      if (h.t >= 1 && h.s - goal > .06 && other.t >= 1) { h.from = h.s; h.s = Math.max(Math.min(this.s, this.top) + i * HANDS, goal - .2); h.t = 0; }
      h.t = Math.min(1, h.t + dt / .16);
      const hold = this.point(lerp(h.from, h.s, smooth(h.t))), out = Math.sin(Math.PI * h.t) * .05, reachK = smooth(this.t / .09);
      const hand = { x: lerp(this.start[i].x + this.v.x * this.t * .5, hold.x + f * out, reachK), y: lerp(this.start[i].y, hold.y, reachK) };
      [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], hand, SIZE.upper, SIZE.fore, -1, f);
    });
    const low = Math.max(...this.grips.map(h => lerp(h.from, h.s, h.t))); this.rope.held = { s: low, at: this.point(low) };
    return q;
  }
}
