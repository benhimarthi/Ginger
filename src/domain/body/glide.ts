/** Flying in a wingsuit: cloth between arms, body and legs. How he holds himself against the air makes lift and drag; diving gives speed, and speed gives height back. */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { blend, build, moved, shapeOf, type Shape } from './figure';

/** Flat on the air, one wing below and one above, seen from the side; and coming down on his feet with all the cloth against the air. */
const FLAT: Shape = { tilt: 90, rel: [-3, -5, -6], head: -46, thigh: [15, -15], knee: [8, 8], foot: [-62, -62], arm: [66, -66], elbow: [10, -10] };
const LANDS: Shape = { tilt: -8, rel: [3, 5, 5], head: 4, thigh: [44, 22], knee: [38, 34], foot: [4, -6], arm: [78, -58], elbow: [12, -12] };
/** How he lies in the air, with the stick let go, pushed forward and pulled back; rad above level. */
const LEVEL = -7 * RAD, DIVES = -62 * RAD, PULLS = 30 * RAD;
/** Lift for its speed: what holds him up at about 11 m/s; from which angle on the air breaks away; and the hardest it can pull. */
const HOLDS = .105, STALLS = .36, MOST = 42;
/** Seconds to spread the wings and to swing the legs down. */
const SPREADS = .28, TURNS = .3;

export class Glide {
  t = 0; v: Vec;
  /** How far the wings are open, 0 to 1. */
  open = 0;
  /** Rad above level. */
  private pitch: number; private from: Shape; private landing = 0; private down = false; private p: Vec;
  constructor(pose: Pose, v: Vec, f: Facing, private gravity: number) {
    this.v = { ...v }; this.from = shapeOf(pose, 0); this.p = { ...pose.pelvis }; this.pitch = clamp(Math.atan2(v.y, Math.max(1, v.x * f)), -.9, .7);
  }
  get speed() { return Math.hypot(this.v.x, this.v.y); }
  /** Legs down, about to land. */
  get lands() { return this.landing > 0; }
  /** Moved from outside. */
  push(x: number, vx = 0) { this.p.x += x; this.v.x += vx; }
  /** `stick`: forward or back, the way he faces; `room`: metres left under his feet if he stood; `skill`: 0 to 1. */
  step(dt: number, f: Facing, stick: number, room: number, skill: number, heavy: number): Pose {
    this.t += dt; const { v } = this; this.open = clamp(this.open + dt / SPREADS, 0, 1);
    this.down = room < Math.max(.45, -v.y * .34) || this.down && room < 2.4 && v.y < 1; this.landing = clamp(this.landing + (this.down ? dt : -dt) / TURNS, 0, 1);
    const shaky = (1 - skill) * (.13 * Math.sin(this.t * 3.3) + .07 * Math.sin(this.t * 7.1 + 1)), to = (stick > 0 ? lerp(LEVEL, DIVES, stick) : lerp(LEVEL, PULLS, -stick)) + shaky, most = Math.atan2(v.y, v.x * f) + STALLS * (stick < -.3 ? 1.5 : 1); // slow, he lets the nose drop until the air carries him
    this.pitch += (Math.min(to, most) - this.pitch) * (1 - Math.exp(-dt * lerp(2.4, 5, skill)));
    // The air: along the way he flies it brakes, across it it lifts, until he holds himself too much against it.
    const speed = this.speed, a = wrap(this.pitch - Math.atan2(v.y, v.x * f)), over = Math.max(0, Math.abs(a) - STALLS), up = Math.sign(a) * (Math.min(Math.abs(a), STALLS) / STALLS) * 1.2 * lerp(1, .45, smooth(over / .5));
    const drag = lerp(.19, .065, skill) + .19 * up * up + 1.15 * Math.sin(Math.min(over, Math.PI / 2)) ** 2, k = Math.min(HOLDS / heavy * smooth(this.open) * speed * speed, MOST), u = { x: v.x / (speed || 1), y: v.y / (speed || 1) };
    v.x += (-u.y * f * up - u.x * drag) * k * dt; v.y += (u.x * f * up - u.y * drag) * k * dt - this.gravity * dt;
    if (this.landing && v.y < -1.2) v.y = Math.min(-1.2, v.y + lerp(8, 34, skill) * clamp(speed / 11, .3, 1.4) * this.landing * dt); // flares out: speed takes the fall off
    if (this.landing) v.x *= Math.exp(-dt * this.landing * lerp(.5, 1.6, skill));
    this.p.x += v.x * dt; this.p.y += v.y * dt;
    // The body lies along its pitch; the arms and legs give a little with every gust.
    const o = smooth(this.t / .3), l = smooth(this.landing), gust = Math.sin(this.t * 23) * clamp(speed / 25, 0, 1) * 2.2, own: Shape = { ...FLAT, arm: [FLAT.arm[0] + gust, FLAT.arm[1] + gust * .8], thigh: [FLAT.thigh[0] - gust * .5, FLAT.thigh[1] - gust * .5], head: FLAT.head + this.pitch / RAD * .35 };
    own.tilt = 90 - this.pitch / RAD; const s = blend(this.from, blend(own, LANDS, l), o), q = build(s, 0, 0, f);
    return moved(q, this.p.x, this.p.y);
  }
  /** Hip height over the feet when he lands. */
  static readonly STANDS = SIZE.thigh + SIZE.shin + SIZE.foot.height - .06;
}
