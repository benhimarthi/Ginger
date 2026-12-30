/** Bullets on their way. They fly straight, fast but not too fast to be seen, until they meet something. */
import { clamp, type Vec } from './math';
import type { Rocket, Shot } from './body/gun';

export interface Bullet { at: Vec; dir: Vec; gone: number; /** Whoever fired it: it cannot hit him. */ by: number; power: number; speed: number; range: number; behind: number; fades?: number; rocket?: Rocket; tracer?: boolean }
/** A rocket that has gone off. */
export interface Boom { at: Vec; size: number; by: number }
/** Something it met: how far along this step, 0 to 1. */
export interface Met { t: number; then: (at: Vec, dir: Vec, power: number) => void }
export interface Mark { at: Vec; way: number; age: number; /** It hit a body, not a wall. */ flesh: boolean; /** Into a wall or the ground: straight out of the surface, where the bullet was going, and how hard it hit. */ out?: Vec; dir?: Vec; power?: number }

/** How much a rocket sinks on its way, m/s². */
const SINKS = 1.2;

export class Shots {
  list: Bullet[] = [];
  /** Where they ended, for a moment. */
  marks: Mark[] = [];
  /** Went off in this very step. */
  booms: Boom[] = [];
  constructor(private solid: (p: Vec) => boolean) {}
  add(s: Shot, by: number) { for (const dir of [s.dir, ...s.more ?? []]) this.list.push({ at: { ...s.from }, dir, gone: 0, by, power: s.power, speed: s.speed, range: s.range, behind: s.behind, fades: s.fades, rocket: s.rocket, tracer: s.tracer }); }
  /** Which way is out of what lies there. */
  private surface(at: Vec, dir: Vec): Vec {
    let x = 0, y = 0; for (let i = 0; i < 16; i++) { const a = (i + .5) * Math.PI / 8, u = { x: Math.cos(a), y: Math.sin(a) }; if (!this.solid({ x: at.x + u.x * .07, y: at.y + u.y * .07 })) { x += u.x; y += u.y; } }
    const l = Math.hypot(x, y); return l > .1 ? { x: x / l, y: y / l } : { x: -dir.x, y: -dir.y };
  }
  /** `meet` says what body lies between two points, if any. */
  step(dt: number, meet: (a: Vec, b: Vec, by: number, /** One that has left its launcher: it goes off on things as well. */ rocket: boolean) => Met | null) {
    for (const m of this.marks) m.age += dt; this.marks = this.marks.filter(m => m.age < .25);
    this.booms = [];
    this.list = this.list.filter(q => {
      const { rocket } = q; if (rocket) { q.speed = Math.min(rocket.top, q.speed + rocket.push * dt); const y = q.dir.y * q.speed - SINKS * dt, x = q.dir.x * q.speed, l = Math.hypot(x, y); q.dir = { x: x / l, y: y / l }; }
      const off = (at: Vec) => { this.booms.push({ at, size: rocket!.size, by: q.by }); return false; };
      const back = q.gone ? 0 : q.behind, a = { x: q.at.x - q.dir.x * back, y: q.at.y - q.dir.y * back }, b = { x: q.at.x + q.dir.x * q.speed * dt, y: q.at.y + q.dir.y * q.speed * dt }, point = (t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      let wall = 2; for (let k = 0; k <= 16; k++) if (this.solid(point(k / 16))) { let lo = Math.max(0, k - 1) / 16, hi = k / 16; for (let n = 0; n < 6; n++) { const t = (lo + hi) / 2; if (this.solid(point(t))) hi = t; else lo = t; } wall = lo; break; }
      const m = meet(a, b, q.by, !!rocket && q.gone > .8), way = Math.sign(q.dir.x) || 1;
      if (rocket && (m && m.t < wall || wall <= 1)) return off(point(Math.max(0, Math.min(wall, m?.t ?? 2) - .1)));
      if (m && m.t < wall) { const at = point(m.t); m.then(at, q.dir, q.fades === undefined ? q.power : q.power * Math.max(.1, (1 - clamp((q.gone - q.fades) / (q.range - q.fades), 0, 1)) ** 2)); this.marks.push({ at, way, age: 0, flesh: true }); return false; }
      if (wall <= 1) { const at = point(wall); this.marks.push({ at, way, age: 0, flesh: false, out: this.surface(at, q.dir), dir: q.dir, power: q.power }); return false; }
      q.at = b; if ((q.gone += q.speed * dt) < q.range) return true; return rocket ? off(b) : false; // too far, it goes off by itself
    });
  }
}
