/** What leaves the muzzle with a shot, after two drawn sheets of muzzle flashes: fire in the shape its gun gives it, sparks, and smoke that hangs in the air for a moment. */
import { clamp, type Vec } from './math';

interface Look {
  /** The fire: how long and how wide to each side, m, where along it it is widest (0 to 1), how pointed it ends, and for how long, s. */
  long: number; wide: number; peak: number; point: number; lasts: number;
  /** Smaller flames to both sides, out of the slots at the muzzle: at which angles from the barrel, rad, and how long, m. */
  sides?: { at: readonly number[]; long: number };
  /** How many sparks, how wide they spread, rad, and how fast, m/s. */
  sparks: number; cone: number; speed: number;
  /** How many clouds, how big, m, and how long they stay, s; `curl`: this many more leave the barrel one after the other. */
  smoke: number; cloud: number; stays: number; curl?: number;
  /** How far its light reaches, m. */
  glow: number;
}
/** By the name of the firearm. */
export const FLASHES: Record<string, Look> = {
  Pistol: { glow: 0.95, long: .36, wide: .07, peak: .32, point: 1.1, lasts: .06, sparks: 3, cone: .35, speed: 7, smoke: 3, cloud: .035, stays: .45 },
  Carbine: { glow: 1.3, long: .78, wide: .075, peak: .16, point: 1.5, lasts: .075, sparks: 4, cone: .16, speed: 13, smoke: 5, cloud: .05, stays: .75, curl: 9 },
  Shotgun: { glow: 1.7, long: .72, wide: .19, peak: .56, point: .6, lasts: .095, sparks: 16, cone: .5, speed: 11, smoke: 9, cloud: .085, stays: .9 },
  'AK-47': { glow: 1.15, long: .64, wide: .08, peak: .3, point: 1.2, lasts: .055, sides: { at: [.95, 2.15], long: .23 }, sparks: 3, cone: .22, speed: 10, smoke: 2, cloud: .04, stays: .5 },
  'Machine gun': { glow: 1.6, long: 1, wide: .12, peak: .26, point: 1.15, lasts: .055, sides: { at: [.8], long: .3 }, sparks: 4, cone: .12, speed: 20, smoke: 2, cloud: .055, stays: .6 },
  Silenced: { glow: .35, long: .13, wide: .025, peak: .3, point: 1.1, lasts: .04, sparks: 0, cone: 0, speed: 0, smoke: 4, cloud: .035, stays: .6 },
  RPG: { glow: 2.5, long: .75, wide: .19, peak: .42, point: .9, lasts: .12, sparks: 22, cone: .75, speed: 9, smoke: 10, cloud: .1, stays: 1 },
};
/** How many corners a flame has along each side. */
export const CORNERS = 9;
/** Light on everything around: `power` 0 to 1. */
export interface Light { at: Vec; reach: number; power: number }
export interface Flame { /** Where the muzzle is by now; the flame stays on it. */ hold?: () => Vec; at: Vec; dir: Vec; go: Vec; long: number; wide: number; peak: number; point: number; ragged: number[]; t: number; lasts: number }
export interface Spark { at: Vec; go: Vec; t: number; lasts: number }
export interface Cloud { at: Vec; go: Vec; r: number; t: number; lasts: number }
/** So many at most at a time; the picture keeps room for just these. */
export const MOST = { flames: 10, sparks: 48, clouds: 36, lights: 2 };
const turned = (d: Vec, a: number): Vec => ({ x: d.x * Math.cos(a) - d.y * Math.sin(a), y: d.x * Math.sin(a) + d.y * Math.cos(a) });

export class Flashes {
  flames: Flame[] = []; private shines: { at: Vec; go: Vec; reach: number; t: number; lasts: number }[] = []; sparks: Spark[] = []; clouds: Cloud[] = [];
  constructor(private any: () => number = Math.random) {}
  /** A shot from `name` at the muzzle; `go`: how fast whoever fired is moving, m/s. */
  add(name: string, at: Vec, dir: Vec, go: Vec = { x: 0, y: 0 }, hold?: () => Vec) {
    const k = FLASHES[name]; if (!k) return; const R = this.any, about = (by: number) => 1 + (R() * 2 - 1) * by;
    const flame = (d: Vec, long: number, wide: number, peak: number) => this.flames.push({ hold, at: { ...at }, dir: d, go, long: long * about(.18), wide: wide * about(.15), peak, point: k.point, ragged: Array.from({ length: CORNERS * 2 }, () => about(.28)), t: 0, lasts: k.lasts });
    for (const a of k.sides?.at ?? []) for (const s of [-1, 1]) flame(turned(dir, s * a * about(.12)), k.sides!.long, k.sides!.long * .2, .45);
    flame(dir, k.long, k.wide, k.peak); this.shines.push({ at: { x: at.x + dir.x * k.long * .35, y: at.y + dir.y * k.long * .35 }, go, reach: k.glow * about(.12), t: 0, lasts: k.lasts * 1.9 }); if (this.shines.length > MOST.lights) this.shines.shift();
    for (let i = 0; i < k.sparks; i++) { const d = turned(dir, (R() * 2 - 1) * k.cone), v = k.speed * (.45 + .75 * R()); this.sparks.push({ at: { ...at }, go: { x: d.x * v + go.x, y: d.y * v + go.y }, t: 0, lasts: .09 + .13 * R() }); }
    for (let i = 0; i < k.smoke; i++) { const u = (i + R()) / k.smoke, d = turned(dir, (R() - .5) * .5); this.clouds.push({ at: { x: at.x + dir.x * k.long * u * .7, y: at.y + dir.y * k.long * u * .7 }, go: { x: d.x * 2.4 * u + go.x * .5, y: d.y * 2.4 * u }, r: k.cloud * (.6 + .7 * R()), t: -.02 * u, lasts: k.stays * (.6 + .5 * R()) }); }
    for (let i = 0; i < (k.curl ?? 0); i++) this.clouds.push({ at: { x: at.x + dir.x * .02 + Math.sin(i * .9) * .018, y: at.y + .01 }, go: { x: Math.sin(i * .9) * .16, y: .42 }, r: k.cloud * .42 * (1 - i / k.curl! * .4), t: -.07 - i * .055, lasts: .75 });
    for (const w of ['flames', 'sparks', 'clouds'] as const) if (this[w].length > MOST[w]) this[w].splice(0, this[w].length - MOST[w]);
  }
  /** Brightest at once, then it dies away. */
  get lights(): Light[] { return this.shines.map(({ at, reach, t, lasts }) => ({ at, reach, power: (1 - t / lasts) ** 1.5 })); }
  /** Smoke that curls up from a hot barrel. */
  wisp(at: Vec, big: number) { const R = this.any; this.clouds.push({ at: { ...at }, go: { x: (R() - .5) * .25, y: .5 + .3 * R() }, r: (.02 + .02 * R()) * big, t: 0, lasts: .7 + .4 * R() }); if (this.clouds.length > MOST.clouds) this.clouds.shift(); }
  /** A bullet hits something hard: sparks fly off it, away from where it came, and a little dust. */
  strike(at: Vec, out: Vec, dir: Vec, power: number) {
    const R = this.any, n = Math.round(clamp(2.5 + 3 * power, 3, 9)), in_ = dir.x * out.x + dir.y * out.y, off = { x: dir.x - 1.7 * in_ * out.x, y: dir.y - 1.7 * in_ * out.y };
    for (let i = 0; i < n; i++) { const d = turned(off, (R() - .5) * 1.7), v = (3 + 6 * R()) * Math.min(1.3, .7 + .2 * power), into = Math.min(0, d.x * out.x + d.y * out.y); this.sparks.push({ at: { x: at.x + out.x * .02, y: at.y + out.y * .02 }, go: { x: (d.x - 1.8 * into * out.x) * v + out.x * .8, y: (d.y - 1.8 * into * out.y) * v + out.y * .8 }, t: 0, lasts: .12 + .16 * R() }); }
    for (let i = 0; i < 2; i++) this.clouds.push({ at: { x: at.x + out.x * .04, y: at.y + out.y * .04 }, go: { x: out.x * (.6 + R()) + (R() - .5) * .5, y: out.y * (.6 + R()) + (R() - .5) * .5 }, r: .035 + .025 * R() * Math.min(2, power), t: 0, lasts: .4 + .3 * R() });
    if (this.sparks.length > MOST.sparks) this.sparks.splice(0, this.sparks.length - MOST.sparks); if (this.clouds.length > MOST.clouds) this.clouds.splice(0, this.clouds.length - MOST.clouds);
  }
  step(dt: number) {
    for (const f of this.flames) { f.t += dt; if (f.hold) f.at = f.hold(); else { f.at.x += f.go.x * dt; f.at.y += f.go.y * dt; } }
    for (const s of this.shines) { s.t += dt; s.at.x += s.go.x * dt; s.at.y += s.go.y * dt; } this.shines = this.shines.filter(s => s.t < s.lasts);
    for (const s of this.sparks) { s.t += dt; s.go.y -= 9 * dt; s.at.x += s.go.x * dt; s.at.y += s.go.y * dt; }
    for (const c of this.clouds) { if ((c.t += dt) < 0) continue; const slow = Math.exp(-4.5 * dt); c.go.x *= slow; c.go.y = c.go.y * slow + .3 * (1 - slow); c.at.x += c.go.x * dt; c.at.y += c.go.y * dt; }
    this.flames = this.flames.filter(f => f.t < f.lasts); this.sparks = this.sparks.filter(s => s.t < s.lasts); this.clouds = this.clouds.filter(c => c.t < c.lasts);
  }
}
/** The outline of a flame now, upper and lower side by turns: it shoots out at once, then lets go of the muzzle and grows thin. `long` and `wide` make the hotter ones inside it. */
export function outline(f: Flame, long = 1, wide = 1): Vec[] {
  const u = f.t / f.lasts, grown = Math.min(1, .55 + u * 2.2), from = Math.max(0, u - .45) * .75, thin = 1 - Math.max(0, u - .4) * 1.1, out: Vec[] = [];
  for (let i = 0; i < CORNERS; i++) {
    const k = i / (CORNERS - 1), w = k < f.peak ? .28 + .72 * Math.sin(k / f.peak * Math.PI / 2) : ((1 - k) / (1 - f.peak)) ** f.point, x = f.long * grown * long * (from + (1 - from) * k);
    for (const s of [0, 1]) { const y = f.wide * wide * thin * w * (i && i < CORNERS - 1 ? f.ragged[i * 2 + s] : 1) * (s ? -1 : 1); out.push({ x: f.at.x + f.dir.x * x - f.dir.y * y, y: f.at.y + f.dir.y * x + f.dir.x * y }); }
  }
  return out;
}
