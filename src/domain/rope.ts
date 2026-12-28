/** A rope hanging from a fixed point: a chain of small weights that only pull on each other. Whoever holds it keeps the part above the hands tight. */
import { clamp, lerp, type Vec } from './math';

const LINK = .16, GRAVITY = 10.5, DRAG = .5, PASSES = 24;

/** Where a rope hangs and how long it is. */
export interface RopeSpec { x: number; y: number; length: number }

export class Rope {
  readonly points: Vec[];
  private was: Vec[];
  /** Held this far along it, there. */
  held: { s: number; at: Vec } | null = null;
  private link: number;
  constructor(readonly spec: RopeSpec) {
    const n = Math.round(spec.length / LINK); this.link = spec.length / n;
    this.points = Array.from({ length: n + 1 }, (_, i) => ({ x: spec.x, y: spec.y - i * this.link }));
    this.was = this.points.map(p => ({ ...p }));
  }
  step(dt: number) {
    const { points: p, was, spec, held, link } = this, keep = Math.exp(-DRAG * dt), first = held ? Math.floor(held.s / link) : 0;
    p.forEach((q, i) => {
      const tight = !i ? spec : held && i <= first ? this.along(held, i * link) : null;
      const next = tight ? { x: tight.x, y: tight.y } : { x: q.x + (q.x - was[i].x) * keep, y: q.y + (q.y - was[i].y) * keep - GRAVITY * dt * dt };
      was[i] = { ...q }; q.x = next.x; q.y = next.y;
    });
    const short = held ? (first + 1) * link - held.s : link;
    for (let k = 0; k < PASSES; k++) for (let i = first + 1; i < p.length; i++) {
      const a = i === first + 1 && held ? held.at : p[i - 1], b = p[i], fixed = i === first + 1, len = i === first + 1 ? short : link;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, off = (d - len) / d, own = fixed ? 1 : .5;
      b.x -= dx * off * own; b.y -= dy * off * own;
      if (!fixed) { a.x += dx * off * .5; a.y += dy * off * .5; }
    }
  }
  private along(h: { s: number; at: Vec }, s: number): Vec { const t = s / h.s; return { x: lerp(this.spec.x, h.at.x, t), y: lerp(this.spec.y, h.at.y, t) }; }
  /** The point this far along it. */
  at(s: number): Vec {
    if (this.held && s <= this.held.s) return this.along(this.held, s);
    const k = clamp(s / this.link, 0, this.points.length - 1), i = Math.min(this.points.length - 2, Math.floor(k));
    return { x: lerp(this.points[i].x, this.points[i + 1].x, k - i), y: lerp(this.points[i].y, this.points[i + 1].y, k - i) };
  }
  /** How far along it is at this height, as long as it hangs that low. */
  reaching(y: number): number | null {
    for (let i = 1; i < this.points.length; i++) { const a = this.points[i - 1], b = this.points[i]; if (a.y >= y && b.y < y) return (i - 1 + (a.y - y) / (a.y - b.y)) * this.link; }
    return null;
  }
}
