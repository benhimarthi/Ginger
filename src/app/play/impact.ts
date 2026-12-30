/** What makes a blow feel as heavy as it is: time nearly stops for a moment where it lands, the picture jolts, chips fly, and whatever moves fast tears lines behind it. */
import { clamp, lerp, type Vec } from '../../domain/math';
import type { Fight } from '../../physics/fight';
import type { Puppet } from '../../physics/puppet';

/** The push of a blow that is hardly felt, and of the hardest, N·s. */
const LIGHT = 20, HARD = 147;
/** How long time stands still for them, s, and how much of it goes on. */
const STOPS = [.02, .14], CREEPS = .04;
/** How far the hardest moves the picture, m; how fast it swings, and calms down. */
const JOLT = .1, SWINGS = 62, CALMS = 11;
/** The burst stays with the fist or foot for the first moment, then where that is, s. */
const STICKS = .05, SHOWS = .3;
/** How long a line behind a limb can get, s, and behind whoever was hit; how long he leaves them, s, and from what speed on, m/s. */
const HANGS = .13, DRAGS = .1, REELS = .3, FAST = 1.6;
/** Of how many places a line is made. */
export const ALONG = 12;
/** The heaviest blows throw this many chips; they fly for so long, s. */
const CHIPS = 9, FLIES = .5, PULL = 10.5;

export const weight = (push: number) => clamp((push - LIGHT) / (HARD - LIGHT), 0, 1);
/** Always the same uneven number, 0 to 1, for the same two. */
export const uneven = (seed: number, i: number) => { const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return x - Math.floor(x); };

/** A blow that has just landed, for the picture. */
export interface Mark { at: Vec; age: number; blocked: boolean; /** Which way it went, and how hard: 0 to 1. */ way: number; weight: number; seed: number }
/** A line that a moving thing leaves: the newest place first, `w` wide there and pointed at its end. */
export interface Stroke { path: Vec[]; w: number; ink: boolean; /** Before the figures, not behind them. */ front?: boolean }
export interface Chip { at: Vec; v: Vec; r: number; turn: number; age: number }

/** The limb that strikes turns into this many brush strokes, drawn anew so often, s, until so long after it has landed, s. */
const BRUSHES = 13, REDRAWN = .03, LASTS = .09;
/** What a blow drives out on the far side of whom it hits: so many torn outlines of him, made of so many dashes, for so long, s. */
const ECHOES = 3, DASHES = 9, GONE = .26;

const line = (a: Vec, b: Vec, w: number, ink: boolean): Stroke => ({ path: Array.from({ length: ALONG }, (_, k) => ({ x: lerp(a.x, b.x, k / (ALONG - 1)), y: lerp(a.y, b.y, k / (ALONG - 1)) })), w, ink, front: true });
/** A limb torn into strokes: close together at the fist or foot, spread out at the root, most to the side it came from. */
function brushed(root: Vec, joint: Vec, tip: Vec, side: number, wide: number, seed: number, much: number): Stroke[] {
  const l = Math.hypot(tip.x - root.x, tip.y - root.y) || 1, nx = -(tip.y - root.y) / l * side, ny = (tip.x - root.x) / l * side;
  const at = (t: number, off: number): Vec => { const u = 1 - t, bow = 2 * u * t, c = { x: joint.x * 2 - (root.x + tip.x) / 2, y: joint.y * 2 - (root.y + tip.y) / 2 }, o = off * lerp(wide, wide * .3, t); return { x: u * u * root.x + bow * lerp((root.x + tip.x) / 2, c.x, .6) + t * t * tip.x + nx * o, y: u * u * root.y + bow * lerp((root.y + tip.y) / 2, c.y, .6) + t * t * tip.y + ny * o }; };
  return Array.from({ length: Math.round(BRUSHES * much) }, (_, i) => { const off = lerp(-.55, 1.5, uneven(seed, i)), b = lerp(.45, 1.02, uneven(seed, i + 30)), a = b - lerp(.25, .6, uneven(seed, i + 60)); return { path: Array.from({ length: ALONG }, (_, k) => at(lerp(b, Math.max(-.05, a), k / (ALONG - 1)), off)), w: wide * lerp(.2, .5, uneven(seed, i + 90)), ink: i % 4 !== 3, front: true }; });
}
/** The outlines of what was hit, torn into dashes that all fly the way of the blow, each further out and more broken than the last. */
function echoes(c: Vec, r: number, m: Mark): Stroke[] {
  const t = m.age / GONE; if (t >= 1) return []; const far = 1 - (1 - t) ** 3;
  return Array.from({ length: ECHOES }, (_, e) => Array.from({ length: DASHES - e * 2 }, (_, i) => {
    const n = DASHES - e * 2, a = lerp(-1.35, 1.35, (i + uneven(m.seed, i + e * 20)) / n), big = r * (1.05 + e * .3), x = c.x + m.way * (Math.cos(a) * big + (e * .85 + .15) * r * 1.5 * far * (.5 + m.weight)), y = c.y + Math.sin(a) * big, l = r * lerp(.35, 1, uneven(m.seed, i + e * 20 + 7)) * (1 - e * .2) * (.6 + .6 * m.weight);
    return line({ x: x + m.way * l * .4, y }, { x: x - m.way * l * .6, y: y - Math.sin(a) * l * .15 }, r * lerp(.34, .16, e / 2) * (1 - t * .8), true);
  })).flat();
}

/** The two sides of what moved: the outer end, and how far in it goes. */
interface Trace { out: Vec; in: Vec; age: number }
/** One strand: where across it lies (0 the outer end, 1 the inner), from which part of the time to which, how wide, m, and black or pale. */
type Strand = readonly [across: number, from: number, to: number, w: number, ink: boolean];
const LIMB: readonly Strand[] = [[.1, 0, 1, .1, false], [.26, 0, .8, .1, false], [.42, 0, .55, .08, false], [0, .04, .95, .028, true], [.09, .3, .8, .018, true], [.18, .1, .62, .024, true], [.33, .22, .7, .018, true], [.46, .06, .42, .02, true]];
const BODY: readonly Strand[] = [[0, .1, 1, .024, true], [.22, .3, .8, .018, true], [.45, .1, .7, .026, true], [.7, .25, .95, .018, true], [1, .1, .75, .024, true]];

/** The place it had at that age, between those that are known (newest last). */
function then(list: readonly Trace[], age: number, across: number): Vec {
  let i = list.length - 1; while (i > 0 && list[i].age < age) i--; const a = list[i], b = list[Math.min(i + 1, list.length - 1)], t = a.age === b.age ? 0 : clamp((a.age - age) / (a.age - b.age), 0, 1), of = (q: Trace) => ({ x: lerp(q.out.x, q.in.x, across), y: lerp(q.out.y, q.in.y, across) }), p = of(a), q = of(b);
  return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) };
}
function strands(list: readonly Trace[], of: readonly Strand[], long: number, seed: number): Stroke[] {
  if (list.length < 3) return []; const oldest = Math.min(long, list[0].age), young = list[list.length - 1].age;
  return of.flatMap(([across, from, to, w, ink], i) => {
    const a = Math.max(young, long * from), b = Math.min(oldest, long * to * lerp(.8, 1.15, uneven(seed, i))); if (b - a < long * .12) return [];
    const path = Array.from({ length: ALONG }, (_, k) => then(list, lerp(a, b, k / (ALONG - 1)), across)), far = Math.hypot(path[0].x - path[ALONG - 1].x, path[0].y - path[ALONG - 1].y); // hardly moved: no line
    return far < .07 ? [] : [{ path, w: w * clamp(far / .3, .3, 1), ink }];
  });
}

export class Impact {
  marks: (Mark & { by: Puppet; tip: Vec | null; who: Puppet; head: boolean })[] = []; chips: Chip[] = [];
  private time = 0; private brushes: Stroke[] = []; private landed = new Map<Puppet, number>();
  private stop = 0; private age = 9; private power = 0; private way = 1; private count = 0; private swept = new Map<Puppet, Trace[]>(); private reeling = new Map<Puppet, { left: number; parts: Trace[][] }>();
  /** A blow has landed. */
  feel(push: number, way: number, blocked = false) {
    const k = weight(push) * (blocked ? .75 : 1); if (k <= 0) return;
    this.stop = Math.max(this.stop, lerp(STOPS[0], STOPS[1], k)); this.power = Math.max(k, this.power * Math.exp(-CALMS * this.age)); this.age = 0; this.way = way;
  }
  /** Of so many seconds, how many go on in the game. */
  pass(real: number) { this.age += real; const held = Math.min(real, this.stop); this.stop -= held; return real - held * (1 - CREEPS); }
  /** Where the picture is off its place. */
  get jolt(): Vec { const a = this.power ** 2 * JOLT * Math.exp(-CALMS * this.age); return a < .001 ? { x: 0, y: 0 } : { x: this.way * a * Math.cos(this.age * SWINGS), y: -a * .5 * Math.sin(this.age * SWINGS * 1.3) }; }
  /** The fist or the sole that strikes. */
  private end(q: Puppet): Vec | null { const { fists } = q.brain, s = fists.blow; if (!s || s.sweeps || s.knee || s.grabs) return null; const p = q.pose(), e = (s.leg ? p.ankles : p.hands)[fists.side]; return { ...e }; }
  /** After each step of the game. `floor`: the ground there. `stirs`: a hard blow stirs up the ground under who gave it. */
  step(dt: number, fight: Fight, floor: (x: number, y: number) => number = () => -Infinity, stirs: (x: number, y: number, hard: number) => void = () => {}) {
    for (const m of this.marks) { m.age += dt; const { fists } = m.by.brain, tip = m.age < STICKS && (fists.doing === 'strike' || fists.doing === 'hold') ? this.end(m.by) : null; if (tip && m.tip) { m.at.x += tip.x - m.tip.x; m.at.y += tip.y - m.tip.y; } m.tip = tip; }
    this.marks = this.marks.filter(m => m.age < SHOWS);
    for (const c of this.chips) { c.age += dt; c.v.y -= PULL * dt; c.at.x += c.v.x * dt; c.at.y += c.v.y * dt; c.turn += c.v.x * dt * 3; const y = floor(c.at.x, c.at.y + .3); if (c.at.y < y + c.r * .5) { c.at.y = y + c.r * .5; c.v.y *= -.3; c.v.x *= .5; } }
    this.chips = this.chips.filter(c => c.age < FLIES);
    for (const b of fight.blows) if (!b.age) {
      const by = fight.all[b.by], tip = this.end(by), way = Math.sign(b.at.x - by.centre(0).x) || 1, k = weight(b.push), seed = ++this.count, at = { ...(tip ?? b.at) }; this.feel(b.push, way, b.blocked);
      this.marks.push({ at, age: 0, blocked: b.blocked, way, weight: k, seed, by, tip, who: b.who, head: Math.abs(b.at.y - b.who.pose().head.y) < .24 }); this.landed.set(by, 0); this.reeling.set(b.who, { left: REELS, parts: [[], [], []] });
      for (let i = 0; i < Math.round(CHIPS * k ** 1.5); i++) { const a = lerp(-.5, .8, uneven(seed, i + 40)), v = lerp(2, 6, uneven(seed, i + 60)) * (.6 + .4 * k); this.chips.push({ at: { ...at }, v: { x: Math.cos(a) * v * way, y: Math.sin(a) * v + .8 }, r: lerp(.018, .04, uneven(seed, i + 80)), turn: a, age: 0 }); }
      if (k > .6 && by.state === 'up' && by.brain.grounded) { const p = by.pose(), i = by.brain.fists.blow?.leg ? 1 - by.brain.fists.side : p.ankles[0].x * way < p.ankles[1].x * way ? 0 : 1; stirs(p.ankles[i].x, p.ankles[i].y, k); }
    }
    this.time += dt; this.brushes = [];
    for (const q of fight.all) {
      const { fists } = q.brain, s = fists.blow, strikes = q.state === 'up' && !!s && !s.grabs && !s.both && (fists.doing === 'strike' || fists.doing === 'hold'), was = this.swept.get(q); if (!s || fists.doing === 'wind') this.landed.delete(q); if (!strikes && !was) continue;
      const list = (was ?? []).filter(p => (p.age += dt) < HANGS); if (strikes) { const p = q.pose(), i = fists.side; list.push(s!.leg ? { in: { ...p.knees[i] }, out: { ...p.ankles[i] }, age: 0 } : { in: { ...p.elbows[i] }, out: { ...p.hands[i] }, age: 0 }); }
      const met = this.landed.get(q); if (met !== undefined) this.landed.set(q, met + dt);
      if (strikes && !s!.sweeps && (met === undefined ? fists.doing === 'strike' && fists.part > .3 : met < LASTS)) { const p = q.pose(), i = fists.side, [root, joint, tip] = s!.leg ? [p.hips[i], p.knees[i], p.ankles[i]] : [p.shoulders[i], p.elbows[i], p.hands[i]]; this.brushes.push(...brushed(root, joint, tip, -q.brain.facing, s!.leg ? .13 : .095, Math.floor(this.time / REDRAWN) + 1, met === undefined ? 1 : 1 - met / LASTS * .6)); }
      list.length ? this.swept.set(q, list) : this.swept.delete(q);
    }
    for (const [q, r] of this.reeling) { // his head, his back and his hips
      const p = q.pose(), ends: [Vec, Vec][] = [[{ x: p.head.x, y: p.head.y + .1 }, { x: p.head.x, y: p.head.y - .1 }], [p.shoulders[0], p.elbows[0]], [p.pelvis, p.knees[1]]]; let any = false; r.left -= dt;
      r.parts = r.parts.map((list, i) => { const l = list.filter(t => (t.age += dt) < DRAGS), now = ends[i], last = l.at(-1); if (r.left > 0 && (!last || Math.hypot(now[0].x - last.out.x, now[0].y - last.out.y) > FAST * dt || l.length < 2)) l.push({ out: { ...now[0] }, in: { ...now[1] }, age: 0 }); any ||= l.length > 0; return l; });
      if (!any && r.left <= 0) this.reeling.delete(q);
    }
  }
  /** The lines behind each striking foot or fist, and behind who was hit. */
  get strokes(): Stroke[] {
    return [...this.brushes, ...this.marks.filter(m => !m.blocked && m.weight > .02).flatMap(m => { const p = m.who.pose(); return echoes(m.head ? p.head : { x: lerp(p.pelvis.x, p.head.x, .5), y: m.at.y }, m.head ? .13 : .17, m); }), ...[...this.swept.values()].flatMap(l => strands(l, LIMB, HANGS, 3)), ...[...this.reeling.values()].flatMap(r => r.parts.flatMap((l, i) => strands(l, BODY, DRAGS, i + 5)))];
  }
}
