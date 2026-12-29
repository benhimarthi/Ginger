/** A machine gun too heavy to shoot from the hands: it stands on its tripod, he holds it by two handles, walks round with it, or picks it up and carries it somewhere else. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { bend } from './figure';
import { Gun, type Firearm } from './gun';

/** Measures from the point it turns on, along the barrel. A hundred rounds on a belt; every one hits like the carbine's. */
export const HEAVY: Firearm = { name: 'Machine gun', rounds: 100, again: .11, auto: true, loads: [4.6, 2.6], muzzle: { out: 1.1, up: 0 }, worn: 'back', reach: [0, 0, 0], draw: 1, fore: { out: 0, down: 0 }, well: { out: 0, down: 0 }, kick: 1, spread: .3, power: 3, speed: 150, range: 120 };
/** How high it turns above the ground, how far behind that its handles are, and how far behind that he stands, m. */
export const PIVOT = 1.14, GRIPS = .42, STANDS = .84;
/** It points no lower and no higher, rad. */
const LIMITS = [-24 * RAD, 48 * RAD] as const;
/** What one shot heats it, what a second cools it, and how cool it has to be again after it was too hot. */
const HEATS = .019, COOLS = .17, COOLED = .35;
/** Seconds to lift it, or to set it down: a beginner and a master. */
const LIFTS = [1.1, .65] as const;
/** Where he carries it: from the middle of his shoulders, m, and how it is tilted. */
const HELD = { out: .3, down: .36, tilt: 9 * RAD };

/** The belt hanging out of it: so many links, that long, m, with so many rounds in each. */
const LINKS = 15, LINK = .075, IN_LINK = 2;

export class Heavy extends Gun {
  /** The belt, from the gun down: it hangs, swings and heaps up on the ground. */
  belt: Vec[]; private was: Vec[];
  /** Where the tripod stands, or would. */
  at: Vec;
  /** Which way it points, and how far it has turned there: 1 right, -1 left, between them on its way round. */
  way: Facing; turn: number;
  /** 0 cold, 1 too hot. */
  heat = 0;
  /** Too hot to go on: it has to cool down first. */
  overheated = false;
  /** 0 = it stands, 1 = he has it in his arms. */
  lift = 0;
  /** What he is doing with it: picking it up or carrying it, rather than standing behind it. */
  hauled = false;
  /** He is behind it, with his hands on it. */
  manned = false;
  /** Let go of in the air it falls, m/s. */
  private falls = 0; private bump = new Spring(); private shove = new Spring(); private clock = 0; private trigger = 0; private last: Vec | null = null;
  constructor(x: number, way: Facing, ground: number) { super(HEAVY); this.at = { x, y: ground }; this.way = this.turn = way; this.carried = 0;
    this.belt = Array.from({ length: LINKS + 1 }, (_, i) => ({ x, y: Math.max(ground + .03, ground + PIVOT - i * LINK) })); this.was = this.belt.map(q => ({ ...q })); }
  /** Stands it somewhere else. */
  put(x: number, y: number) { const dx = x - this.at.x, dy = y - this.at.y; this.at = { x, y }; for (const q of [...this.belt, ...this.was]) { q.x += dx; q.y += dy; } this.left = 0; }
  /** Nobody has touched it for a while: nothing on it moves any more. */
  get still() { return this.left > 4 && this.heat === 0 && this.turn === this.way; }
  private left = 0;
  /** How many links of it still hang out. */
  get links() { return Math.min(LINKS, Math.ceil(this.rounds / IN_LINK)); }
  private swing(dt: number) {
    const { belt, was } = this, d = this.dir(this.way), c = this.pivot, top = { x: c.x + d.x * .03 + d.y * this.way * .02, y: c.y + d.y * .03 - .02 }, floor = this.at.y + .03, keep = Math.exp(-2.2 * dt);
    for (let i = 1; i <= LINKS; i++) { const q = belt[i], v = { x: (q.x - was[i].x) * keep, y: (q.y - was[i].y) * keep }; if (q.y <= floor + .001) v.x *= .8; was[i] = { ...q }; q.x += v.x; q.y += v.y - 10 * dt * dt; }
    if (this.fired) belt[2].x += this.way * -.006 * (1 + this.clock % .3); // every shot jerks at it
    for (let k = 0; k < 8; k++) { belt[0] = { ...top }; for (let i = 1; i <= LINKS; i++) { const a = belt[i - 1], b = belt[i], x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1e-6, by = (l - LINK) / l * (i === 1 ? 1 : .5); b.x -= x * by; b.y -= y * by; if (i > 1) { a.x += x * by; a.y += y * by; } if (b.y < floor) { b.y = floor; b.x += this.way * -.0004 * (i % 2 ? 1 : -.6); } } }
  }

  /** The point it turns on. */
  get pivot(): Vec { return this.last ?? { x: this.at.x + this.shakes[0].x, y: this.at.y + PIVOT + this.shakes[1].x }; }
  /** Every shot rattles it on its legs, along and up and down, m. */
  readonly shakes = [new Spring(), new Spring()] as const;
  override get raised() { return false; }
  override get grip() { return this.handles; }
  get handles(): Vec { const d = this.dir(this.way), p = this.pivot; return { x: p.x - d.x * GRIPS, y: p.y - d.y * GRIPS }; }
  override muzzle(): Vec { const d = this.dir(this.way), p = this.pivot; return { x: p.x + d.x * HEAVY.muzzle.out, y: p.y + d.y * HEAVY.muzzle.out }; }
  /** Where he stands to shoot it. */
  get stand() { return this.at.x - this.way * STANDS; }
  get pushedBack() { return this.shove.x; }
  /** Pointing where it should, not half way round. */
  get round() { return Math.abs(this.turn - this.way) < .1; }

  /** Whatever happens to it by itself. */
  rest(dt: number) {
    this.left = this.manned || this.hauled || this.last || this.since < 1 ? 0 : this.left + dt; if (!this.still) this.swing(dt); this.fired = null; this.clicked = false; this.since += dt; this.clock += dt;
    if (this.since > .25) this.heat = Math.max(0, this.heat - COOLS * dt); if (this.overheated && this.heat < COOLED) this.overheated = false;
    this.turn += clamp(this.way - this.turn, -dt * 3.2, dt * 3.2); this.bump.step(0, 11, .4, dt); for (const s of this.shakes) s.step(0, 12, .35, dt); this.shove.step(0, 7, .7, dt);
    if (this.manned || this.hauled) return;
    this.trigger = 0; this.out = 0;
    if (!this.last) return; // dropped: down it goes, and the legs open
    this.lift = Math.max(0, this.lift - dt * 4); this.tilt = lerp(this.tilt, 0, Math.min(1, dt * 8)); const over = this.last.y - this.at.y - PIVOT; this.falls = over > .02 ? this.falls + 10 * dt : 0;
    this.last.y -= this.falls ? Math.min(over, this.falls * dt) : over * Math.min(1, dt * 10); if (!this.lift && Math.abs(over) < .02) this.last = null;
  }
  /** He turns away from it, or has to: `ground` is what it comes down on. */
  leave(ground: (x: number) => number) { if (this.last) this.at = { x: this.last.x, y: ground(this.last.x) }; this.manned = this.hauled = false; this.loading = null; this.out = this.falls = 0; }

  /** Turned and fired by him: `to` is what he aims at, in the world, or null to leave it where it points. */
  man(dt: number, p: Pose, o: { ready: boolean; to: Vec | null; pulls: boolean; skill: number; any: () => number }) {
    const { skill } = o; this.manned = true; this.last = null; this.out = clamp(this.out + (o.ready ? dt / lerp(.34, .2, skill) : -dt / .15), 0, 1);
    if (o.to) {
      const c = this.pivot, dx = o.to.x - c.x; if (dx * this.way < -.35) this.way = this.way === 1 ? -1 : 1;
      const want = clamp(Math.atan2(o.to.y - c.y, Math.max(.3, dx * this.way)), LIMITS[0], LIMITS[1]); if (this.out >= 1) this.level += clamp(want - this.level, -dt * lerp(1.5, 3.6, skill), dt * lerp(1.5, 3.6, skill));
    }
    const on = this.out >= 1 && this.round, loose = HEAVY.spread * lerp(4, .7, skill) * RAD; this.tilt = this.level + this.bump.x + loose * .4 * Math.sin(this.clock * 3.1);
    if (this.loading !== null && on) { this.loading += dt / lerp(HEAVY.loads[0], HEAVY.loads[1], skill); if (this.loading >= 1) { this.loading = null; this.rounds = HEAVY.rounds; } }
    this.trigger = o.pulls ? .12 : Math.max(0, this.trigger - dt); if (!this.trigger || !on) return;
    if (!this.rounds) { this.loading ??= 0; return; } if (this.overheated) { if (o.pulls && this.since > .6) { this.clicked = true; this.since = .3; } return; }
    if (this.loading !== null || this.since < HEAVY.again) return;
    const a = this.tilt + (o.any() * 2 - 1) * loose, f = this.way; this.fired = { from: this.muzzle(), dir: { x: Math.cos(a) * f, y: Math.sin(a) }, power: HEAVY.power, speed: HEAVY.speed, range: HEAVY.range, behind: HEAVY.muzzle.out };
    this.since = 0; this.rounds--; this.heat += HEATS; if (this.heat >= 1) { this.heat = 1; this.overheated = true; } if (!this.rounds) this.loading = 0;
    const jolt = () => (o.any() < .5 ? -1 : 1) * (.6 + .4 * o.any()); this.bump.v += lerp(.55, .4, skill) * jolt(); this.shakes[0].v += lerp(2, 1.4, skill) * jolt(); this.shakes[1].v += lerp(1.6, 1.1, skill) * jolt(); this.shove.v += lerp(.4, .25, skill) * (o.any() * 2 - 1); // its weight and the tripod take the kick: it only shakes
  }
  /** How he aims it, without what the shots do to it. */
  private level = 0;

  /** Up into his arms, or down again in front of him. True once it stands. */
  haul(dt: number, p: Pose, down: boolean, skill: number, ground: (x: number) => number) {
    this.manned = true; this.lift = clamp(this.lift + (down ? -dt : dt) / lerp(LIFTS[0], LIFTS[1], skill), 0, 1); this.out = 1; this.loading = null; this.level = 0;
    const f = p.facing, c = mix(p.shoulders[0], p.shoulders[1], .5), k = smooth(this.lift), held = { x: c.x + HELD.out * f, y: c.y - HELD.down }; this.way = f;
    if (this.lift >= 1 || down) { if (this.lift >= 1) { this.at.x = p.pelvis.x + f * STANDS; } this.at.y = ground(this.at.x); }
    this.last = mix({ x: this.at.x, y: this.at.y + PIVOT }, held, k); this.tilt = lerp(this.tilt, HELD.tilt, k); if (!this.lift) { this.last = null; return true; } return false;
  }
  /** His arms to it: on the handles, one of them busy with the belt while he loads, or under it. */
  hold(p: Pose) {
    const f = this.way, d = this.dir(f), c = this.pivot, k = smooth(this.out), up = smooth(this.lift), q = (x: number, y: number): Vec => ({ x: c.x + d.x * x - d.y * f * y, y: c.y + d.y * x + d.x * f * y }), l = this.loading ?? 0;
    const belt = mix(q(-.02, .1), q(-.02, -.16), Math.sin(Math.PI * clamp(l / .7, 0, 1)) ** 2), charge = q(-.12 - .2 * Math.sin(Math.PI * clamp((l - .75) / .2, 0, 1)), .04), busy = this.loading === null ? 0 : smooth(l / .08) - smooth((l - .92) / .08);
    const ways = [mix(q(-GRIPS, .03), q(-.26, -.09), up), mix(mix(q(-GRIPS, -.03), l > .72 ? charge : belt, busy), q(.26, -.07), up)];
    for (const i of [0, 1]) [p.elbows[i], p.hands[i]] = bend(p.shoulders[i], mix(p.hands[i], ways[i], k), SIZE.upper, SIZE.fore, -1, p.facing);
    this.steady = { hand: 0, off: { x: 0, y: 0 } }; p.headAngle = lerp(p.headAngle, clamp(p.headAngle * .3 - this.level * .7, -.8, .7), k * (1 - up));
  }
}
