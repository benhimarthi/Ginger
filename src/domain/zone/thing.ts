/** Everything loose in a zone: stones, rings to hook, minions, hearts and the parts of a boss. One kind of shape for all of them. */
import { rotate, type Vec } from '../math';

/** Between two places nothing has any weight, as long as it is on. He is held between `low` and `high`. */
export interface Air { from: number; to: number; low: number; high: number; on: boolean }
export const airAt = (airs: readonly Air[], x: number) => airs.find(a => a.on && x > a.from && x < a.to) ?? null;

export type Kind = 'stone' | 'drum' | 'wheel' | 'ring' | 'roller' | 'heart' | 'core' | 'head' | 'hand' | 'bit';
export interface Shaped { kind: Kind; at: Vec; /** Corners, counter-clockwise and bulging everywhere; none for something round. */ pts?: readonly Vec[]; r?: number; mass: number; angle?: number; /** Turns by itself, rad/s. */ turns?: number; /** Circles around a place. */ around?: { at: Vec; speed: number }; health?: number }

export class Thing {
  kind: Kind; at: Vec; v: Vec = { x: 0, y: 0 }; angle: number; w = 0; readonly pts: readonly Vec[] | null; readonly r: number; readonly mass: number; readonly home: Vec; readonly turns: number; readonly around: Shaped['around']; readonly most: number; health: number;
  /** Not there: broken, or not come yet. */ gone = false;
  /** What pushes it this step, m/s²; and knocks since the last one, each m/s times its mass, and where. */
  pull: Vec = { x: 0, y: 0 }; knocks: { j: Vec; at: Vec }[] = [];
  /** Put somewhere else at once. */ moved = false;
  /** Just struck: 1, fading; and how brightly it glows by itself, 0 to 1. */ struck = 0; glow = 0;
  constructor(q: Shaped) { this.kind = q.kind; this.at = { ...q.at }; this.home = { ...q.at }; this.pts = q.pts ?? null; this.r = q.r ?? Math.max(...q.pts!.map(p => Math.hypot(p.x, p.y))); this.mass = q.mass; this.angle = q.angle ?? 0; this.turns = q.turns ?? 0; this.around = q.around; this.health = this.most = q.health ?? Infinity; }
  /** Nothing moves it. */
  get fixed() { return this.kind === 'ring' || this.kind === 'heart' || this.kind === 'wheel'; }
  /** One goes through it. */
  get thin() { return this.kind === 'ring'; }
  knock(j: Vec, at: Vec = this.at) { if (!this.fixed) this.knocks.push({ j, at: { ...at } }); }
  put(at: Vec, angle = this.angle) { this.at = { ...at }; this.angle = angle; this.v = { x: 0, y: 0 }; this.w = 0; this.moved = true; }
  /** Seen from the thing itself, and back. */
  local(p: Vec): Vec { return rotate(p.x - this.at.x, p.y - this.at.y, -this.angle); }
  world(p: Vec): Vec { const q = rotate(p.x, p.y, this.angle); return { x: q.x + this.at.x, y: q.y + this.at.y }; }
  /** How fast it goes at that place. */
  speedAt(p: Vec): Vec { return { x: this.v.x - this.w * (p.y - this.at.y), y: this.v.y + this.w * (p.x - this.at.x) }; }
  /** The nearest place on its surface, which way is out there, and how far off it is; less than 0 inside. */
  nearest(p: Vec): { at: Vec; n: Vec; d: number } {
    const { pts } = this;
    if (!pts) { const x = p.x - this.at.x, y = p.y - this.at.y, l = Math.hypot(x, y) || 1e-6, n = { x: x / l, y: y / l }; return { at: { x: this.at.x + n.x * this.r, y: this.at.y + n.y * this.r }, n, d: l - this.r }; }
    const q = this.local(p); let deep = -Infinity, side = { x: 0, y: 1 }, near = Infinity, at = q;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1, n = { x: y / l, y: -x / l }, out = (q.x - a.x) * n.x + (q.y - a.y) * n.y; if (out > deep) { deep = out; side = n; }
      const t = Math.min(1, Math.max(0, ((q.x - a.x) * x + (q.y - a.y) * y) / (l * l))), c = { x: a.x + x * t, y: a.y + y * t }, d = Math.hypot(q.x - c.x, q.y - c.y); if (d < near) { near = d; at = c; }
    }
    if (deep <= 0) return { at: this.world({ x: q.x - side.x * deep, y: q.y - side.y * deep }), n: rotate(side.x, side.y, this.angle), d: deep };
    const n = near > 1e-6 ? { x: (q.x - at.x) / near, y: (q.y - at.y) / near } : side; return { at: this.world(at), n: rotate(n.x, n.y, this.angle), d: near };
  }
  /** Where a line from a to b first comes into it, 0 to 1, or null. */
  met(a: Vec, b: Vec, thick = 0): number | null {
    const l = Math.hypot(b.x - a.x, b.y - a.y); if (Math.hypot((a.x + b.x) / 2 - this.at.x, (a.y + b.y) / 2 - this.at.y) > this.r + l / 2 + thick) return null;
    const n = Math.max(1, Math.ceil(l / .08)); for (let i = 0; i <= n; i++) { const t = i / n; if (this.nearest({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }).d <= thick) return t; } return null;
  }
}

/** Always the same numbers for the same seed. */
export const luck = (seed: number) => { let s = seed * 48271 % 2147483647 || 7; return (from = 0, to = 1) => { s = s * 16807 % 2147483647; return from + (to - from) * s / 2147483647; }; };
/** A floating stone: nearly flat on top, pointed below. */
export function crag(wide: number, high: number, seed: number): Vec[] {
  const any = luck(seed), w = wide / 2, h = high; return [{ x: -w, y: h * .3 }, { x: -w * any(.62, .74), y: -h * any(.18, .3) }, { x: w * any(-.2, .1), y: -h * .7 }, { x: w * any(.6, .72), y: -h * any(.16, .28) }, { x: w, y: h * .24 }, { x: w * any(.4, .6), y: h * .36 }];
}
/** Something cut: a drum of a column, or a block. */
export const block = (w: number, h: number): Vec[] => [{ x: -w / 2, y: h / 2 }, { x: -w / 2, y: -h / 2 }, { x: w / 2, y: -h / 2 }, { x: w / 2, y: h / 2 }];
/** Even all round, with n sides. */
export const even = (r: number, n: number): Vec[] => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos(2 * Math.PI * i / n), y: r * Math.sin(2 * Math.PI * i / n) }));
