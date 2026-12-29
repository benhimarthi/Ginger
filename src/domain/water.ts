/** Water that lies in a hollow of the ground: its surface moves in waves, and whatever goes through it throws up drops. */
import { clamp, type Vec } from './math';

/** Still water from one shore to the other, with its surface at y. */
export interface Pool { from: number; to: number; y: number }
export interface Drop { at: Vec; v: Vec; r: number }
/** Metres between two points of the surface; how fast waves run, m/s, and how quickly they die down, 1/s; the highest wave. */
export const CELL = .1;
const RUNS = 2.6, CALMS = .9, HIGHEST = .22, STEP = 1 / 120;
export const MOST_DROPS = 90, MOST_BUBBLES = 40;

export class Water {
  /** Height above the still surface, and its speed, at every point. */
  readonly h: Float64Array; private v: Float64Array;
  drops: Drop[] = [];
  /** Air on its way up. */
  bubbles: Drop[] = [];
  private seed = 3; private bank = 0;
  constructor(readonly pool: Pool) { const n = Math.round((pool.to - pool.from) / CELL) + 1; this.h = new Float64Array(n); this.v = new Float64Array(n); }
  private any(from: number, to: number) { this.seed = this.seed * 16807 % 2147483647; return from + (to - from) * this.seed / 2147483647; }

  over(x: number) { return x >= this.pool.from && x <= this.pool.to; }
  /** Height of the surface at x. */
  top(x: number) { const u = clamp((x - this.pool.from) / CELL, 0, this.h.length - 1.001), i = Math.floor(u); return this.pool.y + this.h[i] + (this.h[i + 1] - this.h[i]) * (u - i); }
  /** Push the surface at x, + = up, m/s, over about this many metres to each side. What goes down there comes up around it: no water is lost. */
  push(x: number, speed: number, wide = .25) {
    const mid = (x - this.pool.from) / CELL, n = Math.ceil(wide * 4 / CELL);
    for (let i = Math.max(1, Math.floor(mid) - n); i <= Math.min(this.h.length - 2, Math.ceil(mid) + n); i++) { const d = ((i - mid) * CELL / wide) ** 2; this.v[i] += speed * (2 * Math.exp(-d) - Math.exp(-d / 4)); }
  }
  /** Something breaks the surface at this speed: a ring of waves, and drops thrown up and to both sides. */
  splash(x: number, speed: number, vx = 0) {
    if (!this.over(x) || speed < .3) return;
    const k = clamp(speed / 8, 0, 1.2); this.push(x, -3.2 * k, .16 + .22 * k);
    for (let n = Math.round(3 + 34 * k); n > 0 && this.drops.length < MOST_DROPS; n--) {
      const side = n % 2 ? 1 : -1, up = this.any(.35, 1) * (1 + 4.6 * k); this.drops.push({ at: { x: x + side * this.any(0, .08 + .2 * k), y: this.top(x) + .01 }, v: { x: side * this.any(.1, .55) * (.6 + 2.6 * k) + vx * .25, y: up }, r: this.any(.008, .016 + .026 * k) });
    }
  }
  /** So many bubbles let go at this place. */
  bubble(at: Vec, many: number) {
    for (; many > 0 && this.bubbles.length < MOST_BUBBLES; many--) this.bubbles.push({ at: { x: at.x + this.any(-.04, .04), y: at.y + this.any(-.03, .03) }, v: { x: this.any(-.12, .12), y: this.any(.5, .85) }, r: this.any(.012, .034) });
  }
  step(dt: number) {
    for (const o of this.bubbles) { o.at.y += o.v.y * dt; o.at.x += (o.v.x + .16 * Math.sin(o.at.y * 9 + o.r * 400)) * dt; }
    this.bubbles = this.bubbles.filter(o => this.over(o.at.x) && o.at.y < this.top(o.at.x) - o.r);
    for (this.bank += dt; this.bank >= STEP - 1e-9; this.bank -= STEP) {
      const { h, v } = this, c = (RUNS / CELL) ** 2, n = h.length, calm = Math.exp(-CALMS * STEP);
      for (let i = 0; i < n; i++) { const a = h[Math.max(0, i - 1)], b = h[Math.min(n - 1, i + 1)]; v[i] = (v[i] + (c * (a + b - 2 * h[i]) - 3 * h[i]) * STEP) * calm; }
      for (let i = 0; i < n; i++) h[i] = clamp(h[i] + v[i] * STEP, -HIGHEST, HIGHEST);
    }
    for (const d of this.drops) { d.v.y -= 10.5 * dt; d.at.x += d.v.x * dt; d.at.y += d.v.y * dt; }
    this.drops = this.drops.filter(d => d.v.y > 0 || d.at.y > (this.over(d.at.x) ? this.top(d.at.x) : this.pool.y + .2));
  }
}
