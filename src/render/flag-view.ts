import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** A flag at every place he comes back to, coloured once he has been there, and a big one at the end. */
export function flagView(S: Shapes, at: readonly Vec[], goal: Vec) {
  const one = ({ x, y }: Vec, high: number) => { const size = high * .17; span(S.box(COLOR.gun, 5.3), { x, y }, { x, y: y + high }, .05); const c = S.triangle(COLOR.mark, 5.25); put(c, { x: x + size * .55, y: y + high - size * .9 }); c.scaling.set(size, size, 1); return c; };
  const small = at.map(p => one(p, 2.1)), big = one(goal, 5); let was = -2;
  return { draw(part: number, done: boolean) { const now = done ? small.length : part; if (now === was) return; was = now; small.forEach((m, i) => S.tint(m, i <= part ? COLOR.accent : COLOR.mark)); S.tint(big, done ? COLOR.info : COLOR.mark); } };
}
