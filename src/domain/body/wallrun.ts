/**
 * Running along a wall that stands beside the way: out of a jump the feet find the wall and carry the body on over
 * nothing, on a long flat arc, until the grip goes. The legs move as in a run, but every step holds on to a point of the wall.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { RUN } from '../style/run';
import { SPRINT } from '../style/sprint';
import { blended, sample, stridePhase, type Mix } from '../style/style';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

/** Pull downwards while it holds on, m/s2; more and more of it once the grip goes. */
const SINKS = 2.6;
/** Hips above the point where the foot holds on, and how far before the hips a foot is set. */
const HIGH = .74, AHEAD = .37;
/** Speeds between which a run turns into a sprint, seconds to get into it, and how fast it speeds up. */
const PACES = [3.6, 6], INTO = .11, PUSH = 9;
const DEG = 180 / Math.PI;

export class WallRun {
  /** Seconds on the wall. */
  t = 0;
  private turn: number; private from: Shape; private at: Vec;
  private hold: (Vec | null)[] = [null, null]; private lift: Vec[]; /** Ankles seen from the hips. */ private last: Vec[]; private planted = [false, false];
  readonly v: Vec;
  constructor(pose: Pose, v: Vec, /** The leg in front, which touches the wall first. */ readonly lead: number, /** Seconds its grip lasts. */ private grip: number, private most: number) {
    this.at = { ...pose.pelvis }; this.from = shapeOf(pose, 0); this.lift = pose.ankles.map(a => ({ x: a.x - pose.pelvis.x, y: a.y - pose.pelvis.y })); this.last = this.lift.map(a => ({ ...a })); this.turn = -INTO / .6;
    this.v = { x: v.x, y: clamp(v.y, .2, 1.9) };
  }
  /** The grip is gone. */
  get slipped() { return this.t > this.grip; }
  /** Feet that hold on to the wall right now. */
  get feet() { return this.planted; }
  step(dt: number, f: Facing): Pose {
    this.t += dt; const { at, v } = this, tired = smooth((this.t - this.grip * .7) / (this.grip * .3));
    v.x = f * Math.min(this.most, Math.abs(v.x) + PUSH * dt); v.y -= SINKS * (1 + tired) * dt; at.x += v.x * dt; at.y += v.y * dt;
    const speed = Math.abs(v.x), fast = clamp((speed - PACES[0]) / (PACES[1] - PACES[0]), 0, 1), mix: Mix = [[RUN, 1 - fast], [SPRINT, fast]];
    const cycle = lerp(.56, .44, fast), duty = clamp(2 * AHEAD / (speed * cycle), .2, .45); this.turn += dt / cycle;
    const turns = [0, 1].map(i => ((this.turn + (i === this.lead ? 0 : .5)) % 1 + 1) % 1), of = (pick: 'thigh' | 'knee' | 'upperArm' | 'elbow') => turns.map(u => blended(mix, s => sample(s[pick], stridePhase(s, u, duty))) * DEG);
    const climb = Math.atan2(v.y, speed) * DEG, tilt = 9 - climb * .4, lean = [tilt, 4, 5, 5], chest = tilt + 14, thigh = of('thigh'), upper = of('upperArm'), elbow = of('elbow');
    // The hand by the wall skims along it, the other arm swings out wide for balance.
    const sway = Math.sin(this.turn * 2 * Math.PI) * 7;
    const shape: Shape = { tilt, rel: lean.slice(1), head: -chest * .7, thigh: thigh.map(a => a + tilt), knee: of('knee'), foot: [0, 0], arm: [upper[0] * .9 + chest, 78 + sway + chest], elbow: [elbow[0], 26 + sway] };
    const k = smooth(clamp(this.t / INTO, 0, 1)), p = moved(build(blend(this.from, shape, k), 0, 0, f), at.x, at.y);
    const slope = Math.atan2(v.y, speed);
    for (const i of [0, 1]) {
      const u = turns[i], hip = p.hips[i], own = { x: p.ankles[i].x - at.x, y: p.ankles[i].y - at.y }; let ankle: Vec;
      if (u < duty && this.t > INTO) {
        this.hold[i] ??= { x: at.x + this.last[i].x, y: at.y + this.last[i].y };
        ankle = { ...this.hold[i]! }; this.planted[i] = true; this.lift[i] = { x: ankle.x - at.x, y: ankle.y - at.y }; p.soles[i] = slope + lerp(.12, -.5, u / duty) * (u / duty > .5 ? 1 : .6);
      } else {
        this.hold[i] = null; this.planted[i] = false; const s = this.t < INTO ? k : smooth(clamp((u - duty) / (1 - duty) * 3, 0, 1)), land = smooth(clamp((u - .78) / .22, 0, 1)) * (this.t < INTO ? k : 1);
        ankle = { x: at.x + lerp(lerp(this.lift[i].x, own.x, s), f * AHEAD, land), y: at.y + lerp(lerp(this.lift[i].y, own.y, s), -HIGH + v.y * duty * cycle / 2 /* set higher when the body is on its way up */, land) };
        p.soles[i] = lerp(p.soles[i], slope + .07, land);
      }
      [p.knees[i], p.ankles[i]] = bend(hip, ankle, SIZE.thigh, SIZE.shin, 1, f);
      this.last[i] = { x: p.ankles[i].x - at.x, y: p.ankles[i].y - at.y }; // where it really got to
    }
    return p;
  }
}
