import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** Coils of rope lying about: two rings of rope, one behind the other, with a loose end. */
export function coilView(S: Shapes, count: number) {
  const all = Array.from({ length: count }, () => ({ back: S.circle(COLOR.dustDark, 3.6, .15), hole: S.circle(COLOR.white, 3.55, .07), front: S.circle(COLOR.rope, 3.5, .15), eye: S.circle(COLOR.white, 3.45, .07), end: S.box(COLOR.rope, 3.4) }));
  return {
    draw(coils: readonly { at: Vec; gone: number }[]) {
      all.forEach((c, i) => {
        const o = coils[i], on = !!o && !o.gone; for (const m of Object.values(c)) m.setEnabled(on); if (!on) return; const { x, y } = o.at;
        put(c.back, { x: x + .08, y: y + .15 }); put(c.hole, { x: x + .08, y: y + .15 }); put(c.front, { x: x - .05, y: y + .15 }); put(c.eye, { x: x - .05, y: y + .15 }); span(c.end, { x: x - .1, y: y + .02 }, { x: x - .34, y: y + .03 }, .035);
      });
    },
  };
}
