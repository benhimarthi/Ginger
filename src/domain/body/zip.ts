/** Pulled in on the line of the grappling hook, straight to an edge, a wall or a ceiling: the arms along the line, the body stretched out behind it, and the legs drawn up at the end to meet the wall. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, smooth, type Vec } from '../math';
import type { Pose } from '../pose';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';
import { pulledTo, type Anchor } from './aim';

const FLY: Shape = { tilt: 0, rel: [-2, -3, -3], head: 12, thigh: [18, -14], knee: [34, 52], foot: [-32, -38], arm: [165, 165], elbow: [10, 10] };
const MEET: Shape = { tilt: 0, rel: [2, 3, 3], head: 14, thigh: [78, 48], knee: [82, 74], foot: [-8, -20], arm: [165, 165], elbow: [10, 10] };
/** How hard it pulls, m/s², how fast he arrives, and from how far on he slows down for it. */
const PULL = 26, ARRIVE = 2.6, BRAKE = 34;

export class Zip {
  t = 0; v: Vec;
  private speed: number; private at: Vec; private side: Vec; private from: Shape; private hands: Vec[]; private to: Vec; private long: number;
  constructor(pose: Pose, v: Vec, readonly anchor: Anchor, private fastest: number, /** Tension on the line as he let it go, 0 to 1. */ private force = 0, /** Too much for him: he does not slow down in time. */ readonly wild = false) {
    const s = this.at = mix(pose.shoulders[0], pose.shoulders[1], .5); this.to = pulledTo(anchor);
    const d = this.long = Math.max(.01, Math.hypot(this.to.x - s.x, this.to.y - s.y)), u = { x: (this.to.x - s.x) / d, y: (this.to.y - s.y) / d }, along = v.x * u.x + v.y * u.y;
    this.speed = Math.max(0, along); this.side = { x: v.x - along * u.x, y: v.y - along * u.y }; this.v = v; this.from = shapeOf(pose, 0); this.hands = pose.hands.map(h => ({ ...h }));
  }
  /** Metres left to go. */
  get left() { return Math.hypot(this.to.x - this.at.x, this.to.y - this.at.y); }
  get done() { return this.left < (this.wild ? .3 : .12); }
  step(dt: number, f: Pose['facing'], heavy: number): Pose {
    this.t += dt; const { at, to } = this, d = Math.max(.001, this.left), u = { x: (to.x - at.x) / d, y: (to.y - at.y) / d };
    this.speed = Math.min(this.fastest, this.wild ? Infinity : Math.sqrt(ARRIVE ** 2 + 2 * BRAKE * (1 + this.force) * Math.max(0, d - .12)), this.speed + PULL * (1 + 2 * this.force) / heavy * dt);
    const fade = Math.exp(-dt * 9); this.side = { x: this.side.x * fade, y: this.side.y * fade }; // what he had across the line dies down
    this.v = { x: u.x * this.speed + this.side.x, y: u.y * this.speed + this.side.y }; at.x += this.v.x * dt; at.y += this.v.y * dt;
    const k = smooth(this.t / .2), near = smooth(1 - (d - .2) / Math.min(1.8, this.long * .6)), s = blend(this.from, blend(FLY, MEET, near), k); s.tilt = 0;
    const lean = clamp(Math.atan2(u.x * f, u.y) * .6, -.4, .95) * lerp(1, .2, near), own = build(s, 0, 0, f), sh = mix(own.shoulders[0], own.shoulders[1], .5), slant = Math.atan2(sh.x * f, sh.y), was = Math.atan2(sh.x * f, sh.y);
    const p = build(s, 0, lerp(was + (this.from.tilt * Math.PI / 180), lean, k) - slant, f), r = mix(p.shoulders[0], p.shoulders[1], .5), q = moved(p, at.x - r.x, at.y - r.y);
    [0, 1].forEach(i => {
      const hook = this.anchor, e = Math.hypot(hook.x - at.x, hook.y - at.y), reach = Math.min(e - .02, .54 - i * .13), hold = { x: at.x + (hook.x - at.x) * reach / e, y: at.y + (hook.y - at.y) * reach / e }, h = this.hands[i];
      h.x += this.v.x * dt; h.y += this.v.y * dt; [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], mix(h, hold, smooth(this.t / .1)), SIZE.upper, SIZE.fore, -1, f);
    });
    return q;
  }
}
