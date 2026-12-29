/** The rope of the grappling hook as a thing that wears out: every pull costs it something, in the end it snaps, and he has to tie on another one. */
import type { Vec } from '../math';
import type { Ground } from '../terrain';

/** What it costs, of 1: each catch; each metre it pulls him; each second he swings or hangs on it, or strains against it; and the hook tearing out. Full tension costs so many times more. */
export const WEAR = { catch: .015, metre: .005, second: .015, strain: .03, tear: .05, tension: 2 };
/** Ropes he can carry besides the one in use, those he sets out with, and seconds until a coil he took lies there again. */
const MOST = 3, FIRST = 1, AGAIN = 45;
const GRAVITY = 10.5, LASTS = 2.6;

/** A coil of rope lying about. */
export interface Coil { x: number; y: number }

/** Both ends of a rope that has just snapped, jumping apart and falling down. */
export class Ends {
  t = 0; private was: Vec[]; private len: number;
  /** It broke between this point and the next. */
  readonly cut: number;
  constructor(readonly points: Vec[], private ground: Ground) {
    const n = points.length - 1, a = points[0], b = points[n], d = Math.hypot(b.x - a.x, b.y - a.y) || 1; this.cut = Math.round(n * .6); this.len = d / n;
    this.was = points.map((p, i) => { const way = i <= this.cut ? 1 : -1, v = 5 * (1 - Math.min(1, Math.abs(i - this.cut) / 5)) / 120; return { x: p.x + way * (b.x - a.x) / d * v, y: p.y + way * (b.y - a.y) / d * v - v * .4 }; });
  }
  get done() { return this.t > LASTS; }
  step(dt: number) {
    this.t += dt; const { points: p, was } = this;
    p.forEach((q, i) => { const g = this.ground(q.x) + .02, low = q.y <= g + .005, keep = low ? .8 : .995, x = q.x + (q.x - was[i].x) * keep, y = q.y + (q.y - was[i].y) * keep - GRAVITY * dt * dt; was[i] = { ...q }; q.x = x; q.y = Math.max(y, g); });
    for (let k = 0; k < 8; k++) for (let i = 0; i < p.length - 1; i++) { if (i === this.cut) continue; const a = p[i], b = p[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, off = Math.max(0, d - this.len) / d * .5; a.x += dx * off; a.y += dy * off; b.x -= dx * off; b.y -= dy * off; }
    for (const q of p) q.y = Math.max(q.y, this.ground(q.x) + .02);
  }
}

export class Line {
  /** What is left of it, 1 to 0. */
  left = 1; spares = FIRST;
  /** How far he is with tying on another one, 0 to 1; he does it as soon as he can stand still for it. */
  tied = 0; wanted = false;
  ends: Ends | null = null;
  /** The coils on the course, and seconds until each is back. */
  coils: { at: Coil; gone: number }[] = [];
  get broken() { return this.left <= 0; }
  /** True when that was too much for it. Some things only bring it close. */
  wear(cost: number, snaps = true) { if (this.broken) return false; this.left = Math.max(snaps ? 0 : .001, this.left - cost); return this.broken; }
  snap(points: Vec[], ground: Ground) { this.left = this.tied = 0; this.wanted = false; this.ends = points.length > 2 ? new Ends(points.map(p => ({ ...p })), ground) : null; }
  /** Asked for another one. */
  ask() { if (this.broken && this.spares) this.wanted = true; }
  /** Tying, while `calm`. */
  tie(dt: number, seconds: number, calm: boolean) {
    if (!this.wanted) return; this.tied = calm ? this.tied + dt / seconds : Math.max(0, this.tied - dt * 3); if (this.tied >= 1) { this.spares--; this.renew(); }
  }
  renew() { this.left = 1; this.tied = 0; this.wanted = false; }
  /** Falling ends, coils that come back, and one that he walks over. */
  step(dt: number, x: number, y: number, takes: boolean) {
    if (this.ends) { this.ends.step(dt); if (this.ends.done) this.ends = null; }
    for (const c of this.coils) {
      c.gone = Math.max(0, c.gone - dt); if (!takes || c.gone || this.spares >= MOST || Math.abs(c.at.x - x) > .4 || y < c.at.y - .2 || y > c.at.y + 1.3) continue;
      c.gone = AGAIN; this.spares++; this.ask();
    }
  }
}
