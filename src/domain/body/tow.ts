/** Dragged over the ground by the grappling hook to where it bit: leaning back against the line with both feet sliding, then braking to stop there, or running on. Caught in the air it pulls him down first, feet ahead, and he goes straight on into the slide. Without the skill he keeps his feet only for so long: he starts to sway, and trips. Up a slope or a cliff he goes with his feet against it, and where he could not stand he hangs on the line until his arms are tired. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { slopeOf, type Ground } from '../terrain';
import { BRAKE, STANCE } from './dash';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

const TOWED: Shape = { tilt: -15, rel: [5, 5, 5], head: 2, thigh: [56, 32], knee: [44, 68], foot: [0, 0], arm: [84, 78], elbow: [12, 24] };
/** How hard it pulls and he brakes, m/s²; and seconds to change from one pose to the next. */
const PULL = 48, STOPS = 30, INTO = .16, OUT = .16;
/** The same on the way down, how high the hips are aimed there, and how deep the landing goes. */
const REELS = 40, LOW = .6, DIP = .15;
/** Too steep to stand on, rise over run; there he hangs this far below the hook. And his middle above the ground. */
const STEEP = 1.2, HANGS = 1.15, HIGH = .85;
/** On his way down: how fast, and where he is to touch the ground. */
export interface Down { v: Vec; at: number }

export class Tow {
  t = 0; done = false; /** The line is still on; one hand is off it to throw it again. */ held = true; /** It is still on, or on its way again; if not he cannot hang there. */ line = true;
  private from: Shape; private high: number; private x: number; private brake = 0; private out = 0;
  /** The end of a ramp he is flung off, and that he is there. */
  private lip: number | null = null; flung = false;
  /** On his way to the end of the ramp, beyond the hook: the line is no use any more. */
  get past() { return this.lip !== null && (this.x - this.hook.x) * Math.sign(this.goal - this.x) > -.3; }
  throwAt(lip: number) { this.lip = lip; this.goal = lip + Math.sign(lip - this.x) * 6; }
  constructor(pose: Pose, readonly lead: number, /** Speed the way he faces, m/s. */ public speed: number, readonly hook: Vec, private goal: number, private fastest: number, private pull: number, private ground: Ground, private down: Down | null = null, /** Metres he can slide before he trips. */ private grip = Infinity, /** Seconds he can hang on the line where it is too steep to stand. */ private clings = 3, /** Tension on the line as he lets it go, 0 to 1. */ private force = 0) {
    this.from = shapeOf(pose, lead); this.x = pose.com.x; this.high = pose.pelvis.y - ground(pose.pelvis.x); this.y = pose.pelvis.y; this.hard = down ? Math.max(0, -down.v.y) : 0;
  }
  /** Still in the air, and how he moves there. */
  get falling() { return this.down !== null; }
  get v(): Vec { return this.down?.v ?? { x: 0, y: 0 }; }
  /** How fast he was already falling when the line caught him: that he still has to land. */
  readonly hard: number; private y: number; private s = 0; private hit = 0;
  private dive(dt: number, f: Facing, on: Down): Pose {
    const { ground, x } = this, u = { x: on.at - x, y: ground(on.at) + LOW - this.y }, d = Math.hypot(u.x, u.y) || 1; u.x /= d; u.y /= d;
    const along = on.v.x * u.x + on.v.y * u.y, fade = Math.exp(-dt * 9), side = { x: (on.v.x - along * u.x) * fade, y: (on.v.y - along * u.y) * fade }, fast = along > this.fastest ? Math.max(this.fastest, along - 30 * dt) : Math.min(this.fastest, along + REELS * this.pull * dt);
    on.v = { x: u.x * fast + side.x, y: u.y * fast + side.y }; this.x += on.v.x * dt; this.y += on.v.y * dt; this.speed = on.v.x * f;
    const p = build(blend(this.from, TOWED, smooth(this.t / .22)), this.lead, 0, f), q = moved(p, this.x - p.com.x, this.y), deep = Math.max(...q.ankles.map(a => ground(a.x) + SIZE.foot.height - a.y));
    if (deep >= 0) { this.hit = Math.min(1, -on.v.y / 8); this.down = null; this.s = 0; this.y += deep; this.high = this.y - ground(q.pelvis.x); this.speed = Math.max(0, this.speed); }
    const r = deep > 0 ? moved(q, 0, deep) : q; this.hold(r, f, 0); return r;
  }
  /** Both hands on the line, one in front of the other, until he has caught up with the hook. */
  private hold(q: Pose, f: Facing, off: number) {
    for (const i of [0, 1]) {
      const s = q.shoulders[i], d = Math.hypot(this.hook.x - s.x, this.hook.y - s.y), r = .56 - i * .14, on = this.held ? smooth(this.t / .12) * (1 - smooth(off)) * clamp((d - .7) / .6, 0, 1) : 0;
      if (on) [q.elbows[i], q.hands[i]] = bend(s, mix(q.hands[i], { x: s.x + (this.hook.x - s.x) * r / d, y: s.y + (this.hook.y - s.y) * r / d }, on), SIZE.upper, SIZE.fore, -1, f);
    }
  }
  private slid = 0;
  /** Off his feet: from here on the line drags him. */
  get tripped() { return !this.down && this.slid > this.grip && this.speed > 3 && Math.abs(this.goal - this.x) > .8; }
  /** Fast enough for a few shadows. */
  get streaking() { return this.speed > 5; }
  /** Hanging on the line on ground too steep to stand on: how much longer he can, 1 to 0, or null. */
  get strength() { return this.hung > 0 && !this.done ? clamp(1 - this.hung / this.clings, 0, 1) : null; }
  /** How far he leans with the ground, and seconds he has hung there. */
  private a = 0; private hung = 0;
  /** Speed over the ground seen from the side, the way he faces. */
  over = 0;
  /** `leave`: how fast he wants to go on; `drop`: he lets go. */
  step(dt: number, f: Facing, leave: number, drop = false): Pose {
    this.t += dt; if (this.down) { const p = this.dive(dt, f, this.down); this.over = this.speed; return p; }
    const { ground, lead } = this, steep = Math.abs(slopeOf(ground, this.goal)) > STEEP, there = slopeOf(ground, this.x, .15) * f, flat = 1 / Math.hypot(1, there); if (steep) leave = 0;
    this.s += dt; this.slid += this.speed * dt * (1 + Math.max(0, there) * flat); this.a += (Math.atan(slopeOf(ground, this.x) * f) - this.a) * (1 - Math.exp(-dt * 11));
    const sway = clamp(1 + (this.slid - this.grip) / 1.4, 0, 1) * Math.sin(this.s * 17), left = (this.goal - this.x) * f / flat - (steep ? HANGS : 0), most = this.fastest * (1 - .3 * Math.max(0, there) * flat);
    this.speed = clamp(Math.min(most, Math.sqrt(leave ** 2 + 2 * STOPS * (1 + 1.6 * this.force) * Math.max(0, left))), Math.max(0, this.speed - (60 + 60 * this.force) * dt), this.speed + PULL * (1 + 2 * this.force) * this.pull * dt); this.over = this.speed * flat; this.x += f * this.over * dt;
    if (this.lip !== null && (this.lip - this.x) * f < .3) this.flung = true;
    const near = left < Math.max(leave * OUT, .12), hangs = steep && near && this.line && !drop && this.hung < this.clings; if (hangs) this.hung += dt;
    const ends = near && !hangs || this.s - this.hung > 4; this.brake = clamp(this.brake + (left < this.speed * .16 && leave < 1 && !steep ? dt : -dt) / .12, 0, 1); this.out = clamp(this.out + (ends ? dt : 0) / OUT, 0, 1); this.done = this.out >= 1;
    // His feet are against the ground, however steep it is, and he leans away from it.
    const k = smooth(this.t / INTO), o = smooth(this.out), { a } = this, n = { x: -Math.sin(a) * f, y: Math.cos(a) };
    const p = build(blend(blend(this.from, blend(TOWED, BRAKE, smooth(this.brake) * .7), k), STANCE, o), lead, sway * .2 - a * (a > 0 ? .8 : .5) * (1 - .5 * o), f), start = { x: this.x - p.com.x, y: ground(this.x - p.com.x) + this.high };
    const off = (q: Vec) => { const s = slopeOf(ground, q.x, .1); return (q.y - ground(q.x)) / Math.hypot(1, s) - SIZE.foot.height; };
    let at = { x: start.x + n.x * HIGH, y: ground(this.x) + n.y * HIGH }; for (let i = 0; i < 4; i++) { const d = Math.min(...p.ankles.map(q => off({ x: q.x + at.x, y: q.y + at.y }))); at = { x: at.x - n.x * d, y: at.y - n.y * d }; }
    const dip = DIP * this.hit * this.s / .08 * Math.exp(1 - this.s / .08), to = mix(start, at, k), q = moved(p, to.x - n.x * dip, to.y - n.y * dip), firm = this.hit ? smooth(this.s / .12) : k; // out of the air one foot comes down after the other
    for (const i of [0, 1]) {
      let foot = q.ankles[i]; for (let j = 0; j < 2; j++) { const d = off(foot), go = d < 0 ? d : j ? 0 : d * firm; foot = { x: foot.x - n.x * go, y: foot.y - n.y * go }; }
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], foot, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = lerp(q.soles[i], Math.atan(slopeOf(ground, q.ankles[i].x, .1)), firm);
    }
    this.hold(q, f, Math.max(this.brake, this.out)); return q;
  }
}
