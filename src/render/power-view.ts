import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** A bar above the head that fills while a jump is charging. */
export function powerView(S: Shapes) {
  const back = S.box(COLOR.mark, -2), fill = S.box(COLOR.ink, -2.1), W = .5, H = .05;
  return {
    draw(power: number, head: Vec) {
      const on = power > .02;
      back.setEnabled(on); fill.setEnabled(on);
      if (!on) return;
      put(back, { x: head.x, y: head.y + .26 }); back.scaling.set(W, H, 1);
      put(fill, { x: head.x - W * (1 - power) / 2, y: head.y + .26 }); fill.scaling.set(W * power, H, 1);
    },
  };
}
