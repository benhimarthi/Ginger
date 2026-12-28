/**
 * Getting over an obstacle with the hands on it: climbing at a walk, vaulting at a run.
 * Only the paths are written down here, measured from the edge; the limbs get there by IK.
 */
import { SIZE } from '../anatomy';
import { clamp, type Facing, type Vec } from '../math';
import type { Obstacle } from '../terrain';

/** A value at each moment, 0 to 1. */
type Key = [at: number, value: number];

/** Smooth curve through all keys, without overshooting them. */
function curve(keys: Key[], t: number) {
  let k = 1;
  while (k < keys.length - 1 && t > keys[k][0]) k++;
  const rate = (i: number) => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  const tangent = (i: number) => { if (i <= 0 || i >= keys.length - 1) return 0; const a = rate(i - 1), b = rate(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const [t0, a] = keys[k - 1], [t1, b] = keys[k], w = t1 - t0, u = clamp((t - t0) / w, 0, 1), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * w * tangent(k - 1) + (3 * u2 - 2 * u3) * b + (u3 - u2) * w * tangent(k);
}

export interface Start { pelvis: Vec; ankles: Vec[]; soles: number[]; lean: number }
interface Path { seconds: number; x: Key[]; y: Key[]; lean: Key[]; feet: { x: Key[]; y: Key[]; sole: Key[] }[]; /** How far in the hands hold on, and from when to when. */ hands: number[]; grip: [number, number]; /** Until here it can still go back. */ back: number }

export class Move {
  t = 0;
  constructor(private o: Obstacle, private way: Facing, private path: Path, readonly lead: number, /** Speed to go on with. */ readonly leave: number) {}
  get seconds() { return this.path.seconds; }
  step(dt: number, back: boolean) { this.t = clamp(this.t + (back && this.t < this.path.back ? -1 : 1) * dt / this.path.seconds, 0, 1); }
  get done() { return this.t >= 1; }
  private at(x: Key[], y: Key[]): Vec { return { x: this.o.edge + this.way * curve(x, this.t), y: curve(y, this.t) }; }
  get pelvis() { return this.at(this.path.x, this.path.y); }
  get lean() { return curve(this.path.lean, this.t); }
  get ankles() { return this.path.feet.map(f => this.at(f.x, f.y)); }
  get soles() { return this.path.feet.map(f => curve(f.sole, this.t)); }
  /** Where a hand holds on, while it does. */
  hand(i: number): Vec | null { const [a, b] = this.path.grip; return this.t >= a && this.t < b ? { x: this.o.edge + this.way * this.path.hands[i], y: this.o.top + .035 } : null; }
}

/** Hands on top, push up, one foot after the other, stand. */
export function climb(o: Obstacle, way: Facing, lead: number, from: Start, heavy: number): Move {
  const { top, floor } = o, u = (x: number) => (x - o.edge) * way, sole = SIZE.foot.height, low = (y: number, least: number) => Math.max(top + y, floor + least);
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i];
    return i === lead
      ? { x: [[0, x0], [.28, x0], [.42, -.38], [.52, -.24], [.62, .17], [1, .17]], y: [[0, y0], [.28, y0], [.42, low(-.24, .2)], [.52, top + .17], [.62, top + sole], [1, top + sole]], sole: [[0, s0], [.28, -.35], [.42, -.7], [.52, -.3], [.62, 0], [1, 0]] }
      : { x: [[0, x0], [.38, x0], [.56, -.36], [.7, -.3], [.82, -.14], [.96, .32], [1, .32]], y: [[0, y0], [.2, y0], [.38, y0 + .09], [.56, low(-.56, .15)], [.7, low(-.16, .2)], [.82, top + .24], [.96, top + sole], [1, top + sole]], sole: [[0, s0], [.2, s0], [.38, -.8], [.56, -1], [.7, -1.1], [.82, -.7], [.96, 0], [1, 0]] };
  });
  return new Move(o, way, {
    seconds: (.9 + .5 * (top - floor)) * heavy, feet, hands: [.09, .17], grip: [0, .7], back: .5,
    x: [[0, u(from.pelvis.x)], [.16, -.42], [.34, -.4], [.46, -.38], [.56, -.28], [.72, .02], [.88, .2], [1, .27]],
    y: [[0, from.pelvis.y], [.16, floor + .88], [.34, clamp(top - .04, floor + .92, floor + 1.06)], [.46, low(.1, .96)], [.56, low(.24, .98)], [.72, top + .46], [.88, top + .8], [1, top + .92]],
    lean: [[0, from.lean], [.16, .25], [.34, .35], [.52, .5], [.72, .5], [.88, .25], [1, .08]],
  }, lead, 0);
}

/** A narrower obstacle is taken like one this wide: the body needs the room anyway. */
const NARROW = .7;
/** Where behind the edge a vault at this speed comes down: beyond the obstacle as far as it takes to fall. */
export const vaultLanding = (o: Obstacle, speed: number) => Math.max(o.width, NARROW) + Math.max(.8, speed * .36 - .5);
/** Without stopping: both hands on top, the legs tucked through behind them, down on the other side running. */
export function vault(o: Obstacle, way: Facing, lead: number, from: Start, speed: number): Move {
  const { top, floor, beyond } = o, W = Math.max(o.width, NARROW), u = (x: number) => (x - o.edge) * way, u0 = u(from.pelvis.x), sole = SIZE.foot.height, reach = vaultLanding(o, speed) - W;
  // Getting up takes its time, however close it starts; from there on at full speed.
  const up = Math.max(.24, (-.2 - u0) / speed), total = up + (W + reach + .2) / speed, at = (x: number) => (up + (x + .2) / speed) / total, rise = up / total;
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const first = i === lead, x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i], late = first ? 0 : .14;
    return {
      x: [[0, x0], [rise * .4, first ? x0 : Math.max(x0, u0 - .2)], [rise, first ? -.62 : -.7], [at(.2 + late), .02], [at(.5 + late), .55], [at(W * .5 + .5 + late), W * .5 + .85], [1, W + reach + (first ? .16 : -.3)]],
      y: [[0, y0], [rise * .4, first ? y0 : Math.max(y0, floor + .2)], [rise, top - .12], [at(.2 + late), top + .15], [at(.5 + late), top + .17], [at(W * .5 + .5 + late), top + .06], [1, beyond + (first ? sole : .3)]],
      sole: [[0, s0], [rise * .4, -.5], [rise, -1.3], [at(.2 + late), -.9], [at(.5 + late), -.1], [at(W * .5 + .5 + late), .1], [1, first ? 0 : -.7]],
    };
  });
  const over = top + .43, end = beyond + .88;
  return new Move(o, way, {
    seconds: total, feet, hands: [Math.min(.22, o.width * .5), Math.min(.32, o.width * .8)], grip: [rise * .3, at(.42)], back: 0,
    x: [[0, u0], [rise, -.2], [at(.3), .3], [at(W), W], [1, W + reach]],
    y: [[0, from.pelvis.y], [rise, Math.max(top + .31, floor + .95)], [at(.35), over], [at(W + .1), lerpTo(over, end, .38)], [1, end]],
    lean: [[0, from.lean], [rise, .75], [at(.3), .6], [at(W), .2], [1, .3]],
  }, lead, speed);
}
const lerpTo = (a: number, b: number, t: number) => a + (b - a) * t;
