/** What a gun leaves behind: empty cases that fly out and bounce, magazines that drop out while he loads, and the holes its bullets make. Small things that only fall, roll out and lie there. */
import { clamp, type Facing, type Vec } from './math';
import type { Firearm, Gun } from './body/gun';
import type { Shots } from './shots';

/** Which of the magazines that is. */
export const magazineName = (k: Firearm) => k.name + (k.big ? '+' : '');
/** An empty case: how long and how thick, m; `shell`: of a shotgun. */
export interface Case { long: number; thick: number; shell: boolean }
/** By the name of the firearm, half as big again as real ones so that they are seen on a phone; the launcher leaves none. */
export const CASES: Record<string, Case> = { Pistol: { long: .049, thick: .025, shell: false }, Carbine: { long: .09, thick: .026, shell: false }, Shotgun: { long: .09, thick: .036, shell: true }, 'AK-47': { long: .067, thick: .025, shell: false }, 'Machine gun': { long: .116, thick: .03, shell: false } };
export interface Bit { at: Vec; go: Vec; a: number; spin: number; age: number; /** It lies still. */ still: boolean; way: Facing; /** Half its thickness, m, and along which angle it is long. */ r: number; axis: number; /** One of these two. */ case?: Case; magazine?: string }
export interface Hole { at: Vec; /** Straight out of the surface. */ out: Vec; r: number }
/** So many at most lie about; the picture keeps room for just these. */
export const LIES = { cases: 40, magazines: 5, holes: 36 };
/** How long they lie there, s, and the time it takes them to go. */
const STAYS = 20, GOES = .5, FALLS = 10.5;
/** How far into loading the old magazine is out, and the new one is in his hand and then in the gun. */
export const DROPS = .12, BRINGS = .5, SEATS = .73;

export class Litter {
  cases: Bit[] = []; magazines: Bit[] = []; holes: Hole[] = [];
  /** Struck the ground in this very step, and how fast, m/s. */
  clinks: { at: Vec; v: number; magazine: boolean }[] = [];
  private was = new WeakMap<Gun, { since: number; loading: number; spent: boolean; stuck: boolean }>();
  constructor(private floor: (x: number, y: number) => number, private any: () => number = Math.random) {}
  /** After each step of a gun somebody has in his hands; `hub`: where it turns, if that is not his hand. `vx`: how fast he goes. */
  watch(gun: Gun, f: Facing, vx = 0, hub?: Vec) {
    const { kind } = gun, now = { since: gun.since, loading: gun.loading ?? 0, spent: false, stuck: gun.stuck !== null }, was = this.was.get(gun) ?? now, at = hub ?? gun.grip, d = gun.dir(f), q = (x: number, y: number): Vec => ({ x: at.x + d.x * x - d.y * f * y, y: at.y + d.y * x + d.x * f * y });
    now.spent = was.spent || gun.since < was.since; const R = this.any, look = CASES[kind.name];
    if (now.spent && (!kind.action || gun.bolt.back > .8)) { // the shot throws it out, or the bolt or the pump does
      now.spent = false; if (look) this.add(this.cases, LIES.cases, { at: q(.03, .08), go: { x: vx - f * (1.1 + R()), y: 2.1 + 1.1 * R() }, a: gun.tilt * f, spin: f * (16 + 18 * R()), age: 0, still: false, way: f, r: look.thick / 2, axis: 0, case: look });
    }
    if (was.stuck && !now.stuck && look && gun.drawn) this.add(this.cases, LIES.cases, { at: q(.03, .08), go: { x: vx - f * .8, y: 1.6 }, a: gun.tilt * f, spin: f * 14, age: 0, still: false, way: f, r: look.thick / 2, axis: 0, case: look }); // the one that jammed
    const m = kind.magazine; if (m && was.loading < DROPS && now.loading >= DROPS) this.add(this.magazines, LIES.magazines, { at: q(m.x, m.y), go: { x: vx * .8 + f * .25, y: -.5 }, a: gun.tilt * f, spin: f * (1 + 3 * R()), age: 0, still: false, way: f, r: .022, axis: m.axis * f, magazine: magazineName(kind) });
    this.was.set(gun, now);
  }
  /** Where bullets went into a wall or the ground in this very step. */
  marks(shots: Shots) { for (const m of shots.marks) if (!m.age && !m.flesh && m.out && !this.holes.some(h => Math.hypot(h.at.x - m.at.x, h.at.y - m.at.y) < h.r * .7)) { this.holes.push({ at: m.at, out: m.out, r: .03 + .016 * Math.min(1.6, m.power ?? 1) }); if (this.holes.length > LIES.holes) this.holes.shift(); } }
  private add(to: Bit[], most: number, b: Bit) { to.push(b); if (to.length > most) to.shift(); }
  step(dt: number) {
    this.clinks = [];
    for (const list of [this.cases, this.magazines]) for (const b of list) {
      b.age += dt; if (b.still) continue;
      b.go.y -= FALLS * dt; const x = b.at.x + b.go.x * dt, y = b.at.y + b.go.y * dt, g = this.floor(x, b.at.y) + b.r;
      if (g > b.at.y + .12) { b.go.x *= -.35; b.at.y = y; continue; } // a wall
      b.at.x = x; b.at.y = y; b.a += b.spin * dt; if (y > g) continue;
      const v = -b.go.y, slope = Math.atan2(this.floor(x + .05, g) - this.floor(x - .05, g), .1), heavy = !!b.magazine; b.at.y = g; if (v > .7) this.clinks.push({ at: b.at, v, magazine: heavy });
      // It rebounds, or it lies down on its long side.
      if (v > .55) { b.go.y = v * (heavy ? .2 : .42) * (.75 + .5 * this.any()); b.go.x *= .6; b.spin *= heavy ? .4 : -(.4 + .4 * this.any()); }
      else { b.still = true; const lies = slope - b.axis; b.a = lies + Math.round((b.a - lies) / Math.PI) * Math.PI; }
    }
    const stays = (b: Bit) => b.age < STAYS + GOES; if (this.cases.length && !stays(this.cases[0])) this.cases = this.cases.filter(stays); if (this.magazines.length && !stays(this.magazines[0])) this.magazines = this.magazines.filter(stays);
  }
}
/** How much of it is still there: at the end it shrinks away. */
export const left = (b: Bit) => clamp((STAYS + GOES - b.age) / GOES, 0, 1);
export type Magazine = NonNullable<Firearm['magazine']>;
