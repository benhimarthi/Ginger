/**
 * Getting over an obstacle with the hands on it: climbing at a walk, vaulting at a run.
 * Only the paths are written down here, measured from the edge; the limbs get there by IK.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, type Facing, type Vec } from '../math';
import type { Obstacle } from '../terrain';

/** A value at each moment, 0 to 1. */
export type Key = [at: number, value: number];

/** Smooth curve through all keys, without overshooting them. */
export function curve(keys: Key[], t: number) {
  let k = 1;
  while (k < keys.length - 1 && t > keys[k][0]) k++;
  const rate = (i: number) => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  const tangent = (i: number) => { if (i <= 0 || i >= keys.length - 1) return 0; const a = rate(i - 1), b = rate(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const [t0, a] = keys[k - 1], [t1, b] = keys[k], w = t1 - t0, u = clamp((t - t0) / w, 0, 1), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * w * tangent(k - 1) + (3 * u2 - 2 * u3) * b + (u3 - u2) * w * tangent(k);
}

export interface Start { pelvis: Vec; ankles: Vec[]; soles: number[]; lean: number }
export interface Path { seconds: number; x: Key[]; y: Key[]; lean: Key[]; feet: { x: Key[]; y: Key[]; sole: Key[] }[]; /** How far in the hands hold on, and from when to when. */ hands: number[]; grip: [number, number]; /** Until here it can still go back. */ back: number; /** The hands have to be there in no time. */ quick?: boolean; /** From letting go until here the arms swing against the legs. */ swing?: number; /** One hand against the wall before it goes to the edge as well. */ push?: { hand: number; y: number; from: number; until: number; fold: number }; /** Afterwards the arms trail behind. */ trail?: boolean; /** Only the feet have to do with it. */ light?: boolean; /** Where the hands are all along, instead of the grip; after the last key they are free. */ arms?: { x: Key[]; y: Key[] }[] }

/** How much quicker than it is written down he climbs, once he has hold of it. */
const HASTE = 2, GATHERS = 9;

export class Move {
  t = 0;
  /** How many more times the pull fails: nearly up, it sinks back down to hanging and has to start again. */
  falters = 0;
  private slipping = false; private hung = Infinity; private from = 0; private rate = 1;
  /** From this many seconds on it goes on as another one, which was the same up to here, unless the player pushes on. */
  fork: { at: number; to: Move } | null = null;
  constructor(private readonly o: Obstacle, private way: Facing, private path: Path, readonly lead: number, /** Speed to go on with. */ readonly leave: number) {}
  /** Seconds from the start at which it hangs still: whoever does not push on then stays there. */
  rest = Infinity;
  /** At its own pace, or this many times that: what is done at a run is already quick. */
  private haste = HASTE;
  paced(haste: number) { this.haste = haste; if (this.fork) this.fork.to.haste = haste; return this; }
  resting(at: number) { this.rest = at; return this; }
  /** Asked once, when it gets there. */
  get rests() { if (this.t * this.seconds < this.rest) return false; this.rest = Infinity; return true; }
  get light() { return !!this.path.light; }
  get quick() { return this.path.quick || !!this.path.arms; }
  /** Takes the other ending when it is time and the player has let go of the stick. */
  settled(on: boolean): Move {
    const { fork, t, seconds } = this; if (!fork || t * seconds < fork.at) return this;
    this.fork = null; if (on) return this;
    const { to } = fork; to.t = t * seconds / to.seconds; to.rest = this.rest; to.falters = this.falters; to.slipping = this.slipping; to.hung = this.hung; to.from = this.from; to.rate = this.rate; to.haste = this.haste; return to;
  }
  get seconds() { return this.path.seconds; }
  step(dt: number, back: boolean) {
    const { haste } = this, left = (1 - this.t) * this.seconds, way = back && this.t < this.path.back ? -haste : this.leave && left < .25 ? Math.min(haste, 1 + left * 4 * (haste - 1)) /* running on at the speed it ends with */ : haste; this.falter();
    this.rate = this.slipping ? this.rate + (-.75 - this.rate) * Math.min(1, 9 * dt) : this.rate < way ? Math.min(way, this.rate + GATHERS * dt) : way;
    this.t = clamp(this.t + this.rate * dt / this.path.seconds, 0, 1);
  }
  private falter() {
    if (!this.falters) return;
    const h = this.pelvis.y - this.o.top; this.hung = Math.min(this.hung, h);
    if (this.slipping) { if (h < lerp(this.from, this.hung, .7)) { this.slipping = false; this.falters--; } }
    else if (this.hung < -.6 && h > (this.falters % 2 ? -.4 : -.3)) { this.slipping = true; this.from = h; }
  }
  /** What it climbs. */
  get over() { return this.o; }
  get done() { return this.t >= 1; }
  private at(x: Key[], y: Key[]): Vec { return { x: this.o.edge + this.way * curve(x, this.t), y: curve(y, this.t) }; }
  get pelvis() { return this.at(this.path.x, this.path.y); }
  get lean() { return curve(this.path.lean, this.t); }
  get ankles() { return this.path.feet.map(f => this.at(f.x, f.y)); }
  get soles() { return this.path.feet.map(f => curve(f.sole, this.t)); }
  /** Where a hand holds on, while it does. */
  hand(i: number): Vec | null {
    const { grip, hands, push, swing = 0, trail, arms } = this.path, t = this.t, on = (x: number): Vec => ({ x: this.o.edge + this.way * x, y: this.o.top + .035 });
    if (arms) { const { x, y } = arms[i]; return t <= x[x.length - 1][0] ? this.at(x, y) : null; }
    if (push && t < push.until) { // close to the wall an arm goes up bent, in front of the chest, or it would sweep through the wall
      const p = this.pelvis, bent = { x: p.x + this.way * .3, y: p.y + .55 };
      if (t < push.from) return i === push.hand ? null : bent;
      if (i === push.hand) { if (p.y < push.y + .16) return { x: this.o.edge - this.way * .035, y: push.y }; if (t < push.until - push.fold) return bent; }
      else if (t < grip[0]) return bent;
    }
    if (t >= grip[0] && t < grip[1]) return on(hands[i]);
    const p = this.pelvis;
    if (t >= grip[1] && t < swing) { const d = clamp((this.ankles[1 - i].x - p.x) * this.way, -.5, .5); return { x: p.x + this.way * (.12 + d * 1.05), y: p.y + (d > 0 ? .16 + d * .7 : .16 - d * .2) }; }
    return trail && t >= grip[1] ? { x: p.x - this.way * (i ? .3 : .42), y: p.y + (i ? .16 : .26) } : null;
  }
}

/** Hands on top, push up, one foot after the other, stand. */
export function climb(o: Obstacle, way: Facing, lead: number, from: Start, heavy: number): Move {
  const { top, floor } = o, u = (x: number) => (x - o.edge) * way, sole = SIZE.foot.height, low = (y: number, least: number) => Math.max(top + y, floor + least);
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i];
    return i === lead
      ? { x: [[0, x0], [.28, x0], [.42, -.38], [.52, -.24], [.62, .17], [1, .17]], y: [[0, y0], [.28, y0], [.42, low(-.24, .2)], [.52, top + .17], [.62, top + sole], [1, top + sole]], sole: [[0, s0], [.28, -.35], [.42, -.7], [.52, -.3], [.62, 0], [1, 0]] }
      : { x: [[0, x0], [.38, x0], [.56, -.36], [.7, -.3], [.82, -.14], [.96, .32], [1, .32]], y: [[0, y0], [.2, y0], [.38, y0 + .09], [.56, low(-.56, .15)], [.7, low(-.16, .2)], [.82, top + .24], [.96, top + sole], [1, top + sole]], sole: [[0, s0], [.2, s0], [.38, -.8], [.56, -1], [.7, -1.1], [.82, -.7], [.96, 0], [1, 0]] };
  });
  return new Move(o, way, {
    seconds: (.9 + .5 * (top - floor)) * heavy, feet, hands: [.09, .17], grip: [0, .7], back: .5,
    x: [[0, u(from.pelvis.x)], [.16, -.42], [.34, -.4], [.46, -.38], [.56, -.28], [.72, .02], [.88, .2], [1, .27]],
    y: [[0, from.pelvis.y], [.16, floor + .88], [.34, clamp(top - .04, floor + .92, floor + 1.06)], [.46, low(.1, .96)], [.56, low(.24, .98)], [.72, top + .46], [.88, top + .8], [1, top + .92]],
    lean: [[0, from.lean], [.16, .25], [.34, .35], [.52, .5], [.72, .5], [.88, .25], [1, .08]],
  }, lead, 0);
}

type Moment = [at: number, x: number, y: number, sole: number];
/** From propped on straight arms to standing on top: one foot after the other. `D` = share of the time from propped to done. */
const mounting = (leads: boolean, top: number, D: (q: number) => number, sole: number): Moment[] => leads
  ? [[D(.22), -.34, top - .12, -.9], [D(.36), -.12, top + .2, -.4], [D(.5), .17, top + sole, 0], [1, .17, top + sole, 0]]
  : [[D(.42), -.32, top - .3, -1.1], [D(.66), -.16, top + .22, -.7], [D(.92), .32, top + sole, 0], [1, .32, top + sole, 0]];
const split = (keys: Moment[]): Path['feet'][number] => ({ x: keys.map(k => [k[0], k[1]]), y: keys.map(k => [k[0], k[2]]), sole: keys.map(k => [k[0], k[3]]) });

/**
 * Up something taller than can be climbed from the ground, after a drawn sheet of four poses: a foot high on the wall and a hand
 * against it; stretched out, that hand pushing down and the other reaching up; hanging tucked with the knees at the chest and
 * the feet on the wall; propped on straight arms over the edge, legs hanging. Then one foot after the other on top.
 * `speed` 0 = from standing.
 */
export function scale(o: Obstacle, way: Facing, lead: number, from: Start, speed: number, heavy: number): Move {
  const { top, floor } = o, u = (x: number) => (x - o.edge) * way, sole = SIZE.foot.height, u0 = u(from.pelvis.x), run = speed > 0;
  const tuck = Math.max(top - .81, floor + .74), high = Math.max(top - .97, floor + 1.12); // hips when hanging, and when the hand gets to the edge
  // All moments in seconds first.
  const off = run ? Math.max(.18, (-.56 - u0) / speed) : .3 * heavy, grab = off + .22 + .17 * (high - floor - 1.1);
  const hang = grab + .2, pull = hang + .1 * heavy, up = pull + .5 * heavy, prop = up + .14, end = prop + .78 * heavy;
  const T = (s: number) => s / end, D = (q: number) => T(prop + (end - prop) * q), mid = pull + (up - pull) * .5;
  const step = floor + (run ? .64 : .54), wall = -.1, rest = Math.max(tuck + .06, floor + .5);
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const leads = i === lead, x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i], on = rest - (leads ? 0 : .13);
    const keys: [number, number, number, number][] = leads
      ? [[0, x0, y0, s0], [T(off * .5), Math.min(-.3, Math.max(x0, u0 - .1)), Math.max(y0, floor + .3), -.3], [T(off), wall, step, 1], [T(off + (grab - off) * .45), wall, step, .7], [T(grab), wall - .1, Math.max(step, high - .84), -.3]]
      : [[0, x0, y0, s0], ...(run ? [[T(off * .55), Math.max(x0, u0 - .35), y0 + .03, -.5], [T(off), -.82, floor + .17, -.9]] : [[T(off), x0, y0 + .04, -.5]]) as [number, number, number, number][], [T(grab), -.42, high - .84, -1]];
    keys.push([T(hang), wall, on, .9], [T(mid), wall, on, .8], [T(up), leads ? -.2 : -.25, top - .62, -.6], [T(prop), leads ? -.21 : -.25, top - .56, -.9]);
    return split([...keys, ...mounting(leads, top, D, sole)]);
  });
  return new Move(o, way, {
    seconds: end, feet, hands: [.04, .1], grip: [T(off + .03), D(.5)], back: run ? 0 : T(pull), quick: true,
    push: { hand: lead, y: floor + 1.12 + .35 * (high - floor - 1.12), from: T(off * .5), until: T(grab + .06), fold: T(.05) },
    x: [[0, u0], [T(off), run ? -.56 : -.48], [T(grab), -.4], [T(hang), -.4], [T(pull), -.4], [T(mid), -.39], [T(up), -.2], [T(prop), -.18], [D(.25), -.15], [D(.5), .04], [D(.78), .2], [1, .27]],
    y: [[0, from.pelvis.y], [T(off), floor + (run ? 1 : .86)], [T(grab), high], [T(hang), tuck], [T(pull), tuck], [T(mid), Math.max(top - .42, tuck + .1)], [T(up), top + .25], [T(prop), top + .29], [D(.25), top + .36], [D(.5), top + .48], [D(.78), top + .8], [1, top + .92]],
    lean: [[0, from.lean], [T(off), .08], [T(grab), .02], [T(hang), -.17], [T(pull), -.14], [T(mid), .3], [T(up), .68], [T(prop), .76], [D(.5), .5], [D(.78), .25], [1, .08]],
  }, lead, 0);
}

/** A narrower obstacle is taken like one this wide: the body needs the room anyway. */
const NARROW = .7;
/** An obstacle longer than this is run across: the feet come down on it. */
const LONG = 1.5;
/** Where behind the edge a vault at this speed comes down: beyond the obstacle as far as it takes to fall. */
export const vaultLanding = (o: Obstacle, speed: number) => Math.max(o.width, NARROW) + Math.max(1, speed * .4 - .35) + (o.width > LONG ? .35 : 0);
/**
 * Without stopping, after a drawn sheet: dip, dive forward onto both hands, knees up to the chest between the arms,
 * then the legs shoot out in front, down on the feet and on. On something long the feet land instead,
 * run across it, still low, and jump off the far edge.
 */
export function vault(o: Obstacle, way: Facing, lead: number, from: Start, speed: number): Move {
  const { top, floor, beyond } = o, W = Math.max(o.width, NARROW), u = (x: number) => (x - o.edge) * way, u0 = u(from.pelvis.x), sole = SIZE.foot.height, reach = vaultLanding(o, speed) - W;
  // Getting up takes its time, however close it starts; from there on at full speed. `at` is when the hips are at x.
  const up = Math.max(.24, (-.2 - u0) / speed), total = up + (W + reach + .2) / speed, at = (x: number) => (up + (x + .2) / speed) / total, rise = up / total;
  if (W > LONG) return runAcross(o, way, lead, from, speed, W, reach, up, total);
  const dip = .2 * clamp((up - .24) / .2, 0, 1), tuck = clamp(W * .5, .4, .6), out = W - .02;
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const first = i === lead, x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i], late = first ? 0 : .06, back = first ? 0 : .12;
    return {
      x: [[0, x0], [rise * .4, first ? x0 : Math.max(x0, u0 - .2)], [rise, -.42 - back * 1.8], [at(-.03 + late), -.2 - back * .5], [at(.17 + late), .13], [at(tuck + late), tuck - .08], [at(out), out + .56 - back], [1, W + reach + .4 - back]],
      y: [[0, y0], [rise * .4, first ? y0 : Math.max(y0, floor + .2)], [rise, Math.max(top - .5, floor + .25) + back], [at(-.03 + late), top + .04], [at(.17 + late), top + .16], [at(tuck + late), top + .17], [at(out), top + .1], [1, beyond + (first ? sole : sole + .04)]],
      sole: [[0, s0], [rise * .4, -.5], [rise, -.9], [at(-.03 + late), -1.1], [at(.17 + late), -.8], [at(tuck + late), -.3], [at(out), .3], [1, first ? .12 : 0]],
    };
  });
  const near = [Math.min(.34, o.width * .5), Math.min(.42, o.width * .8)], done = .42;
  return new Move(o, way, {
    seconds: total, feet, hands: near, grip: [rise * .3, at(done)], back: 0, trail: true,
    x: [[0, u0], [rise, -.2], [at(.16), .16], [at(W), W], [1, W + reach]],
    y: [[0, from.pelvis.y], [rise * .42, from.pelvis.y - dip], [rise, Math.max(top + .28, floor + .95)], [at(.12), top + .42], [at(tuck), top + .44], [at(out), top + .33], [1, beyond + .85]],
    lean: [[0, from.lean], [rise * .42, .35 + dip], [rise, .84], [at(.12), 1], [at(tuck), .84], [at(out), .1], [1, -.1]],
  }, lead, speed).paced(1);
}

/** The long vault: hands on, a foot down between them and the far edge, as many running steps as fit, and a leap off the last one. */
function runAcross(o: Obstacle, way: Facing, lead: number, from: Start, speed: number, W: number, reach: number, up: number, total: number): Move {
  const { top, floor, beyond } = o, u = (x: number) => (x - o.edge) * way, u0 = u(from.pelvis.x), sole = SIZE.foot.height;
  const at = (x: number) => (up + (x + .2) / speed) / total, rise = up / total, dip = .2 * clamp((up - .24) / .2, 0, 1);
  const first = .52, last = W - .2, n = Math.max(1, Math.round((last - first) / .9)), step = (last - first) / n, off = last + .42; // where the hips are when the last foot leaves
  const front = n % 2 ? lead : 1 - lead; // the foot that does not push off goes ahead
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const leads = i === lead, x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i], late = leads ? 0 : .06, back = leads ? 0 : .12;
    const x: Key[] = [[0, x0], [rise * .4, leads ? x0 : Math.max(x0, u0 - .2)], [rise, -.42 - back * 1.8], [at(-.03 + late), -.2 - back * .5], [at(.17 + late), leads ? .2 : .08]];
    const y: Key[] = [[0, y0], [rise * .4, leads ? y0 : Math.max(y0, floor + .2)], [rise, Math.max(top - .5, floor + .25) + back], [at(-.03 + late), top + .04], [at(.17 + late), top + .16]];
    const pitch: Key[] = [[0, s0], [rise * .4, -.5], [rise, -.9], [at(-.03 + late), -1.1], [at(.17 + late), -.8]];
    const add = (hips: number, px: number, py: number, s: number) => { const t = at(hips); x.push([t, px]); y.push([t, py]); pitch.push([t, s]); };
    for (let k = leads ? 0 : 1; k <= n; k += 2) {
      const p = first + step * k, land = p - .14;
      if (k) add(land - step * .5, land - step * .5 + .02, top + .34, -.6); // knee through
      add(land, p, top + sole, .05); add(p + .2, p, top + sole, 0); add(p + .42, p + .07, top + sole + .1, -.7);
    }
    if (i === front) { add(last + .1, last + .3, top + .36, -.4); add(off + .1, off + .52, top + .3, .1); } else add(W + .62, W + .62, top - .02, -.5);
    x.push([1, W + reach + (i === front ? .4 : .24)]); y.push([1, beyond + sole + (i === front ? 0 : .05)]); pitch.push([1, i === front ? .12 : 0]);
    return { x, y, sole: pitch };
  });
  return new Move(o, way, {
    seconds: total, feet, hands: [.34, .42], grip: [rise * .3, at(.42)], back: 0, trail: true, swing: at(off),
    x: [[0, u0], [rise, -.2], [at(.16), .16], [at(W), W], [1, W + reach]],
    y: [[0, from.pelvis.y], [rise * .42, from.pelvis.y - dip], [rise, Math.max(top + .28, floor + .95)], [at(.12), top + .42], [at(first), top + .56], [at(first + step), top + .74], [at(off), top + .86], [at(W + .5), top + .84], [1, beyond + .85]],
    lean: [[0, from.lean], [rise * .42, .35 + dip], [rise, .84], [at(.12), 1], [at(first), .85], [at(first + step), .45], [at(off), .2], [1, -.02]],
  }, front, speed).paced(1);
}

/** How far behind the edge the first foot comes down when he takes it as a stair at this speed: going up, and going down. */
export const stairUp = (speed: number) => .22 + .05 * speed, stairDown = (speed: number) => .24 + .1 * speed;
/**
 * One high stair, up or down, without the hands and without stopping: a foot goes over the edge, the weight goes onto it, and the
 * other one comes after. It ends in the middle of that stride, over the first foot, and the gait carries on from there.
 * `o.floor` is where he comes from and `o.top` where he goes to, which may be lower.
 */
export function stair(o: Obstacle, way: Facing, lead: number, from: Start, speed: number, leave: number): Move {
  const { top, floor } = o, up = top > floor, u = (x: number) => (x - o.edge) * way, sole = SIZE.foot.height, u0 = u(from.pelvis.x), run = clamp((speed - 1.35) / 2.25, 0, 1), over = Math.max(top, floor);
  const L = up ? stairUp(speed) : stairDown(speed), end = L + .04, back = lerp(.33, .42, run), D = end - u0, total = Math.max(.34, D / (speed * lerp(up ? .82 : .9, up ? .9 : 1, run)));
  // The foot is down when the hips are so far behind it, but it needs its time to get there.
  const down = clamp((L - back - u0) / D, Math.min(.6, .2 / total), .66), off = Math.min(down + .1, .72), slow = leave <= 1.05;
  const feet = [0, 1].map((i): Path['feet'][number] => {
    const x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i], before = Math.min(x0 + .02, -.24);
    if (i === lead) return split(up
      ? [[0, x0, y0, s0], [down * .5, Math.max(before, -.3), Math.max(y0, lerp(floor, top, .8) + sole), -.35], [down * .78, L * .1 - .06, top + sole + .15, .1], [down, L, top + sole, .06], [Math.min(.98, down + .12), L, top + sole, 0], [1, L, top + sole, 0]]
      : [[0, x0, y0, s0], [down * .45, Math.max(x0, .06), Math.max(y0, floor + sole + .07), -.1], [down * .75, L * .8, lerp(top, floor, .45) + sole, -.3], [down, L, top + sole + .03, -.3], [Math.min(.98, down + .1), L, top + sole, 0], [1, L, top + sole, 0]]);
    const last: Moment = slow ? [1, L - .14, top + sole, 0] : [1, L - lerp(.1, .24, run), top + sole + lerp(.13, .3, run), lerp(-.45, -1, run)];
    return split(up
      ? [[0, x0, y0, s0], [down * .6, x0, y0 > floor + .12 ? floor + sole : y0, 0], [off, x0 + .03, floor + sole + .07, -.6], [lerp(off, 1, .42), Math.min(-.24, x0 + .12), top + .02, -.9], [lerp(off, 1, .72), Math.min(L - .3, -.06), over + sole + .16, -.8], last]
      : [[0, x0, y0, s0], [down * .6, x0, y0 > floor + .12 ? floor + sole : y0, 0], [off, x0 + .03, floor + sole + .06, -.6], [lerp(off, 1, .4), Math.max(x0 + .06, .02), over + sole + .13, -.7], [lerp(off, 1, .72), L * .5 + .04, lerp(top, floor, .62) + sole + .1, -.6], last]);
  });
  const high = lerp(.93, .9, run);
  return new Move(o, way, {
    seconds: total, feet, hands: [0, 0], grip: [0, 0], back: 0, swing: 2, light: true,
    x: [[-1, u0 - speed * total], [0, u0], [1, end], [2, end + speed * total]], // the pace he comes with and the one he leaves with
    y: up ? [[0, from.pelvis.y], [down, floor + high + .02], [lerp(down, 1, .5), lerp(floor, top, .55) + high], [1, top + high - .02]] : [[0, from.pelvis.y], [down * .4, Math.min(from.pelvis.y, floor + high - .06)], [down, top + high + .02], [lerp(down, 1, .5), top + high - .1], [1, top + high - .05]],
    lean: [[0, from.lean], [down, up ? Math.max(.26, from.lean) : Math.max(.04, from.lean * .7)], [lerp(down, 1, .5), up ? Math.max(.28, from.lean) : Math.max(.1, from.lean * .8)], [1, Math.max(.1, from.lean)]],
  }, lead, leave).paced(1);
}
