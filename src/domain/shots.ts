/** Bullets on their way. They fly straight, fast but not too fast to be seen, until they meet something. */
import type { Vec } from './math';
import type { Shot } from './body/gun';

/** m/s, how far they go, and how far behind the muzzle the first look starts: something may already be there. */
const FLIES = 75, FAR = 60, BEHIND = .4;
export interface Bullet { at: Vec; dir: Vec; gone: number; /** Whoever fired it: it cannot hit him. */ by: number; power: number }
/** Something it met: how far along this step, 0 to 1. */
export interface Met { t: number; then: (at: Vec, dir: Vec, power: number) => void }
export interface Mark { at: Vec; way: number; age: number; /** It hit a body, not a wall. */ flesh: boolean }

export class Shots {
  list: Bullet[] = [];
  /** Where they ended, for a moment. */
  marks: Mark[] = [];
  constructor(private solid: (p: Vec) => boolean) {}
  add(s: Shot, by: number) { this.list.push({ at: { ...s.from }, dir: s.dir, gone: 0, by, power: s.power }); }
  /** `meet` says what body lies between two points, if any. */
  step(dt: number, meet: (a: Vec, b: Vec, by: number) => Met | null) {
    for (const m of this.marks) m.age += dt; this.marks = this.marks.filter(m => m.age < .25);
    this.list = this.list.filter(q => {
      const back = q.gone ? 0 : BEHIND, a = { x: q.at.x - q.dir.x * back, y: q.at.y - q.dir.y * back }, b = { x: q.at.x + q.dir.x * FLIES * dt, y: q.at.y + q.dir.y * FLIES * dt }, point = (t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      let wall = 2; for (let k = 0; k <= 10; k++) if (this.solid(point(k / 10))) { wall = k / 10; break; }
      const m = meet(a, b, q.by), way = Math.sign(q.dir.x) || 1;
      if (m && m.t < wall) { const at = point(m.t); m.then(at, q.dir, q.power); this.marks.push({ at, way, age: 0, flesh: true }); return false; }
      if (wall <= 1) { this.marks.push({ at: point(Math.max(0, wall - .06)), way, age: 0, flesh: false }); return false; }
      q.at = b; return (q.gone += FLIES * dt) < FAR;
    });
  }
}
