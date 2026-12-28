/**
 * Back handspring, after a drawn sheet: sit back, throw the arms up, arch over onto the hands, snap the legs down, stand.
 * The body is posed by joint angles. Whatever is on the ground, first the feet, then the hands, then the feet, stays
 * exactly where it is: the hips are placed from it and the limbs reach for it.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, rotate, smooth, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { build, moved, shapeOf, type Shape } from './figure';
import { curve, type Key } from './moves';

/** [moment in seconds, tilt, bend of each spine joint, head, thigh, knee, arm, elbow], angles in degrees as in Shape. */
const KEYS = [
  [.13, 6, 6, -8, 88, 82, 45, 25],       // sitting back, hips behind the feet
  [.21, -14, -7, -22, 72, 78, 150, 14],  // arms thrown up, falling
  [.3, -44, -13, -26, -14, 8, 172, 8],   // legs straight, pushed off
  [.42, -96, -16, -26, -40, 14, 186, 8], // onto the hands
  [.52, -152, -13, -22, -42, 34, 172, 10],
  [.63, -188, -4, -12, -10, 8, 168, 6],  // handstand
  [.72, -206, 5, 0, 18, 4, 184, 10],     // legs over
  [.8, -232, 11, 6, 56, 8, 128, 52],     // snapped down, hands leave
  [.9, -296, 11, -8, 74, 34, 84, 40],    // feet land
  [1.02, -334, 8, -16, 70, 66, 42, 30],
];
/** Feet leave, hands arrive, hands leave, feet arrive. */
const OFF = .3, HANDS = .42, PUSH = .76, LAND = .9, END = 1.02;
/** How far behind the hands the feet come down, m. */
const SNAP = .72;
const F = SIZE.foot, PALM = .035;

const mid = (v: Vec[]): Vec => ({ x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2 });
const between = (a: Vec, b: Vec, t: number): Vec => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

/** How far back one of them reaches at most, m. */
export const SPRING_ROOM = 2.5;

export class Handspring {
  private s = 0;
  private from: Shape; private feet: { a: Vec; sole: number }[];
  private stand: number[]; private hands: number[]; private end: number[];
  private x: number;
  /** Speed over the ground, + = the way it faces. */
  speed = 0;
  /** The more force is behind it, the quicker and longer it is. */
  private rate: number;
  constructor(pose: Pose, readonly lead: number, force: number, private ground: Ground) {
    const push = Math.min(1, force); this.rate = .95 + .35 * push;
    const f = pose.facing; this.from = shapeOf(pose, lead);
    this.feet = pose.ankles.map((a, i) => ({ a: { ...a }, sole: pose.soles[i] })); this.stand = pose.ankles.map(a => a.x);
    this.x = pose.com.x;
    // The push carries it a little further than the arched body is long.
    const reach = (t: number) => { const p = build(this.shape(t), lead, 0, f); return (mid(p.ankles).x - mid(p.hands).x) * f; };
    const hand = mid(pose.ankles).x - f * (reach((OFF + HANDS) / 2) + .04 + .28 * push), foot = hand - f * SNAP;
    this.hands = [0, 1].map(i => hand + (i === lead ? .05 : -.05) * f); this.end = [0, 1].map(i => foot + (i === lead ? .09 : -.09) * f);
  }
  get done() { return this.s >= END; }

  private shape(t: number): Shape {
    const a = this.from, at = (k: number, first: number) => curve([[0, first], ...KEYS.map((q): Key => [q[0], q[k]])], t), pair = (k: number, first: number[]) => first.map(v => at(k, v));
    return { tilt: at(1, a.tilt), rel: pair(2, a.rel), head: at(3, a.head), thigh: pair(4, a.thigh), knee: pair(5, a.knee), foot: a.foot.map(v => curve([[0, v], [OFF, -30], [HANDS, -50], [PUSH, -40], [LAND, 0]], t)), arm: pair(6, a.arm), elbow: pair(7, a.elbow) };
  }

  step(dt: number, f: Facing): Pose {
    this.s = Math.min(END, this.s + dt * this.rate);
    const t = this.s, p = build(this.shape(t), this.lead, 0, f), g = this.ground, on = (a: number, b: number) => smooth(clamp((t - a) / (b - a), 0, 1));
    // Where each foot stands: first where it was, rolling up onto the ball, then behind the hands.
    const start = this.feet.map(({ a, sole }, i) => {
      const k = on(0, .12), pitch = lerp(sole * (1 - k), -42 * RAD, on(.2, OFF)), r = rotate(-F.ball, F.height, pitch), x = this.stand[i];
      return { at: between(a, { x: x + f * (F.ball + r.x), y: g(x) + r.y }, k), pitch };
    });
    const land = this.end.map(x => ({ x, y: g(x) + F.height })), palm = this.hands.map(x => ({ x, y: g(x) + PALM }));
    // The hips follow from whatever carries the body, and pass from one to the other in the air.
    const hips = (to: Vec[], own: Vec[]) => { const a = mid(to), b = mid(own); return { x: a.x - b.x, y: a.y - b.y }; };
    const over = on(OFF, HANDS), down = on(PUSH, LAND);
    const hip = between(between(hips(start.map(q => q.at), p.ankles), hips(palm, p.hands), over), hips(land, p.ankles), down), q = moved(p, hip.x, hip.y);
    const first = 1 - on(OFF, OFF + .06), second = on(LAND - .06, LAND), grip = on(HANDS - .05, HANDS) * (1 - on(PUSH, PUSH + .06));
    const clear = (v: Vec, r: number): Vec => ({ x: v.x, y: Math.max(v.y, g(v.x) + r) });
    for (const i of [0, 1]) {
      const foot = clear(between(between(q.ankles[i], start[i].at, first), land[i], second), .05);
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], foot, SIZE.thigh, SIZE.shin, 1, f);
      q.soles[i] = lerp(lerp(wrap(q.soles[i]), start[i].pitch, first), 0, second);
      [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], clear(between(q.hands[i], palm[i], grip), PALM + .14 * on(PUSH, PUSH + .04)), SIZE.upper, SIZE.fore, -1, f);
    }
    this.speed = dt ? (q.com.x - this.x) * f / dt : 0; this.x = q.com.x;
    return q;
  }
}
/** Middle joint and end of a limb reaching for a point. `way` 1 bends like a knee, -1 like an elbow, however the body is turned. */
function bend(root: Vec, to: Vec, l1: number, l2: number, way: number, f: Facing): [Vec, Vec] {
  const dx = (to.x - root.x) * f, dy = root.y - to.y, d = clamp(Math.hypot(dx, dy), .1, (l1 + l2) * .999), a = Math.atan2(dx, dy);
  const up = a + way * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [{ x: root.x + f * Math.sin(up) * l1, y: root.y - Math.cos(up) * l1 }, { x: root.x + f * Math.sin(a) * d, y: root.y - Math.cos(a) * d }];
}
