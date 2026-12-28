import type { Vec } from '../domain/math';
import { Line, type Shapes } from './shapes';

/** Real collision outlines. Green = in control, red = limp, black = thrown object (strength null). */
export function colliderView(S: Shapes, max: number) {
  const loops = Array.from({ length: max }, () => new Line(S, 24, -.08, '#000000', true));
  const draw = (all: { points: Vec[]; strength: number | null }[]) => loops.forEach((l, i) => {
    const c = all[i];
    l.show(!!c);
    if (!c) return;
    l.set(c.points);
    l.color(c.strength === null ? [.08, .08, .1] : [1 - c.strength * .95, .15 + c.strength * .6, .15 + c.strength * .1]);
  });
  return { draw };
}
