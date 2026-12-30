/** What makes a blow feel as heavy as it is: time nearly stops for a moment where it lands, the picture jolts, chips fly, and whatever moves fast tears lines behind it. */
import { clamp, lerp, type Vec } from '../../domain/math';
import type { Fight } from '../../physics/fight';
import type { Puppet } from '../../physics/puppet';
import { Smear, type Dash } from './smear';
import { uneven } from './uneven';

/** The push of a blow that is hardly felt, and of the hardest, N·s. */
const LIGHT = 20, HARD = 147;
/** How long time stands still for them, s, and how much of it goes on. */
const STOPS = [.02, .14], CREEPS = .04;
/** How far the hardest moves the picture, m; how fast it swings, and calms down. */
const JOLT = .1, SWINGS = 62, CALMS = 11;
/** The burst stays with the fist or foot for the first moment, then where that is, s. */
const STICKS = .05, SHOWS = .3;
/** How long a line behind a limb can get, s. */
const HANGS = .13, /** and behind whoever is hit or thrown, s; */ DRAGS = .1;
/** Of how many places a line is made. */
export const ALONG = 12;
/** From this weight on a blow that gets through is a great one: rings of air, lines all around, stones off the ground. */
const GREAT = .9, STONES = 12;
/** The heaviest blows throw this many chips; they fly for so long, s. */
const CHIPS = 5, FLIES = .5, PULL = 10.5;

export const weight = (push: number) => clamp((push - LIGHT) / (HARD - LIGHT), 0, 1);

/** A blow that has just landed, for the picture. */
export interface Mark { at: Vec; age: number; blocked: boolean; /** Which way it went, and how hard: 0 to 1. */ way: number; weight: number; seed: number; /** One of the hardest, that got through. */ great: boolean; /** Where the shove came from. */ from: Vec }
/** A line that a moving thing leaves: the newest place first, `w` wide there and pointed at its end. */
export interface Stroke { path: Vec[]; w: number; ink: boolean; /** Before the figures, not behind them. */ front?: boolean; /** In whose colour: the player, one to practise on, or the partner; `far`: where it is nearly gone. */ tone?: number; far?: boolean }
/** Where a body hit the ground. */
export interface Slam { at: Vec; age: number; hard: number; seed: number }
export interface Chip { at: Vec; v: Vec; r: number; turn: number; age: number }

/** The torn edge of a limb stays so long after it has landed, s. Whoever was hit keeps his until nothing of him is faster than that, m/s, after so long, s. */
const LASTS = .1, CALM = 1.6, SOON = .3;
/** On whoever is hit only what is faster than that gets a torn edge, m/s: the colour drawn out behind him says the rest. */
const REELING = 3.4;
/** A body that comes down that fast, m/s, shakes the ground like a blow of so many N·s for each m/s. */
const SLAMS = 3, SHAKES = 24;
/** What a blow drives out on the far side of whom it hits: so many torn outlines of him, made of so many dashes, for so long, s. */
const ECHOES = 3, DASHES = 17, GONE = .26;

const line = (a: Vec, b: Vec, w: number, ink: boolean): Stroke => ({ path: Array.from({ length: ALONG }, (_, k) => ({ x: lerp(a.x, b.x, k / (ALONG - 1)), y: lerp(a.y, b.y, k / (ALONG - 1)) })), w, ink, front: true });
/** The outlines of what was hit, torn into dashes that all fly the way of the blow, each further out and more broken than the last. */
function echoes(c: Vec, r: number, m: Mark): Stroke[] {
  const t = m.age / GONE; if (t >= 1) return []; const far = 1 - (1 - t) ** 3;
  return Array.from({ length: ECHOES }, (_, e) => Array.from({ length: DASHES - e * 4 }, (_, i) => {
    const n = DASHES - e * 4, a = lerp(-1.5, 1.5, (i + .25 + .5 * uneven(m.seed, i + e * 20)) / n), big = r * (1.06 + e * .16), x = c.x + m.way * (Math.cos(a) * big + (e * 1.1 + .1) * r * far * (.6 + .9 * m.weight)), y = c.y + Math.sin(a) * big, l = r * lerp(.4, .8, uneven(m.seed, i + e * 20 + 7)) * (1 - e * .22) * (.7 + .5 * m.weight);
    return line({ x: x + m.way * l * .4, y }, { x: x - m.way * l * .6, y: y - Math.sin(a) * l * .3 }, r * lerp(.17, .1, e / 2) * (1 - t * .8), true);
  })).flat();
}

/** The two sides of what moved: the outer end, and how far in it goes. */
interface Trace { out: Vec; in: Vec; age: number }
/** One strand: where across it lies (0 the outer end, 1 the inner), from which part of the time to which, how wide, m, and what: a clean black line along an edge, the limb's own colour, or that nearly gone. */
type Strand = readonly [across: number, from: number, to: number, w: number, what: 'line' | 'own' | 'far'];
const LIMB: readonly Strand[] = [[.06, 0, 1, .085, 'far'], [.24, 0, .74, .1, 'far'], [.42, 0, .9, .085, 'far'], [.6, 0, .55, .09, 'far'], [.04, 0, .62, .08, 'own'], [.2, 0, .44, .095, 'own'], [.36, 0, .56, .09, 'own'], [.54, 0, .32, .09, 'own'], [-.03, 0, 1, .022, 'line'], [.66, 0, .6, .016, 'line']];
const BODY: readonly Strand[] = [[.1, 0, 1, .09, 'far'], [.37, 0, .7, .1, 'far'], [.64, 0, .95, .1, 'far'], [.9, 0, .66, .09, 'far'], [.15, 0, .55, .1, 'own'], [.5, 0, .38, .12, 'own'], [.85, 0, .5, .1, 'own'], [-.02, 0, .95, .02, 'line'], [1.02, 0, .8, .02, 'line']];

/** The place it had at that age, between those that are known (newest last). */
function then(list: readonly Trace[], age: number, across: number): Vec {
  let i = list.length - 1; while (i > 0 && list[i].age < age) i--; const a = list[i], b = list[Math.min(i + 1, list.length - 1)], t = a.age === b.age ? 0 : clamp((a.age - age) / (a.age - b.age), 0, 1), of = (q: Trace) => ({ x: lerp(q.out.x, q.in.x, across), y: lerp(q.out.y, q.in.y, across) }), p = of(a), q = of(b);
  return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) };
}
function strands(list: readonly Trace[], of: readonly Strand[], long: number, seed: number, tone: number): Stroke[] {
  if (list.length < 3) return []; const oldest = Math.min(long, list[0].age), young = list[list.length - 1].age;
  return of.flatMap(([across, from, to, w, what], i) => {
    const a = Math.max(young, long * from), b = Math.min(oldest, long * to * lerp(.8, 1.15, uneven(seed, i))); if (b - a < long * .12) return [];
    const path = Array.from({ length: ALONG }, (_, k) => then(list, lerp(a, b, k / (ALONG - 1)), across)), far = Math.hypot(path[0].x - path[ALONG - 1].x, path[0].y - path[ALONG - 1].y); // hardly moved: no line
    return far < .07 ? [] : [{ path, w: w * clamp(far / .3, .3, 1), ink: what === 'line', tone, far: what === 'far' }];
  });
}

export class Impact {
  marks: (Mark & { by: Puppet; tip: Vec | null; who: Puppet; head: boolean })[] = []; chips: Chip[] = [];
  private landed = new Map<Puppet, number>();
  private stop = 0; private age = 9; private power = 0; private way = 1; private count = 0; private swept = new Map<Puppet, Trace[]>(); slams: Slam[] = []; private tones: Puppet[] = []; private dragged = new Map<Puppet, Trace[][]>(); private smears = new Map<Puppet, Smear>(); private reeling = new Map<Puppet, number>(); /** The torn edges of whatever is fast. */ dashes: Dash[] = [];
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
    this.chips = this.chips.filter(c => c.age < FLIES); for (const m of this.slams) m.age += dt; this.slams = this.slams.filter(m => m.age < SHOWS); this.tones = fight.all;
    for (const b of fight.blows) if (!b.age) {
      if (b.grabs) { this.reeling.set(b.who, 0); continue; } // he only takes hold of him
      const by = fight.all[b.by], tip = this.end(by), way = Math.sign(b.at.x - by.centre(0).x) || 1, k = weight(b.push), seed = ++this.count, at = { ...(tip ?? b.at) }; this.feel(b.push, way, b.blocked);
      this.marks.push({ at, age: 0, blocked: b.blocked, way, weight: k, seed, great: k > GREAT && !b.blocked, from: { x: by.centre(3).x, y: at.y }, by, tip, who: b.who, head: Math.abs(b.at.y - b.who.pose().head.y) < .24 }); this.landed.set(by, 0); this.reeling.set(b.who, 0);
      for (let i = 0; i < Math.round(CHIPS * k ** 1.5); i++) { const a = lerp(-.5, .8, uneven(seed, i + 40)), v = lerp(2, 6, uneven(seed, i + 60)) * (.6 + .4 * k); this.chips.push({ at: { ...at }, v: { x: Math.cos(a) * v * way, y: Math.sin(a) * v + .8 }, r: lerp(.018, .04, uneven(seed, i + 80)), turn: a, age: 0 }); }
      if (k > GREAT && !b.blocked) for (let i = 0; i < STONES; i++) { const x = b.who.centre(0).x + lerp(-1.3, 1.3, (i + uneven(seed, i)) / STONES), y = floor(x, at.y + .3); if (Number.isFinite(y)) this.chips.push({ at: { x, y: y + .04 }, v: { x: lerp(-1, 1, uneven(seed, i + 20)) + way, y: lerp(2, 4.2, uneven(seed, i + 30)) }, r: lerp(.02, .055, uneven(seed, i + 50) ** 2), turn: i, age: 0 }); }
      if (k > .6 && by.state === 'up' && by.brain.grounded) { const p = by.pose(), i = by.brain.fists.blow?.leg ? 1 - by.brain.fists.side : p.ankles[0].x * way < p.ankles[1].x * way ? 0 : 1; stirs(p.ankles[i].x, p.ankles[i].y, k); }
    }
    this.dashes = [];
    for (const q of fight.all) {
      const { fists } = q.brain, s = fists.blow, strikes = q.state === 'up' && !!s && !s.grabs && !s.both && (fists.doing === 'strike' || fists.doing === 'hold'), was = this.swept.get(q); if (!s || fists.doing === 'wind') this.landed.delete(q); if (!strikes && !was) continue;
      const list = (was ?? []).filter(p => (p.age += dt) < HANGS); if (strikes) { const p = q.pose(), i = fists.side; list.push(s!.leg ? { in: { ...p.knees[i] }, out: { ...p.ankles[i] }, age: 0 } : { in: { ...p.elbows[i] }, out: { ...p.hands[i] }, age: 0 }); }
      list.length ? this.swept.set(q, list) : this.swept.delete(q);
      const met = this.landed.get(q); if (met !== undefined) this.landed.set(q, met + dt);
      if (!strikes || met !== undefined && met > LASTS) continue; const { side } = fists; this.follow(q, dt); this.dashes.push(...this.smears.get(q)!.dashes((what, i) => i === side && what === (s!.leg ? 'legs' : 'arms'), undefined, this.tone(q)));
    }
    for (const [q, t] of this.reeling) { // all of him, until he has come to rest
      this.follow(q, dt); const m = this.smears.get(q)!; this.dashes.push(...m.dashes(undefined, REELING, this.tone(q), false)); if (t > SOON && m.fastest < CALM && (q.state !== 'down' || t > 3) || t > 5) this.reeling.delete(q); else this.reeling.set(q, t + dt);
      const { hit, x, y } = q.landed; if (q.state === 'down' && hit > SLAMS) { this.feel(hit * SHAKES, 0); stirs(x, y, clamp(hit / 7, 0, 1)); const c = q.centre(3); this.slams.push({ at: { x: c.x, y: floor(c.x, c.y + .3) }, age: 0, hard: clamp(hit / 7, 0, 1), seed: ++this.count }); }
      const p = q.pose(), ends: [Vec, Vec][] = [[{ x: p.head.x, y: p.head.y + .1 }, { x: p.head.x, y: p.head.y - .1 }], [p.spine[3], p.pelvis], [p.knees[0], p.ankles[0]], [p.knees[1], p.ankles[1]]], was = this.dragged.get(q) ?? ends.map(() => []);
      this.dragged.set(q, was.map((l, i) => [...l.filter(t => (t.age += dt) < DRAGS), { out: { ...ends[i][0] }, in: { ...ends[i][1] }, age: 0 }]));
    }
    for (const q of this.dragged.keys()) if (!this.reeling.has(q)) this.dragged.delete(q);
    for (const q of this.smears.keys()) if (!this.fresh.has(q)) this.smears.delete(q); this.fresh.clear();
  }
  private fresh = new Set<Puppet>();
  private follow(q: Puppet, dt: number) { if (this.fresh.has(q)) return; this.fresh.add(q); let m = this.smears.get(q); if (!m) this.smears.set(q, m = new Smear()); m.step(dt, q.pose()); }
  private tone(q: Puppet) { const i = this.tones.indexOf(q); return i === 0 ? 0 : i === this.tones.length - 1 ? 2 : 1; }
  /** The lines behind each striking foot or fist, and the outlines that fly out of who was hit. */
  get strokes(): Stroke[] {
    return [...this.marks.filter(m => !m.blocked && m.weight > .02).flatMap(m => { const p = m.who.pose(); return echoes(m.head ? p.head : { x: lerp(p.pelvis.x, p.head.x, .5), y: m.at.y }, m.head ? .13 : .17, m); }), ...[...this.swept].flatMap(([q, l]) => strands(l, LIMB, HANGS, 3, this.tone(q))), ...[...this.dragged].flatMap(([q, ls]) => ls.flatMap((l, i) => strands(l, BODY, DRAGS, i + 5, this.tone(q))))];
  }
}
