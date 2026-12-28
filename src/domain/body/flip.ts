/**
 * A flip over an obstacle, taken off at a run: the body flies on forwards and turns once, backwards or forwards.
 * Its centre of mass follows a plain ballistic arc, high enough to clear both edges.
 */
import { clamp, lerp, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Obstacle } from '../terrain';
import { blend, build, moved, shapeOf, type Shape } from './figure';
import { SIZE } from '../anatomy';

const LEAP: Shape = { tilt: -8, rel: [-6, -8, -8], head: -10, thigh: [34, -4], knee: [30, 22], foot: [-30, -40], arm: [165, 150], elbow: [18, 25] };
/** Before turning forwards: arms thrown up and over, chest already going down after them. */
const DIVE: Shape = { tilt: 14, rel: [8, 10, 10], head: 14, thigh: [10, -14], knee: [40, 26], foot: [-34, -44], arm: [150, 135], elbow: [24, 30] };
const TUCK: Shape = { tilt: 6, rel: [20, 22, 22], head: 8, thigh: [120, 112], knee: [126, 130], foot: [-20, -24], arm: [66, 58], elbow: [66, 74] };
const LAND: Shape = { tilt: 18, rel: [8, 8, 8], head: -6, thigh: [52, 16], knee: [48, 44], foot: [14, 24], arm: [50, 10], elbow: [50, 60] };
/** Room the tucked body needs around its centre, and the time a full turn takes. */
const ROOM = .5, TURN = .95, LONGEST = 1.1;

/** Where behind the edge it comes down: at speed further out, so that the trailing foot clears the far edge as well. */
export const flipLanding = (o: Obstacle, speed: number) => o.width + Math.max(1.2, .42 * Math.max(speed, (o.d + o.width + 1.2) / LONGEST));

export class Flip {
  t = 0;
  readonly seconds: number;
  /** Speed over the ground. */
  readonly speed: number;
  private from: Shape;
  private a: Vec; private b: Vec; private up: number;
  constructor(pose: Pose, o: Obstacle, readonly lead: number, speed: number, private g: number, /** 1 = forwards, -1 = backwards. */ private turn: 1 | -1) {
    const f = pose.facing; this.from = shapeOf(pose, lead);
    const own = build(this.from, lead, 0, f), end = build(LAND, lead, 0, f);
    this.a = { x: pose.pelvis.x + own.com.x, y: pose.pelvis.y + own.com.y };
    this.b = { x: o.edge + f * flipLanding(o, speed), y: o.beyond + SIZE.foot.height + end.com.y - Math.min(...end.ankles.map(v => v.y)) };
    const far = Math.abs(this.b.x - this.a.x), near = (o.edge - this.a.x) * f;
    let T = clamp(far / speed, TURN, LONGEST); // from far away it pushes off faster rather than higher
    const high = (s: number) => { const t = s / far * T; return this.a.y + ((this.b.y - this.a.y) / T + g * T / 2) * t - g * t * t / 2; };
    while (T < 1.6 && (high(Math.max(.1, near - .15)) < o.top + ROOM || high(near + o.width + .15) < o.top + ROOM)) T += .02;
    this.seconds = T; this.speed = far / T; this.up = (this.b.y - this.a.y) / T + g * T / 2;
  }
  get done() { return this.t >= 1; }
  step(dt: number, f: Facing): Pose {
    this.t = Math.min(1, this.t + dt / this.seconds);
    const t = this.t, s = t * this.seconds, q = clamp((t - .08) / .84, 0, 1), turned = this.turn * 2 * Math.PI * (.6 * smooth(q) + .4 * q);
    const leap = this.turn > 0 ? DIVE : LEAP;
    const shape = t < .16 ? blend(this.from, leap, smooth(t / .16)) : t < .4 ? blend(leap, TUCK, smooth((t - .16) / .24)) : blend(TUCK, LAND, smooth((t - .64) / .34));
    const p = build(shape, this.lead, turned, f);
    return moved(p, lerp(this.a.x, this.b.x, t) - p.com.x, this.a.y + this.up * s - this.g * s * s / 2 - p.com.y);
  }
}
