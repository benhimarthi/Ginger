/**
 * Dust from under a running foot, after a drawn sheet of loops ("round puffs"): where the foot comes down a low cloud swells up
 * and sinks back, and a ball with a few small ones flies off it, up and backwards. Everything is a circle; nothing fades, it shrinks.
 */
import { SIZE } from './anatomy';
import { clamp, lerp, smooth, type Vec } from './math';

export interface Puff { at: Vec; v: Vec; /** Full size, size now, and share of its life spent growing. */ full: number; r: number; grow: number; age: number; life: number; /** Lies on the ground, or flies. */ low: boolean; dark: boolean }
/** Below this speed a foot is set down too gently, m/s. */
export const RAISES = 2.2;
/** The most circles at once. */
export const MOST = 72;
const FALL = 2.6, DRAG = 2.4;

/** The sheet, for a foot of someone running to the right: metres behind and above it, size, when it starts, how long it lasts, and its speed back and up. */
const CLOUD: { back: number; r: number; wait: number; life: number; v: [number, number]; dark?: boolean; flies?: boolean }[] = [
  { back: -.07, r: .045, wait: 0, life: .36, v: [-.12, 0] },
  { back: .1, r: .12, wait: .03, life: .52, v: [.4, 0], dark: true },
  { back: .02, r: .11, wait: 0, life: .5, v: [.22, 0] },
  { back: .19, r: .075, wait: .05, life: .46, v: [.55, 0] },
  { back: .1, r: .07, wait: .02, life: .52, v: [.95, .95], flies: true },
  { back: .14, r: .042, wait: .05, life: .42, v: [.8, .62], dark: true, flies: true },
  { back: .18, r: .03, wait: .03, life: .46, v: [1.35, .8], flies: true },
  { back: .12, r: .018, wait: .02, life: .5, v: [1.25, 1.3], flies: true },
  { back: .2, r: .013, wait: .06, life: .4, v: [1.6, 1.05], flies: true },
];

export class Dust {
  puffs: Puff[] = [];
  private down = [true, true]; private seed = 11;
  /** `floor` is the height of what is under a point. */
  constructor(private floor: (x: number, y: number) => number) {}
  private any(from: number, to: number) { this.seed = this.seed * 16807 % 2147483647; return lerp(from, to, this.seed / 2147483647); }

  /** Watches the feet: one that comes down while running raises a cloud, a bigger one the faster it goes. */
  step(dt: number, feet: readonly { mode: string; ankle: Vec }[], vx: number, heavy = 1) {
    feet.forEach((q, i) => {
      const down = q.mode === 'plant' || q.mode === 'slide';
      if (down && !this.down[i] && Math.abs(vx) > RAISES) this.kick(q.ankle.x, q.ankle.y, vx, heavy);
      this.down[i] = down;
    });
    for (const p of this.puffs) {
      p.age += dt; if (p.age < 0) continue;
      const slow = Math.exp(-DRAG * dt); p.v.x *= slow; p.v.y = p.low ? 0 : p.v.y * slow - FALL * dt;
      p.at.x += p.v.x * dt; p.at.y += p.v.y * dt;
      const t = p.age / p.life; p.r = p.full * (t < p.grow ? smooth(t / p.grow) : 1 - smooth((t - p.grow) / (1 - p.grow)));
      const y = this.floor(p.at.x, p.at.y + .3); if (p.low) p.at.y = Math.abs(y - p.at.y) < .3 ? y : p.at.y; else if (p.at.y < y + p.r) { p.at.y = y + p.r; p.v.y = Math.max(0, p.v.y); }
    }
    this.puffs = this.puffs.filter(p => p.age < p.life);
  }
  private kick(x: number, y: number, vx: number, heavy: number) {
    const way = Math.sign(vx), size = lerp(.8, 1.5, clamp((Math.abs(vx) - RAISES) / 3.8, 0, 1)) * Math.sqrt(heavy), ground = this.floor(x, y + .1);
    x -= way * SIZE.foot.height * .4; // under the heel
    for (const c of CLOUD) {
      const full = c.r * size * this.any(.82, 1.18);
      this.puffs.push({
        at: { x: x - way * c.back * size, y: ground + (c.flies ? full : 0) }, v: { x: -way * c.v[0] * size * this.any(.8, 1.2), y: c.v[1] * size * this.any(.8, 1.2) },
        full, r: 0, grow: c.flies ? .22 : .32, age: -c.wait, life: c.life * this.any(.9, 1.15), low: !c.flies, dark: !!c.dark,
      });
    }
    if (this.puffs.length > MOST) this.puffs.splice(0, this.puffs.length - MOST);
  }
}
