/** Dragged over the ground by the grappling hook to where it bit: leaning back against the line with both feet sliding, then braking to stop there, or running on. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { BRAKE, STANCE } from './dash';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

const TOWED: Shape = { tilt: -15, rel: [5, 5, 5], head: 2, thigh: [56, 32], knee: [44, 68], foot: [0, 0], arm: [84, 78], elbow: [12, 24] };
/** How hard it pulls and he brakes, m/s²; and seconds to change from one pose to the next. */
const PULL = 48, STOPS = 30, INTO = .16, OUT = .16;

export class Tow {
  t = 0; done = false; /** The line is still on; he lets go to throw it again. */ held = true;
  private from: Shape; private high: number; private x: number; private brake = 0; private out = 0;
  constructor(pose: Pose, readonly lead: number, /** Speed the way he faces, m/s. */ public speed: number, readonly hook: Vec, private goal: number, private fastest: number, private pull: number, private ground: Ground) {
    this.from = shapeOf(pose, lead); this.x = pose.com.x; this.high = pose.pelvis.y - ground(pose.pelvis.x);
  }
  /** Fast enough for a few shadows. */
  get streaking() { return this.speed > 5; }
  /** `leave`: how fast he wants to go on. */
  step(dt: number, f: Facing, leave: number): Pose {
    this.t += dt; const { ground, lead } = this, left = (this.goal - this.x) * f;
    this.speed = clamp(Math.min(this.fastest, Math.sqrt(leave ** 2 + 2 * STOPS * Math.max(0, left))), Math.max(0, this.speed - 60 * dt), this.speed + PULL * this.pull * dt); this.x += f * this.speed * dt;
    const ends = left < Math.max(leave * OUT, .12) || this.t > 2.5; this.brake = clamp(this.brake + (left < this.speed * .16 && leave < 1 ? dt : -dt) / .12, 0, 1); this.out = clamp(this.out + (ends ? dt : 0) / OUT, 0, 1); this.done = this.out >= 1;
    const k = smooth(this.t / INTO), o = smooth(this.out), p = build(blend(blend(this.from, blend(TOWED, BRAKE, smooth(this.brake) * .7), k), STANCE, o), lead, 0, f), q0 = moved(p, this.x - p.com.x, 0);
    const floor = Math.max(...q0.ankles.map((a, i) => ground(a.x) + SIZE.foot.height - p.ankles[i].y)), q = moved(q0, 0, lerp(ground(q0.pelvis.x) + this.high, floor, k));
    for (const i of [0, 1]) {
      const low = ground(q.ankles[i].x) + SIZE.foot.height; [q.knees[i], q.ankles[i]] = bend(q.hips[i], { x: q.ankles[i].x, y: Math.max(low, lerp(q.ankles[i].y, low, k)) }, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = lerp(q.soles[i], 0, k);
      // Both hands on the line, one in front of the other, until he has caught up with the hook.
      const s = q.shoulders[i], d = Math.hypot(this.hook.x - s.x, this.hook.y - s.y), r = .56 - i * .14, on = this.held ? smooth(this.t / .12) * (1 - smooth(Math.max(this.brake, this.out))) * clamp((d - .7) / .6, 0, 1) : 0;
      if (on) [q.elbows[i], q.hands[i]] = bend(s, mix(q.hands[i], { x: s.x + (this.hook.x - s.x) * r / d, y: s.y + (this.hook.y - s.y) * r / d }, on), SIZE.upper, SIZE.fore, -1, f);
    }
    return q;
  }
}
