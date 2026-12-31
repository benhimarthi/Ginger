import type { Vec } from './math';
import type { RopeSpec } from './rope';
import type { Pool } from './water';

/** Ground height at x. */
export type Ground = (x: number) => number;

/** The mountain, corner by corner: foot, steep part, a face too steep to stand on, summit, long slide, run-out. Then a 53 degree slope, close to the limit, below a 70 degree wall nobody gets up. */
const MOUNTAIN: Vec[] = [{ x: 11, y: 0 }, { x: 14, y: 1.2 }, { x: 17, y: 3.3 }, { x: 19, y: 5.4 }, { x: 21.5, y: 5.4 }, { x: 26, y: 1.3 }, { x: 29.5, y: 0 }, { x: 33, y: 0 }, { x: 35, y: 2.7 }, { x: 36.4, y: 6.5 }, { x: 370, y: 6.5 }];
/** Beyond the tower: two pits too wide to leap over, each with a wall behind it to run along: at a run, and at a sprint. */
export const CHASMS = [{ from: 163, to: 170.6, y: 4.6 }, { from: 181, to: 192, y: 4.6 }];
/** A wall beside the way, from `y` up to `top`. It stops nobody. */
export interface Panel { from: number; to: number; y: number; top: number }
export const PANELS: Panel[] = CHASMS.map(c => ({ from: c.from - .4, to: c.to + .4, y: c.y, top: 10.6 }));
/** A ledge along a wall, to hang from and go along hand over hand. The wall reaches from `foot` to a little above it. */
export interface Sill { from: number; to: number; y: number; foot: number }
/** The last pit, under two of them with a gap in between. */
export const LAST_PIT = { from: 198, to: 209, y: 4.6 };
export const SILLS: Sill[] = [{ from: 196.9, to: 203, y: 8.95, foot: LAST_PIT.y }, { from: 204.5, to: 210.2, y: 8.95, foot: LAST_PIT.y }];
/** At the far right: water with a beach on the near side, a wall to climb out at on the far side, and a platform to jump off above it. */
export const POOLS: Pool[] = [{ from: 218.4, to: 236, y: 6.3 }];
export const BEACH = { from: 218, to: 225, deep: 3.3 };
/** On the plateau beyond the mountain: a pit too wide to leap over. */
export const PIT = { from: 70, to: 77, y: 4.6 };
/** Beyond the water: rings for the grappling hook. One over a pit, three over a pit far too wide for one swing, and one beside a high platform. They hang from beams on posts that stand behind everything. */
export interface Ring { x: number; y: number }
export const HOOK_PITS = [{ from: 256, to: 264.5, y: 4.6 }, { from: 274, to: 299, y: 4.6 }];
export const RINGS: Ring[] = [{ x: 260.25, y: 12.4 }, { x: 278.5, y: 12.4 }, { x: 286.5, y: 12.4 }, { x: 294.5, y: 12.4 }, { x: 310.5, y: 15.4 }];
export const BEAMS = [{ y: 12.75, posts: [255, 265.5] }, { y: 12.75, posts: [272.5, 282.5, 290.5, 300.5] }, { y: 15.75, posts: [307.5, 315] }];
/** Ropes to swing on: one over level ground, one over the pit. */
export const ROPES: RopeSpec[] = [{ x: 60, y: 12.5, length: 4.7 }, { x: 73.5, y: 12.5, length: 4.7 }];
/** A platform with nothing underneath: top at y, `thick` metres thick. */
export interface Slab { from: number; to: number; y: number; thick: number }
const slab = (from: number, to: number, y: number): Slab => ({ from, to, y, thick: .2 });
/** Beyond the pit: up onto the first from the ground, onto the second from the first, a leap a little upwards, up once more, and down again in leaps. */
export const SLABS: Slab[] = [slab(86, 92, 8.85), slab(90, 97, 11.2), slab(99.6, 106, 11.4), slab(104, 111, 13.75), slab(113.4, 120, 12.9), slab(122.4, 128, 10.6), slab(130.4, 135, 8.4), slab(231, 239, 8.85), slab(313, 320, 12)];
/** A wall with a gap at its foot: solid from `under` to `top`. */
export interface LowGap { from: number; to: number; under: number; top: number }
const gap = (from: number, to: number, high: number): LowGap => ({ from, to, under: 6.5 + high, top: 11.5 });
/** On the last rooftop, for crawling: a low one, and a long one that starts higher and gets lower. */
export const TUNNEL = [[-140, -137, .62], [-150.5, -147, .62], [-147, -144, .95]];
/** Beyond the mountain: a short one and a long one to slide through, and one high enough to sneak under. */
export const GAPS: LowGap[] = [gap(43.5, 44.7, .9), gap(48, 51, .9), gap(54, 55.4, 1.5),
  ...TUNNEL.map(([from, to, high]): LowGap => ({ from, to, under: 1.8 + high, top: 5.6 }))];
/** What a point at x, y would come down on: a platform it is above or in the upper half of, otherwise the ground. */
export const surface = (ground: Ground, slabs: readonly Slab[], x: number, y: number) => slabs.reduce((g, s) => (x >= s.from && x <= s.to && y > s.y - s.thick / 2 ? Math.max(g, s.y) : g), ground(x));
/** Where coils of rope lie: at the start, before and on the mountain, at the swings, the platforms, the tower, the water, the rings, and on the rooftops. */
export const COIL_AT = [5, 29.8, 40, 57, 83, 101, 146, 214.5, 252.5, 268, 304, -30, -84, -114, -134, -303, -240, -170];
/** An edge to hang from; `way` leads into the wall or platform. */
export interface Edge { edge: number; top: number; way: 1 | -1; hollow: boolean; floor: number; anchor: Vec & { corner: { edge: number; top: number; way: 1 | -1; hollow: boolean; floor: number } } }
/** The ground as one body meets it: a platform counts from the moment the hips are well above it until they have sunk below. */
export class Decks {
  private on = new Set<Slab>();
  /** The gaps it is low enough for, or still in. To everyone else they are walls. */
  private open = new Set<LowGap>();
  constructor(private base: Ground, private slabs: readonly Slab[], private gaps: readonly LowGap[] = []) {}
  readonly ground: Ground = x => { let y = this.base(x); for (const g of this.gaps) if (!this.open.has(g) && x >= g.from && x <= g.to) return g.top; for (const s of this.on) if (x >= s.from && x <= s.to) y = Math.max(y, s.y); return y; };
  /** `lying`: just above it is enough. */
  settle(hips: number, lying = false) { for (const s of this.slabs) if (hips > s.y + (this.on.has(s) || lying ? -.1 : .35)) this.on.add(s); else this.on.delete(s); }
  clear() { this.on.clear(); }
  /** Inside something solid: the ground, or a platform from any side. */
  inside(p: Vec) { return p.y < this.base(p.x) - .02 || this.slabs.some(s => p.x > s.from && p.x < s.to && p.y < s.y && p.y > s.y - s.thick) || this.gaps.some(g => p.x > g.from && p.x < g.to && p.y > g.under && p.y < g.top); }
  /** What stops the hips: like the ground, but a gap counts as a wall again as soon as it stands up beside it, with its feet still under it. */
  readonly solid: Ground = x => { for (const g of this.gaps) if (!this.free.has(g) && x >= g.from && x <= g.to) return g.top; return this.ground(x); };
  /** Every gap a wall: for whoever goes head over heels. */
  readonly shut: Ground = x => { for (const g of this.gaps) if (x >= g.from && x <= g.to) return g.top; return this.ground(x); };
  private free = new Set<LowGap>();
  /** `tall`: how high it is now. A gap stays open until every one of these points is out of it. */
  squeeze(tall: number, x: number, body: readonly Vec[]) {
    for (const g of this.gaps) if (this.fits(g, tall) || x > g.from && x < g.to) this.free.add(g); else this.free.delete(g);
    for (const g of this.gaps) if (this.fits(g, tall) || body.some(v => v.x > g.from - .15 && v.x < g.to + .15 && v.y < g.under + .2)) this.open.add(g); else this.open.delete(g);
  }
  private fits(g: LowGap, tall: number) { return g.under - this.base(g.from) >= tall; }
  /** The gap over x, or no further from it than this. */
  within(x: number, margin: number) { return this.gaps.find(g => x > g.from - margin && x < g.to + margin) ?? null; }
  /** The next gap going this way: how far to it, and how high it is. */
  gapAhead(x: number, way: number, reach: number) {
    let best: { d: number; high: number; end: number } | null = null;
    for (const g of this.gaps) { const d = ((way > 0 ? g.from : g.to) - x) * way; if (d >= 0 && d <= (best?.d ?? reach)) best = { d, high: g.under - this.base(g.from), end: way > 0 ? g.to : g.from }; }
    return best;
  }
  /** Is the edge here that of a platform, with nothing below it? */
  hollow(x: number, top: number) { return this.slabs.some(s => x > s.from - .1 && x < s.to + .1 && Math.abs(s.y - top) < .01); }
  /** The lowest underside of a gap or a platform anywhere between these. */
  lowest(from: number, to: number) { return Math.min(...this.gaps.map(g => (to > g.from && from < g.to ? g.under : Infinity)), ...this.slabs.map(s => (!this.on.has(s) && to > s.from && from < s.to ? s.y - s.thick : Infinity))); }
  /** How far the platform it stands on is above the ground. */
  raised(x: number) { return this.ground(x) - this.base(x); }
  /** The lowest underside over x. */
  ceiling(x: number, margin = 0) { return this.slabs.reduce((c, s) => (!this.on.has(s) && x > s.from - margin && x < s.to + margin ? Math.min(c, s.y - s.thick) : c), Infinity); }
  /** What is there whoever stands where: the ground, and the walls above the low gaps. */
  private always(x: number) { for (const g of this.gaps) if (x >= g.from && x <= g.to) return g.top; return this.base(x); }
  private found = new Map<number, Edge[]>();
  /** All the edges up to `far` from x that are high enough to hang from. */
  corners(x: number, far: number): Edge[] {
    const list: Edge[] = []; for (let n = Math.floor(x - far); n <= x + far; n++) { let here = this.found.get(n); if (!here) this.found.set(n, here = this.search(n)); list.push(...here); }
    return list;
  }
  private search(n: number) {
    const list: Edge[] = [], add = (edge: number, top: number, way: 1 | -1, hollow: boolean) => { const floor = this.base(edge - way * .4); if (top - floor >= 2) { const c = { edge, top, way, hollow, floor }; list.push({ ...c, anchor: { x: edge, y: top, corner: c } }); } };
    for (const s of this.slabs) { if (Math.floor(s.from) === n) add(s.from, s.y, 1, true); if (Math.floor(s.to) === n) add(s.to, s.y, -1, true); }
    for (let k = 0; k < 20; k++) {
      let lo = n + k / 20, hi = n + (k + 1) / 20; const a = this.always(lo), b = this.always(hi); if (Math.abs(b - a) < 1) continue;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (Math.abs(this.always(m) - a) < Math.abs(b - a) / 2) lo = m; else hi = m; }
      add(b > a ? hi : lo, Math.max(a, b), b > a ? 1 : -1, false);
    }
    return list;
  }
  /** The first thing below a point: ground or platform. */
  under(p: Vec) { return this.slabs.reduce((y, s) => (p.x > s.from && p.x < s.to && s.y < p.y ? Math.max(y, s.y) : y), this.base(p.x)); }
  /** The next platform edge going this way with its top between these heights, as something to climb. */
  ahead(x: number, way: number, reach: number, least: number, most: number): Obstacle | null {
    let best: Obstacle | null = null;
    for (const s of this.slabs) {
      const edge = way > 0 ? s.from : s.to, d = (edge - x) * way; if (this.on.has(s) || d < 0 || d > (best?.d ?? reach) || s.y < least || s.y > most) continue;
      best = { d, edge, floor: this.ground(x), top: s.y, width: s.to - s.from, beyond: this.ground(edge + way * (s.to - s.from + .1)) };
    }
    return best;
  }
}
/** Metres either side of a corner over which it is rounded. */
const ROUND = .7;
function mountain(x: number): number {
  const m = MOUNTAIN, slope = (i: number) => (i < 0 || i > m.length - 2 ? 0 : (m[i + 1].y - m[i].y) / (m[i + 1].x - m[i].x));
  let y = 0;
  for (let i = 0; i < m.length; i++) {
    if (x >= m[i].x && i < m.length - 1 && x < m[i + 1].x) y += m[i].y + (x - m[i].x) * slope(i);
    const d = ROUND - Math.abs(x - m[i].x);
    if (d > 0) y += (slope(i) - slope(i - 1)) * d * d / (4 * ROUND);
  }
  return y;
}

/** Behind the far wall: rooftops, each a little lower than the last, with gaps of 2.6, 3.2 and 4.8 m down to the street. */
export const ROOFS = [{ from: -78, to: -92, y: 2.9 }, { from: -94.6, to: -106, y: 2.3 }, { from: -109.2, to: -122, y: 2 }, { from: -126.8, to: -331, y: 1.8 }];
/** Beyond the platforms: a tower high enough to die from the fall. */
export const TOWER = { from: 150, to: 155, y: 22.5, foot: 6.5 };
/** The shooting range: where he starts, and who stands there to be shot at. */
export const RANGE = { from: -178, heavy: -175.4, foes: [-184.5, -190, -198] };
/** Where he fights hand to hand: he starts at `from`, the other one waits at `foe`. */
export const SPAR = { from: -208, foe: -211.5 };
/** At the far left, for the wingsuit: a tower to leap from, and further on a ramp to be flung off by the hook. Both to the right. */
export const CLIFF = { from: -327, to: -318, y: 42 };
export const RAMP = { from: -292, to: -284, up: 3.6 };
/** Ground or wall in which the hook does not hold well. `firm`: the load it bears, 1 = whatever he can pull. */
export interface Soft { from: number; to: number; low: number; high: number; firm: number }
export const EARTH = .65, SAND = .15;
/** Between the high tower and the ramp: sand, earth, and both again up the side of the tower. Beyond the ramp, for the hook in flight: earth, then sand. */
export const SOFT: Soft[] = [
  { from: -305, to: -299, low: 1.2, high: 1.8, firm: SAND }, { from: -315, to: -308, low: 1.2, high: 1.8, firm: EARTH }, { from: -318.6, to: -318, low: 3, high: 6.2, firm: EARTH }, { from: -318.6, to: -318, low: 6.2, high: 10, firm: SAND },
  { from: -262, to: -248, low: 1.2, high: 1.8, firm: EARTH }, { from: -238, to: -224, low: 1.2, high: 1.8, firm: SAND },
];
export const firmness = (areas: readonly Soft[], { x, y }: Vec) => areas.reduce((f, s) => (x > s.from - .1 && x < s.to + .1 && y > s.low && y < s.high + .12 ? Math.min(f, s.firm) : f), 1);
/** For driving, at the far right, all of it at least `y` high: a flat road, rolling hills, a row of bumps, a jump over a hollow, a big hill with a jump on top, a last straight, and a bank that rises to stop whoever comes too fast. */
export const TRACK = { from: 326, y: 6.5, hills: [420, 520], bumps: [556, 586], jump: { from: 640, lip: 652, up: 2.5, land: 664, over: 672, end: 700 }, hill: { from: 740, top: 764, flat: 772, end: 800, up: 7 }, bank: 876 } as const;
/** Where the vehicles stand, to begin with. */
export const PARKED = { bicycle: 338, motorcycle: 343.5, car: 350 } as const;
function track(x: number): number {
  const { y, hills: h, bumps: b, jump: j, hill: m, bank } = TRACK, wave = (from: number, long: number, up: number) => up * (1 - Math.cos((x - from) * 2 * Math.PI / long)) / 2, rise = (from: number, to: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
  if (x > h[0] && x < h[1]) return y + wave(h[0], 25, 1.9);
  if (x > b[0] && x < b[1]) return y + wave(b[0], 3.75, .34);
  if (x > j.from && x <= j.lip) return y + j.up * ((x - j.from) / (j.lip - j.from)) ** 1.8;
  if (x > j.lip && x < j.end) return y + 1.9 * rise(j.lip + 5, j.land) * (1 - rise(j.over, j.end));
  if (x > m.from && x < m.end) return y + m.up * (x < m.flat ? rise(m.from, m.top) : 1 - rise(m.flat, m.end));
  return x > bank ? y + ((x - bank) / 9) ** 2 : y;
}
/** Test course: flat in the middle; stairs, a ramp and the mountain to the right; to the left small hills, then a low block, one a little taller than the character, one far taller, a long box, and a wall. At the far right the tower. */
export const course: Ground = x => {
  if (x > 3 && x < 9) {
    if (x < 4.8) return .14 * Math.min(4, Math.floor((x - 3) / .45) + 1);
    if (x < 6) return .56;
    return .56 * (1 - (x - 6) / 3);
  }
  if (x > PIT.from && x < PIT.to) return PIT.y;
  for (const c of CHASMS) if (x > c.from && x < c.to) return c.y;
  for (const c of HOOK_PITS) if (x > c.from && x < c.to) return c.y;
  if (x > LAST_PIT.from && x < LAST_PIT.to) return LAST_PIT.y;
  if (x > BEACH.from && x < POOLS[0].to) return 6.5 - (6.5 - BEACH.deep) * Math.min(1, (x - BEACH.from) / (BEACH.to - BEACH.from));
  if (x > TOWER.from && x < TOWER.to) return TOWER.y;
  if (x > TRACK.from) return track(x);
  if (x > 10) return mountain(x);
  if (x > -21 && x < -20) return 1.1;
  if (x > -29.5 && x < -28) return 1.9;
  if (x > -39.5 && x < -38) return 2.8;
  if (x > -54.6 && x < -52) return .9;
  if (x > CLIFF.from && x < CLIFF.to) return CLIFF.y;
  if (x > RAMP.from && x < RAMP.to) return 1.8 + RAMP.up * ((x - RAMP.from) / (RAMP.to - RAMP.from)) ** 2;
  if (x < -76) return x > ROOFS[0].from ? 6.5 : ROOFS.find(r => x <= r.from && x >= r.to)?.y ?? 0;
  if (x < -3 && x > -11) return .16 * (1 - Math.cos((x + 3) * Math.PI * 2 / 2.667));
  return 0;
};

/** An upright face at least this high is a wall: it is walked up to or run into, never climbed as a slope. */
const WALL = .5;
/** Up to this height it is still a stair: he takes it in his stride. */
export const STAIR = .68;
/** Distance to the first wall going `way` from x, up to `reach`. Infinity = none. `top` is how high it stands. */
export function wallAhead(ground: Ground, x: number, way: number, reach: number): { d: number; top: number } {
  for (let d = 0, y = ground(x); d < reach; d += .04) {
    const next = ground(x + way * (d + .04));
    if (next - y > WALL) return { d, top: next };
    y = next;
  }
  return { d: Infinity, top: -Infinity };
}
/** Distance to the first edge going `way` that is too deep to step down from. Infinity = none within `reach`. */
export function edgeAhead(ground: Ground, x: number, way: number, reach: number): number {
  for (let d = 0, y = ground(x); d < reach; d += .04) {
    const next = ground(x + way * (d + .04));
    if (y - next > WALL) return d;
    y = next;
  }
  return Infinity;
}
/** Exactly where the edge is that lies up to `reach` ahead, or null. */
export function edgeAt(ground: Ground, x: number, way: number, reach: number): number | null {
  const d = edgeAhead(ground, x, way, reach); if (d === Infinity) return null;
  let lo = d, hi = d + .05; const top = ground(x + way * lo); for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (top - ground(x + way * m) > WALL * .5) hi = m; else lo = m; }
  return x + way * lo;
}
/** Something standing on the ground that can be got over. `width` is Infinity when it does not end soon. */
export interface Obstacle { /** Distance to it, and where it begins. */ d: number; edge: number; floor: number; top: number; width: number; /** Ground height behind it. */ beyond: number }
export function obstacleAhead(ground: Ground, x: number, way: number, reach: number): Obstacle | null {
  const { d, top } = wallAhead(ground, x, way, reach); if (d === Infinity) return null;
  const edge = x + way * (d + .02), width = edgeAhead(ground, edge + way * .04, way, 3.2) + .06;
  return { d, edge, floor: ground(x), top, width, beyond: width < Infinity ? ground(edge + way * (width + .1)) : top };
}
/** Slope of the ground as the feet feel it, + = rising to the right. Wide enough that stairs are not steep; walls and drops do not count. */
export function slopeOf(ground: Ground, x: number, half = .3) {
  const n = Math.ceil(half / .1), pts = Array.from({ length: 2 * n + 1 }, (_, i) => ground(x + (i - n) * half / n));
  if (pts.some((y, i) => i && Math.abs(y - pts[i - 1]) > WALL)) return 0;
  return (pts[2 * n] - pts[0]) / (2 * half);
}

/** Shortest way out for a point under the ground: straight up, or sideways through a stair's face. */
export function wayOut(ground: Ground, p: Vec): Vec {
  const up = ground(p.x) - p.y;
  if (up <= 0) return { x: 0, y: 0 };
  for (let d = .02; d < Math.min(up, 1.2); d += .02) for (const s of [-1, 1]) if (ground(p.x + s * d) <= p.y) return { x: s * d, y: 0 };
  return { x: 0, y: up };
}

/** The course runs from -EDGE to RIGHT. */
export const EDGE = 330, RIGHT = 900;
export interface Span { from: number; to: number }
/** Every stretch of land there is, the course first. They lie side by side and never touch. */
const SPANS: Span[] = [{ from: -EDGE, to: RIGHT }], claimed = new WeakMap<Ground, Span>();
/** Another land, with a ground of its own. */
export function claim(ground: Ground, span: Span) { SPANS.push(span); claimed.set(ground, span); }
export const spanOf = (ground: Ground) => claimed.get(ground) ?? SPANS[0];
/** The land this place belongs to. */
export function spanAt(x: number): Span { if (x > RIGHT + 50) for (let i = 1; i < SPANS.length; i++) if (x > SPANS[i].from - 50 && x < SPANS[i].to + 50) return SPANS[i]; return SPANS[0]; }
/** Is x within `by` metres of either end, or beyond it? */
export const atEnd = (x: number, by: number) => { const s = spanAt(x); return x < s.from + by || x > s.to - by; };
/** The nearest place that is not. */
export const inside = (x: number, by: number) => { const s = spanAt(x); return Math.min(s.to - by, Math.max(s.from + by, x)); };
const drawn = new WeakMap<Ground, Vec[]>();
/** The ground's corners. They never change, so they are worked out only once. */
export function shapeOfGround(ground: Ground): readonly Vec[] { let pts = drawn.get(ground); if (!pts) drawn.set(ground, pts = corners(outline(ground))); return pts; }
/** The same ground as a line of points, with exact stair risers. Used for drawing and for collisions. */
export function outline(ground: Ground): Vec[] {
  const pts: Vec[] = [], { from, to } = spanOf(ground);
  for (let i = 0; i <= Math.round((to - from) * 20); i++) { const x = from + i * .05; pts.push({ x, y: ground(x) }); }
  for (let i = pts.length - 1; i > 0; i--) {
    if (Math.abs(pts[i].y - pts[i - 1].y) < .06) continue;
    let lo = pts[i - 1].x, hi = pts[i].x;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (Math.abs(ground(m) - pts[i].y) < .03) hi = m; else lo = m; }
    if (Math.abs(ground(hi + 1e-4) - ground(hi - 1e-4)) < .03) continue; // steep, but not a step
    pts.splice(i, 0, { x: hi, y: pts[i - 1].y }, { x: hi, y: pts[i].y });
  }
  return pts;
}

/** Drop the points in the middle of straight stretches. */
export function corners(pts: Vec[]) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1], len = Math.hypot(c.x - a.x, c.y - a.y) || 1;
    if (Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / len > 5e-4) out.push(b);
  }
  return [...out, pts[pts.length - 1]];
}
