/**
 * Hanging by the hands from an edge. At the corner of a wall the feet stand against it, under a platform the legs just
 * dangle. Along a ledge on a wall it goes hand over hand: one hand carries while the other swings past it, and the body
 * is a pendulum below them that every change of speed sets swinging.
 */
import { ARM, SIZE } from '../anatomy';
import { clamp, lerp, mix, smooth, Spring, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';
import { FEET_BELOW, HUNG, hungFrom } from './climbs';

/** What it hangs from: the corner of something, or a ledge that runs along a wall. */
export interface Corner { edge: number; top: number; /** Into the wall. */ way: Facing; /** Nothing below the edge to stand against. */ hollow: boolean; floor: number }
export interface Bar { from: number; to: number; y: number }

const HANG: Shape = { tilt: 0, rel: [0, -1, -2], head: 10, thigh: [15, -3], knee: [24, 32], foot: [-28, -34], arm: [165, 165], elbow: [10, 10] };
const STRAIGHT: Shape = { ...HANG, rel: [0, 0, 0], head: 0, thigh: [0, 0], knee: [2, 2], foot: [-30, -30] };
/** The legs tread along with the hands. */
const TREAD: Shape[] = [[[34, -20], [30, 48]], [[-16, 30], [50, 28]]].map(([thigh, knee]) => ({ ...HANG, rel: [1, 2, 2], thigh, knee }));

/** From the hands down to the shoulders, and to the middle of the body. */
const DROP = .5, BODY = .95;
/** How far one hand gets past the other, m, at a stroll and in a hurry; and how fast the body travels, m/s. */
const SPAN = [.42, .5], GO = [1.05, 1.75];
/** How quickly a swing dies down, 1/s, and the fastest it can arrive with. */
const AIR = 1.1, FASTEST = 3.1, GRIP = .035, SETTLE = .28, TURN = .24;

export class Hang {
  t = 0;
  /** Lets go with one hand and leans away, ready to jump off. */
  readonly away = new Spring();
  /** Speed of the body. */
  v: Vec = { x: 0, y: 0 };
  /** The hand that is on its way, or -1. */
  moving = -1;
  private grips: number[]; private u = 0; private go: [number, number] = [0, 0];
  private at: Spring; private angle: number; private turning = 0; private lastV = 0;
  private phase = 0; private busy = new Spring(); private turn = 0;
  private from: Shape; private off: Vec; private offV: Vec; private hands: Vec[]; private ankles: Vec[]; private soles: number[]; private last: Vec;

  constructor(pose: Pose, v: Vec, readonly corner: Corner | null, readonly bar: Bar | null, /** The leg in front. */ private lead: number, private g: number, public f: Facing = pose.facing) {
    const sh = mix(pose.shoulders[0], pose.shoulders[1], .5), x = corner ? corner.edge : clamp(sh.x + clamp(v.x * .06, -.2, .2), bar!.from + .2, bar!.to - .2);
    this.grips = corner ? [corner.edge + corner.way * .04, corner.edge + corner.way * .1] : [x + f * .13, x - f * .13];
    this.at = new Spring(x); this.angle = corner ? 0 : clamp(Math.atan2(pose.pelvis.x - sh.x, sh.y - pose.pelvis.y), -.5, .5); this.turning = corner ? 0 : clamp(v.x / BODY, -FASTEST, FASTEST);
    this.from = shapeOf(pose, lead); this.hands = pose.hands.map(h => ({ ...h })); this.ankles = pose.ankles.map(a => ({ ...a })); this.soles = [...pose.soles];
    const to = this.shoulder(); this.off = { x: sh.x - to.x, y: sh.y - to.y }; this.offV = { x: v.x - (corner ? 0 : this.turning * DROP), y: v.y }; this.last = { ...pose.pelvis };
  }
  get y() { return this.corner ? this.corner.top : this.bar!.y; }
  private shoulder(): Vec {
    const { corner: c } = this;
    if (c) { const h = hungFrom(c.floor - c.top, c.hollow); return { x: c.edge + c.way * (h[0] + .03 - .1 * this.away.x) + Math.sin(this.angle) * .2, y: c.top + h[1] + .5 + Math.sin(this.t * 1.7) * .006 }; }
    const d = DROP - (this.moving < 0 ? 0 : .035 * Math.sin(Math.PI * this.u) ** 2) /* pulled up a little on the one arm */;
    return { x: this.at.x + Math.sin(this.angle) * d, y: this.y - Math.cos(this.angle) * d };
  }
  /** Hand over hand along the ledge. */
  private travel(dt: number, move: number, hurry: number, heavy: number) {
    const { bar, grips } = this, way = Math.sign(move), span = lerp(SPAN[0], SPAN[1], hurry), pace = lerp(GO[0], GO[1], hurry) / Math.sqrt(heavy);
    if (this.moving >= 0) {
      this.u = Math.min(1, this.u + dt * pace / span * (1 + .3 * Math.cos(2 * Math.PI * this.u))); this.phase += dt * pace / span;
      grips[this.moving] = lerp(this.go[0], this.go[1], this.u); if (this.u >= 1) this.moving = -1;
    }
    if (this.moving < 0 && way && this.t > .2 && !this.turn) {
      if (way !== this.f) this.turn = dt;
      else {
        const back = (grips[0] - grips[1]) * way > 0 ? 1 : 0, front = grips[1 - back], to = way > 0 ? Math.min(front + span, bar!.to - .06) : Math.max(front - span, bar!.from + .06);
        if ((to - front) * way > .1) { this.moving = back; this.u = 0; this.go = [grips[back], to]; }
      }
    }
    this.busy.step(this.moving >= 0 ? 1 : 0, 2.5, 1, dt);
    this.at.step((grips[0] + grips[1]) / 2, 4, 1, dt);
  }
  /** `move` left or right along a ledge; at a corner, + = leaning away from it. `both` = it has both arms. */
  step(dt: number, move: number, hurry: number, heavy: number, both: boolean): Pose {
    this.t += dt; const { corner: c } = this;
    if (!c && both) this.travel(dt, move, hurry, heavy);
    if (this.turn) { const was = this.turn; this.turn += dt; if (was < TURN / 2 && this.turn >= TURN / 2) this.f = -this.f as Facing; if (this.turn >= TURN) this.turn = 0; }
    const f = this.f, pull = clamp((this.at.v - this.lastV) / dt, -14, 14); this.lastV = this.at.v; this.away.step(c ? clamp(move, 0, 1) : 0, 2.2, .9, dt);
    this.turning += (-this.g / BODY * Math.sin(this.angle) - pull / BODY * Math.cos(this.angle) - AIR * this.turning) * dt; this.angle = clamp(this.angle + this.turning * dt, -1.2, 1.2);

    // The legs trail behind a swing and kick a little ahead of it.
    const lag = clamp(this.turning * f * 7, -16, 16), tread = blend(TREAD[0], TREAD[1], .5 + .5 * Math.cos(Math.PI * this.phase)), rest = blend(HANG, tread, clamp(this.busy.x, 0, 1));
    const hang: Shape = { ...rest, thigh: rest.thigh.map((a, i) => a + lag * (i ? .7 : 1)), knee: rest.knee.map(a => Math.max(4, a - lag * .6)) };
    const bare = this.turn ? blend(hang, STRAIGHT, smooth(Math.sin(Math.PI * clamp(this.turn / TURN, 0, 1)) * 1.02)) : hang, k = smooth(this.t / SETTLE), s = blend(this.from, bare, k); s.tilt = 0;
    const lean = c ? HUNG - .16 * this.away.x : -f * this.angle, own = build(s, 0, 0, f), up = mix(own.shoulders[0], own.shoulders[1], .5), slant = Math.atan2(up.x * f, up.y);
    const p = build(s, this.lead, lean - slant, f), to = this.shoulder(), r = mix(p.shoulders[0], p.shoulders[1], .5), left = 1 - k, fade = this.t * Math.max(0, 1 - this.t / SETTLE) ** 2;
    const at = { x: to.x + this.off.x * left + this.offV.x * fade, y: to.y + this.off.y * left + this.offV.y * fade };
    // The hand that carries keeps its place: the body goes no further from it than the arm is long.
    if (!c) for (const i of [0, 1]) if (this.moving !== i) { const h = { x: this.grips[i], y: this.y + GRIP }, d = Math.hypot(at.x - h.x, at.y - h.y), most = lerp(d, Math.min(d, ARM * .99), k); at.x = h.x + (at.x - h.x) * most / d; at.y = h.y + (at.y - h.y) * most / d; }
    const q = moved(p, at.x - r.x, at.y - r.y);
    if (c && !c.hollow) [0, 1].forEach(i => { // feet flat against the wall; leaning away, the one behind comes off it
      const n = i === this.lead ? 0 : 1, free = n ? smooth(this.away.x) : 0, y = Math.max(c.top + hungFrom(c.floor - c.top, false)[1] - FEET_BELOW[n], c.floor + .12);
      const hold = { x: c.edge - c.way * (.1 + free * .34), y: y - free * .05 }, a = mix(this.ankles[i], hold, k); a.x = c.edge - c.way * Math.max(.09, (c.edge - a.x) * c.way);
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], a, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = lerp(this.soles[i], lerp(.8, -.35, free), k);
    });
    for (const i of [0, 1]) {
      const over = this.moving === i ? Math.sin(Math.PI * this.u) : 0, quick = smooth(this.t / .1), hold = { x: this.grips[i], y: this.y + GRIP + over * .07 }, off = c && both && i !== this.lead ? smooth(this.away.x * 1.1 - .05) : 0;
      if (this.moving === i) hold.x = lerp(this.go[0], this.go[1], smooth(this.u));
      if (off) { const s = q.shoulders[i], down = { x: s.x - f * .3, y: s.y - .46 }, out = { x: s.x - f * .42, y: s.y + .1 }, a = mix(hold, out, off), b = mix(out, down, off); Object.assign(hold, mix(a, b, off)); }
      const start = this.hands[i], hand = mix({ x: start.x + this.offV.x * this.t * .3, y: start.y }, hold, quick); [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], hand, SIZE.upper, SIZE.fore, -1, f);
    }
    q.tilt = wrap(q.tilt); this.v = { x: (q.pelvis.x - this.last.x) / dt, y: (q.pelvis.y - this.last.y) / dt }; this.last = { ...q.pelvis };
    return q;
  }
}
