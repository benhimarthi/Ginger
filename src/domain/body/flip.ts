/**
 * A flip, over an obstacle or on open ground, after two reference sheets: both feet come together and push off, the body flies on
 * and turns once, forwards tucked with the hands on the shins, or backwards arched open with the arms overhead, then
 * lands on both feet. In the air the centre of mass follows a plain ballistic arc, high enough to clear both edges.
 */
import { clamp, lerp, RAD, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground, Obstacle } from '../terrain';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';
import { SIZE } from '../anatomy';

/** Where a flip goes: over an obstacle at this speed, or from (nearly) standing this far backwards on open ground. */
export type Way = { over: Obstacle; run: number } | { back: number; run: number; /** With a leg that whips up on the way. */ kick?: boolean; /** Out of a series: hardly any time to push off. */ quick?: boolean; /** And so far forward it gets while pushing off. */ closer?: number };

const both = (a: number, spread = 0) => [a + spread, a - spread];
/** Trunk lean, bend of each spine joint, head, thighs, knees, feet, arms, elbows; degrees as in Shape. */
const shape = (tilt: number, rel: number, head: number, thigh: number, knee: number, foot: number, arm: number, elbow: number, spread = 3): Shape =>
  ({ tilt, rel: [rel, rel, rel], head, thigh: both(thigh, spread), knee: both(knee, spread), foot: both(foot), arm: both(arm, 4), elbow: both(elbow, 3) });

type Keys = [number, Shape][];
interface Style { /** On the ground, legs bent. */ crouch: Shape; /** From take-off (0) to landing (1). */ air: Keys; /** When the hands hold the shins. */ hold: [number, number] | null; /** Room it needs around its centre. */ room: number }
const FRONT: Style = {
  crouch: shape(14, 5, -6, 56, 58, 6, -32, 14),
  air: [
    [0, shape(26, 11, -4, 20, 24, -34, 104, 14)],      // leaning in, arms reaching out in front
    [.2, shape(14, 16, 14, 110, 122, -18, 66, 60)],    // tucked
    [.62, shape(10, 17, 14, 114, 126, -18, 62, 62)],
    [.8, shape(10, 14, -4, 104, 104, -4, 58, 40)],     // still sitting, feet coming down
    [1, shape(16, 7, -10, 50, 52, 2, -14, 20)],
  ],
  hold: [.2, .76], room: .5,
};
const BACK: Style = {
  crouch: shape(40, 9, -26, 84, 78, 4, -58, 12),
  air: [
    [0, shape(-6, -5, -14, 4, 14, -32, 158, 26)],      // stretched, arms thrown up
    [.2, shape(-8, -11, -22, -4, 52, -34, 164, 44)],   // lying back, chest arched open, legs trailing
    [.4, shape(-4, -3, -8, 44, 86, -28, 150, 62)],     // knees coming over
    [.6, shape(4, 10, 2, 88, 88, -16, 112, 60)],
    [.8, shape(6, 13, -4, 92, 58, 4, 74, 34)],         // folded, legs reaching for the ground
    [1, shape(34, 10, -20, 80, 70, 4, 72, 62)],        // crouched over both feet, arms in front
  ],
  hold: null, room: .58,
};
/** The flip kick: up off both feet, one knee first, the leg in front snaps out as he goes over and is carried up by the turn. */
const pair = (s: Shape, thigh: [number, number], knee: [number, number]): Shape => ({ ...s, thigh, knee });
const KICK: Style = {
  crouch: shape(26, 8, -18, 74, 78, 4, -40, 30),
  air: [
    [0, shape(-6, -3, -8, 12, 18, -30, 100, 24)],
    [.09, pair(shape(-6, -6, -8, 0, 0, -20, 130, 30), [58, 40], [92, 62])],
    [.2, pair(shape(-6, -9, -14, 0, 0, -8, 158, 24), [84, 34], [6, 74])],   // out, at his chin
    [.36, pair(shape(-4, -6, -10, 0, 0, -20, 160, 34), [58, 66], [10, 74])],
    [.55, pair(shape(2, 6, 0, 0, 0, -20, 120, 54), [56, 84], [60, 84])],
    ...BACK.air.slice(-2),
  ],
  hold: null, room: .58,
};
/** The time a full turn takes. */
const TURN = .95, LONGEST = 1.1;
/** Bringing the feet together takes this long, then the body passes this far over them. */
const HOP = .13, OVER = .6;
/** From standing: time to sink and push off, and in the air. */
const SINK = .46, HIGH = .86, /** The same for a flip kick: there is no time to gather for long. */ QUICK = .28;
/** Way covered on the ground before take-off, at this speed. */
const runIn = (speed: number, d = Infinity) => speed * HOP + clamp(d - speed * HOP - 1.22, .38, OVER); // less of it close to the obstacle, or the feet catch on it

/** Where behind the edge it comes down: at speed further out, so that the feet clear the far edge as well. */
export const flipLanding = (o: Obstacle, speed: number) => o.width + Math.max(1.2, .42 * Math.max(speed, (o.d - runIn(speed) + o.width + 1.2) / LONGEST));

/** On open ground at a run: over nothing, just far enough ahead that it flies on at the speed it has. */
export function openFlip(ground: Ground, x: number, way: number, speed: number): Obstacle {
  const d = runIn(speed) + Math.max(.3, speed * (TURN - .42)), edge = x + way * d, y = ground(edge);
  return { d, edge, floor: ground(x), top: y - 9, width: 0, beyond: ground(edge + way * Math.max(1.2, speed * .42)) };
}

const at = (keys: Keys, t: number): Shape => { let k = 1; while (k < keys.length - 1 && t > keys[k][0]) k++; const [t0, a] = keys[k - 1], [t1, b] = keys[k]; return blend(a, b, smooth(clamp((t - t0) / (t1 - t0), 0, 1))); };
const middle = (v: Vec[]): Vec => ({ x: (v[0].x + v[1].x) / 2, y: (v[0].y + v[1].y) / 2 });
/** From a to b in time T, arriving and leaving with the given speeds. */
const glide = (a: number, va: number, b: number, vb: number, T: number, t: number) => {
  const u = clamp(t / T, 0, 1), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * T * va + (3 * u2 - 2 * u3) * b + (u3 - u2) * T * vb;
};

/** Both hands on the shins, `grip` of the way there. */
function grab(r: Pose, grip: number, f: Facing) {
  if (grip) for (const i of [0, 1]) {
    const shin = { x: lerp(r.knees[i].x, r.ankles[i].x, .4), y: lerp(r.knees[i].y, r.ankles[i].y, .4) }, to = { x: lerp(r.hands[i].x, shin.x, grip), y: lerp(r.hands[i].y, shin.y, grip) };
    [r.elbows[i], r.hands[i]] = bend(r.shoulders[i], to, SIZE.upper, SIZE.fore, -1, f);
  }
}

export class Flip {
  /** Seconds since the start. */
  protected s = 0;
  private from: Shape; protected style: Style;
  /** Centre of mass at the start, at the lowest point, at take-off and at landing. */
  private start: Vec; private low: number; protected a: Vec; protected b: Vec;
  /** Time on the ground and in the air. */
  protected pre: number; protected air: number;
  protected fly: number; protected up: number;
  private feet: { a: Vec; sole: number }[]; private stand: Vec[];
  protected x: number;
  /** Speed over the ground, + = the way it faces. */
  speed: number;
  /** Speed to go on with. */
  private leave: number; private hop: number; private run: number;
  constructor(pose: Pose, way: Way, readonly lead: number, protected g: number, /** 1 = forwards, -1 = backwards. */ protected turn: 1 | -1, protected ground: Ground) {
    const f = pose.facing, foot = SIZE.foot.height; this.from = shapeOf(pose, lead); const kicks = 'back' in way && !!way.kick; this.style = kicks ? KICK : turn > 0 ? FRONT : BACK;
    const { run } = way, o = 'over' in way ? way.over : null; this.run = run;
    this.start = { ...pose.com }; this.x = pose.com.x; this.speed = run;
    this.feet = pose.ankles.map((a, i) => ({ a: { ...a }, sole: pose.soles[i] }));
    const { air } = this.style, off = build(air[0][1], lead, 0, f), end = build(air[air.length - 1][1], lead, 0, f), lean = middle(off.ankles).x - off.com.x, before = o ? runIn(run, (o.edge - pose.com.x) * f) : 0;
    const feet = o ? pose.com.x + f * before + lean : middle(pose.ankles).x + f * (run * .22 + ('back' in way && way.closer || 0)), x = feet - lean;
    this.pre = o ? before / run : kicks ? 'quick' in way && way.quick ? QUICK - .12 : QUICK : SINK; this.hop = o ? HOP : kicks ? .13 : .2;
    this.stand = [0, 1].map(i => { const at = feet + f * (i === lead ? .05 : -.05); return { x: at, y: ground(at) + foot }; });
    this.a = { x, y: ground(feet) + foot + .05 + off.com.y - middle(off.ankles).y };
    const to = 'over' in way ? way.over.edge + f * flipLanding(way.over, run) : x - f * way.back;
    this.b = { x: to, y: (o ? o.beyond : ground(to)) + foot + end.com.y - Math.min(...end.ankles.map(v => v.y)) };
    const far = Math.abs(this.b.x - this.a.x);
    let T = o ? clamp(far / run, TURN, LONGEST) : HIGH; // from far away it pushes off faster rather than higher
    const high = (s: number) => { const t = s / far * T; return this.a.y + ((this.b.y - this.a.y) / T + g * T / 2) * t - g * t * t / 2; };
    if (o) { const near = (o.edge - this.a.x) * f, top = o.top + this.style.room; while (T < 1.6 && (high(Math.max(.1, near - .15)) < top || high(near + o.width + .15) < top)) T += .02; }
    this.air = T; this.fly = (this.b.x - this.a.x) * f / T; this.leave = o ? this.fly : -.3; this.up = (this.b.y - this.a.y) / T + g * T / 2;
    this.low = this.a.y - Math.min(.34, this.up * this.pre * .22);
  }
  get done() { return this.s >= this.pre + this.air; }
  step(dt: number, f: Facing): Pose {
    this.s = Math.min(this.pre + this.air, this.s + dt);
    const p = this.s < this.pre ? this.push(this.s, f) : this.turnOver(this.s - this.pre, f);
    this.speed = this.done ? this.leave : dt ? (p.com.x - this.x) * f / dt : 0; this.x = p.com.x;
    return p;
  }
  /** Both feet to one place, down over them with the arms back, and up. */
  protected push(s: number, f: Facing): Pose {
    const { pre, hop: gather, lead, style, a, start, low } = this, down = pre * .55, k = smooth(clamp(s / down, 0, 1)), u = clamp((s - down) / (pre - down), 0, 1);
    const p = build(u > 0 ? blend(style.crouch, style.air[0][1], u * u * (3 - 2 * u)) : blend(this.from, style.crouch, k), lead, 0, f);
    const x = glide(start.x, f * this.run, a.x, f * this.fly, pre, s), y = s < down ? glide(start.y, 0, low, 0, down, s) : glide(low, 0, a.y, this.up, pre - down, s - down);
    const q = moved(p, x - p.com.x, y - p.com.y), hop = smooth(clamp(s / gather, 0, 1)), rise = smooth(clamp((u - .45) / .55, 0, 1));
    for (const i of [0, 1]) {
      const from = this.feet[i], to = this.stand[i], ankle = { x: lerp(from.a.x, to.x, hop) + f * .04 * rise, y: lerp(from.a.y, to.y, hop) + Math.min(.09, Math.abs(to.x - from.a.x) * .3) * Math.sin(Math.PI * hop) + .06 * rise };
      ankle.y = Math.max(ankle.y, this.ground(ankle.x) + SIZE.foot.height);
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], ankle, SIZE.thigh, SIZE.shin, 1, f);
      q.soles[i] = lerp(lerp(from.sole, 0, hop), -38 * RAD, rise);
    }
    return q;
  }
  /** Through the air: one full turn. */
  private turnOver(s: number, f: Facing): Pose {
    const t = s / this.air, { air, hold } = this.style, q = clamp((t - .05) / .87, 0, 1);
    const p = build(at(air, t), this.lead, this.turn * 2 * Math.PI * (.6 * smooth(q) + .4 * q), f);
    const r = moved(p, lerp(this.a.x, this.b.x, t) - p.com.x, this.a.y + this.up * s - this.g * s * s / 2 - p.com.y);
    grab(r, hold ? smooth(clamp((t - hold[0] + .08) / .08, 0, 1)) * smooth(clamp((hold[1] + .1 - t) / .1, 0, 1)) : 0, f);
    // Both feet settle where they touch down.
    const land = smooth(clamp((t - .93) / .07, 0, 1));
    if (land) r.soles = r.soles.map(v => lerp(Math.atan2(Math.sin(v), Math.cos(v)), 0, land));
    return r;
  }
}

/** Time for the first turn, at least and at most, for each one after it without and with full mastery, and what is kept for falling. */
const FIRST = [.62, .8], NEXT = [.62, .45], KEEP = .35, SLOW = .95;
/** What a body in the middle of a turn can run into, how thick it is there, and whether it is a foot. */
const bumps = (p: Pose): [Vec, number, boolean][] => [[p.head, .1, false], [p.spine[3], .06, false], [p.pelvis, .08, false], ...p.knees.map((v): [Vec, number, boolean] => [v, 0, false]), ...p.ankles.map((v): [Vec, number, boolean] => [v, 0, true])];
/**
 * A flip with no promise that it ends well: at an edge, on a slope, under a roof, with a wall behind. It pushes off as on level
 * ground and then really flies. From high up it turns as many times as fit, tucked, and falls the rest of the way.
 */
export class Tumble extends Flip {
  /** Turns it is going for, and the seconds they take. */
  turns = 0; private spin = 1; private keys: Keys = []; private tuck: [number, number] | null = null;
  constructor(pose: Pose, way: Way, lead: number, g: number, turn: 1 | -1, private real: Ground, private mastery: number, /** How far round a beginner gets in the last turn before the ground is there; 1 = all the way. */ private reach = 1) {
    const level = real(pose.com.x), footing: Ground = x => { const y = real(x); return Math.abs(y - level) < .4 ? y : level; }; // the toes stay on the edge
    super(pose, way, lead, g, turn, footing);
    this.up = g * this.air / 2;
  }
  private get aloft() { return this.s - this.pre; }
  get done() { return this.aloft >= this.spin && this.turns > 0; }
  /** Metres per second, sideways and up. */
  get v(): Vec { return { x: this.speed, y: this.up - this.g * Math.max(0, this.aloft) }; }

  step(dt: number, f: Facing): Pose {
    this.s += dt;
    if (this.aloft < 0) { const p = this.push(this.s, f); this.speed = dt ? (p.com.x - this.x) * f / dt : 0; this.x = p.com.x; return p; }
    if (!this.turns) this.plan(f);
    const t = Math.min(this.aloft, this.spin), q = t / this.spin, p = build(at(this.keys, q), this.lead, this.turn * 2 * Math.PI * this.turns * lerp(q, smooth(q), .6 / this.turns), f);
    const r = moved(p, this.a.x + f * this.fly * t - p.com.x, this.a.y + this.up * t - this.g * t * t / 2 - p.com.y), { tuck } = this;
    if (tuck) grab(r, smooth(clamp((t - tuck[0]) / .1, 0, 1)) * smooth(clamp((tuck[1] - t) / .1, 0, 1)), f);
    this.speed = this.fly; this.x = r.com.x;
    return r;
  }
  /** Leaving the ground it sees how long there is, and how often it can turn in that time. */
  private plan(f: Facing) {
    const low = this.b.y - this.ground(this.b.x), { air } = this.style; let T = .3;
    while (T < 4 && this.a.y + this.up * T - this.g * T * T / 2 - low > this.real(this.a.x + f * this.fly * T)) T += .01;
    let first = clamp(T - .1, FIRST[0], FIRST[1]), next = lerp(NEXT[0], NEXT[1], this.mastery), more = Math.max(0, Math.floor((T - KEEP - first) / next));
    if (this.reach < 1) { more = Math.max(0, Math.round(T / SLOW) - 1); first = next = T / (more + this.reach); } // too slow, and it never gets out of the turn
    this.turns = 1 + more; this.spin = first + more * next; this.keys = air;
    if (this.style.hold) this.tuck = [this.style.hold[0] * first, this.spin - .24 * first];
    if (!more) return;
    const ball = FRONT.air[1][1], on = (t: number) => t / this.spin;
    this.keys = [[0, air[0][1]], [on(.16), air[1][1]], [on(.4), ball], [on(this.spin - .26), ball], [on(this.spin - .13), air[air.length - 2][1]], [1, air[air.length - 1][1]]];
    this.tuck = [.32, this.spin - .2];
  }
  /** What it runs into: a wall, the ground or a roof, before it has come round. With the feet nearly under it again it simply lands. */
  strikes(p: Pose, ceiling: (x: number) => number): { at: Vec; what: 'wall' | 'floor' | 'roof' } | null {
    if (this.aloft < 0) return null;
    const round = this.aloft / this.spin, floor = this.real(p.pelvis.x), room = p.pelvis.y - floor > .55;
    if (round >= 1 && !room) return { at: { x: p.pelvis.x, y: floor }, what: 'floor' };
    for (const [v, r, foot] of bumps(p)) {
      const y = this.real(v.x), roof = ceiling(v.x);
      if (v.y + r > roof && p.com.y < roof) return { at: { x: v.x, y: roof }, what: 'roof' };
      if (v.y - r > y - .03) continue;
      if (y > p.com.y - .2 && y - this.real(p.com.x) > .3) return { at: { ...v }, what: 'wall' };
      if (this.aloft < .15) continue;
      if (foot && round > .8 && room && y - floor < .35) { this.s = this.pre + this.spin; continue; }
      return { at: { x: v.x, y }, what: 'floor' };
    }
    return null;
  }
}

/** Pulling up on the rope while letting go: speed upwards it adds, what it can add to at most, and the air time it aims for. */
const PULL = 1.9, STRONGEST = 3.6, ENOUGH = .88;
/**
 * A backflip off a rope. The body leaves with the speed and the turn the swing gave it, flies its own arc, turns once
 * backwards and comes down on both feet.
 */
export class Dismount {
  readonly lead = 0;
  private s = 0;
  private keys: Keys; private from: number; private spin: number;
  private constructor(pose: Pose, private v: Vec, turning: number, private g: number, /** Time in the air. */ readonly air: number) {
    const { com, facing: f } = pose, own = shapeOf(pose, this.lead);
    this.com = { ...com }; this.from = Math.atan2(Math.sin(pose.tilt), Math.cos(pose.tilt)); own.tilt = 0;
    this.keys = [[0, own], ...BACK.air.slice(1)]; this.spin = Math.min(-1, -f * turning); this.speed = v.x * f;
  }
  private com: Vec;
  readonly speed: number;
  /** Speed downwards as it touches the ground. */
  get hit() { return this.g * this.air - this.v.y; }
  get done() { return this.s >= this.air; }

  /** Null when there is no room for it: too low, something in the way, or nothing to land on. */
  static off(pose: Pose, v: Vec, turning: number, g: number, ground: Ground): Dismount | null {
    const { com, facing: f } = pose, end = build(BACK.air[BACK.air.length - 1][1], 0, 0, f), high = SIZE.foot.height + end.com.y - Math.min(...end.ankles.map(a => a.y));
    const x = (t: number) => com.x + v.x * t, land = (up: number) => { let t = .1; while (t < 3 && (up > g * t || com.y + up * t - g * t * t / 2 > ground(x(t)) + high)) t += 1 / 240; return t; };
    let up = v.y + PULL, air = land(up);
    while (air < ENOUGH && up < STRONGEST) air = land(up += .1);
    if (air < ENOUGH * .85 || air >= 3) return null;
    // Solid ground to land on, level for a step either way, and nothing the turning body would touch before that.
    const to = x(air), floor = ground(to);
    if ([-.35, .35].some(d => Math.abs(ground(to + d) - floor) > .15) || [-.8, -.55, .55, .8].some(d => ground(to + d) > floor + .3)) return null;
    for (let t = 0; t < air; t += .02) { const y = com.y + up * t - g * t * t / 2 - (t < air * .75 ? .6 : .3); if ([-.45, 0, .45].some(d => ground(x(t) + d) > y)) return null; }
    // The last bit of the way is made up by the push, so that the feet arrive exactly on the ground.
    return new Dismount(pose, { x: v.x, y: (floor + high - com.y) / air + g * air / 2 }, turning, g, air);
  }
  step(dt: number, f: Facing): Pose {
    this.s = Math.min(this.air, this.s + dt);
    const { s, air, com, v, g } = this, t = s / air, p = build(at(this.keys, t), this.lead, glide(this.from, this.spin, -2 * Math.PI, -1.5, air, s), f);
    const r = moved(p, com.x + v.x * s - p.com.x, com.y + v.y * s - g * s * s / 2 - p.com.y), land = smooth(clamp((t - .93) / .07, 0, 1));
    if (land) r.soles = r.soles.map(a => lerp(Math.atan2(Math.sin(a), Math.cos(a)), 0, land));
    return r;
  }
}
