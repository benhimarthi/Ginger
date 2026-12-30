/** Throwing a sword, a spear or a knife: the arm goes back with it, he gathers strength for as long as he likes, and lets it go. Hips and legs go on with what they do. */
import type { Blade, BladeName, Grip } from '../combat/blades';
import { clamp, lerp, RAD, smooth, type Facing, type Vec } from '../math';

/** What it falls with, m/s²: the same as the world's. */
export const PULL = 10.5;
/** With less strength than this in it, it only bounces off; from the next on a wound can be deadly; and with all of it, whoever it finds is dead. */
export const BITES = .5, DEEP = .75;
/** Each of them: seconds until all his strength is in it, how fast it leaves his hand with none and with all of it, m/s, and where it is held: drawn back, and as it leaves the hand. */
const WAYS: Record<BladeName, { gathers: number; speed: readonly [number, number]; back: Grip; off: Grip }> = {
  Sword: { gathers: 1.2, speed: [5, 17], back: [-.24, .3, 142], off: [.46, .3, 62] },
  Spear: { gathers: 1.4, speed: [6, 21], back: [-.34, .22, 4, -.1], off: [.52, .2, 2, -.1] },
  Knife: { gathers: .9, speed: [5, 19], back: [-.2, .32, 128], off: [.5, .22, 66] },
};
/** Seconds: to draw the arm back, to throw, and until the arm has come down. Of the throw it leaves the hand here. */
const TAKES = { back: .2, off: .16, after: .26 }, LEAVES = .62;
/** How far off it goes at worst, rad: a beginner and a master. */
const OFF = [4 * RAD, .3 * RAD] as const;

/** One that has just left his hand: the hand, where the point looks, rad, how fast, how fast it turns, rad/s, and how much strength is in it, 0 to 1. */
export interface Thrown { blade: Blade; from: Vec; turn: number; vel: Vec; spin: number; power: number }

/** The flattest way to throw it at that speed so that it gets there; as far as it goes if it does not. */
export function flat(to: Vec, v: number): Vec {
  const x = Math.max(.2, Math.abs(to.x)), f = Math.sign(to.x) || 1, d = v ** 4 - PULL * (PULL * x * x + 2 * to.y * v * v), a = d < 0 ? Math.PI / 4 : Math.atan2(v * v - Math.sqrt(d), PULL * x); return { x: f * v * Math.cos(a), y: v * Math.sin(a) };
}

export class Hurl {
  stage: 'back' | 'off' | 'after' | null = null; private u = 0; private base: Grip = [.2, -.3, 50, 0];
  /** How much strength is in it, 0 to 1. */
  load = 0; blade: Blade | null = null;
  /** Left his hand in this very step. */ thrown: Thrown | null = null;
  get busy() { return this.stage !== null; }
  /** He draws back or gathers: it is still in his hand, and he can be stopped. */ get gathers() { return this.stage === 'back'; }
  /** What everybody can see of it: he can still be stopped; now it is dangerous; and it is about to come, or all his strength is in it. */
  get alarm(): 0 | 1 | 2 | 3 { return this.stage === 'off' ? 3 : this.stage !== 'back' ? 0 : this.load >= DEEP ? 3 : this.load >= BITES ? 2 : 1; }
  get lean() { const u = smooth(this.u); return this.stage === 'back' ? lerp(0, -.2, u) - .08 * this.load : this.stage === 'off' ? lerp(-.24, .3, u) : this.stage === 'after' ? .3 * (1 - u) : 0; }
  speed(skill: number) { const [least, most] = WAYS[this.blade!.name].speed; return lerp(least, most, this.load) * lerp(.92, 1.08, skill); }
  start(blade: Blade, from: Grip) { this.stage = 'back'; this.u = this.load = 0; this.blade = blade; this.base = from; }
  /** Hit, or his hands are needed for something else: he keeps it. */
  cancel() { this.stage = null; this.load = 0; }
  /** The hand and the blade, for this moment. */
  grip(): Grip {
    const { back, off } = WAYS[this.blade!.name], mix = (a: Grip, b: Grip, t: number): Grip => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3] ?? 0, b[3] ?? 0, t)], shakes = this.load * Math.sin(this.load * 90 + this.u) * 1.2;
    if (this.stage === 'back') { const g = mix(this.base, back, smooth(this.u)); return [g[0] - .06 * this.load, g[1], g[2] + shakes, g[3]]; }
    const a = clamp(this.u / LEAVES, 0, 1) ** 1.5, g = mix([back[0] - .06 * this.load, back[1], back[2], back[3]], off, a); return this.stage === 'off' ? [g[0], g[1] + .22 * Math.sin(Math.PI * a), g[2], g[3]] : off;
  }
  /** `holds`: the button is still down. `from`: the hand as it lets go; `to`: what he throws it at, or `way`: only which way, from there. */
  step(dt: number, o: { holds: boolean; turned: boolean; skill: number; facing: Facing; hand: Vec; to: Vec | null; way: Vec | null; any: () => number }) {
    this.thrown = null; const { stage } = this; if (!stage) return; this.u = Math.min(1, this.u + dt / TAKES[stage]);
    if (stage === 'back') { if (this.u >= 1) { if (o.holds) this.load = Math.min(1, this.load + dt / WAYS[this.blade!.name].gathers); else if (o.turned) { this.stage = 'off'; this.u = 0; } } return; }
    if (stage === 'off') { if (this.u < LEAVES) return;
      const v = this.speed(o.skill), up = this.grip()[2] * RAD, half = (this.blade!.long - this.blade!.tail) / 2, mid = { x: o.hand.x + o.facing * Math.cos(up) * half, y: o.hand.y + Math.sin(up) * half } /* that is what flies there */, l = o.way ? Math.hypot(o.way.x, o.way.y) || 1 : 1, aim = o.way ? { x: o.way.x / l * v, y: o.way.y / l * v } : flat(o.to ? { x: o.to.x - mid.x, y: o.to.y - .14 - mid.y } : { x: o.facing * 7, y: -.5 }, v), a = lerp(...OFF, o.skill) * (o.any() * 2 - 1), vel = { x: aim.x * Math.cos(a) - aim.y * Math.sin(a), y: aim.x * Math.sin(a) + aim.y * Math.cos(a) };
      const f = Math.sign(vel.x) || o.facing, turn = f > 0 ? up : Math.PI - up, far = o.to && !o.way ? Math.abs(o.to.x - o.hand.x) : 6, time = Math.max(.05, far / Math.max(1, Math.abs(vel.x))), end = { x: vel.x, y: vel.y - PULL * time };
      // It turns over on its way so that it arrives with the point first; a spear only follows its point.
      let left = Math.atan2(end.y, end.x) - turn; while (left * f > 0) left -= 2 * Math.PI * f; while (left * f < -2 * Math.PI) left += 2 * Math.PI * f; const spin = this.blade!.name === 'Spear' ? 0 : (left - f * 2 * Math.PI * Math.round(time * 2)) / time;
      this.thrown = { blade: this.blade!, from: { ...o.hand }, turn, vel, spin, power: this.load }; this.stage = 'after'; this.u = 0; return; }
    if (this.u >= 1) this.cancel();
  }
}
