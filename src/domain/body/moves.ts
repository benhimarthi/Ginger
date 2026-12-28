/**
 * Getting over an obstacle with the hands on it: climbing at a walk, vaulting at a run.
 * Only the paths are written down here, measured from the edge; the limbs get there by IK.
 */
import { SIZE } from '../anatomy';
import { clamp, type Facing, type Vec } from '../math';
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
interface Path { seconds: number; x: Key[]; y: Key[]; lean: Key[]; feet: { x: Key[]; y: Key[]; sole: Key[] }[]; /** How far in the hands hold on, and from when to when. */ hands: number[]; grip: [number, number]; /** Until here it can still go back. */ back: number; /** The hands have to be there in no time. */ quick?: boolean; /** From letting go until here the arms swing against the legs. */ swing?: number; /** Afterwards the arms trail behind. */ trail?: boolean }

export class Move {
  t = 0;
  constructor(private o: Obstacle, private way: Facing, private path: Path, readonly lead: number, /** Speed to go on with. */ readonly leave: number) {}
  get quick() { return this.path.quick; }
  get seconds() { return this.path.seconds; }
  step(dt: number, back: boolean) { this.t = clamp(this.t + (back && this.t < this.path.back ? -1 : 1) * dt / this.path.seconds, 0, 1); }
  get done() { return this.t >= 1; }
  private at(x: Key[], y: Key[]): Vec { return { x: this.o.edge + this.way * curve(x, this.t), y: curve(y, this.t) }; }
  get pelvis() { return this.at(this.path.x, this.path.y); }
  get lean() { return curve(this.path.lean, this.t); }
  get ankles() { return this.path.feet.map(f => this.at(f.x, f.y)); }
  get soles() { return this.path.feet.map(f => curve(f.sole, this.t)); }
  /** Where a hand holds on, while it does. */
  hand(i: number): Vec | null {
    const { grip, hands, swing = 0, trail } = this.path, t = this.t, on = (x: number): Vec => ({ x: this.o.edge + this.way * x, y: this.o.top + .035 });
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

/**
 * Up something taller than can be climbed from the ground: jump up to the edge, or run at it and take two steps up the wall,
 * hang on by the hands, pull up with the feet on the wall, then over the edge as in a climb. `speed` 0 = from standing.
 */
export function scale(o: Obstacle, way: Facing, lead: number, from: Start, speed: number, heavy: number): Move {
  const { top, floor } = o, u = (x: number) => (x - o.edge) * way, sole = SIZE.foot.height, u0 = u(from.pelvis.x), run = speed > 0;
  // Hanging by nearly straight arms, or already higher than that when standing.
  const hang = Math.max(top - .97, floor + .9), rise = hang - floor, low = (y: number) => Math.max(y, floor + sole);
  // All moments in seconds first.
  const off = run ? Math.max(.16, (-.56 - u0) / speed) : .24 * heavy;                       // at the wall, or crouched to jump
  const grab = off + (run ? .16 + .2 * Math.max(0, rise - 1.1) : .16 + .22 * (rise - .7));  // hands on the edge
  const pull = grab + .14 * heavy, up = pull + .62 * heavy, end = up + .85 * heavy, T = (s: number) => s / end, D = (q: number) => T(up + (end - up) * q);
  const first = Math.min(floor + .62, hang - .42), feet = [0, 1].map((i): Path['feet'][number] => {
    const leads = i === lead, x0 = u(from.ankles[i].x), y0 = from.ankles[i].y, s0 = from.soles[i], wall = -.1;
    // The way up to the edge: first foot low on the wall, second one above it; or both off the ground together.
    const approach: { x: Key[]; y: Key[]; sole: Key[] } = run
      ? leads
        ? { x: [[0, x0], [T(off), wall], [T(off + (grab - off) * .7), wall - .02]], y: [[0, y0], [T(off), low(first)], [T(off + (grab - off) * .7), low(first + .02)]], sole: [[0, s0], [T(off), 1.1], [T(off + (grab - off) * .7), .7]] }
        : { x: [[0, x0], [T(off * .55), Math.max(x0, u0 - .35)], [T(off), -.6], [T(off + (grab - off) * .7), wall - .05]], y: [[0, y0], [T(off * .55), y0 + .04], [T(off), low(floor + .28)], [T(off + (grab - off) * .7), low(hang - .5)]], sole: [[0, s0], [T(off * .55), -.7], [T(off), -.8], [T(off + (grab - off) * .7), .6]] }
      : { x: [[0, x0], [T(off), x0], [T(off + .1), x0 + .02]], y: [[0, y0], [T(off), y0], [T(off + .1), y0 + .1]], sole: [[0, s0], [T(off), s0], [T(off + .1), -.75]] };
    const mid = (pull + up) / 2;
    const over: { x: Key[]; y: Key[]; sole: Key[] } = leads
      ? { x: [[T(pull), wall], [T(mid), wall - .02], [T(up), -.34], [D(.16), -.2], [D(.36), .17], [1, .17]], y: [[T(pull), low(hang - .55)], [T(mid), low(top - .92)], [T(up), low(top - .3)], [D(.16), top + .17], [D(.36), top + sole], [1, top + sole]], sole: [[T(pull), 1], [T(mid), 1], [T(up), -.3], [D(.16), -.3], [D(.36), 0], [1, 0]] }
      : { x: [[T(pull), wall], [T(mid), wall - .02], [T(up), -.2], [D(.44), -.3], [D(.66), -.14], [D(.92), .32], [1, .32]], y: [[T(pull), low(hang - .76)], [T(mid), low(top - 1.2)], [T(up), low(top - .62)], [D(.44), top - .16], [D(.66), top + .24], [D(.92), top + sole], [1, top + sole]], sole: [[T(pull), .8], [T(mid), 1], [T(up), .3], [D(.44), -1.1], [D(.66), -.7], [D(.92), 0], [1, 0]] };
    return { x: [...approach.x, ...over.x], y: [...approach.y, ...over.y], sole: [...approach.sole, ...over.sole] };
  });
  return new Move(o, way, {
    seconds: end, feet, hands: [.06, .13], grip: [T(run ? off * .5 : off), D(.5)], back: run ? 0 : T(pull), quick: true,
    x: [[0, u0], [T(off), run ? -.56 : -.46], [T(grab), -.44], [T(pull), -.45], [T((pull + up) / 2), -.44], [T(up), -.38], [D(.18), -.28], [D(.48), .02], [D(.78), .2], [1, .27]],
    y: [[0, from.pelvis.y], [T(off), run ? Math.min(floor + 1.08, hang) : floor + .74], [T(grab), hang + .02], [T(pull), hang], [T((pull + up) / 2), Math.max(top - .5, hang + .05)], [T(up), top + .08], [D(.18), top + .24], [D(.48), top + .46], [D(.78), top + .8], [1, top + .92]],
    lean: [[0, from.lean], [T(off), run ? .1 : .4], [T(grab), .22], [T(pull), .3], [T((pull + up) / 2), .35], [T(up), .5], [D(.48), .5], [D(.78), .25], [1, .08]],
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
  }, lead, speed);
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
  }, front, speed);
}
