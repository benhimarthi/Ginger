/**
 * Ways up a tall obstacle, read off filmed climbs: hips, feet and hands at each moment, the limbs in between are left to IK.
 * Everything is in metres from the edge: x into the obstacle, y above its top.
 */
import { SIZE } from '../anatomy';
import type { Facing, Vec } from '../math';
import type { Obstacle } from '../terrain';
import { Move, type Key, type Path, type Start } from './moves';

type Spot = [x: number, y: number];
type Foot = [x: number, y: number, sole: number];
/** One moment. What is left out just carries on. */
interface Row { at: number; hips?: Spot; lean?: number; /** The foot that gets on top first, and the other. */ lead?: Foot; other?: Foot; hands?: [Spot, Spot] }

const SOLE = SIZE.foot.height, WALL = -.1, GRIP = .035;
/** The films take their time; a game does not. */
const PACE = .75;
/** Level room on top it takes to come out crawling, and running. */
export const CRAWL_ROOM = 3, RUN_ROOM = 2.2;

const EDGE: [Spot, Spot] = [[.04, GRIP], [.1, GRIP]];

/** Hanging still: the hips below the edge, how far below those the feet stand against the wall, and the lean of the back. */
export const FEET_BELOW = [.56, .78], HUNG = .05;
export const hungFrom = (floor: number, hollow: boolean): Spot => [hollow ? -.36 : -.39, hollow ? -.93 : Math.max(-.88, floor + .74)];

function film(o: Obstacle, way: Facing, lead: number, rows: Row[], leave: number, back = 0): Move {
  const end = rows[rows.length - 1].at, least = o.floor - o.top + SOLE;
  const last = rows[rows.length - 1], all: Row[] = leave && last.hips ? [...rows, { at: end + .1, hips: [last.hips[0] + leave * .1, last.hips[1]] }] : rows; // beyond the end, so that it does not slow down to a stop there
  const keys = (of: (r: Row) => number | undefined, up = 0): Key[] => all.flatMap(r => { const v = of(r); return v === undefined ? [] : [[r.at / end, v + up] as Key]; });
  const foot = (of: (r: Row) => Foot | undefined): Path['feet'][number] => ({
    x: keys(r => of(r)?.[0]), y: keys(r => { const f = of(r); return f && Math.max(f[1], f[0] < 0 || f[1] < -.3 ? least : SOLE); }, o.top), sole: keys(r => of(r)?.[2]),
  });
  const first = foot(r => r.lead), second = foot(r => r.other);
  return new Move(o, way, {
    seconds: end, x: keys(r => r.hips?.[0]), y: keys(r => r.hips?.[1], o.top), lean: keys(r => r.lean), feet: lead ? [second, first] : [first, second], back: back / end,
    hands: [], grip: [0, 0], arms: [0, 1].map(i => ({ x: keys(r => r.hands?.[i][0]), y: keys(r => r.hands?.[i][1], o.top) })),
  }, lead, leave);
}
/**
 * Two endings for the same climb. The one that goes on has to end with the lead foot coming down in front of the hips and the
 * other leaving the ground behind them: that is where the stride takes over. It goes on if the stick still says so at the moment `at`, else standing up. */
function either(o: Obstacle, way: Facing, lead: number, rows: Row[], on: { rows: Row[]; leave: number } | null, still: Row[], at: number, back = 0): Move {
  const stay = film(o, way, lead, [...rows, ...still], 0, back); if (!on) return stay;
  const go = film(o, way, lead, [...rows, ...on.rows], on.leave, back); go.fork = { at, to: stay }; return go;
}
const start = (o: Obstacle, way: Facing, lead: number, from: Start): Required<Pick<Row, 'hips' | 'lean' | 'lead' | 'other'>> => {
  const u = (v: Vec): Spot => [(v.x - o.edge) * way, v.y - o.top], foot = (i: number): Foot => [...u(from.ankles[i]), from.soles[i]];
  return { hips: u(from.pelvis), lean: from.lean, lead: foot(lead), other: foot(1 - lead) };
};

/** Down over the edge backwards, the climb the other way round: hands on the ground, one leg out behind and down, the chest slides over the edge, and it hangs. */
export function lower(o: Obstacle, way: Facing, lead: number, from: Start, heavy: number, hollow: boolean): Move {
  const a = start(o, way, lead, from), floor = o.floor - o.top, hung = hungFrom(floor, hollow), s = (q: number) => q * PACE * heavy, foot = (i: number): Foot => (hollow ? [-.34 - i * .12, hung[1] - .84 + i * .04, -.5] : [WALL, Math.max(hung[1] - FEET_BELOW[i], floor + .12), .8]);
  return film(o, way, lead, [
    { at: 0, ...a, hands: [[a.hips[0] + .3, a.hips[1] + .1], [a.hips[0] + .24, a.hips[1] + .1]] },
    { at: s(.16), lead: [Math.max(.17, a.lead[0]), SOLE + .06, -.2] },
    { at: s(.3), hips: [.24, .52], lean: 1.02, lead: [.17, SOLE, 0], other: [.2, .12, -.5], hands: [[.62, GRIP], [.72, GRIP]] },
    { at: s(.5), hips: [.1, .47], lean: 1.06, lead: [.17, SOLE, 0], other: [-.3, .24, -1.2], hands: [[.34, .1], [.6, GRIP]] },
    { at: s(.68), hips: [-.04, .47], lean: .97, lead: [.17, SOLE, 0], other: [-.34, -.26, -1.1], hands: [EDGE[0], [.34, .12]] },
    { at: s(.86), hips: [-.14, .4], lean: .86, lead: [-.3, .36, -.8], other: [-.24, -.42, -.9], hands: EDGE },
    { at: s(1.04), hips: [-.22, .26], lean: .78, lead: [-.76, .02, -1.4], other: [-.24, -.55, -.9] },
    { at: s(1.24), hips: [-.33, -.06], lean: .62, lead: [-.5, -.6, -.9], other: [-.26, -.84, -.6] },
    { at: s(1.5), hips: [-.43, Math.max(-.52, floor + .74)], lean: .22, lead: [...foot(0).slice(0, 1), Math.max(hollow ? -1.3 : -1.02, floor + .12), hollow ? -.6 : .5] as unknown as Foot, other: [...foot(1).slice(0, 1), Math.max(hollow ? -1.32 : -1.2, floor + .12), hollow ? -.6 : .5] as unknown as Foot },
    { at: s(1.78), hips: hung, lean: HUNG, lead: foot(0), other: foot(1), hands: EDGE },
  ], 0);
}

/** From a deep crouch at the edge, hands on the ground, to standing. */
const stand = (t: number, heavy: number): Row[] => [
  { at: t + .2 * heavy, hips: [.25, .64], lean: .7, lead: [.17, SOLE, 0], other: [.18, .13, -.3] },
  { at: t + .45 * heavy, hips: [.27, .92], lean: .08, lead: [.17, SOLE, 0], other: [.32, SOLE, 0] },
];
/** From the same crouch on over the ground on hands and feet, back low, and up into a jog ("Running Crawl"). */
const crawl = (t: number): Row[] => [
  { at: t + .17, hips: [.52, .43], lean: 1.12, lead: [.17, .12, -.7], other: [.42, .16, -.2], hands: [[1.12, .16], [.72, GRIP]] },
  { at: t + .25, other: [.62, SOLE, 0], lead: [.2, .16, -1.1], hands: [[1.26, GRIP], [.72, GRIP]] },
  { at: t + .4, hips: [.95, .43], lean: 1.1, lead: [.78, .2, -.4], other: [.62, .1, -.5], hands: [[1.26, GRIP], [1.4, .18]] },
  { at: t + .5, lead: [1.12, SOLE, 0], other: [.66, .16, -1.1], hands: [[1.26, GRIP], [1.72, GRIP]] },
  { at: t + .64, hips: [1.42, .5], lean: .95, lead: [1.12, .1, -.4], other: [1.2, .24, -.5], hands: [[1.6, .3], [1.72, GRIP]] },
  { at: t + .76, other: [1.72, SOLE, 0], lead: [1.16, .16, -1] },
  { at: t + .93, hips: [2.02, .8], lean: .4, lead: [1.86, .24, -.5], other: [1.72, .11, -.4] },
  { at: t + 1.09, hips: [2.4, .87], lean: .25, lead: [2.62, SOLE, .1], other: [1.94, .26, -1.1] },
];

/**
 * "Climbing": hanging from both hands, the feet step up the wall one after the other until it sits against it with long arms;
 * then the chest goes over the edge, one leg kicks out behind and comes up to a knee on top, and it ends crouched on hands and feet.
 */
const haul = (t: number, low: number, floor: number, heavy: number): { rows: Row[]; end: number; at: number; pull: number } => {
  const s = (q: number) => t + q * PACE * heavy, up = (y: number) => Math.max(y, floor + .72);
  const rows: Row[] = [
    { at: s(.24), hips: [-.4, up(low + .06)], lean: 0, lead: [WALL, up(low + .06) - .36, .9] },
    { at: s(.46), hips: [-.44, up(-.62)], lean: -.08, lead: [WALL, up(low + .06) - .36, .9], other: [WALL, up(-.62) - .34, .9] },
    { at: s(.7), hips: [-.5, up(-.44)], lean: 0, lead: [WALL, -.74, .9], other: [WALL, up(-.62) - .34, .8] },
    { at: s(.9), hips: [-.46, -.28], lean: .3, lead: [WALL, -.74, .8], other: [WALL - .03, up(-.62) - .34, .4], hands: EDGE },
    { at: s(1.12), hips: [-.32, .02], lean: .74, lead: [-.44, -.55, -.9], other: [-.2, -.78, -.5] },
    { at: s(1.32), hips: [-.21, .3], lean: .8, lead: [-.8, .06, -1.5], other: [-.24, -.52, -.9] },
    { at: s(1.52), hips: [-.14, .42], lean: .86, lead: [-.3, .36, -.8], other: [-.24, -.42, -.9], hands: EDGE },
    { at: s(1.68), hips: [-.04, .47], lean: .95, lead: [.17, SOLE, 0], other: [-.34, -.26, -1.1], hands: [EDGE[0], [.45, .16]] },
    { at: s(1.86), hips: [.1, .47], lean: 1.06, lead: [.17, SOLE, 0], other: [-.3, .24, -1.2], hands: [[.3, .16], [.72, GRIP]] },
    { at: s(2.04), hips: [.22, .45], lean: 1.12, lead: [.17, SOLE, 0], other: [.06, .11, -.45], hands: [[.62, GRIP], [.72, GRIP]] },
  ];
  return { rows, end: s(2.04), at: s(1.86), pull: s(.7) };
};

/** Up from standing in front of it: a jump to the edge, then "Climbing". A skilled one just stands up on top, others crawl on. */
export function clamber(o: Obstacle, way: Facing, lead: number, from: Start, heavy: number, crawls: boolean): Move {
  const a = start(o, way, lead, from), floor = o.floor - o.top, low = Math.max(-.84, floor + .74), high = Math.max(-.92, floor + .95);
  const off = .26 * heavy, grab = off + .14 + .16 * Math.max(0, high - floor - .95), hang = grab + .16, foot = (y: number, x: number): Foot => [x, y, -.6];
  const h = haul(hang, low, floor, heavy), before: [Spot, Spot] = [[-.12, floor + 1.25], [-.1, floor + 1.32]];
  return either(o, way, lead, [
    { at: 0, ...a }, { at: off * .55, hips: [-.44, floor + .76], lean: .3, hands: [[-.2, floor + .95], [-.2, floor + 1]] },
    { at: off, hips: [-.42, floor + .95], lean: .06, lead: a.lead, other: a.other, hands: before },
    { at: grab, hips: [-.39, high], lean: .02, lead: foot(high - .84, -.24), other: foot(high - .86, -.3), hands: EDGE },
    { at: hang, hips: [-.38, low], lean: .04, lead: foot(low - .8, -.18), other: foot(low - .83, -.24), hands: EDGE }, ...h.rows,
  ], crawls ? { rows: crawl(h.end), leave: 2.3 } : null, stand(h.end, heavy), h.at, h.pull).resting(hang);
}

/** The speed of a leap that fell short swings the body in below the edge, feet against the wall. */
function catching(o: Obstacle, way: Facing, lead: number, from: Start, vel: Vec) {
  const a = start(o, way, lead, from), floor = o.floor - o.top, b = .05, [x, y] = a.hips, low = Math.max(Math.min(-.84, y - .06), floor + .72);
  const was = ([p, q]: number[]): Spot => [p - vel.x * way * b, q - vel.y * b], brace = (d: number) => Math.max(low - d, floor + .12);
  return { low, floor, rows: [
    { at: -b, hips: was([x, y]), lead: [...was(a.lead), a.lead[2]], other: [...was(a.other), a.other[2]] },
    { at: 0, hips: a.hips, lean: a.lean, lead: [Math.min(a.lead[0], WALL), a.lead[1], a.lead[2]], other: [Math.min(a.other[0], WALL), a.other[1], a.other[2]], hands: EDGE },
    { at: .13, hips: [-.39, Math.min(y - .02, low + .1)], lean: .04, lead: [WALL, Math.min(a.lead[1], brace(.22)), .7], other: [WALL, Math.min(a.other[1], brace(.44)), .7] },
    { at: .3, hips: [-.39, low], lean: .06, lead: [WALL, brace(.3), .8], other: [WALL, brace(.52), .8], hands: EDGE },
  ] as Row[] };
}
/** Caught by the edge after a leap: the same climb from there. */
export function haulUp(o: Obstacle, way: Facing, lead: number, from: Start, vel: Vec, heavy: number, crawls: boolean): Move {
  const c = catching(o, way, lead, from, vel), h = haul(.3, c.low, c.floor, heavy);
  return either(o, way, lead, [...c.rows, ...h.rows], crawls ? { rows: crawl(h.end), leave: 2.3 } : null, stand(h.end, heavy), h.at).resting(.3);
}

/**
 * "Freehang Climb": both legs are thrown up in front at once while the body lies back on its arms, it sits up against the push of
 * the legs, folds over the edge, one leg swings out behind and round onto the top, and it walks on out of a deep bow.
 */
export function swingUp(o: Obstacle, way: Facing, lead: number, from: Start, vel: Vec, heavy: number): Move {
  const c = catching(o, way, lead, from, vel), s = (q: number) => .3 + q * PACE * heavy, up = (y: number) => Math.max(y, c.floor + .7);
  return either(o, way, lead, [...c.rows,
    { at: s(.14), hips: [-.4, c.low + .02], lean: .1, lead: [-.24, c.low - .62, -.2], other: [-.3, c.low - .68, -.4] },
    { at: s(.42), hips: [-.4, up(-.62)], lean: -.22, lead: [WALL, -.74, 1.2], other: [WALL, -.83, 1.1] },
    { at: s(.62), hips: [-.47, up(-.42)], lean: -.08, lead: [WALL, -.66, 1], other: [WALL, -.76, .9] },
    { at: s(.8), hips: [-.48, -.2], lean: .34, lead: [WALL, -.6, .8], other: [WALL, -.72, .7], hands: EDGE }, ...bow(s).rows,
  ], bow(s).on, bow(s).still, s(1.66)).resting(.3);
}
/** From sitting up at the edge: over it, one leg out behind and round onto the top, a deep bow, and up out of that. */
const bow = (s: (q: number) => number): { rows: Row[]; on: { rows: Row[]; leave: number }; still: Row[] } => ({
  rows: [
    { at: s(.98), hips: [-.32, .16], lean: .74, lead: [-.5, -.34, -.9], other: [-.24, -.62, -.6] },
    { at: s(1.14), hips: [-.22, .36], lean: .82, lead: [-.84, .24, -1.6], other: [-.26, -.44, -.9] },
    { at: s(1.32), hips: [-.13, .5], lean: .92, lead: [-.26, .46, -.7], other: [-.28, -.32, -1], hands: EDGE },
    { at: s(1.48), hips: [-.02, .54], lean: 1.02, lead: [.17, SOLE, 0], other: [-.34, -.14, -1.1], hands: [EDGE[0], [.4, .2]] },
    { at: s(1.66), hips: [.12, .58], lean: 1.12, lead: [.17, SOLE, 0], other: [-.16, .3, -.8], hands: [[.42, .16], [.58, .1]] },
    { at: s(1.84), hips: [.28, .7], lean: 1, lead: [.17, SOLE, 0], other: [.38, .16, .1], hands: [[.5, .22], [.66, .26]] },
  ],
  on: { rows: [
    { at: s(1.98), hips: [.42, .82], lean: .66, lead: [.17, SOLE, -.1], other: [.58, SOLE, 0] },
    { at: s(2.18), hips: [.68, .9], lean: .28, lead: [.52, .24, -.4], other: [.58, SOLE, -.05] },
    { at: s(2.4), hips: [1.02, .9], lean: .18, lead: [1.24, SOLE, .1], other: [.62, .14, -.6] },
  ], leave: 1.9 },
  still: [
    { at: s(1.98), hips: [.35, .8], lean: .6, lead: [.17, SOLE, 0], other: [.44, SOLE, 0] },
    { at: s(2.2), hips: [.34, .92], lean: .08, lead: [.17, SOLE, 0], other: [.44, SOLE, 0] },
  ],
});

/**
 * "Freehang Climb" as filmed, where there is nothing below the edge: the legs swing through underneath and up in front until it
 * sits in the air on its bent arms, legs straight out; then they drop back and the body folds over the edge.
 * `air` = it flew there with this velocity; otherwise it jumps up from the ground, at `speed`.
 */
export function freehang(o: Obstacle, way: Facing, lead: number, from: Start, speed: number, heavy: number, air: Vec | null): Move {
  const a = start(o, way, lead, from), floor = o.floor - o.top, rows: Row[] = [], fast = Math.min(1, Math.max(0, speed - 1) / 3), b = .05; let t = 0;
  const [vx, vy] = air ? [air.x * way, air.y] : [speed, 0], was = (f: Foot): Foot => [f[0] - vx * b, f[1] - vy * b, f[2]];
  rows.push({ at: -b, hips: [a.hips[0] - vx * b, a.hips[1] - vy * b], ...(air ? { lead: was(a.lead), other: was(a.other) } : {}) });
  if (air) rows.push({ at: 0, ...a, hands: EDGE });
  else {
    const high = Math.max(-.92, floor + .95), run = speed > 1.6, off = run ? Math.max(.12, (-.62 - a.hips[0]) / speed) : .26 * heavy; t = off + .14 + .16 * Math.max(0, high - floor - .95);
    rows.push({ at: 0, ...a, hands: [[a.hips[0] + .2, a.hips[1] + .1], [a.hips[0] + .1, a.hips[1]]] });
    if (!run) rows.push({ at: off * .55, hips: [-.44, floor + .76], lean: .3, hands: [[-.2, floor + .95], [-.2, floor + 1]] });
    const plant = a.hips[0] + (run ? speed * off * .75 : 0);
    rows.push({ at: off, hips: [run ? -.62 : -.42, floor + .95], lean: .06, lead: run ? [-.4, floor + .36, -.4] : a.lead, other: run ? [plant, floor + .12, -.7] : a.other, hands: [[-.12, floor + 1.35], [-.1, floor + 1.42]] },
      { at: t, hips: [-.36, high], lean: .02, lead: [-.2 + .1 * fast, high - .82, -.6], other: [-.34, high - .82, -.8], hands: EDGE });
  }
  // The swing: with speed the body itself goes through under the edge, and comes back.
  const s = (q: number) => t + .2 + .22 * fast + q * PACE * heavy, mix = (p: number, q: number) => p + (q - p) * fast;
  rows.push(
    { at: s(0), hips: [mix(-.3, .04), mix(-.94, -1.03)], lean: mix(-.06, -.3), lead: [mix(-.12, .74), mix(-1.74, -1.28), mix(-.5, .5)], other: [mix(-.22, .6), mix(-1.76, -1.46), mix(-.6, .3)], hands: EDGE },
    { at: s(.26), hips: [-.29, -.72], lean: -.32, lead: [.14, -.98, .1], other: [.04, -1.14, -.2] },
    { at: s(.44), hips: [-.31, -.58], lean: -.26, lead: [.44, -.68, .7], other: [.32, -.86, .4] },
    { at: s(.62), hips: [-.38, -.45], lean: -.06, lead: [.45, -.52, 1], other: [.42, -.58, .9] },
    { at: s(.78), hips: [-.43, -.36], lean: .1, lead: [.36, -.62, .8], other: [.3, -.7, .7] },
    { at: s(.9), hips: [-.44, -.16], lean: .42, lead: [-.06, -.84, .1], other: [.04, -.84, .1], hands: EDGE });
  const { rows: over, on, still } = bow(q => s(q + .06));
  return either(o, way, lead, [...rows, ...over], on, still, s(1.72)).resting(s(0));
}

/**
 * "Sprint To Wall Climb": the run goes on up the wall, foot over foot; the hands get to the top at chest height and push it on
 * down, so that there is no hanging: a foot goes straight up on top, and out of a low crouch it runs on.
 */
export function runUp(o: Obstacle, way: Facing, front: number, from: Start, speed: number, heavy: number, on: boolean): Move {
  const lead = 1 - front, a = start(o, way, lead, from), floor = o.floor - o.top, foot = floor + .98, over = -.36, rise = Math.max(0, over - foot);
  const off = Math.max(.16, (-.6 - a.hips[0]) / speed), n = Math.round(rise / .5), beat = .135 * Math.sqrt(heavy), last = off + Math.max(1, n) * beat, top = last + .15;
  const y = (t: number) => { const q = Math.min(1, (t - off) / (last - off)); return foot + rise * q * (1.25 - .25 * q); }; // slower towards the top
  // Which foot goes where: every other step is the same foot's, and the one whose turn comes after the last goes on top.
  const turns = [0, 1].map(who => {
    const half = (a.hips[0] - .6) / 2, keys: [number, Foot][] = who ? [[0, a.other], [off * .45, [-.86, floor + SOLE, .1]], [off, [-.82, floor + .14, -.8]]] : [[0, a.lead], [off * .5, [half - .22, floor + .42, -.7]]];
    for (let k = who; k <= n; k += 2) {
      const t = off + k * beat, h = y(t) - (k ? .2 : .14);
      if (k) keys.push([t - beat * .45, [-.34, h - .16, .2]]);
      keys.push([t, [WALL, h, 1]], [t + beat * .85, [WALL - .02, h, .5]]);
    }
    return keys;
  });
  const up = (n + 1) % 2, feet = turns, s = (q: number) => top + q * heavy;
  feet[up].push([last + .05, [-.34, -.32, .1]], [top + .02, [-.2, .2, .1]], [s(.12), [.17, SOLE, 0]], [s(.46), [.17, SOLE, 0]]);
  feet[1 - up].push([last + .1, [WALL - .02, Math.max(y(off + n * beat) - (n ? .2 : .14), floor + .2), .3]], [s(.1), [-.36, -.42, -.9]], [s(.24), [-.42, .2, -1.2]], [s(.36), [.04, .2, -.6]], [s(.46), [.3, .1, -.2]]);
  const reach = Math.max(off + .02, off + (last - off) * Math.max(0, Math.min(1, (-.86 - foot) / Math.max(.05, rise)))) + .06;
  const body: Row[] = [
    { at: -.05, hips: [a.hips[0] - speed * .05, a.hips[1]] },
    { at: 0, hips: a.hips, lean: a.lean, hands: [[a.hips[0] + .2, a.hips[1] + .2], [a.hips[0] + .1, a.hips[1] + .1]] },
    { at: off, hips: [-.6, foot], lean: -.12, hands: [[-.24, Math.min(-.02, foot + .5)], [-.2, Math.min(0, foot + .62)]] },
    { at: reach, hands: [[.04, GRIP + .04], [.1, GRIP + .04]] },
    ...(n > 1 ? [{ at: off + (last - off) * .5, hips: [-.5, y(off + (last - off) * .5)] as Spot, lean: -.12 }] : []),
    { at: last, hips: [-.46, over], lean: .04, hands: EDGE },
    { at: top, hips: [-.3, .06], lean: .5 },
    { at: s(.12), hips: [-.12, .38], lean: .82, hands: EDGE },
    { at: s(.24), hips: [.04, .56], lean: .92, hands: [[.3, .26], [.4, .2]] },
    { at: s(.36), hips: [.2, .52], lean: 1.04, hands: [[.66, .1], [.74, GRIP]] },
    { at: s(.46), hips: [.34, .5], lean: 1.04, hands: [[.72, GRIP], [.8, GRIP]] },
  ];
  const first = up ? 1 - lead : lead, t = s(.46), prefix: Row[] = [...body, ...feet[up].map(([at, f]) => ({ at, lead: f })), ...feet[1 - up].map(([at, f]) => ({ at, other: f }))].sort((p, q) => p.at - q.at);
  return either(o, way, first, prefix, on ? { rows: [
    { at: t + .12, hips: [.72, .62], lean: .8, lead: [.2, .16, -.9], other: [.52, SOLE, 0] },
    { at: t + .2, lead: [.92, .36, -.5], other: [.55, .13, -.7] },
    { at: t + .3, hips: [1.36, .85], lean: .38, lead: [1.62, SOLE, .1], other: [.86, .3, -1.1] },
  ], leave: 3.6 } : null, stand(t, heavy), s(.36)).paced(1.4);
}
