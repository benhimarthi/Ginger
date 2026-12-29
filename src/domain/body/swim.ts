/**
 * Swimming. The body is posed as one piece around its hips and turned the way it goes: upright it treads water, along the
 * surface it does the breaststroke or, in a hurry, the crawl, and under it the breaststroke or the dolphin kick, in any
 * direction. The head rides on the surface; every stroke pushes, and the water takes the speed away again.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, smooth, Spring, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { wallAhead, wayOut, type Ground } from '../terrain';
import { bend, build, moved, resting, shapeOf, type Shape } from './figure';

/** What the swimmer is asked to do. `dive` and `rise` only mean something with water that way. */
export interface Stroke { move: number; hurry: number; sprint: number; dive: boolean; rise: boolean; kick: boolean; /** 1 with all four limbs. */ power: number; heavy: number }

/** Speeds, m/s: the breaststroke, the crawl, flat out; and under water the breaststroke, the dolphin kick, flat out. */
const ON_TOP = [1.1, 1.9, 2.5], UNDER = [1.1, 1.8, 2.3];
/** Metres that one round of the arms covers, and rounds per second at the least. */
const REACHES = { breast: 1.35, crawl: 2.3, dolphin: 1.05 };
/** How fast it floats up by itself, m/s. How the water brakes: 1/s without a stroke and with one, and 1/m above swimming speed. */
const FLOATS = .5, GLIDES = 1.1, PULLS = 2.4, DRAG = .95;
/** Seconds the pose it fell in with takes to go, and how long it goes on the way it came in. */
const SETTLE = .4, ENTERS = .55;
/** Closest the hips get to a wall. */
const ROOM = .36;
const GRAVITY = 10.5;

/** The breaststroke by its phase: glide, pull, hands together under the chin with the knees up, shoot forward and kick. */
const BREAST: { at: number; thigh: number; knee: number; foot: number; arm: number; elbow: number; head: number }[] = [
  { at: 0, thigh: 0, knee: 5, foot: -62, arm: 178, elbow: 2, head: -8 },
  { at: .2, thigh: -3, knee: 5, foot: -62, arm: 176, elbow: 3, head: -14 },
  { at: .38, thigh: 0, knee: 14, foot: -55, arm: 122, elbow: 28, head: -34 },
  { at: .52, thigh: 20, knee: 62, foot: -25, arm: 62, elbow: 98, head: -42 },
  { at: .66, thigh: 52, knee: 118, foot: 12, arm: 92, elbow: 92, head: -30 },
  { at: .82, thigh: 30, knee: 48, foot: 6, arm: 156, elbow: 28, head: -12 },
];
/** One arm in the crawl: in at full stretch, down and through under the body, and back over the water with the elbow first. */
const CRAWL: { at: number; arm: number; elbow: number }[] = [
  { at: 0, arm: 180, elbow: 3 }, { at: .14, arm: 164, elbow: 14 }, { at: .32, arm: 98, elbow: 46 }, { at: .5, arm: 22, elbow: 26 },
  { at: .62, arm: -28, elbow: 22 }, { at: .74, arm: -82, elbow: 62 }, { at: .87, arm: -138, elbow: 34 },
];
/** A smooth line through values around a cycle; `turn` is what one round adds. */
function around(keys: readonly { at: number }[], value: (k: any) => number, u: number, turn = 0) {
  const n = keys.length; let i = n - 1; while (i > 0 && keys[i].at > u) i--;
  const get = (j: number) => { const r = Math.floor(j / n); return { t: keys[j - r * n].at + r, v: value(keys[j - r * n]) + r * turn }; };
  const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2), w = c.t - b.t, t = (u - b.t) / w, m0 = (c.v - a.v) / (c.t - a.t) * w, m1 = (d.v - b.v) / (d.t - b.t) * w;
  return (2 * t ** 3 - 3 * t * t + 1) * b.v + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c.v + (t ** 3 - t * t) * m1;
}
const breast = (u: number): Shape => { const g = (k: 'thigh' | 'knee' | 'foot' | 'arm' | 'elbow' | 'head') => around(BREAST, q => q[k], u), two = (v: number) => [v, v - 3], rise = g('head') < -20 ? (-20 - g('head')) / 22 : 0; return { tilt: 0, rel: [-4 * rise, -6 * rise, -5 * rise], head: g('head'), thigh: two(g('thigh')), knee: two(Math.max(3, g('knee'))), foot: two(g('foot')), arm: two(g('arm')), elbow: two(Math.max(4, g('elbow'))) }; };
const sin = (u: number) => Math.sin(2 * Math.PI * u);
/** Keeping afloat: the legs pedal, the hands wave to and fro in front of the chest. */
const tread = (u: number): Shape => ({ tilt: 0, rel: [2, 2, 2], head: -4, thigh: [38 + 20 * sin(u), 38 - 20 * sin(u)], knee: [56 + 30 * sin(u - .22), 56 - 30 * sin(u - .22)], foot: [-22, -22], arm: [52 + 17 * sin(u * 1), 52 - 17 * sin(u)], elbow: [46 + 14 * sin(u - .25), 46 - 14 * sin(u - .25)] });
/** Arms stretched ahead, a wave runs down the whole body into the feet. */
const dolphin = (u: number): Shape => { const thigh = 6 + 20 * sin(u), knee = 24 - 22 * sin(u - .2); return { tilt: 0, rel: [5 * sin(u + .1), 7 * sin(u + .22), 6 * sin(u + .34)], head: -6, thigh: [thigh, thigh - 4], knee: [knee, knee + 4], foot: [-62, -62], arm: [179, 175], elbow: [3, 5] }; };
/** The crawl without its arms: the legs flutter three times to every arm. */
const flutter = (u: number): Shape => ({ tilt: 0, rel: [-3, -3, -3], head: -26, thigh: [1 + 13 * sin(u * 3), 1 - 13 * sin(u * 3)], knee: [14 - 11 * sin(u * 3 - .2), 14 + 11 * sin(u * 3 - .2)], foot: [-60, -60], arm: [0, 0], elbow: [0, 0] });

const KEYS = ['rel', 'thigh', 'knee', 'foot', 'arm', 'elbow'] as const;
/** The shapes added up by their weights. */
function mixed(parts: [Shape, number][]): Shape {
  const sum = parts.reduce((s, p) => s + p[1], 0) || 1, out: any = { tilt: 0, head: parts.reduce((s, [q, w]) => s + q.head * w, 0) / sum };
  for (const k of KEYS) out[k] = parts[0][0][k].map((_, i) => parts.reduce((s, [q, w]) => s + q[k][i] * w, 0) / sum);
  return out;
}

export class Swim {
  t = 0;
  x: number; y: number;
  v: Vec;
  /** How deep it is below where it would ride on the surface. */
  sunk = 0;
  /** Arm strokes so far: every one is heard. */
  strokes = 0;
  private lean = new Spring();
  private how = { tread: new Spring(1), breast: new Spring(), crawl: new Spring(), dolphin: new Spring() };
  private u = { tread: 0, breast: .1, crawl: 0, dolphin: 0 };
  /** Which arms are in the crawl, 0 to 1. An arm joins and leaves it only while it reaches forward: in between it goes right round. */
  private arms = [0, 0]; private joined = [false, false];
  private from: Shape | null; private gaps: Record<string, number> = {}; private since = 0; private turned = 9; private rest = 0; private headed: number;

  constructor(pose: Pose, v: Vec, public f: Facing = pose.facing) {
    this.x = pose.pelvis.x; this.y = pose.pelvis.y; this.v = { ...v }; this.lean.reset(wrap(pose.tilt)); this.from = shapeOf(pose, 0); this.from.tilt = 0;
    // In head first, or feet first?
    this.headed = Math.sin(this.lean.x) * this.f * v.x + Math.cos(this.lean.x) * v.y > .5 ? 1 : 0;
  }
  /** Lying flat or upright, 0 to 1. */
  get flat() { return Math.abs(Math.sin(this.lean.x)); }
  /** Under water with the whole body. */
  get under() { return this.sunk > .35; }

  private face(shape: Shape) {
    // The same pose seen from the other side: every angle the other way round.
    const neg = (a: number[]) => a.map(v => -v);
    this.f = -this.f as Facing; this.lean.negate(); this.lean.x = wrap(this.lean.x); this.since = 0; this.turned = 0; this.arms = [0, 0]; this.joined = [false, false];
    this.gaps = {}; this.from = { tilt: 0, rel: neg(shape.rel), head: -shape.head, thigh: neg(shape.thigh), knee: neg(shape.knee), foot: shape.foot.map(v => -v), arm: neg(shape.arm), elbow: neg(shape.elbow) };
  }
  private shape: Shape = tread(0);

  /** `top` is the height of the water at x. */
  step(dt: number, want: Stroke, ground: Ground, top: (x: number) => number): Pose {
    this.t += dt; this.since += dt; this.turned += dt; this.rest = Math.max(0, this.rest - dt);
    const { how, u, v, lean } = this, hurry = Math.max(want.hurry, want.sprint), power = want.power / Math.sqrt(want.heavy), entering = this.t < ENTERS && Math.hypot(v.x, v.y) > 1.6;
    // ---------- where to ----------
    const dive = want.dive, rise = want.rise && this.sunk > .08, way = Math.abs(want.move) > .1 ? Math.sign(want.move) : 0, below = dive || this.sunk > .3, turning = way !== 0 && way !== this.f && !entering;
    const wish = { x: want.move, y: dive ? -1 : rise ? 1 : way && this.sunk > .08 ? .4 * Math.min(1, this.sunk / .4) : 0 }, long = Math.max(1, Math.hypot(wish.x, wish.y)), going = !!(wish.x || wish.y);
    const pace = (s: number[]) => (want.sprint ? lerp(s[1], s[2], want.sprint) : lerp(s[0], s[1], want.hurry)) * power, speed = lerp(pace(ON_TOP), pace(UNDER), smooth(this.sunk / .4)), now = Math.hypot(v.x, v.y);
    const push = 1 + .32 * how.breast.x * Math.sin(2 * Math.PI * (u.breast - .6)) + .16 * how.dolphin.x * sin(u.dolphin * 2);
    const to = { x: wish.x / long * speed * push, y: wish.y / long * speed * push + (!going && this.sunk > 0 ? FLOATS / Math.sqrt(want.heavy) : 0) };
    const k = 1 - Math.exp(-(going ? PULLS * power : GLIDES) * dt * (entering ? .25 : 1)); v.x += (to.x - v.x) * k; v.y += (to.y - v.y) * (entering && !going ? k * .5 : k);
    if (now > speed) { const slow = 1 / (1 + DRAG * (now - speed) * dt); v.x *= slow; v.y *= slow; }
    if (want.kick && !this.rest) { // one hard kick, the way the body points; upright at the surface that lifts it out to the chest
      this.rest = .8; if (how.dolphin.x < .05) u.dolphin = .8;
    }
    if (this.rest > .5) { const a = lean.x, more = 7.5 * power * dt; v.x += Math.sin(a) * this.f * more; v.y += Math.cos(a) * more; }

    // ---------- which way up ----------
    const flat = !below && going ? smooth((Math.abs(v.x) - .15) / .6) : 0, on = turning ? 0 : flat;
    let goal = lerp(9, lerp(66, 80, how.crawl.x), on) * RAD;
    if (below && !turning) goal = going ? clamp(Math.atan2(Math.abs(wish.x), wish.y), 0, 168 * RAD) : 24 * RAD;
    if (turning) goal = Math.cos(lean.x) < -.2 ? Math.PI : 0; // round by whichever is nearer, head up or head down
    if (entering) { const ahead = Math.atan2(v.x * this.f, v.y); goal = this.headed ? ahead : 0; }
    // Near a wall there is no room to lie flat, nor to stretch out in shallow water.
    const front = wallAhead(ground, this.x, this.f, 1.3).d, back = wallAhead(ground, this.x, -this.f, 1.2).d, shoal = top(this.x) - ground(this.x), most = Math.asin(clamp(Math.min((front - .3) / .85, (back - .12) / .95, below ? 1 : .35 + (shoal - 1.2) / .5), .1, 1));
    if (Math.sin(goal) > Math.sin(most)) goal = Math.cos(goal) >= 0 ? most : Math.PI - most;
    if (wrap(goal - lean.x) > 3) goal -= .3; // straight over: forwards
    lean.step(lean.x + wrap(goal - lean.x), entering ? 1.5 : turning ? 1.5 : 1.05, 1, dt); lean.x = wrap(lean.x);
    if (turning && Math.abs(Math.sin(lean.x)) < .62 && (Math.max(...this.arms) < .3 || this.since > .5)) this.face(this.shape);

    // ---------- the strokes ----------
    const travels = going && !turning && !entering, lies = travels && (below || flat > .1), fast = hurry > .5;
    const share = { breast: lies && !fast ? 1 : 0, dolphin: lies && fast && below ? 1 : 0, crawl: lies && fast && !below ? 1 : 0 };
    for (const s of ['breast', 'dolphin', 'crawl'] as const) how[s].step(s === 'dolphin' && this.rest > .3 ? 1 : share[s], 1.5, 1, dt); how.tread.step(1 - share.breast - share.dolphin - share.crawl, 1.5, 1, dt);
    const s = Math.max(now, .5), strokes = Math.floor(u.breast) + Math.floor(u.crawl * 2) + Math.floor(u.dolphin * .5);
    u.tread += dt * .75; if (how.breast.x > .02) u.breast += dt * clamp(s / REACHES.breast, .5, 1.3); if (how.dolphin.x > .02) u.dolphin += dt * clamp(s / REACHES.dolphin, .9, 2.2);
    const busy = share.crawl > 0 || this.arms.some(a => a > 0); if (busy) u.crawl += dt * (share.crawl ? clamp(s / REACHES.crawl, .55, 1.1) : 1.5);
    this.strokes += Math.floor(u.breast) + Math.floor(u.crawl * 2) + Math.floor(u.dolphin * .5) - strokes;
    const w = (q: Spring) => clamp(q.x, 0, 1), next = mixed([[tread(u.tread), Math.max(.001, w(how.tread))], [breast(u.breast % 1), w(how.breast)], [dolphin(u.dolphin), w(how.dolphin)], [flutter(u.crawl), w(how.crawl)]]);
    // The arms of the crawl go round by themselves: what the flutter says about them does not count.
    const others = mixed([[tread(u.tread), Math.max(.15, w(how.tread))], [breast(u.breast % 1), w(how.breast)], [dolphin(u.dolphin), w(how.dolphin)]]);
    for (const i of [0, 1]) {
      const p = (u.crawl + i * .5) % 1, arm = around(CRAWL, q => q.arm, p, -360), elbow = Math.max(3, around(CRAWL, q => q.elbow, p));
      if (p < .16) this.joined[i] = share.crawl > 0; this.arms[i] = clamp(this.arms[i] + (this.joined[i] ? dt / .24 : -dt / .4), 0, 1);
      const a = smooth(this.arms[i]); next.arm[i] = lerp(others.arm[i], arm, a); next.elbow[i] = lerp(others.elbow[i], elbow, a);
    }
    if (this.from) {
      const q = smooth(this.since / SETTLE), o = this.from; next.head = lerp(o.head, next.head, q);
      for (const key of KEYS) next[key] = next[key].map((a, i) => { // the shorter way round, and staying with it
        const was = this.gaps[key + i], d = a - o[key][i], gap = was === undefined ? wrap(d * RAD) / RAD : was + wrap((d - was) * RAD) / RAD; this.gaps[key + i] = gap; return o[key][i] + gap * q;
      });
      if (q >= 1) this.from = null;
    }
    this.shape = next;

    // ---------- where that puts it ----------
    const p = build(next, 0, lean.x, this.f), high = lerp(lerp(.09, .05, on), .01, w(how.crawl)), level = top(this.x) + high - p.head.y;
    if (!dive && !entering && this.y > level - .14 && Math.cos(lean.x) > -.3) { // riding on the surface, up and down with it
      v.y += clamp((level - this.y) * 60 - v.y * 11, -GRAVITY, 14) * dt;
    } else if (this.y > level + .05) v.y -= GRAVITY * clamp((this.y - level) / .5, 0, 1) * dt;
    this.x += v.x * dt; this.y += v.y * dt;
    for (const side of [1, -1]) { const { d } = wallAhead(ground, this.x, side, ROOM + .1); if (d < ROOM) { this.x -= side * Math.min(ROOM - d, 1.4 * dt); if (v.x * side > 0) v.x = 0; } }
    // The bottom: nothing of it goes in.
    const bed: Ground = x => { const to = (x - this.x) * this.f; return to > front - .02 || -to > back - .02 ? -99 : ground(x); } /* the top of a wall is no bottom */, least = resting(p, this.x, bed); if (this.y < least) { this.y = Math.min(least, this.y + 2.2 * dt); v.y = Math.max(0, v.y); }
    this.sunk = level - this.y;
    const q = moved(p, this.x, this.y);
    for (const i of [0, 1]) {
      const clear = (at: Vec, r: number) => { const o = wayOut(ground, { x: at.x, y: at.y - r }); return o.x ? { x: at.x + o.x + Math.sign(o.x) * r, y: at.y } : { x: at.x, y: at.y + o.y }; };
      const hand = clear(q.hands[i], .04), foot = clear(q.ankles[i], SIZE.foot.height);
      if (hand.x !== q.hands[i].x || hand.y !== q.hands[i].y) [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], hand, SIZE.upper, SIZE.fore, -1, this.f);
      if (foot.x !== q.ankles[i].x || foot.y !== q.ankles[i].y) [q.knees[i], q.ankles[i]] = bend(q.hips[i], foot, SIZE.thigh, SIZE.shin, 1, this.f);
    }
    return q;
  }
}
