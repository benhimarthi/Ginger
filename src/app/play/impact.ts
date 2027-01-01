/** What makes a blow feel as heavy as it is: time nearly stops for a moment where it lands, the picture jolts, chips fly, and whatever moves fast tears lines behind it. */
import { clamp, lerp, type Vec } from '../../domain/math';
import { SIZE } from '../../domain/anatomy';
import type { Pose } from '../../domain/pose';
import type { Fight } from '../../physics/fight';
import type { Puppet } from '../../physics/puppet';
import type { Outcome } from '../../render/ticks';
import { Smear, type Dash } from './smear';
import { uneven } from './uneven';

/** The push of a blow that is hardly felt, and of the hardest, N·s. */
const LIGHT = 20, HARD = 147;
/** How long time stands still for them, s, and how much of it goes on. */
const STOPS = [.02, .14], CREEPS = .04;
/** How far the hardest moves the picture, m; how fast it swings, and calms down. */
const JOLT = .1, SWINGS = 62, CALMS = 11;
/** The burst stays with the fist or foot for the first moment, then where that is, s. */
const STICKS = .05, SHOWS = .45;
/** Whoever is hit turns pale for so long, s: a little for a light blow, much for a hard one. */
const SQUEEZES = .11, PALES = .09, PALE = [.25, .55];
/** How long a line behind a limb can get, s. */
const HANGS = .13, /** and behind whoever is hit or thrown, s; */ DRAGS = .1;
/** Of how many places a line is made. */
export const ALONG = 12;
/** From this weight on a blow that gets through is a great one: rings of air, lines all around, stones off the ground. */
const GREAT = .9, STONES = 12;
/** The heaviest blows throw this many chips; they fly for so long, s. */
const CHIPS = 5, FLIES = .5, PULL = 10.5;

/** A blow at nothing counts as a miss only if somebody is that near, m. */
const NEARBY = 3.5;

export const weight = (push: number) => clamp((push - LIGHT) / (HARD - LIGHT), 0, 1);

/** A blow that has just landed, for the picture. */
export interface Mark { at: Vec; age: number; blocked: boolean; /** Which way it went, and how hard: 0 to 1. */ way: number; weight: number; seed: number; /** One of the hardest, that got through. */ great: boolean; /** Where the shove came from. */ from: Vec }
/** A line that a moving thing leaves: the newest place first, `w` wide. */
export interface Stroke { path: Vec[]; w: number }
/** Where a body hit the ground. */
export interface Slam { at: Vec; age: number; hard: number; seed: number }
export interface Chip { at: Vec; v: Vec; r: number; turn: number; age: number }

/** The torn edge of a limb stays so long after it has landed, s. Whoever was hit keeps his until nothing of him is faster than that, m/s, after so long, s. */
const LASTS = .1, CALM = 1.6, SOON = .3;
/** On whoever is hit only what is faster than that gets a torn edge, m/s: the colour drawn out behind him says the rest. */
const REELING = 3.4;
/** A body that comes down that fast, m/s, shakes the ground like a blow of so many N·s for each m/s. */
const SLAMS = 3, SHAKES = 24;

/** What a blow drives out on the far side of a head or a body: so many fine straight lines, packed like hair, for so long, s; how long the longest are, m. */
const HAIRS = 40, STAYS = .2, LENGTH = [.1, .3];
function hairs(m: Mark, head: boolean, p: Pose): Dash[] {
  const t = m.age / STAYS; if (t >= 1) return []; const c = head ? p.head : { x: lerp(p.pelvis.x, p.spine[3].x, clamp((m.at.y - p.pelvis.y) / (p.spine[3].y - p.pelvis.y || 1), 0, 1)), y: m.at.y }, [rx, ry] = head ? [SIZE.head, SIZE.head] : [.11, .2], go = 1 - (1 - t) ** 3;
  return Array.from({ length: HAIRS }, (_, i) => {
    const u = (i + uneven(m.seed, i)) / HAIRS * 2 - 1, a = u * 1.35, x = c.x + m.way * Math.cos(a) * rx, y = c.y + Math.sin(a) * ry, l = lerp(LENGTH[0], LENGTH[1], m.weight) * lerp(.3, 1, uneven(m.seed, i + 50)) * (1 - .45 * u * u) * Math.min(1, .5 + t * 3), off = -.02 + go * lerp(0, .5, uneven(m.seed, i + 90)) * l, end = l * (1 - t ** 2), up = Math.sin(a) * .18;
    return { a: { x: x + m.way * off, y: y + off * up }, b: { x: x + m.way * (off + end), y: y + (off + end) * up }, w: .0075 };
  });
}
/** The two sides of what moved: the outer end, and how far in it goes. */
interface Trace { out: Vec; in: Vec; age: number }
/** One line: where across it lies (0 the outer end, 1 the inner), for which part of the time it hangs, how wide, m. */
type Strand = readonly [across: number, to: number, w: number];
const LIMB: readonly Strand[] = Array.from({ length: 16 }, (_, i) => [-.04 + i * .052, i ? lerp(.35, .95, uneven(3, i)) * (1 - i * .025) : 1, lerp(.008, .014, uneven(5, i))]);
const BODY: readonly Strand[] = Array.from({ length: 9 }, (_, i) => [i / 8, lerp(.35, .95, uneven(7, i)), lerp(.007, .012, uneven(9, i))]);

/** The place it had at that age, between those that are known (newest last). */
function then(list: readonly Trace[], age: number, across: number): Vec {
  let i = list.length - 1; while (i > 0 && list[i].age < age) i--; const a = list[i], b = list[Math.min(i + 1, list.length - 1)], t = a.age === b.age ? 0 : clamp((a.age - age) / (a.age - b.age), 0, 1), of = (q: Trace) => ({ x: lerp(q.out.x, q.in.x, across), y: lerp(q.out.y, q.in.y, across) }), p = of(a), q = of(b);
  return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) };
}
function strands(list: readonly Trace[], of: readonly Strand[], long: number, seed: number): Stroke[] {
  if (list.length < 3) return []; const oldest = Math.min(long, list[0].age), young = list[list.length - 1].age;
  return of.flatMap(([across, to, w], i) => {
    const a = young, b = Math.min(oldest, long * to * lerp(.8, 1.15, uneven(seed, i))); if (b - a < long * .12) return [];
    const path = Array.from({ length: ALONG }, (_, k) => then(list, lerp(a, b, k / (ALONG - 1)), across)), far = Math.hypot(path[0].x - path[ALONG - 1].x, path[0].y - path[ALONG - 1].y); // hardly moved: no line
    return far < .07 ? [] : [{ path, w }];
  });
}

export class Impact {
  /** The simple version: one plain sign for what became of each blow, and that is all there is to see. Time does not stop, nothing shakes, flies, smears or turns pale. */ simple = false;
  marks: (Mark & { by: Puppet; tip: Vec | null; /** Two blows met: nobody was hit. */ clash: boolean; who: Puppet; head: boolean })[] = []; chips: Chip[] = [];
  /** For that version. */ signs: { what: Outcome; at: Vec; age: number; way: number; weight: number; by: Puppet }[] = []; private before = new Map<Puppet, { struck: boolean; slipped: boolean }>();
  private landed = new Map<Puppet, number>();
  private stop = 0; private age = 9; private power = 0; private way = 1; private count = 0; private swept = new Map<Puppet, Trace[]>(); slams: Slam[] = []; private dragged = new Map<Puppet, Trace[][]>(); private smears = new Map<Puppet, Smear>(); private reeling = new Map<Puppet, number>(); private thrown = new Set<Puppet>(); /** The torn edges of whatever is fast. */ dashes: Dash[] = [];
  /** A blow has landed. */
  feel(push: number, way: number, blocked = false) {
    const k = weight(push) * (blocked ? .75 : 1); if (k <= 0 || this.simple) return;
    this.stop = Math.max(this.stop, lerp(STOPS[0], STOPS[1], k)); this.power = Math.max(k, this.power * Math.exp(-CALMS * this.age)); this.age = 0; this.way = way;
  }
  /** He has struck something that is no body: the same burst, without the lines of one. */
  struck(at: Vec, push: number, way: number, me: Puppet, hurts: boolean) {
    this.feel(push, way, !hurts); const k = weight(push), seed = ++this.count; if (this.simple) { this.signs.push({ what: hurts ? 'hit' : 'block', at: { ...at }, age: 0, way, weight: k, by: me }); return; } this.marks.push({ at: { ...at }, age: 0, blocked: !hurts, way, weight: k, seed, great: false, from: { ...at }, by: me, tip: null, clash: true, who: me, head: false });
    for (let i = 0; i < Math.round(3 + CHIPS * .5 * k); i++) { const a = lerp(-1.2, 1.2, uneven(seed, i + 40)), v = lerp(1.5, 5, uneven(seed, i + 60)); this.chips.push({ at: { ...at }, v: { x: -Math.cos(a) * v * way, y: Math.sin(a) * v + .8 }, r: lerp(.018, .045, uneven(seed, i + 80)), turn: a, age: 0 }); }
  }
  /** Of so many seconds, how many go on in the game. */
  pass(real: number) { this.age += real; const held = Math.min(real, this.stop); this.stop -= held; return real - held * (1 - CREEPS); }
  /** Where the picture is off its place. */
  get jolt(): Vec { const a = this.power ** 2 * JOLT * Math.exp(-CALMS * this.age); return a < .001 ? { x: 0, y: 0 } : { x: this.way * a * Math.cos(this.age * SWINGS), y: -a * .5 * Math.sin(this.age * SWINGS * 1.3) }; }
  /** The fist or the sole that strikes. */
  private end(q: Puppet): Vec | null { const { fists } = q.brain, s = fists.blow; if (!s || s.sweeps || s.knee || s.grabs) return null; const steel = s.cut && !s.cut.haft ? q.blade() : null; if (steel) return steel.to; const p = q.pose(), e = (s.leg ? p.ankles : p.hands)[fists.side]; return { ...e }; }
  /** From one version to the other: nothing of the old one stays. */
  choose(simple: boolean) { this.simple = simple; this.signs = []; this.before.clear(); this.marks = []; this.chips = []; this.slams = []; this.dashes = []; this.stop = this.power = 0; for (const m of [this.landed, this.swept, this.dragged, this.smears, this.reeling, this.thrown]) m.clear(); }
  /** After each step of the game. `floor`: the ground there. `stirs`: a hard blow stirs up the ground under who gave it. */
  step(dt: number, fight: Fight, floor: (x: number, y: number) => number = () => -Infinity, stirs: (x: number, y: number, hard: number) => void = () => {}) {
    if (this.simple) { this.judge(dt, fight); return; }
    for (const m of this.marks) { m.age += dt; const { fists } = m.by.brain, tip = m.tip && !m.clash && m.age < STICKS && (fists.doing === 'strike' || fists.doing === 'hold') ? this.end(m.by) : null; if (tip && m.tip) { m.at.x += tip.x - m.tip.x; m.at.y += tip.y - m.tip.y; } m.tip = tip; }
    this.marks = this.marks.filter(m => m.age < SHOWS);
    for (const c of this.chips) { c.age += dt; c.v.y -= PULL * dt; c.at.x += c.v.x * dt; c.at.y += c.v.y * dt; c.turn += c.v.x * dt * 3; const y = floor(c.at.x, c.at.y + .3); if (c.at.y < y + c.r * .5) { c.at.y = y + c.r * .5; c.v.y *= -.3; c.v.x *= .5; } }
    this.chips = this.chips.filter(c => c.age < FLIES); for (const m of this.slams) m.age += dt; this.slams = this.slams.filter(m => m.age < SHOWS);
    for (const b of fight.blows) if (!b.age) {
      if (b.grabs) { this.reeling.set(b.who, 0); this.thrown.add(b.who); continue; } // he only takes hold of him
      const by = fight.all[b.by], cuts = !!b.steel && !by.brain.fists.blow?.cut?.thrust, tip = b.clash || cuts ? null : this.end(by), /* an edge goes on through him, the mark stays where it went in */ way = Math.sign(b.at.x - by.centre(0).x) || 1, k = weight(b.push), great = !b.blocked && (k > GREAT || !!b.hurls), seed = ++this.count, at = { ...(tip ?? b.at) }; this.feel(b.push, way, b.blocked);
      this.marks.push({ at, age: 0, blocked: b.blocked, way, weight: k, seed, great, from: { x: by.centre(3).x, y: at.y }, by, tip, clash: !!b.clash, who: b.who, head: Math.abs(b.at.y - b.who.pose().head.y) < .24 }); this.landed.set(by, 0); if (!b.clash) this.reeling.set(b.who, 0);
      for (let i = 0; i < Math.round(CHIPS * k ** 1.5); i++) { const a = lerp(-.5, .8, uneven(seed, i + 40)), v = lerp(2, 6, uneven(seed, i + 60)) * (.6 + .4 * k); this.chips.push({ at: { ...at }, v: { x: Math.cos(a) * v * way, y: Math.sin(a) * v + .8 }, r: lerp(.018, .04, uneven(seed, i + 80)), turn: a, age: 0 }); }
      if (great) for (let i = 0; i < STONES; i++) { const x = b.who.centre(0).x + lerp(-1.3, 1.3, (i + uneven(seed, i)) / STONES), y = floor(x, at.y + .3); if (Number.isFinite(y)) this.chips.push({ at: { x, y: y + .04 }, v: { x: lerp(-1, 1, uneven(seed, i + 20)) + way, y: lerp(2, 4.2, uneven(seed, i + 30)) }, r: lerp(.02, .055, uneven(seed, i + 50) ** 2), turn: i, age: 0 }); }
      if (k > .6 && by.state === 'up' && by.brain.grounded) { const p = by.pose(), i = by.brain.fists.blow?.leg ? 1 - by.brain.fists.side : p.ankles[0].x * way < p.ankles[1].x * way ? 0 : 1; stirs(p.ankles[i].x, p.ankles[i].y, k); }
    }
    this.dashes = this.marks.flatMap(m => m.blocked || m.clash ? [] : hairs(m, m.head, m.who.pose()));
    for (const q of fight.all) {
      const { fists } = q.brain, s = fists.blow, strikes = q.state === 'up' && !!s && !s.grabs && !s.both && (fists.doing === 'strike' || fists.doing === 'hold'), was = this.swept.get(q); if (!s || fists.doing === 'wind') this.landed.delete(q); if (!strikes && !was) continue;
      const list = (was ?? []).filter(p => (p.age += dt) < HANGS); if (strikes) { const p = q.pose(), i = fists.side, steel = s!.cut && !s!.cut.haft ? q.blade() : null; list.push(steel ? { in: { x: (steel.from.x + steel.to.x) / 2, y: (steel.from.y + steel.to.y) / 2 }, out: steel.to, age: 0 } : s!.leg ? { in: { ...p.knees[i] }, out: { ...p.ankles[i] }, age: 0 } : { in: { ...p.elbows[i] }, out: { ...p.hands[i] }, age: 0 }); }
      list.length ? this.swept.set(q, list) : this.swept.delete(q);
      const met = this.landed.get(q); if (met !== undefined) this.landed.set(q, met + dt);
      if (!strikes || met !== undefined && met > LASTS) continue; const { side } = fists; this.follow(q, dt); this.dashes.push(...this.smears.get(q)!.dashes((what, i) => i === side && what === (s!.leg ? 'legs' : 'arms')));
    }
    for (const q of fight.all) if (q.state === 'up' && q.brain.fists.gathers) this.gathers(q, dt, floor, stirs);
    for (const [q, t] of this.reeling) { // all of him, until he has come to rest; but lines hang from him only when he is thrown: for a blow the burst says enough
      this.follow(q, dt); const m = this.smears.get(q)!; const flies = this.thrown.has(q); if (flies) this.dashes.push(...m.dashes(undefined, REELING, false)); if (t > SOON && m.fastest < CALM && (q.state !== 'down' || t > 3) || t > 5) { this.reeling.delete(q); this.thrown.delete(q); } else this.reeling.set(q, t + dt);
      const { hit, x, y } = q.landed; if (q.state === 'down' && hit > SLAMS) { this.feel(hit * SHAKES, 0); stirs(x, y, clamp(hit / 7, 0, 1)); const c = q.centre(3); this.slams.push({ at: { x: c.x, y: floor(c.x, c.y + .3) }, age: 0, hard: clamp(hit / 7, 0, 1), seed: ++this.count }); }
      const p = q.pose(), ends: [Vec, Vec][] = [[{ x: p.head.x, y: p.head.y + .1 }, { x: p.head.x, y: p.head.y - .1 }], [p.spine[3], p.pelvis], [p.knees[0], p.ankles[0]], [p.knees[1], p.ankles[1]]], was = this.dragged.get(q) ?? ends.map(() => []);
      this.dragged.set(q, was.map((l, i) => [...l.filter(t => (t.age += dt) < DRAGS), ...(flies ? [{ out: { ...ends[i][0] }, in: { ...ends[i][1] }, age: 0 }] : [])]));
    }
    for (const q of this.dragged.keys()) if (!this.reeling.has(q)) this.dragged.delete(q);
    for (const q of this.smears.keys()) if (!this.fresh.has(q)) this.smears.delete(q); this.fresh.clear();
  }
  /** Gathering strength: short lines run together where it goes, more and faster the more there is; with all of it in there, grit comes off the ground around him. */
  private gathers(q: Puppet, dt: number, floor: (x: number, y: number) => number, stirs: (x: number, y: number, hard: number) => void) {
    const { fists } = q.brain, { load, t } = fists, p = q.pose(), c = (fists.blow!.leg ? p.ankles : p.hands)[fists.side], n = Math.round(lerp(7, 24, load)), wide = lerp(.3, .55, load);
    for (let i = 0; i < n; i++) { const u = t * lerp(1.8, 3, uneven(5, i)) + uneven(6, i), k = u % 1, a = 2 * Math.PI * uneven(Math.floor(u) + 9, i), r = lerp(wide, .09, k * k), l = lerp(.05, .15, load) * Math.sin(Math.PI * k), x = Math.cos(a), y = Math.sin(a); this.dashes.push({ a: { x: c.x + x * r, y: c.y + y * r }, b: { x: c.x + x * (r + l), y: c.y + y * (r + l) }, w: .009 }); }
    if (load < 1) return; const was = this.grit; this.grit += dt / .07; if (Math.floor(was) === Math.floor(this.grit)) return;
    const i = Math.floor(this.grit), x = p.pelvis.x + lerp(-.7, .7, uneven(11, i)), y = floor(x, p.pelvis.y); if (Number.isFinite(y)) this.chips.push({ at: { x, y: y + .03 }, v: { x: 0, y: lerp(1.6, 3, uneven(12, i)) }, r: lerp(.014, .032, uneven(13, i)), turn: i, age: 0 }); if (i % 5 === 0) stirs(x, y, .15);
  }
  /** What became of each blow. Whoever strikes at nothing, with nobody near, gets no sign for it. */
  private judge(dt: number, fight: Fight) {
    for (const s of this.signs) s.age += dt; this.signs = this.signs.filter(s => s.age < SHOWS);
    for (const b of fight.blows) if (!b.age && !b.grabs) { const by = fight.all[b.by]; this.signs.push({ what: b.clash ? 'clash' : b.parried ? 'parry' : b.blocked ? 'block' : 'hit', at: { ...b.at }, age: 0, way: Math.sign(b.at.x - by.centre(0).x) || 1, weight: weight(b.push), by }); }
    for (const q of fight.all) {
      const { fists, facing } = q.brain, { doing } = fists, was = this.before.get(q), slipped = doing === 'dodge' && fists.evaded, up = q.state === 'up', at = this.end(q);
      if (up && slipped && was && !was.slipped) this.signs.push({ what: 'dodge', at: { ...q.centre(3) }, age: 0, way: -facing, weight: 0, by: q }); // the lines are behind him, where nobody else is in the way
      if (up && was?.struck && doing === 'recover' && !fists.met && at && !this.signs.some(s => s.by === q && s.age < .3 && s.what !== 'dodge') && fight.all.some(o => o !== q && !o.dead && Math.abs(o.centre(0).x - q.centre(0).x) < NEARBY)) this.signs.push({ what: 'miss', at, age: 0, way: facing, weight: 0, by: q });
      this.before.set(q, { struck: doing === 'strike' || doing === 'hold', slipped });
    }
  }
  private grit = 0;
  private fresh = new Set<Puppet>();
  private follow(q: Puppet, dt: number) { if (this.fresh.has(q)) return; this.fresh.add(q); let m = this.smears.get(q); if (!m) this.smears.set(q, m = new Smear()); m.step(dt, q.pose()); }
  /** How far he is washed out to white by a blow that has just got through, 0 to 1. */
  pale(q: Puppet) { return this.simple ? 0 : this.marks.reduce((k, m) => m.who !== q || m.blocked || m.clash || m.age > PALES ? k : Math.max(k, lerp(PALE[0], PALE[1], m.weight) * (1 - (m.age / PALES) ** 3)), 0); }
  /** How flat a blow squeezes his head and his trunk for a moment, 0 to 1. */
  squeeze(q: Puppet) { if (this.simple) return { head: 0, trunk: 0 }; const of = (head: boolean) => this.marks.reduce((k, m) => m.who !== q || m.blocked || m.clash || m.head !== head || m.age > SQUEEZES ? k : Math.max(k, lerp(.35, 1, m.weight) * (1 - (m.age / SQUEEZES) ** 2)), 0); return { head: of(true), trunk: of(false) }; }
  /** The lines behind each striking foot or fist, and behind whoever is thrown. */
  get strokes(): Stroke[] {
    return [...[...this.swept].flatMap(([q, l]) => strands(l, LIMB, HANGS, 3)), ...[...this.dragged].flatMap(([q, ls]) => ls.flatMap((l, i) => strands(l, BODY, DRAGS, i + 5)))];
  }
}
