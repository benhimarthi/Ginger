/**
 * Up and down a ladder. Everything follows from one number, how far up it is, so climbing down is climbing up backwards and
 * it can stop and turn round anywhere. A hand and the opposite foot move together, two rungs at a time, while the others hold.
 * Below the ladder comes the step onto it, above it the step off over the top.
 */
import { SIZE } from '../anatomy';
import { ABOVE, OFF, railOf, RUNG, type LadderSpec } from '../ladder';
import { clamp, lerp, smooth, type Vec } from '../math';
import type { Pose } from '../pose';

/** Hips this far from the rungs, and above the rung a foot lands on; hands land this far above the hips; share of a round a limb holds on. */
const OUT = .4, STEP = .54, GRASP = .86, HOLD = .6, ROUND = RUNG * 2;
/** Lengths given to stepping on and stepping off, in metres of climbing. */
const ON = .55, OVER = 1.15;
/** Seconds to get from any pose into the climb. */
const SETTLE = .32;
const part = (w: number, from: number, to: number) => smooth((w - from) / (to - from));

export class Rungs {
  /** Hips above the foot of the ladder, going on below and above it for the steps on and off. */
  private s: number;
  private t = 0; private dir = 1;
  /** Seconds each hand has been holding on. */
  private held = [0, 0];
  private start: { pelvis: Vec; ankles: Vec[]; soles: number[]; lean: number }; private v: Vec;
  /** Climbing with one hand: which one is gone. While the other reaches, only the feet hold: it stays close and hardly rises. */
  lone = -1;
  private low = RUNG * 2 + STEP; private high: number; private rail: number;

  constructor(readonly spec: LadderSpec, pose: Pose, lean: number, v: Vec, from: 'foot' | 'top' | 'air') {
    const { floor, top } = spec; this.rail = railOf(spec);
    this.high = this.low + RUNG * Math.round((top + .48 - floor - this.low) / RUNG);
    this.s = from === 'foot' ? this.low - ON : from === 'top' ? this.high + OVER : clamp(pose.pelvis.y - floor, this.low, this.high);
    this.start = { pelvis: { ...pose.pelvis }, ankles: pose.ankles.map(a => ({ ...a })), soles: [...pose.soles], lean }; this.v = v;
  }
  /** Hips from which it can still be caught in the air. */
  static within(l: LadderSpec, y: number) { return y > l.floor + 1 && y < l.top + .4; }
  get offBelow() { return this.s <= this.low - ON && this.t > .1; }
  get offAbove() { return this.s >= this.high + OVER && this.t > .1; }
  /** Not on the way on or off. */
  get aloft() { return this.s >= this.low - .01 && this.s <= this.high + .01; }

  /** `way`: 1 = up, -1 = down, 0 = stay, once both hands and both feet are on a rung. `speed` in m/s. */
  step(dt: number, way: number, speed: number) {
    this.t += dt; this.held.forEach((h, i) => { this.held[i] = this.hand(i) ? h + dt : 0; });
    const { low, high } = this, u = (this.s - low) / RUNG, rest = this.aloft && (u - Math.floor(u + 1e-3)) < .2;
    if (way) this.dir = way; else if (rest) return;
    if (this.t < SETTLE * .5) return;
    // Every pull takes it up a little faster than the reach that follows.
    const pulse = !this.aloft ? 1 : this.lone < 0 ? 1 + .3 * Math.sin(2 * Math.PI * (u - .1)) : this.rung(this.s, this.lone ? .5 : 0, 0).out > .05 ? .75 : 1.25;
    this.s = clamp(this.s + this.dir * speed * pulse * dt, low - ON, high + OVER);
  }
  private in(x: number) { return this.rail + this.spec.way * x; }
  /** The rung a limb is on, or between, when the hips are at `s`; `lag` = half a round for the second pair. */
  private rung(s: number, lag: number, first: number) {
    const u = (s - this.low) / ROUND + lag + 1e-6, n = Math.floor(u), f = clamp((u - n - HOLD) / (1 - HOLD), 0, 1);
    return { y: first - lag * ROUND + ROUND * (n + smooth(f)), out: Math.sin(Math.PI * f) };
  }
  private climbing(s: number) {
    const { spec: { floor } } = this, sway = Math.sin(2 * Math.PI * (s - this.low) / ROUND);
    return {
      pelvis: { x: this.in(-OUT + .02 * sway), y: floor + s }, lean: .16 + .03 * sway,
      ankles: [0, 1].map(i => { const r = this.rung(s, i * .5, this.low - STEP); return { x: this.in(-.08 - .13 * r.out), y: floor + r.y + SIZE.foot.height + .05 * r.out }; }),
      soles: [0, 1].map(i => { const r = this.rung(s, i * .5, this.low - STEP); return .12 - .45 * r.out; }),
    };
  }
  /** Hips, feet and lean now. */
  now() {
    const { low, high, spec: { floor, top } } = this, s = clamp(this.s, low, high), c = this.climbing(s), sole = SIZE.foot.height;
    if (this.s < low) { // one foot after the other from the ground onto the first rungs
      const w = 1 - (low - this.s) / ON, up = part(w, .15, 1);
      c.pelvis = { x: lerp(this.in(-OUT - .04), c.pelvis.x, up), y: lerp(floor + .93, c.pelvis.y, up) }; c.lean = lerp(.06, c.lean, up);
      c.ankles = c.ankles.map((a, i) => { const k = part(w, i ? .5 : 0, i ? 1 : .55); return { x: lerp(this.in(i ? -.5 : -.33), a.x, k) - this.spec.way * .1 * Math.sin(Math.PI * k), y: lerp(floor + sole, a.y, part(w, i ? .45 : 0, i ? .95 : .45)) }; });
      c.soles = c.soles.map((a, i) => lerp(0, a, part(w, i ? .5 : 0, i ? 1 : .55)));
    } else if (this.s > high) { // the lower foot first, over the edge, then the hips, then the other one
      const w = (this.s - high) / OVER, first = c.ankles[0].y < c.ankles[1].y ? 0 : 1, go = part(w, .22, .85);
      c.pelvis = { x: lerp(c.pelvis.x, this.in(OFF + .36), go), y: lerp(c.pelvis.y, top + .93, part(w, .1, .8)) }; c.lean = lerp(c.lean, .06, part(w, .6, 1)) + .14 * Math.sin(Math.PI * w);
      c.ankles = c.ankles.map((a, i) => {
        const [from, to, x] = i === first ? [0, .45, OFF + .24] : [.5, .96, OFF + .46], k = clamp((w - from) / (to - from), 0, 1);
        return { x: lerp(a.x, this.in(x), part(k, .25, 1)), y: Math.max(lerp(a.y, top + sole, part(k, 0, .55)), a.y) + .13 * Math.sin(Math.PI * clamp(k * 1.05, 0, 1)) };
      });
      c.soles = c.soles.map((a, i) => { const k = part(w, i === first ? 0 : .5, i === first ? .45 : .96); return lerp(a, 0, k) - .3 * Math.sin(Math.PI * k); });
    }
    const k = smooth(this.t / SETTLE); if (k >= 1) return c;
    const { start, v, t } = this, ease = (a: Vec, b: Vec, i = 0): Vec => ({ x: lerp(a.x + v.x * t * .6, b.x, k) - this.spec.way * i * .06 * Math.sin(Math.PI * k), y: lerp(a.y + v.y * t * .6, b.y, k) });
    return { pelvis: ease(start.pelvis, c.pelvis), lean: lerp(start.lean, c.lean, k), ankles: c.ankles.map((a, i) => ease(start.ankles[i], a, 1)), soles: c.soles.map((a, i) => lerp(start.soles[i], a, k)) };
  }
  /** How firmly a hand goes to its place, Hz: gently while it first reaches for the ladder, then tight. */
  pull(i: number) { return lerp(3.2, 11, part(this.held[i], .1, .45)); }
  /** Where a hand is, or null while it hangs free. */
  hand(i: number): Vec | null {
    const { low, high, spec: { floor, top } } = this, w = this.s < low ? 1 - (low - this.s) / ON : 1, over = (this.s - high) / OVER;
    if (w < (i ? .05 : .3) || over > (i ? .72 : .5)) return null;
    const r = this.rung(clamp(this.s, low, high), i ? 0 : .5, low + GRASP), most = top + ABOVE - (i ? .08 : .2);
    const y = floor + r.y; return { x: this.in(-.02 - (y < most ? .09 * r.out : 0)), y: Math.min(y, most) };
  }
}
