/**
 * Dust from under a running foot, from a hard landing and from feet that slide, after a drawn sheet of loops ("round puffs"): where the foot comes down a low cloud swells up
 * and sinks back, and a ball with a few small ones flies off it, up and backwards. Everything is a circle; nothing fades, it shrinks.
 */
import { SIZE } from './anatomy';
import { clamp, lerp, smooth, type Vec } from './math';

export interface Puff { at: Vec; v: Vec; /** Full size, size now, and share of its life spent growing. */ full: number; r: number; grow: number; age: number; life: number; /** Lies on the ground, or flies. */ low: boolean; /** Height of the ground it lies on. */ base: number; /** How far above the ground one that lies there is when it is full. */ rise: number; dark: boolean }
/** Below this speed a foot is set down too gently, m/s. */
export const RAISES = 2.2;
/** The most circles at once. */
export const MOST = 160;
/** A landing slower than this raises none, and from the other on they get no bigger, m/s. */
export const LANDS = 4;
const HARDEST = 11.5;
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

/** The big one of the sheet, thrown out to one side by a landing: a thin tail at the feet, heaped up into lobes that lean away, and drops off their tip. Metres out and up. */
const HEAP: { out: number; up: number; r: number; wait: number; life: number; v: [number, number]; flies?: boolean }[] = [
  { out: .02, up: 0, r: .05, wait: 0, life: .5, v: [.15, 0] },
  { out: .12, up: 0, r: .075, wait: 0, life: .58, v: [.3, 0] },
  { out: .23, up: .02, r: .115, wait: .01, life: .68, v: [.45, 0] },
  { out: .35, up: .05, r: .15, wait: .02, life: .76, v: [.6, 0] },
  { out: .47, up: .07, r: .165, wait: .03, life: .8, v: [.7, 0] },
  { out: .38, up: .2, r: .105, wait: .04, life: .74, v: [.62, 0] },
  { out: .5, up: .26, r: .13, wait: .05, life: .78, v: [.76, 0] },
  { out: .58, up: .38, r: .115, wait: .07, life: .74, v: [.86, 0] },
  { out: .64, up: .13, r: .1, wait: .05, life: .7, v: [.9, 0] },
  { out: .56, up: .34, r: .06, wait: .06, life: .75, v: [1.5, 1.35], flies: true },
  { out: .5, up: .36, r: .028, wait: .05, life: .62, v: [1.1, 1.7], flies: true },
  { out: .62, up: .2, r: .034, wait: .06, life: .6, v: [1.9, .8], flies: true },
  { out: .6, up: .4, r: .016, wait: .06, life: .7, v: [1.75, 1.6], flies: true },
  { out: .06, up: .05, r: .02, wait: .02, life: .5, v: [.2, .9], flies: true },
];

/** The low trail of the sheet: slower than this feet that slide leave none, m/s; metres between two circles of it; from one hump to the next; and between two balls above it. */
export const DRAGS = 1.4;
const EVERY = .07, HUMP = .62, BALLS = .33;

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
      const was = p.at.x; p.at.x += p.v.x * dt; p.at.y += p.v.y * dt;
      const t = p.age / p.life; p.r = p.full * (t < p.grow ? smooth(t / p.grow) : 1 - smooth((t - p.grow) / (1 - p.grow)));
      const y = this.floor(p.at.x, p.at.y + .3);
      if (!p.low) { if (p.at.y < y + p.r) { p.at.y = y + p.r; p.v.y = Math.max(0, p.v.y); } continue; }
      if (Math.abs(y - p.base) < .3) p.base = y; else { p.at.x = was; p.v.x = 0; } // it stops at an edge or a wall
      p.at.y = p.base + p.rise * p.r / p.full; // swells upwards, and sinks back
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
        full, r: 0, grow: c.flies ? .22 : .32, age: -c.wait, life: c.life * this.any(.9, 1.15), low: !c.flies, base: ground, rise: 0, dark: !!c.dark,
      });
    }
    this.trim();
  }
  private from: Vec | null = null; private gone = 0; private ball = 0;
  /** Feet that slide over the ground, touching it at `at`, or null when they do not: a long low swell, thin at the feet, that rises further back and breaks up. */
  drag(at: Vec | null, vx: number, heavy = 1) {
    const last = this.from; this.from = at && { ...at };
    if (!at || !last || Math.abs(vx) < DRAGS || Math.abs(at.x - last.x) > .6) return;
    const way = Math.sign(vx), size = lerp(.7, 1.35, clamp((Math.abs(vx) - DRAGS) / 5, 0, 1)) * Math.sqrt(heavy), d = (at.x - last.x) * way; if (d <= 0) return;
    for (let next = EVERY - this.gone % EVERY; next <= d; next += EVERY) { // by the way covered, not by time: the fastest dash leaves no holes
      const x = last.x + way * next, y = lerp(last.y, at.y, next / d), base = this.floor(x, y + .1); if (y - base > .3) continue;
      const wave = Math.sin(Math.PI * (this.gone + next) / HUMP) ** 2, full = lerp(.055, .15, wave) * size * this.any(.9, 1.1);
      this.puffs.push({ at: { x, y: base }, v: { x: way * lerp(.15, .5, wave), y: 0 }, full, r: 0, grow: .4, age: 0, life: lerp(.45, .72, wave) * this.any(.92, 1.08), low: true, base, rise: -full * .3, dark: false });
      if ((this.ball += EVERY) < BALLS) continue;
      this.ball = this.any(-.3, .15);
      for (const [r, up, back] of [[.05, 1.25, .1], [.02, .9, -.35], [.013, 1.5, .3]]) this.puffs.push({
        at: { x, y: base + r * size }, v: { x: -way * back * this.any(.6, 1.4), y: up * this.any(.5, 1.25) }, full: r * size * this.any(.55, 1.25), r: 0, grow: .3, age: -.06, life: .55 * this.any(.85, 1.15), low: false, base, rise: 0, dark: false,
      });
    }
    this.gone += d; this.trim();
  }
  private trim() { if (this.puffs.length > MOST) this.puffs.splice(0, this.puffs.length - MOST); }
  /** Thrown up by a wheel that spins, slides or comes down: `hard` 0 to 1, `way` the way it flies. */
  wheel(x: number, y: number, hard: number, way: number) { this.land(x, y, 1.6 + 5 * hard, way * 2.5); }
  /** Something came down here this fast: a cloud to each side, the bigger the harder. Moving along, more of it stays behind. */
  land(x: number, y: number, hit: number, vx = 0, heavy = 1) {
    if (hit < LANDS) return;
    const k = clamp((hit - LANDS) / (HARDEST - LANDS), 0, 1), ground = this.floor(x, y);
    for (const side of [-1, 1]) {
      const size = lerp(.55, 1.5, k) * Math.sqrt(heavy) * (1 - clamp(side * vx / 12, -.25, .45)), last = lerp(.8, 1.2, k);
      for (const c of HEAP) {
        const at = x + side * (.1 + c.out * size), base = this.floor(at, y); if (Math.abs(base - ground) > .15 + c.out * size) continue; // over an edge, or in a wall
        const full = c.r * size * this.any(.88, 1.12);
        this.puffs.push({
          at: { x: at, y: base + (c.flies ? c.up * size : 0) }, v: { x: side * c.v[0] * size * this.any(.85, 1.15), y: c.v[1] * Math.sqrt(size) * this.any(.85, 1.15) },
          full, r: 0, grow: .26, age: -c.wait, life: c.life * last * this.any(.94, 1.08), low: !c.flies, base, rise: c.up * size, dark: false,
        });
      }
    }
    this.trim();
  }
}
