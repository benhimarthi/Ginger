/** Lays out a land from left to right, piece after piece, and notes everything that stands in it. */
import type { LadderSpec } from '../ladder';
import type { Vec } from '../math';
import type { RopeSpec } from '../rope';
import type { Ground, LowGap, Panel, Ring, Sill, Slab, Soft } from '../terrain';
import type { Pool } from '../water';

/** Beams the rings hang from, on posts. */
export interface Beam { y: number; posts: number[] }
/** Too deep to come back from: below y he is lost. */
export interface Void { from: number; to: number; y: number }
/** A part of the way. Its beginning is where he comes back to. */
export interface Chapter { name: string; /** What to do here. */ tip: string; x: number; y: number }

/** How deep it goes down where there is no way back, and how far he falls before he is lost, m. */
const DEEP = 26, LOST = 11;
/** Metres either side of a corner over which it is rounded, at most. */
const ROUND = .7;

export class Route {
  readonly pts: Vec[]; y: number; x: number;
  readonly ropes: RopeSpec[] = []; readonly slabs: Slab[] = []; readonly ladders: LadderSpec[] = []; readonly gaps: LowGap[] = []; readonly panels: Panel[] = []; readonly sills: Sill[] = [];
  readonly pools: Pool[] = []; readonly rings: Ring[] = []; readonly beams: Beam[] = []; readonly coils: Vec[] = []; readonly soft: Soft[] = []; readonly voids: Void[] = []; readonly chapters: Chapter[] = [];
  constructor(readonly from: number, y: number) { this.x = from; this.y = y; this.pts = [{ x: from, y }]; }
  private to(x: number, y: number) { this.x = x; this.y = y; this.pts.push({ x, y }); return this; }
  /** On from here, so far along and so far up. */
  line(along: number, up = 0) { return this.to(this.x + along, this.y + up); }
  flat(along: number) { return this.line(along); }
  /** Straight up, or down. */
  step(up: number) { return this.to(this.x, this.y + up); }
  /** Bent: `up` says how high it is after so much of the way, 0 to 1. */
  bend(along: number, up: (t: number) => number) { const { x, y } = this, n = Math.ceil(along * 2); for (let i = 1; i <= n; i++) this.to(x + along * i / n, y + up(i / n)); return this; }
  stairs(n: number, rise = .14, run = .45) { for (let i = 0; i < n; i++) this.step(rise).flat(run); return this; }
  block(wide: number, high: number) { return this.step(high).flat(wide).step(-high); }
  pit(wide: number, deep: number) { return this.step(-deep).flat(wide).step(deep); }
  /** Nothing below. The other side is `up` higher. */
  abyss(wide: number, up = 0) { this.voids.push({ from: this.x, to: this.x + wide, y: this.y + Math.min(0, up) - LOST }); const deep = DEEP - Math.min(0, up); return this.step(-deep).flat(wide).step(deep + up); }
  /** A wall over the way, solid from `high` above the ground. */
  gap(long: number, high: number) { this.gaps.push({ from: this.x, to: this.x + long, under: this.y + high, top: this.y + 5 }); return this.flat(long); }
  /** The face of a wall, with a ladder in front of it. */
  ladder(high: number) { this.ladders.push({ wall: this.x, way: 1, floor: this.y, top: this.y + high }); return this.step(high); }
  /** A platform from here, `along` metres on and `up` above the ground. */
  slab(along: number, long: number, up: number) { this.slabs.push({ from: this.x + along, to: this.x + along + long, y: this.y + up, thick: .2 }); return this; }
  rope(along: number, up = 6) { this.ropes.push({ x: this.x + along, y: this.y + up, length: up - 1.3 }); return this; }
  /** Rings in a row on one long beam, so far along each, from posts at both ends and here and there between. */
  ringed(at: number[], up: number, posts: number[]) { const { x, y } = this; for (const a of at) this.rings.push({ x: x + a, y: y + up }); this.beams.push({ y: y + up + .35, posts: posts.map(p => x + p) }); return this; }
  panel(long: number, up = 4.1) { this.panels.push({ from: this.x - .4, to: this.x + long + .4, y: this.y - 2, top: this.y + up }); return this; }
  sill(along: number, long: number, up = 2.45) { this.sills.push({ from: this.x + along, to: this.x + along + long, y: this.y + up, foot: this.y - 2 }); return this; }
  /** Down a beach into water so deep, and so far along to a wall one can climb out at. */
  lake(beach: number, deep: number, long: number) { this.pools.push({ from: this.x + .4, to: this.x + beach + long, y: this.y - .2 }); return this.line(beach, -deep).flat(long).step(deep); }
  coil(along = 0) { this.coils.push({ x: this.x + along, y: this.y }); return this; }
  chapter(name: string, tip: string) { this.chapters.push({ name, tip, x: this.x + 1.2, y: this.y }); return this.flat(2.4); }

  /** Ground height at x, with its corners a little rounded. */
  ground(): Ground {
    const { pts } = this, n = pts.length, xs = Float64Array.from(pts, p => p.x), slope = pts.map((p, i) => (i < n - 1 && pts[i + 1].x > p.x ? (pts[i + 1].y - p.y) / (pts[i + 1].x - p.x) : 0)), long = (i: number) => (i < 0 || i > n - 2 ? 0 : pts[i + 1].x - pts[i].x);
    const round = pts.map((_, i) => Math.min(ROUND, .45 * Math.min(long(i - 1), long(i)))), turn = pts.map((_, i) => (round[i] ? (slope[i] - slope[i - 1]) / (4 * round[i]) : 0));
    return x => {
      if (x <= xs[0]) return pts[0].y; if (x >= xs[n - 1]) return pts[n - 1].y;
      let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
      const p = pts[lo], a = round[lo] - (x - p.x), b = round[hi] - (xs[hi] - x); return p.y + (x - p.x) * slope[lo] + (a > 0 ? turn[lo] * a * a : 0) + (b > 0 ? turn[hi] * b * b : 0);
    };
  }
}
