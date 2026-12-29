/** Flying in a wingsuit: cloth between arms, body and legs. How he holds himself against the air makes lift and drag; diving gives speed, and speed gives height back. */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { blend, build, moved, shapeOf, type Shape } from './figure';

/** Flat on the air, belly lowest and the legs together, rising behind. The arms are swept back and lifted off it, so that the cloth shows: close to it in a dive, high up to brake. Then coming down on his feet with all the cloth against the air. */
const DIVE: Shape = { tilt: 81, rel: [-5, -6, -6], head: -34, thigh: [-11, -15], knee: [7, 9], foot: [-66, -66], arm: [-14, -30], elbow: [6, 6] };
const WIDE: Shape = { ...DIVE, thigh: [-4, -18], arm: [-46, -78], elbow: [8, 8] };
const LANDS: Shape = { tilt: -8, rel: [3, 5, 5], head: 4, thigh: [44, 22], knee: [38, 34], foot: [4, -6], arm: [78, -58], elbow: [12, -12] };
/** How he lies in the air, with the stick let go, pushed forward and pulled back; rad above level. */
const LEVEL = -7 * RAD, DIVES = -62 * RAD, PULLS = 30 * RAD;
/** Lift for its speed: what holds him up at about 11 m/s; from which angle on the air breaks away; and the hardest it can pull. */
const HOLDS = .105, STALLS = .36, MOST = 42;
/** Seconds to spread the wings and to swing the legs down. */
const SPREADS = .28, TURNS = .3;

/** Looping the loop: the least speed for it, a beginner and a master, m/s; seconds he has to keep pulling back; and how wide it gets, m. */
const NEEDS = [17, 15] as const, KEEPS = .45, NARROW = 3.2, WIDEST = 7;
/** With this much skill he always gets round. */
const ROUND = .35;

/** `angle`: which way he flies, rad above level, running on past upside down to a full turn. */
interface Loop { angle: number; speed: number; r: number; t: number; /** At this angle he loses it. */ fails: number }

export class Glide {
  t = 0; v: Vec;
  /** How far the wings are open, 0 to 1. */
  open = 0;
  /** Rad above level. */
  private pitch: number; private from: Shape; private landing = 0; /** How far the arms are out, 0 to 1. */ private wide = .5; private down = false; private p: Vec;
  private loop: Loop | null = null; private pulls = 0;
  constructor(pose: Pose, v: Vec, f: Facing, private gravity: number, private any: () => number) {
    this.v = { ...v }; this.from = shapeOf(pose, 0); this.p = { ...pose.pelvis }; this.pitch = clamp(Math.atan2(v.y, Math.max(1, v.x * f)), -.9, .7);
  }
  get speed() { return Math.hypot(this.v.x, this.v.y); }
  /** Legs down, about to land. */
  get lands() { return this.landing > 0; }
  get looping() { return this.loop !== null; }
  /** Moved from outside. */
  push(x: number, vx = 0) { this.p.x += x; this.v.x += vx; if (vx) this.loop = null; }
  /** With speed enough and the stick kept back he goes on up and right over. */
  private begin(dt: number, f: Facing, stick: number, room: number, skill: number, free: boolean) {
    const { v, speed } = this, up = Math.atan2(v.y, v.x * f); this.pulls = stick < -.75 && this.open >= 1 && !this.landing ? this.pulls + dt : 0;
    if (!free || this.pulls < KEEPS || speed < lerp(NEEDS[0], NEEDS[1], skill) * .9 || room < 1.5 || Math.abs(up) > 1.2) return;
    this.pulls = 0; this.loop = { angle: up, speed, r: clamp(speed * speed / (6.2 * this.gravity), NARROW, WIDEST), t: 0, fails: skill < ROUND && this.any() > skill / ROUND * .8 ? 2 + this.any() : Infinity };
  }
  /** Round a circle, slower on the way up and faster on the way down. Let go before he is upright, he only climbs; after that he comes round by himself. */
  private round(dt: number, f: Facing, stick: number, skill: number, on: Loop) {
    on.t += dt; const turn = Math.max(on.speed, 5) / on.r * smooth(.25 + on.t / .2) * dt; on.angle += turn;
    on.speed = (on.speed - this.gravity * Math.sin(on.angle) * dt) * Math.exp(-lerp(.3, .1, skill) * turn / (2 * Math.PI));
    const lost = on.angle > on.fails || on.angle < 4 && on.angle > 1 && on.speed < 3.5; if (lost) on.speed *= .35;
    this.v = { x: Math.cos(on.angle) * on.speed * f, y: Math.sin(on.angle) * on.speed }; this.pitch = on.angle + .16;
    if (on.angle >= 2 * Math.PI) { this.pitch -= 2 * Math.PI; this.loop = null; } else if (lost || on.angle < 1.5 && stick > -.4) { this.pitch = wrap(this.pitch); this.loop = null; }
  }
  /** `stick`: forward or back, the way he faces; `room`: metres left under his feet if he stood; `skill`: 0 to 1. */
  step(dt: number, f: Facing, stick: number, room: number, skill: number, heavy: number, /** Nothing pulls him. */ free = true): Pose {
    this.t += dt; if (!free && this.loop) { this.loop = null; this.pitch = wrap(this.pitch); } if (!this.loop) this.begin(dt, f, stick, room, skill, free);
    if (this.loop) this.round(dt, f, stick, skill, this.loop); else this.fly(dt, f, free ? stick : Math.max(0, stick), room, skill, heavy); // on the line he lies flat, and keeps the speed for later
    const { v } = this, { speed } = this; this.p.x += v.x * dt; this.p.y += v.y * dt;
    this.wide += ((stick > 0 ? lerp(.5, 0, stick) : lerp(.5, 1, -stick)) - this.wide) * (1 - Math.exp(-dt * 5));
    // The body lies along its pitch; the arms and legs give a little with every gust.
    const o = smooth(this.t / .3), l = smooth(this.landing), gust = Math.sin(this.t * 23) * clamp(speed / 25, 0, 1) * 2.2, out = blend(DIVE, WIDE, this.wide), own: Shape = { ...out, arm: [out.arm[0] + gust, out.arm[1] + gust * .8], thigh: [out.thigh[0] - gust * .5, out.thigh[1] - gust * .5], head: out.head + clamp(this.pitch, -1.1, .55) / RAD * .35 };
    own.tilt = out.tilt - this.pitch / RAD; const s = blend(this.from, blend(own, LANDS, l), o), q = build(s, 0, 0, f);
    return moved(q, this.p.x, this.p.y);
  }
  private fly(dt: number, f: Facing, stick: number, room: number, skill: number, heavy: number) {
    const { v } = this; this.open = clamp(this.open + dt / SPREADS, 0, 1);
    this.down = room < Math.max(.45, -v.y * .34) || this.down && room < 2.4 && v.y < 1; this.landing = clamp(this.landing + (this.down ? dt : -dt) / TURNS, 0, 1);
    const shaky = (1 - skill) * (.13 * Math.sin(this.t * 3.3) + .07 * Math.sin(this.t * 7.1 + 1)), to = (stick > 0 ? lerp(LEVEL, DIVES, stick) : lerp(LEVEL, PULLS, -stick)) + shaky, most = Math.atan2(v.y, v.x * f) + STALLS * (stick < -.3 ? 1.5 : 1); // slow, he lets the nose drop until the air carries him
    this.pitch += (Math.min(to, most) - this.pitch) * (1 - Math.exp(-dt * lerp(2.4, 5, skill)));
    // The air: along the way he flies it brakes, across it it lifts, until he holds himself too much against it.
    const speed = this.speed, a = wrap(this.pitch - Math.atan2(v.y, v.x * f)), over = Math.max(0, Math.abs(a) - STALLS), up = Math.sign(a) * (Math.min(Math.abs(a), STALLS) / STALLS) * 1.2 * lerp(1, .45, smooth(over / .5));
    const drag = lerp(.19, .065, skill) + .19 * up * up + 1.15 * Math.sin(Math.min(over, Math.PI / 2)) ** 2, k = Math.min(HOLDS / heavy * smooth(this.open) * speed * speed, MOST), u = { x: v.x / (speed || 1), y: v.y / (speed || 1) };
    v.x += (-u.y * f * up - u.x * drag) * k * dt; v.y += (u.x * f * up - u.y * drag) * k * dt - this.gravity * dt;
    if (this.landing && v.y < -1.2) v.y = Math.min(-1.2, v.y + lerp(8, 34, skill) * clamp(speed / 11, .3, 1.4) * this.landing * dt); // flares out: speed takes the fall off
    if (this.landing) v.x *= Math.exp(-dt * this.landing * lerp(.5, 1.6, skill));
  }
  /** Hip height over the feet when he lands. */
  static readonly STANDS = SIZE.thigh + SIZE.shin + SIZE.foot.height - .06;
}
