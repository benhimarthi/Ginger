/** The simple picture of a blow: a few short lines that spring outwards from where it landed, and nothing else. In the little films of the menu, and in the game for whoever wants it plain. */
import type { Vec } from '../domain/math';

/** They are seen for so long, s; how many there are, how wide, m. */
export const TICKS = { secs: .16, n: 7, w: .022 };
export const ticks = (at: Vec, age: number): { a: Vec; b: Vec; w: number }[] => age >= TICKS.secs ? [] : Array.from({ length: TICKS.n }, (_, i) => {
  const a = i * .9 + .3, r = .1 + age * 1.6, out = r + .14 * (1 - age / TICKS.secs), x = Math.cos(a), y = Math.sin(a); return { a: { x: at.x + r * x, y: at.y + r * y }, b: { x: at.x + out * x, y: at.y + out * y }, w: TICKS.w };
});

/** What became of a blow: it got through, ended on his guard, was knocked aside, met another one half way, somebody slipped away from it, or it met nothing at all. */
export type Outcome = 'hit' | 'block' | 'parry' | 'clash' | 'dodge' | 'miss';
type Bar = { a: Vec; b: Vec; w: number };
/** Each is seen for so long, s. */
export const SEEN: Record<Outcome, number> = { hit: .26, block: .26, parry: .34, clash: .26, dodge: .34, miss: .3 };
/** At most so many lines in one of them. */
export const LINES = 16;
/** A sign of its own for each, told apart by its shape alone: a star; a wall; a wall doubled; a cross; lines left behind by the one who got away; an empty ring. `way`: where the blow was going, `weight`: how hard, 0 to 1. */
export function sign(what: Outcome, at: Vec, age: number, way: number, weight: number): Bar[] {
  const t = age / SEEN[what]; if (t >= 1) return []; const go = 1 - (1 - t) ** 3, thin = Math.min(1, (1 - t) * 2.5);
  const bow = (x: number, r: number, w: number): Bar[] => { const p = Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - .5) * 1.9; return { x: at.x + way * (x - r * Math.cos(a)), y: at.y + r * Math.sin(a) }; }); return p.slice(1).map((b, i) => ({ a: p[i], b, w: w * thin })); };
  if (what === 'hit') { const n = 8, k = 1 + .6 * weight, r = (.07 + .1 * go) * k, out = r + .17 * k * thin; return Array.from({ length: n }, (_, i) => { const a = (i + .5) * 2 * Math.PI / n, x = Math.cos(a), y = Math.sin(a); return { a: { x: at.x + r * x, y: at.y + r * y }, b: { x: at.x + out * x, y: at.y + out * y }, w: .036 + .014 * weight }; }); }
  if (what === 'block') return bow(.1 - .05 * go, .36, .065);
  if (what === 'parry') return [...bow(.1 - .05 * go, .36, .065), ...bow(-.04 - .16 * go, .4, .04)];
  if (what === 'clash') { const r = .12 + .14 * go; return [1, -1].map(s => ({ a: { x: at.x - r, y: at.y - s * r }, b: { x: at.x + r, y: at.y + s * r }, w: .045 * thin })); }
  if (what === 'dodge') return [-.2, 0, .2].map((y, i) => { const from = .3 + (i === 1 ? .08 : 0), l = (.42 - (i === 1 ? 0 : .12)) * thin; return { a: { x: at.x + way * from, y: at.y + y }, b: { x: at.x + way * (from + l), y: at.y + y }, w: .04 }; });
  const r = .09 + .05 * go, n = 14, p = (i: number) => ({ x: at.x + r * Math.cos(i * 2 * Math.PI / n), y: at.y + r * Math.sin(i * 2 * Math.PI / n) }); return Array.from({ length: n }, (_, i) => ({ a: p(i), b: p(i + 1), w: .038 * thin }));
}
