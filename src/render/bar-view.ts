import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** A bar above the head: the charge of a jump, or what health is left. */
export function barView(S: Shapes, hex: string = COLOR.ink, up = .26) {
  const back = S.box(COLOR.mark, -2), fill = S.box(hex, -2.1), W = .5, H = .05;
  return {
    draw(power: number, head: Vec, on = power > .02) {
      back.setEnabled(on); fill.setEnabled(on && power > 0);
      if (!on) return;
      put(back, { x: head.x, y: head.y + up }); back.scaling.set(W, H, 1);
      put(fill, { x: head.x - W * (1 - power) / 2, y: head.y + up }); fill.scaling.set(W * power, H, 1);
    },
  };
}
