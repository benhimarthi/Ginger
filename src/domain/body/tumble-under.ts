/**
 * Through a low gap, rolling: folded up tighter than in any other roll, over and over for as long as the gap is, and up
 * onto the feet once it is out on the other side. How far it has turned goes by the ground it has covered, like a ball.
 */
import { clamp, lerp, smooth, type Facing } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { blend, build, moved, resting, shapeOf, type Shape } from './figure';
import { RISE } from './roll';

/** Diving at the ground with the hands first, and the ball. */
const DIVE: Shape = { tilt: 16, rel: [22, 23, 23], head: 40, thigh: [104, 88], knee: [118, 112], foot: [-2, -14], arm: [122, 106], elbow: [52, 64] };
const BALL: Shape = { tilt: 8, rel: [32, 32, 32], head: 46, thigh: [136, 130], knee: [148, 150], foot: [-20, -24], arm: [84, 74], elbow: [104, 110] };
/** Seconds until it is folded up. */
export const DOWN = .3;
/** Metres one turn covers at most and at least, how far behind the gap it starts to unfold, and over what distance. */
const TURN = [1.9, 2.65], OUT = .3, UNFOLD = .85;
/** Slowest and fastest it rolls, m/s, and how quickly it gets there, m/s2. Turning starts and ends slower, over this distance. */
const PACE = [2.4, 4.8], EASE = 7, SOFT = .7, SLOW = .45;

export class TumbleUnder {
  /** Turns it takes in all. */
  readonly turns: number;
  /** Right in front of the wall it ducks first, 0 to 1. */
  private close: number;
  private far: number; private gone = 0; private turned = 0; private t = 0; private from: Shape; private start: number; private y: number; private x: number; private middle: [number, number];
  /** Speed over the ground, + = the way it faces. */
  speed: number;
  constructor(pose: Pose, readonly lead: number, speed: number, /** Metres to the far end of the gap, and to whatever stands beyond it. */ end: number, room: number, /** It folds up in this time. */ private down: number, private ground: Ground) {
    this.close = clamp((.32 - down) / .12, 0, 1); const least = end + OUT + UNFOLD; this.turns = Math.max(1, Math.ceil(least / TURN[1])); this.far = Math.max(least, Math.min(this.turns * TURN[0], room));
    this.from = shapeOf(pose, lead); this.x = pose.com.x; this.start = pose.pelvis.x - this.x; this.y = pose.pelvis.y; this.speed = Math.max(speed, PACE[0]);
    this.middle = [this.centre(build(this.from, lead, 0, pose.facing)), this.centre(build(RISE, lead, 0, pose.facing))];
  }
  get done() { return this.gone >= this.far; }
  /** Full turns so far. */
  get count() { return Math.floor(this.turned / (2 * Math.PI) + .35); }
  step(dt: number, f: Facing): Pose {
    this.t += dt; this.speed += clamp(Math.min(this.speed, PACE[1]) - this.speed, -EASE * dt, EASE * dt);
    const near = this.close * (1 - smooth((this.t - .06) / .14)), ds = Math.min(this.speed * (1 - .8 * near) * dt, this.far - this.gone), left = this.far - this.gone, soft = (s: number) => lerp(SLOW, 1, smooth(s / SOFT));
    this.turned += 2 * Math.PI * this.turns * soft(this.gone) * soft(left) * ds / (this.far - (1 - SLOW) * SOFT); this.gone += ds; this.x += f * ds; if (this.done) this.turned = 2 * Math.PI * this.turns;
    const k = this.t / this.down, up = smooth(1 - (this.far - this.gone) / UNFOLD), shape = blend(k < .5 ? blend(this.from, DIVE, smooth(k * 2)) : blend(DIVE, BALL, smooth(k * 2 - 1)), RISE, up);
    const p = build(shape, this.lead, this.turned, f), s = smooth(this.gone / this.far), px = this.x + this.start * (1 - s) - f * (this.centre(p) - lerp(this.middle[0], this.middle[1], s));
    const want = resting(p, px, this.ground); this.y = clamp(want, this.y - 7 * dt, this.y + 8 * dt);
    return moved(p, px, this.y);
  }
  /** How far the middle of the rolled-up body is in front of the hips. */
  private centre(p: Pose) { return (p.spine[3].x + p.pelvis.x + (p.knees[0].x + p.knees[1].x) / 2) / 3 * p.facing; }
}
