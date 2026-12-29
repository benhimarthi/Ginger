/** Bullets on their way. They fly straight, fast but not too fast to be seen, until they meet something. */
import { clamp, type Vec } from './math';
import type { Shot } from './body/gun';

export interface Bullet { at: Vec; dir: Vec; gone: number; /** Whoever fired it: it cannot hit him. */ by: number; power: number; speed: number; range: number; behind: number; fades?: number }
/** Something it met: how far along this step, 0 to 1. */
export interface Met { t: number; then: (at: Vec, dir: Vec, power: number) => void }
export interface Mark { at: Vec; way: number; age: number; /** It hit a body, not a wall. */ flesh: boolean }

export class Shots {
  list: Bullet[] = [];
  /** Where they ended, for a moment. */
  marks: Mark[] = [];
  constructor(private solid: (p: Vec) => boolean) {}
  add(s: Shot, by: number) { for (const dir of [s.dir, ...s.more ?? []]) this.list.push({ at: { ...s.from }, dir, gone: 0, by, power: s.power, speed: s.speed, range: s.range, behind: s.behind, fades: s.fades }); }
  /** `meet` says what body lies between two points, if any. */
  step(dt: number, meet: (a: Vec, b: Vec, by: number) => Met | null) {
    for (const m of this.marks) m.age += dt; this.marks = this.marks.filter(m => m.age < .25);
    this.list = this.list.filter(q => {
      const back = q.gone ? 0 : q.behind, a = { x: q.at.x - q.dir.x * back, y: q.at.y - q.dir.y * back }, b = { x: q.at.x + q.dir.x * q.speed * dt, y: q.at.y + q.dir.y * q.speed * dt }, point = (t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      let wall = 2; for (let k = 0; k <= 16; k++) if (this.solid(point(k / 16))) { wall = k / 16; break; }
      const m = meet(a, b, q.by), way = Math.sign(q.dir.x) || 1;
      if (m && m.t < wall) { const at = point(m.t); m.then(at, q.dir, q.fades === undefined ? q.power : q.power * Math.max(.1, (1 - clamp((q.gone - q.fades) / (q.range - q.fades), 0, 1)) ** 2)); this.marks.push({ at, way, age: 0, flesh: true }); return false; }
      if (wall <= 1) { this.marks.push({ at: point(Math.max(0, wall - .06)), way, age: 0, flesh: false }); return false; }
      q.at = b; return (q.gone += q.speed * dt) < q.range;
    });
  }
}
