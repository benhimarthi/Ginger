/** Small maths shared by every layer. Angles in radians, y up, metres. */
export interface Vec { x: number; y: number }
/** +1 looks right, -1 looks left. */
export type Facing = 1 | -1;

export const RAD = Math.PI / 180;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const mix = (a: Vec, b: Vec, t: number): Vec => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
export const rotate = (x: number, y: number, a: number): Vec => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });

/** A value that chases a goal with weight: hz is how fast, damp is how little it bounces. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(goal: number, hz: number, damp: number, dt: number) {
    const w = 2 * Math.PI * hz;
    this.v += (w * w * (goal - this.x) - 2 * damp * w * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
  reset(x = 0) { this.x = x; this.v = 0; }
  negate() { this.x *= -1; this.v *= -1; }
}
