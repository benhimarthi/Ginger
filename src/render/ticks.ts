/** The simple picture of a blow: a few short lines that spring outwards from where it landed, and nothing else. In the little films of the menu, and in the game for whoever wants it plain. */
import type { Vec } from '../domain/math';

/** They are seen for so long, s; how many there are, how wide, m. */
export const TICKS = { secs: .16, n: 7, w: .022 };
export const ticks = (at: Vec, age: number): { a: Vec; b: Vec; w: number }[] => age >= TICKS.secs ? [] : Array.from({ length: TICKS.n }, (_, i) => {
  const a = i * .9 + .3, r = .1 + age * 1.6, out = r + .14 * (1 - age / TICKS.secs), x = Math.cos(a), y = Math.sin(a); return { a: { x: at.x + r * x, y: at.y + r * y }, b: { x: at.x + out * x, y: at.y + out * y }, w: TICKS.w };
});
