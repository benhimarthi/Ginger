import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Over the head of the other one: a flat dot for each quick step back, in a straight line, blue while he has it and grey once it is used. */
export function stepsView(S: Shapes, count: number, up = .62) {
  const R = .03, APART = .11, dots = Array.from({ length: count }, () => S.circle(COLOR.near, -2.5, R)); let blue = count;
  return {
    draw(has: number, head: Vec, on: boolean) {
      if (has !== blue) { blue = has; dots.forEach((d, i) => S.tint(d, i < has ? COLOR.near : COLOR.mark)); }
      dots.forEach((d, i) => { d.setEnabled(on); if (on) put(d, { x: head.x + (i - (count - 1) / 2) * APART, y: head.y + up }); });
    },
  };
}
