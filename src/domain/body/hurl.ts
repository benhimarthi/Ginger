/** Throwing a sword, a spear or a knife: the arm goes back with it, he gathers strength for as long as he likes, and lets it go. Hips and legs go on with what they do. */
import type { Blade, BladeName, Grip } from '../combat/blades';
import { SIZE } from '../anatomy';
import { bend } from './figure';
import { clamp, lerp, RAD, smooth, type Facing, type Vec } from '../math';

/** What it falls with, m/s²: the same as the world's. */
export const PULL = 10.5;
/** With less strength than this in it, it only bounces off; from the next on a wound can be deadly; and with all of it, whoever it finds is dead. */
export const BITES = .5, DEEP = .75;
/** An arm and the blade in it, seen from the side, degrees above straight ahead: upper arm, forearm, where the point looks. */
type Arm = readonly [number, number, number];
/** Each of them: seconds until all his strength is in it, how fast it leaves his hand with none and with all of it, m/s; and the arm: drawn back, with the elbow leading, as it lets go, and swung through.
 *  A spear is held by the ear with the arm nearly straight behind him, and looks where it will go; a sword and a knife are held up beside the head, their point behind. */
const WAYS: Record<BladeName, { gathers: number; speed: readonly [number, number]; back: Arm; leads: Arm; off: Arm }> = {
  Sword: { gathers: .85, speed: [9, 19], back: [172, 84, 146], leads: [104, 142, 150], off: [40, 30, 58] },
  Spear: { gathers: 1, speed: [10, 22], back: [176, 150, 9], leads: [112, 152, 10], off: [58, 46, 7] },
  Knife: { gathers: .65, speed: [9, 21], back: [178, 76, 128], leads: [104, 146, 140], off: [36, 26, 60] },
};
/** The arm swung through, down across him. */
const DOWN = [-48, -82] as const;
/** Seconds: to draw back, to throw, and until he stands as before. Of the throw it leaves the hand here. */
const TAKES = { back: .26, off: .22, after: .46 }, LEAVES = .68;
/** What the rest of him does. Hips: how far they go back or forward and down, m; `lean` of the back, rad; feet: how far in front and behind, m; how far each is lifted; `heel`: up on the toes behind; the other hand, from the shoulders; and how far the shoulder that throws is ahead. `k`: how much of it all. */
export interface Stance { k: number; hips: Vec; lean: number; feet: readonly [number, number]; lifts: readonly [number, number]; heel: number; other: Vec; turn: number }
const part = (u: number, a: number, b: number) => smooth(clamp((u - a) / (b - a), 0, 1));
/** How far off it goes at worst, rad: a beginner and a master. */
const OFF = [2 * RAD, .15 * RAD] as const;

/** One that has just left his hand: the hand, where the point looks, rad, how fast, how fast it turns, rad/s, and how much strength is in it, 0 to 1. */
export interface Thrown { blade: Blade; from: Vec; turn: number; vel: Vec; spin: number; power: number }

/** The flattest way to throw it at that speed so that it gets there; as far as it goes if it does not. */
export function flat(to: Vec, v: number): Vec {
  const x = Math.max(.2, Math.abs(to.x)), f = Math.sign(to.x) || 1, d = v ** 4 - PULL * (PULL * x * x + 2 * to.y * v * v), a = d < 0 ? Math.PI / 4 : Math.atan2(v * v - Math.sqrt(d), PULL * x); return { x: f * v * Math.cos(a), y: v * Math.sin(a) };
}

export class Hurl {
  stage: 'back' | 'off' | 'after' | null = null; private u = 0; private base: Arm = [0, 0, 0]; private slid = 0; private arm: Arm = [0, 0, 0];
  /** How much strength is in it, 0 to 1. */
  load = 0; blade: Blade | null = null;
  /** Left his hand in this very step. */ thrown: Thrown | null = null;
  get busy() { return this.stage !== null; }
  /** He draws back or gathers: it is still in his hand, and he can be stopped. */ get gathers() { return this.stage === 'back'; }
  /** What everybody can see of it: he can still be stopped; now it is dangerous; and it is about to come, or all his strength is in it. */
  get alarm(): 0 | 1 | 2 | 3 { return this.gone ? 0 : this.stage === 'off' ? 3 : this.stage !== 'back' ? 0 : this.load >= DEEP ? 3 : this.load >= BITES ? 2 : 1; }
  /** Weight on the leg behind and the other arm out at him; then a step, the hips, the back, and the arm last; and through, over the front foot. */
  get stance(): Stance {
    const { stage, u, load: l } = this, back = { hips: { x: -.1 - .07 * l, y: -.11 - .05 * l }, lean: -.15 - .13 * l, other: { x: .59, y: .07 + .06 * l } };
    if (stage === 'back') { const k = smooth(u); return { k, ...back, feet: [.34, -.3], lifts: [.07 * Math.sin(Math.PI * k), .05 * Math.sin(Math.PI * k)], heel: 0, turn: -.06 }; }
    if (stage === 'off') { const step = part(u, 0, .45), hips = part(u, .05, .65), trunk = part(u, .25, 1), pulls = part(u, .3, .8); return { k: 1, hips: { x: lerp(back.hips.x, .16, hips), y: lerp(back.hips.y, -.13, hips) }, lean: lerp(back.lean, .4, trunk), feet: [lerp(.34, .48, step), -.3], lifts: [.08 * Math.sin(Math.PI * step), 0], heel: hips, other: { x: lerp(.59, .12, pulls), y: lerp(back.other.y, -.24, pulls) }, turn: lerp(-.06, .07, trunk) }; }
    const k = stage === 'after' ? 1 - part(u, .3, 1) : 0; return { k, hips: { x: .2, y: -.14 }, lean: .4 + .14 * Math.sin(Math.PI * Math.min(1, u * 1.6)), feet: [.48, lerp(-.3, -.2, part(u, 0, .4))], lifts: [0, .05 * Math.sin(Math.PI * part(u, .3, 1))], heel: 1, other: { x: .04, y: -.3 }, turn: .07 };
  }
  speed(skill: number) { const [least, most] = WAYS[this.blade!.name].speed; return lerp(least, most, this.load) * lerp(.92, 1.08, skill); }
  /** It has left his hand. */ gone = false;
  start(blade: Blade, from: Grip) { this.gone = false; this.stage = 'back'; this.u = this.load = 0; this.blade = blade; const [e, w] = bend({ x: 0, y: 0 }, { x: from[0], y: from[1] }, SIZE.upper, SIZE.fore, -1, 1), up = Math.atan2(e.y, e.x) / RAD; this.base = [up < -120 ? up + 360 : up, Math.atan2(w.y - e.y, w.x - e.x) / RAD, from[2]]; this.slid = from[3] ?? 0; }
  /** Hit, or his hands are needed for something else: he keeps it. */
  cancel() { this.stage = null; this.gone = false; this.load = 0; }
  /** The hand and the blade, for this moment. */
  grip(): Grip {
    const { back, leads, off } = WAYS[this.blade!.name], { stage, load } = this, mix = (a: Arm, b: Arm, t: number): Arm => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], shakes = load * Math.sin(load * 90) * 1.2, held: Arm = [back[0] + 4 * load, back[1] + 3 * load + shakes * .4, back[2] + shakes * .5];
    let a = held; if (stage === 'off') { const u = this.u / LEAVES; a = u < .55 ? mix(held, leads, part(u, .1, .55)) : u < 1 ? mix(leads, off, ((u - .55) / .45) ** 1.3) : mix(off, [0, -10, 0], clamp((this.u - LEAVES) / (1 - LEAVES), 0, 1)); } else if (stage === 'after') a = mix([0, -10, 0], [DOWN[0], DOWN[1], 0], part(this.u, 0, .45));
    const k = stage === 'back' ? smooth(this.u) : 1; if (k < 1) a = mix(this.base, held, k); /* up and over the shoulder, in one swing */ this.arm = a;
    return [SIZE.upper * Math.cos(a[0] * RAD) + SIZE.fore * Math.cos(a[1] * RAD), SIZE.upper * Math.sin(a[0] * RAD) + SIZE.fore * Math.sin(a[1] * RAD), a[2], this.slid * (1 - k)];
  }
  /** Which way the elbow is bent, as `bend` wants it: with the arm drawn back and the hand up it points backwards. */
  get elbow(): 1 | -1 { return this.arm[1] < this.arm[0] ? 1 : -1; }
  /** How it leaves the hand if he lets go now: at `to`, or `way`. */
  aims(from: Vec, o: { to: Vec | null; way: Vec | null; facing: Facing; skill: number }): Vec {
    const v = this.speed(o.skill), l = o.way ? Math.hypot(o.way.x, o.way.y) || 1 : 1; return o.way ? { x: o.way.x / l * v, y: o.way.y / l * v } : flat(o.to ? { x: o.to.x - from.x, y: o.to.y - from.y } : { x: o.facing * 7, y: -.5 }, v);
  }
  /** Half its length before the hand: that is what flies there. */
  middle(hand: Vec, facing: Facing, deg = this.grip()[2]): Vec { const { long, tail } = this.blade!, half = (long - tail) / 2; return { x: hand.x + facing * Math.cos(deg * RAD) * half, y: hand.y + Math.sin(deg * RAD) * half }; }
  /** `holds`: the button is still down. `from`: the hand as it lets go; `to`: what he throws it at, or `way`: only which way, from there. */
  step(dt: number, o: { holds: boolean; turned: boolean; skill: number; facing: Facing; hand: Vec; to: Vec | null; way: Vec | null; any: () => number }) {
    this.thrown = null; const { stage } = this; if (!stage) return; this.u = Math.min(1, this.u + dt / TAKES[stage]);
    if (stage === 'back') { if (this.u >= 1) { if (o.holds) this.load = Math.min(1, this.load + dt / WAYS[this.blade!.name].gathers); else if (o.turned) { this.stage = 'off'; this.u = 0; } } return; }
    if (stage === 'off') { if (this.u >= 1) { this.stage = 'after'; this.u = 0; return; } if (this.u < LEAVES || this.gone) return;
      const deg = this.grip()[2], up = deg * RAD, mid = this.middle(o.hand, o.facing, deg), aim = this.aims(mid, o), a = lerp(...OFF, o.skill) * (o.any() * 2 - 1), vel = { x: aim.x * Math.cos(a) - aim.y * Math.sin(a), y: aim.x * Math.sin(a) + aim.y * Math.cos(a) };
      const f = Math.sign(vel.x) || o.facing, turn = f > 0 ? up : Math.PI - up, far = o.to && !o.way ? Math.abs(o.to.x - o.hand.x) : 6, time = Math.max(.05, far / Math.max(1, Math.abs(vel.x))), end = { x: vel.x, y: vel.y - PULL * time };
      // It turns over on its way so that it arrives with the point first; a spear only follows its point.
      let left = Math.atan2(end.y, end.x) - turn; while (left * f > 0) left -= 2 * Math.PI * f; while (left * f < -2 * Math.PI) left += 2 * Math.PI * f; const spin = this.blade!.name === 'Spear' ? 0 : (left - f * 2 * Math.PI * Math.round(time * 2)) / time;
      this.thrown = { blade: this.blade!, from: { ...o.hand }, turn, vel, spin, power: this.load }; this.gone = true; return; }
    if (this.u >= 1) this.cancel();
  }
}
