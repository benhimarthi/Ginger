/**
 * The torn edge of whatever moves fast, after the drawing of the fist: along the side it comes from, its black outline is pulled out into dashes,
 * thick at the body and pointed behind, all along the way it moves; a few of them begin inside. The side it goes to
 * is only frayed a little, and streaks of light run through the shape along the way it goes, after the drawing of the many hands.
 */
import { SIZE } from '../../domain/anatomy';
import { clamp, lerp, type Vec } from '../../domain/math';
import type { Pose } from '../../domain/pose';
import { uneven } from './uneven';

/** A dash: from the thick end to the point. */
export interface Dash { a: Vec; b: Vec; w: number; /** A streak inside it, in whose lighter colour; black without. */ light?: number }
/** From what speed on, m/s; how long for each m/s, and at most, m. */
const FROM = 1.8, LONG = .022, MOST = .2;
/** One for so much of an edge, m; how wide, m; how far inside some begin, m; drawn anew so often, s; and how quickly the speed is followed, 1/s. */
const EVERY = .03, WIDE = .024, INSIDE = .05, REDRAWN = .035, FOLLOWS = 90;
/** Ahead of it the edge is frayed so much, m; and one in so many dashes behind has a streak of light that runs so far through, m. */
const FRAYS = .035, LIT = 3, THROUGH = .12;

interface Shape { a: Vec; b: Vec; ra: number; rb: number }
type What = 'legs' | 'arms' | 'trunk';
/** What he is made of: bars with round ends. Every one keeps its place in the list. */
function shapes(p: Pose): [What, 0 | 1, Shape][] {
  const list: [What, 0 | 1, Shape][] = [], add = (w: What, i: 0 | 1, a: Vec, b: Vec, ra: number, rb: number) => { list.push([w, i, { a: { ...a }, b: { ...b }, ra, rb }]); };
  for (const i of [0, 1] as const) {
    const s = p.soles[i] * p.facing, k = p.ankles[i], at = (x: number) => ({ x: k.x + p.facing * x * Math.cos(s) + .0475 * Math.sin(s), y: k.y + p.facing * x * Math.sin(s) - .0475 * Math.cos(s) });
    add('legs', i, p.hips[i], p.knees[i], .0675, .058); add('legs', i, p.knees[i], p.ankles[i], .05, .0475); add('legs', i, at(-SIZE.foot.heel), at(SIZE.foot.toe * .8), .033, .025);
    add('arms', i, p.shoulders[i], p.elbows[i], .0475, .043); add('arms', i, p.elbows[i], p.hands[i], .04, .0375); add('arms', i, p.hands[i], p.hands[i], .05, .05);
  }
  add('trunk', 0, p.pelvis, p.spine[2], .105, .1); add('trunk', 0, p.spine[2], p.spine[3], .11, .1); add('trunk', 0, p.head, p.head, SIZE.head, SIZE.head); return list;
}

/** Follows one body and says which dashes hang from it. */
export class Smear {
  private last: ReturnType<typeof shapes> | null = null; private speeds: { a: Vec; b: Vec }[] = []; private time = 0;
  /** How fast its fastest part is, m/s. */
  fastest = 0;
  step(dt: number, p: Pose) {
    const now = shapes(p), was = this.last, k = 1 - Math.exp(-FOLLOWS * dt); this.time += dt; this.last = now; this.fastest = 0; if (!was) { this.speeds = now.map(() => ({ a: { x: 0, y: 0 }, b: { x: 0, y: 0 } })); return; }
    now.forEach(([, , s], i) => { const o = was[i][2], v = this.speeds[i]; for (const e of ['a', 'b'] as const) { v[e].x += clamp((s[e].x - o[e].x) / dt - v[e].x, -30, 30) * k; v[e].y += clamp((s[e].y - o[e].y) / dt - v[e].y, -30, 30) * k; } this.fastest = Math.max(this.fastest, Math.hypot(v.a.x, v.a.y), Math.hypot(v.b.x, v.b.y)); });
  }
  /** `of`: which parts, or all of them. */
  dashes(of?: (what: What, side: 0 | 1) => boolean, /** Only what is faster than that, m/s. */ least = FROM, /** Whose colours. */ tone = 0, /** Frayed ahead as well. */ frays = true): Dash[] {
    const out: Dash[] = [], drawn = Math.floor(this.time / REDRAWN);
    this.last?.forEach(([what, side, { a, b, ra, rb }], n) => {
      if (of && !of(what, side)) return; const v = this.speeds[n], l = Math.hypot(b.x - a.x, b.y - a.y), u = l ? { x: (b.x - a.x) / l, y: (b.y - a.y) / l } : { x: 1, y: 0 }, seed = drawn * 17 + n * 3.7;
      /** At `t` along it, on the edge that looks that way. */
      const dash = (t: number, nx: number, ny: number, i: number) => {
        const vx = lerp(v.a.x, v.b.x, t), vy = lerp(v.a.y, v.b.y, t), speed = Math.hypot(vx, vy); if (speed < least) return;
        const dx = -vx / speed, dy = -vy / speed, on = nx * dx + ny * dy; 
        const r = lerp(ra, rb, t), pick = uneven(seed, i), x = lerp(a.x, b.x, t) + nx * r, y = lerp(a.y, b.y, t) + ny * r;
        if (on < -.12) { if (!frays || on > -.45 || i % 2) return; const f = FRAYS * lerp(.3, 1, pick) * clamp(speed / 8, .3, 1); out.push({ a: { x: x + dx * .012, y: y + dy * .012 }, b: { x: x - dx * f, y: y - dy * f }, w: WIDE * .8 }); return; }
        const tuft = .5 + .5 * Math.sin(i * .9 + drawn * 2.1), long = Math.min(MOST, (speed - FROM * .6) * LONG) * lerp(.22, 1, pick ** 2) * lerp(.45, 1.1, tuft) * lerp(.55, 1, clamp(on, 0, 1)), into = INSIDE * uneven(seed, i + 300) ** 2 * clamp(on, 0, 1) + .006;
        out.push({ a: { x: x - dx * into, y: y - dy * into }, b: { x: x + dx * long, y: y + dy * long }, w: WIDE * lerp(.55, 1.25, uneven(seed, i + 600)) * clamp(speed / 5, .5, 1) });
        if (on > .4 && !(i % LIT)) { const far = Math.min(THROUGH, r * 1.5) * lerp(.5, 1, uneven(seed, i + 500)); out.push({ a: { x, y }, b: { x: x - dx * far, y: y - dy * far }, w: WIDE * .9, light: tone }); }
      };
      const along = Math.round(l / EVERY); for (let i = 0; i < along; i++) { const t = (i + uneven(seed, i + 900)) / along; dash(t, -u.y, u.x, i); dash(t, u.y, -u.x, i + 100); }
      for (const [t, r, way] of [[0, ra, -1], [1, rb, 1]] as const) { const round = Math.max(3, Math.round(Math.PI * r / EVERY)); for (let i = 0; i < round; i++) { const q = ((i + uneven(seed, i + 950 + t * 50)) / round - .5) * Math.PI, c = Math.cos(q) * way, s = Math.sin(q); dash(t, u.x * c - u.y * s, u.y * c + u.x * s, i + 200 + t * 50); } }
    }); return out;
  }
}
