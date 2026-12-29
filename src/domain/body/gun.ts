/** A firearm in his hands: drawn from the thigh or the back, pointed with one arm or both, fired, kicked back and loaded again. The arms follow the gun. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { bend } from './figure';

/** What makes one firearm differ from another. */
export interface Firearm {
  name: string; rounds: number;
  /** Seconds between two shots, and to load: a beginner's and a master's. */
  again: number; loads: readonly [number, number];
  /** Seconds to work its lever after each shot, a beginner's and a master's; `loads` is then the time for one round, and he can stop to shoot. Without a lever it does both by itself. */
  lever?: readonly [number, number];
  /** From the hand to the muzzle, along the barrel and above it, m. */
  muzzle: { out: number; up: number };
  /** Where he wears it, how far in front of the shoulders he holds it with both hands, with one and while loading, m, and how much slower it is to draw. */
  worn: 'thigh' | 'back'; reach: readonly [number, number, number]; draw: number;
  /** From the first hand to where the other one holds it and to its magazine, along the barrel and down, m. */
  fore: { out: number; down: number }; well: { out: number; down: number };
  /** How hard it kicks, how much it spreads, and what a bullet does: 1 = the pistol. */
  kick: number; spread: number; power: number;
  /** How fast its bullets fly, m/s, and how far, m. */
  speed: number; range: number;
}
export const PISTOL: Firearm = { name: 'Pistol', rounds: 12, again: .16, loads: [2, 1.05], muzzle: { out: .2, up: .055 }, worn: 'thigh', reach: [.53, .57, .33], draw: 1, fore: { out: -.015, down: .035 }, well: { out: -.015, down: .035 }, kick: 1, spread: 1, power: 1, speed: 75, range: 60 };
/** Lever action, the stock in his shoulder: after every shot he works the lever by hand, and it is loaded round by round. Few shots, but each hits two and a half times as hard, straighter and further. */
export const CARBINE: Firearm = { name: 'Carbine', rounds: 7, again: .12, loads: [.8, .45], lever: [.95, .45], muzzle: { out: .5, up: .04 }, worn: 'back', reach: [.27, .3, .23], draw: 1.5, fore: { out: .26, down: -.012 }, well: { out: .1, down: .03 }, kick: 1.15, spread: .35, power: 2.5, speed: 110, range: 90 };
/** He carries this many firearms at most. */
export const CARRIES = 5;
/** The barrel is this much above the shoulders, m. */
export const BARREL = .125;
/** The lever turns round this point, from the hand, and by so much. */
export const LEVER = { x: .1, y: .015, turn: 72 * RAD };
/** Seconds to keep it out after the last use. */
const KEEPS = 2.6;
/** How far off the shots go at worst, rad: a beginner's hands, on the move, in the air, with one hand. */
const SHAKES = 5.5 * RAD, STEADY = .5 * RAD;

export interface Shot { from: Vec; dir: Vec; power: number; speed: number; range: number }

export class Gun {
  rounds: number;
  constructor(readonly kind: Firearm = PISTOL) { this.rounds = kind.rounds; }
  /** 0 = in its holster, 1 = pointed. */
  out = 0;
  /** Seconds since the last shot. */
  since = 9;
  /** Loading: how far, 0 to 1, or null. */
  loading: number | null = null;
  /** Working the lever: how far, 0 to 1, or null. */
  working: number | null = null; private cocked = true; private low = 0;
  /** How far the lever is open, 0 to 1, and where that takes the hand on it, from the grip. */
  get open() { return this.working === null ? 0 : Math.sin(Math.PI * smooth(clamp((this.working - .12) / .76, 0, 1))) ** .8; }
  swung(f: Facing): Vec { const a = LEVER.turn * this.open, c = Math.cos(a), s = Math.sin(a), { x, y } = LEVER, q = { x: x - x * c + y * s, y: y - x * s - y * c }, d = this.dir(f); return { x: d.x * q.x - d.y * f * q.y, y: d.y * q.x + d.x * f * q.y }; }
  /** Fired in this very step. */
  fired: Shot | null = null;
  /** The trigger was pulled and nothing came. */
  clicked = false;
  /** Which way he wants to point it: rad above level, the way he faces. */
  private aim = 0; private idle = 9; private asked = 0;
  /** What the shots do to it: the muzzle up, rad, and the hands back, m. */
  private up = new Spring(); private back = new Spring();
  private hand: Vec = { x: 0, y: 0 }; private t = 0;
  /** Rad above level as it is really held, for the picture and for the bullet. */
  tilt = 0;
  get drawn() { return this.out > .02; }
  get raised() { return this.idle < KEEPS; }
  /** The way the barrel points. */
  dir(f: Facing): Vec { return { x: Math.cos(this.tilt) * f, y: Math.sin(this.tilt) }; }
  /** Where the hand holds it. */
  get grip() { return this.hand; }
  muzzle(f: Facing): Vec { const d = this.dir(f), { out, up } = this.kind.muzzle; return { x: this.hand.x + d.x * out - d.y * f * up, y: this.hand.y + d.y * out + d.x * f * up }; }
  /** How far the last shots have pushed the hands back, m, and how high he points, rad. */
  get pushed() { return this.back.x; }
  get points() { return this.aim; }
  /** Where the hand finds it while he wears it, and how it lies there: in the holster on his thigh, or up along his back. */
  stowed(p: Pose): { at: Vec; tilt: number } {
    const f = p.facing, turn = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, (b.x - a.x) * f); if (this.kind.worn === 'thigh') return { at: mix(p.hips[0], p.knees[0], .22), tilt: turn(p.hips[0], p.knees[0]) };
    const a = turn(p.spine[0], p.spine[3]), m = mix(p.spine[0], p.spine[1], .3); return { at: { x: m.x - Math.sin(a) * .15 * f, y: m.y + Math.cos(a) * .15 }, tilt: a + 5 * RAD };
  }
  /** Take it out, without pointing it at anything yet. */
  ready() { this.idle = 0; if (!this.rounds) this.loading ??= 0; }

  /**
   * `able`: his hands are free for it. `point`: where to, from the shoulders, or null for straight ahead; `holds`: he is taking aim; `fire`: he let go.
   * `arms`: which of the two he has. `moves`: how much he is shaken about, 0 to 1. Turns the arms of `p` to it.
   */
  step(dt: number, p: Pose, o: { able: boolean; point: Vec | null; holds: boolean; fire: boolean; arms: readonly [boolean, boolean]; skill: number; moves: number; heavy: number; any: () => number; /** He puts it away for another one. */ away?: boolean }) {
    const f = p.facing, { up, back } = this, one = o.arms[0] ? 0 : 1, both = o.arms[0] && o.arms[1], skill = o.skill; this.t += dt; this.fired = null; this.clicked = false; this.since += dt;
    if (!o.able || !o.arms[0] && !o.arms[1]) { this.out = Math.max(0, this.out - dt / .12); this.idle = 9; this.asked = 0; this.loading = this.working = null; if (!this.out) return; }
    else if (o.away) { this.idle = 9; this.asked = 0; this.loading = this.working = null; this.out = Math.max(0, this.out - dt / (lerp(.24, .13, skill) * this.kind.draw)); }
    else {
      if (o.fire) this.asked = .5; else if (this.working === null) this.asked = Math.max(0, this.asked - dt); // asked for while he works the lever: as soon as it is shut
      this.idle = o.holds || this.asked || this.loading !== null || !this.cocked && this.out ? 0 : this.idle + dt;
      this.out = clamp(this.out + (this.idle < KEEPS ? dt / (lerp(.3, .15, skill) * this.kind.draw) : -dt / .35), 0, 1);
    }
    if (o.point && (o.holds || o.fire || this.asked)) this.aim = clamp(Math.atan2(o.point.y, Math.max(.05, o.point.x * f)), -80 * RAD, 85 * RAD); else if (!this.raised) this.aim = 0;
    // Empty: it loads by itself, slowly with one hand.
    if (this.loading !== null) { this.loading += dt / (lerp(this.kind.loads[0], this.kind.loads[1], skill) * (both ? 1 : 1.9)); if (this.loading >= 1) { this.rounds = this.kind.lever ? this.rounds + 1 : this.kind.rounds; this.loading = this.rounds < this.kind.rounds ? 0 : null; } }
    if (this.kind.lever && this.asked && this.rounds) this.loading = null; // one is enough to shoot
    if (!this.cocked && this.rounds && this.loading === null && this.out >= 1 && this.since > this.kind.again) { this.working = (this.working ?? 0) + dt / (lerp(this.kind.lever![0], this.kind.lever![1], skill) * (both ? 1 : 1.7)); if (this.working >= 1) { this.working = null; this.cocked = true; } }
    this.low = clamp(this.low + (this.loading === null ? -dt : dt) / .18, 0, 1);
    up.step(0, lerp(1.9, 4.2, skill), .62, dt); back.step(0, 5.5, .7, dt);
    // Nobody holds it quite still.
    const loose = this.kind.spread * lerp(SHAKES, STEADY, skill) * (both ? 1 : 1.7) * (1 + 1.6 * o.moves), sway = loose * .45 * (Math.sin(this.t * 2.3) * .7 + Math.sin(this.t * 5.7 + 1) * .3);
    const l = this.kind.lever ? smooth(this.low) : this.loading === null ? 0 : smooth(Math.min(this.loading, 1 - this.loading) / .16), k = smooth(this.out);
    this.tilt = lerp(this.kind.worn === 'thigh' ? -70 * RAD : this.stowed(p).tilt, this.aim + sway + up.x, k) + l * .35 + this.open * .07;
    const s = p.shoulders[one], c = mix(p.shoulders[0], p.shoulders[1], .5), { kind } = this, high = BARREL - kind.muzzle.up, reach = lerp(kind.reach[both ? 0 : 1], kind.reach[2], l) - back.x, at = { x: c.x + Math.cos(this.aim + sway * .6 + up.x * .55) * reach * f, y: c.y + Math.sin(this.aim + sway * .6 + up.x * .55) * reach + high - l * .16 };
    // Out of the holster, up along the body and forward.
    const hip = this.stowed(p).at, mid = { x: c.x + f * .2, y: c.y - .24 }, way = k < .5 ? mix(hip, mid, smooth(k * 2)) : mix(mid, at, smooth(k * 2 - 1)), own = p.hands[one], take = smooth(this.out / .25);
    [p.elbows[one], p.hands[one]] = bend(s, mix(own, way, take), SIZE.upper, SIZE.fore, -1, f); this.hand = { ...p.hands[one] };
    if (this.open) { const h = this.swung(f); [p.elbows[one], p.hands[one]] = bend(s, { x: this.hand.x + h.x, y: this.hand.y + h.y }, SIZE.upper, SIZE.fore, -1, f); }
    if (both) { // the other hand closes round the first one; to load it goes down to the belt for another magazine
      const g = this.dir(f), w = mix({ x: kind.fore.out, y: kind.fore.down }, { x: kind.well.out, y: kind.well.down }, l), under = { x: this.hand.x + g.x * w.x + f * .012, y: this.hand.y + g.y * (w.x + .015) - w.y }, belt = { x: p.pelvis.x + f * .1, y: p.pelvis.y + .08 }, q = this.loading ?? 0, fetch = kind.lever ? l * Math.sin(Math.PI * q) ** 2 : l * (q < .55 ? smooth(q / .3) : 1 - smooth((q - .55) / .2)), rack = !kind.lever && q > .78 ? Math.sin(Math.PI * clamp((q - .78) / .2, 0, 1)) * .1 : 0;
      const to = mix({ x: under.x - g.x * rack, y: under.y + rack * .9 }, belt, fetch), i = 1 - one; [p.elbows[i], p.hands[i]] = bend(p.shoulders[i], mix(p.hands[i], to, smooth((this.out - .45) / .5)), SIZE.upper, SIZE.fore, -1, f);
    }
    // His eyes go along the barrel.
    p.headAngle = lerp(p.headAngle, clamp(p.headAngle * .3 - this.aim * .75, -.95, .8), k * (1 - l * .6));
    if (!this.asked || this.out < 1 || this.since < this.kind.again || this.loading !== null || this.rounds && !this.cocked) return;
    this.asked = 0; if (!this.rounds) { this.clicked = true; this.loading = 0; return; }
    const off = this.tilt + (o.any() * 2 - 1) * loose * .5; this.fired = { from: this.muzzle(f), dir: { x: Math.cos(off) * f, y: Math.sin(off) }, power: kind.power, speed: kind.speed, range: kind.range }; this.since = 0; this.rounds--; this.cocked = !kind.lever;
    const kick = this.kind.kick * lerp(1.9, .75, skill) * (both ? 1 : 1.6) / Math.sqrt(o.heavy); up.v += 8.5 * kick; back.v += 3.8 * kick; if (!this.rounds) this.loading = 0;
  }
}
