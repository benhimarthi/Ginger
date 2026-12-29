/**
 * Crawling. On hands and knees where there is room for it: a hand goes with the knee of the other side, and whatever carries stays where
 * it was put. Under something lower he is on his elbows and belly, pulling with one forearm after the other while the legs push. To turn
 * round he comes up on his knees; where there is no room for that he goes backwards.
 */
import { ARM, SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { blend, build, moved, resting, shapeOf, type Shape } from './figure';
import { RISE } from './roll';

/** Room above the ground it takes: on hands and knees, and flat. */
export const KNEELS = .88, LIES = .58;
/** Backs only: the limbs are placed one by one. */
const back = (rel: number[], head: number): Shape => ({ tilt: 0, rel, head, thigh: [0, 0], knee: [0, 0], foot: [0, 0], arm: [0, 0], elbow: [0, 0] });
const KNEES = back([3, 2, -4], -46), FLAT = back([-6, -8, -8], -4);
/** One round, in metres, and the share of it a limb stays on the ground. */
const STRIDE = [.5, .42], DUTY = .62;
/** Speeds, m/s: at a walk and in a hurry. */
const ON_KNEES = [.85, 1.55], ON_BELLY = [.45, .8];
const DOWN = .5, UP = .42, TURN = .56, SOLE = -150 * RAD;

export interface Want { move: number; hurry: number; /** Height of the lowest thing above him, from the ground. */ room: number; /** Room to go on: ahead and behind, in metres from the hips. */ ahead: number; behind: number; up: boolean; heavy: number }
/** Angles of the two halves of a limb from straight down, + = forward. */
type Bent = [number, number];
const between = (a: Bent, b: Bent, t: number): Bent => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

export class Creep {
  t = 0; v: number;
  /** 0 = on hands and knees, 1 = flat. */
  readonly low = new Spring();
  /** Getting up, 0 to 1, or -1. */
  rising = -1;
  private phase = 0; private go = 0; private turn = 0; private flipped = false;
  private from: Shape; private at: Vec; private start: { limbs: Bent[]; soles: number[]; lean: number }; private last: Pose; private end: Shape | null = null; private lift = 0; private y: number;
  constructor(pose: Pose, public x: number, v: number, private ground: Ground, readonly lead: number) {
    this.v = v; this.from = shapeOf(pose, lead); this.at = { x: pose.pelvis.x - x, y: pose.pelvis.y }; this.last = pose; this.y = pose.pelvis.y; this.start = this.read(pose);
  }
  get done() { return this.rising >= 1; }
  get turning() { return this.turn > 0; }
  /** Settled on the ground. */
  get down() { return this.t >= DOWN; }
  private read(p: Pose) {
    const f = p.facing, hang = (a: Vec, b: Vec) => Math.atan2((b.x - a.x) * f, a.y - b.y), pair = (a: Vec, b: Vec, c: Vec): Bent => [hang(a, b), hang(b, c)];
    return { limbs: [pair(p.hips[0], p.knees[0], p.ankles[0]), pair(p.hips[1], p.knees[1], p.ankles[1]), pair(p.shoulders[0], p.elbows[0], p.hands[0]), pair(p.shoulders[1], p.elbows[1], p.hands[1])], soles: [...p.soles], lean: hang(p.pelvis, { x: p.shoulders[0].x, y: 2 * p.pelvis.y - p.shoulders[0].y }) };
  }
  /** The ground as he feels it: a drop beside him does not pull him down. */
  private floor(x: number) { const here = this.ground(this.x), y = this.ground(x); return Math.abs(y - here) < .4 ? y : here; }

  step(dt: number, f: Facing, want: Want): Pose {
    this.t += dt; const { heavy } = want;
    if (this.rising >= 0) return this.getUp(dt, f);
    // Where to, and how low.
    const away = want.move * f < 0, tight = want.room < 1.5, flat = want.room < KNEELS; this.low.step(flat ? 1 : 0, 1.5, 1, dt); const h = clamp(this.low.x, 0, 1);
    if (away && !tight && !this.turn && this.down && h < .2 && Math.abs(this.v) < .5) { this.turn = dt; this.flipped = false; }
    const fits = !flat || h > .8 || want.ahead > 1.2, pace = lerp(lerp(ON_KNEES[0], ON_KNEES[1], want.hurry), lerp(ON_BELLY[0], ON_BELLY[1], want.hurry), h) / Math.sqrt(heavy) * (away ? .7 : 1);
    let to = this.turn || !this.down || !fits || away && !tight ? 0 : want.move * pace; if (to * f > 0) to = f * Math.min(Math.abs(to), Math.max(0, want.ahead - lerp(.82, .95, h)) * 5); else if (to) to = -f * Math.min(Math.abs(to), Math.max(0, want.behind - lerp(.6, 1.05, h)) * 5);
    this.v += clamp(to - this.v, -5 * dt, 5 * dt); this.x += this.v * dt;
    if (this.turn) { const was = this.turn; this.turn += dt; if (was < TURN / 2 && this.turn >= TURN / 2) this.flipped = true; if (this.turn >= TURN) this.turn = 0; }
    const stride = lerp(STRIDE[0], STRIDE[1], h); this.phase += this.v * f * dt / stride; this.go += clamp(Math.min(1, Math.abs(this.v) * 5) - this.go, -5 * dt, 5 * dt);
    const p = this.crawl(f, h, stride, want.room); this.last = p; return p;
  }
  /** True once, in the middle of turning round: everything is to be mirrored. */
  get mirror() { const m = this.flipped; this.flipped = false; return m; }

  private crawl(f: Facing, h: number, stride: number, room: number): Pose {
    const { x, go } = this, k = smooth(this.t / DOWN), tall = this.turn ? Math.sin(Math.PI * this.turn / TURN) ** 1.2 : 0;
    /** Where a limb is in its round: metres ahead of its place, and how far lifted. */
    const round = (off: number) => { const q = ((this.phase + off) % 1 + 1) % 1; if (q < DUTY) return [stride * (DUTY / 2 - q), 0]; const u = (q - DUTY) / (1 - DUTY); return [stride * DUTY * (smooth(u) - .5), Math.sin(Math.PI * u) * go]; };
    const legs = [0, 1].map(i => { const [d, up] = round(i ? 0 : .5), a = Math.asin(clamp(d / SIZE.thigh, -1, 1)); return { up, bent: between([a + up * .1, -Math.PI / 2 - .02 - up * .05], [(-76 + up * 9) * RAD, (-88 - up * 24) * RAD], h) }; });
    const arms = [0, 1].map(i => round(i ? .5 : 0));
    // The hips rest on whatever is lowest; the shoulders on hands or elbows.
    const need = (l: { bent: Bent }) => { const kx = x + f * Math.sin(l.bent[0]) * SIZE.thigh, ax = kx + f * Math.sin(l.bent[1]) * SIZE.shin, ky = Math.cos(l.bent[0]) * SIZE.thigh; return Math.max(this.floor(kx) + .06 + ky, this.floor(ax) + .07 + ky + Math.cos(l.bent[1]) * SIZE.shin); };
    const hip = Math.max(this.floor(x) + .13, ...legs.map(need)), sway = Math.sin(2 * Math.PI * this.phase * 2) * go;
    const shape = blend(this.from, blend({ ...KNEES, rel: KNEES.rel.map(a => a + sway * 1.5), head: KNEES.head + 22 * clamp((1.05 - room) / .17, 0, 1) }, FLAT, h), k); shape.tilt = 0;
    const own = build(shape, 0, 0, f), sh = mix(own.shoulders[0], own.shoulders[1], .5), long = Math.hypot(sh.x, sh.y), slant = Math.atan2(sh.x * f, sh.y);
    const high = lerp(.565, .335, h) + sway * .008, level = Math.acos(clamp((this.floor(x + f * long) + high - hip) / long, -.5, .95)), lean = lerp(this.start.lean, lerp(level, .12, tall), k);
    const py = lerp(this.at.y, hip, k); this.y = py;
    const p = moved(build(shape, 0, lean - slant, f), x + this.at.x * (1 - k), py), s = p.shoulders[0];
    legs.forEach((l, i) => {
      const [a, b] = between(this.start.limbs[i], l.bent, k), hipAt = p.hips[i]; p.knees[i] = { x: hipAt.x + f * Math.sin(a) * SIZE.thigh, y: hipAt.y - Math.cos(a) * SIZE.thigh }; p.ankles[i] = { x: p.knees[i].x + f * Math.sin(b) * SIZE.shin, y: p.knees[i].y - Math.cos(b) * SIZE.shin };
      p.soles[i] = lerp(this.start.soles[i], SOLE + l.up * .2, k);
    });
    arms.forEach(([d, up], i) => {
      const hx = s.x + f * (.06 + d), dx = .06 + d, dy = s.y - (this.floor(hx) + .035 + up * .08), r = clamp(Math.hypot(dx, dy), .1, ARM * .999), to = Math.atan2(dx, dy), knees: Bent = [0, 0];
      knees[0] = to - Math.acos(clamp((SIZE.upper ** 2 + r * r - SIZE.fore ** 2) / (2 * SIZE.upper * r), -1, 1)); knees[1] = Math.atan2(dx * r / Math.hypot(dx, dy) - Math.sin(knees[0]) * SIZE.upper, dy * r / Math.hypot(dx, dy) - Math.cos(knees[0]) * SIZE.upper);
      const e = Math.asin(clamp((.09 + d) / SIZE.upper, -1, 1)), elbows: Bent = [e + up * .5, Math.PI / 2 - .04 + up * .12];
      const [a, b] = between(this.start.limbs[2 + i], between(between(knees, elbows, h), [.25, .75], tall), smooth(this.t / DOWN * 1.15));
      p.elbows[i] = { x: s.x + f * Math.sin(a) * SIZE.upper, y: s.y - Math.cos(a) * SIZE.upper }; p.hands[i] = { x: p.elbows[i].x + f * Math.sin(b) * SIZE.fore, y: p.elbows[i].y - Math.cos(b) * SIZE.fore };
    });
    if (k >= 1) return p;
    const over = Math.max(0, ...p.knees.map(v => this.floor(v.x) + .06 - v.y), ...p.ankles.map(v => this.floor(v.x) + .07 - v.y), ...p.hands.map(v => this.floor(v.x) + .03 - v.y)); return moved(p, 0, over); // on the way down nothing goes into the ground
  }
  /** Up over one foot, as out of a roll. */
  rise() { if (this.rising >= 0) return; this.rising = 0; this.end = shapeOf(this.last, this.lead); this.lift = this.last.pelvis.x - this.x; this.y = this.last.pelvis.y; }
  private getUp(dt: number, f: Facing): Pose {
    this.rising = Math.min(1, this.rising + dt / UP); this.v *= Math.exp(-dt * 3); this.x += this.v * dt;
    const q = smooth(this.rising), p = build(blend(this.end!, RISE, q), this.lead, 0, f), px = this.x + this.lift * (1 - q), want = resting(p, px, u => this.floor(u)); this.y = clamp(want, this.y - 6 * dt, this.y + 5 * dt);
    return moved(p, px, this.y);
  }
}
