/**
 * Sharp pieces, after two rows of the drawn sheet: thin streaks flying off a small spike where a body hits a wall, and a row of
 * tall teeth shooting out of the ground under a grenade. A spike stays rooted and only grows and sinks; a streak flies and gets shorter.
 */
import { clamp, lerp, smooth, type Vec } from './math';

export interface Shard { kind: 'spike' | 'streak'; /** Middle of a spike's foot, or the rear end of a streak. */ at: Vec; /** Which way it points. */ angle: number; /** Full length, length now, and width. */ full: number; length: number; width: number; v: number; age: number; life: number; dark: boolean }
export const MOST_SHARDS = 48;
/** Slower than this a wall is only touched, and from the other on the sparks get no bigger, m/s. */
const STRIKES = 2.5, HARDEST = 9;
/** Higher above the ground than this a grenade leaves it alone, m. */
export const REACH = 2.2;
const SLOWED = 5;

/** Off a wall: degrees up from straight out, length, speed in m/s, when it starts and how long it lasts. */
const SPARKS: [angle: number, length: number, v: number, wait: number, life: number][] = [
  [48, .62, 4.2, 0, .34], [22, .34, 5.4, .02, .32], [70, .3, 4.8, .01, .34], [-14, .3, 4.4, .02, .3], [36, .2, 6.6, .04, .36], [-40, .22, 3.8, .03, .28], [58, .14, 7.4, .05, .38], [6, .12, 6.8, .05, .34], [84, .2, 3.6, .03, .3], [-62, .16, 3.4, .02, .26],
];
/** Out of the ground: metres to the side, height, width of the foot, when it starts, how long it lasts. */
const TEETH: [side: number, height: number, width: number, wait: number, life: number, dark: boolean][] = [
  [0, 1.55, .36, 0, .62, true], [-.24, 1.05, .34, .02, .56, false], [.26, 1.2, .34, .01, .6, false], [-.5, 1.3, .32, .03, .6, true], [.54, .85, .32, .03, .54, true], [-.76, .6, .3, .05, .48, false], [.8, .68, .3, .05, .5, false], [1.02, .34, .24, .07, .42, true], [-1, .3, .24, .07, .42, true],
];

export class Shards {
  list: Shard[] = [];
  private seed = 5;
  /** `floor` is the height of what is under a point. */
  constructor(private floor: (x: number, y: number) => number) {}
  private any(from: number, to: number) { this.seed = this.seed * 16807 % 2147483647; return lerp(from, to, this.seed / 2147483647); }

  step(dt: number) {
    for (const s of this.list) {
      s.age += dt; if (s.age < 0) continue;
      const t = clamp(s.age / s.life, 0, 1);
      if (s.kind === 'spike') { s.length = s.full * (t < .22 ? 1 - (1 - t / .22) ** 3 : 1 - smooth((t - .22) / .78)); continue; } // up at once, down slowly
      s.v *= Math.exp(-SLOWED * dt); s.at.x += Math.cos(s.angle) * s.v * dt; s.at.y += Math.sin(s.angle) * s.v * dt;
      s.length = s.full * (t < .2 ? smooth(t / .2) : 1 - smooth((t - .2) / .8));
    }
    this.list = this.list.filter(s => s.age < s.life);
  }
  private add(s: Omit<Shard, 'length'>) { this.list.push({ ...s, length: 0 }); if (this.list.length > MOST_SHARDS) this.list.shift(); }

  /** Something hit a wall there at this speed. `way` is the direction it was going. */
  strike(at: Vec, speed: number, way: number, heavy = 1) {
    if (speed < STRIKES) return;
    const size = lerp(.6, 1.35, clamp((speed - STRIKES) / (HARDEST - STRIKES), 0, 1)) * Math.sqrt(heavy), out = (up: number) => { const a = up * Math.PI / 180; return way > 0 ? Math.PI - a : a; };
    for (const [up, length, width] of [[8, .3, .2], [-34, .17, .13], [40, .2, .13]]) this.add({ kind: 'spike', at: { x: at.x, y: at.y + Math.sin(up * Math.PI / 180) * .22 * size }, angle: out(up * .7), full: length * size, width: width * size, v: 0, age: 0, life: .3 * this.any(.9, 1.15), dark: true });
    for (const [up, length, v, wait, life] of SPARKS) {
      const angle = out(up + this.any(-7, 7)), y = at.y + Math.sin(up * Math.PI / 180) * .12 * size;
      if (y + Math.sin(angle) * v * size / SLOWED < this.floor(at.x - way * .1, at.y + .3) + .02) continue; // would end in the ground
      this.add({ kind: 'streak', at: { x: at.x - way * .03, y }, angle, full: length * size * this.any(.8, 1.2), width: .03 * size, v: v * size * this.any(.85, 1.15), age: -wait, life, dark: up < 0 });
    }
  }
  /** A grenade went off there. The nearer to the ground, the taller the teeth. */
  burst(at: Vec, size = 1) {
    const ground = this.floor(at.x, at.y + .1), near = 1 - (at.y - ground) / REACH, big = Math.sqrt(size) * near; if (near <= .1) return;
    for (const [side, height, width, wait, life, dark] of TEETH) {
      const x = at.x + side * big, y = this.floor(x, at.y + .1); if (Math.abs(y - ground) > .15 + Math.abs(side) * big) continue; // over an edge, or in a wall
      this.add({ kind: 'spike', at: { x, y }, angle: Math.PI / 2 - side * .42 - this.any(-.06, .06), full: height * big * this.any(.85, 1.15), width: width * big, v: 0, age: -wait, life: life * this.any(.92, 1.1), dark });
    }
  }
}
