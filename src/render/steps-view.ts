import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Over the head of the other one: the quick steps back he still has, one little bar each, blue while he has it, and grey filling up while it comes back. */
export function stepsView(S: Shapes, count: number, up = .655) {
  const W = .64, H = .08, GAP = .03, RIM = .025, one = (W - GAP * (count - 1)) / count, rim = S.box(COLOR.ink, -2.4);
  const bars = Array.from({ length: count }, () => ({ empty: S.box(COLOR.white, -2.45), coming: S.box(COLOR.mark, -2.5), ready: S.box(COLOR.near, -2.5) }));
  return {
    draw(has: number, /** How far the next one is, 0 to 1. */ next: number, head: Vec, on: boolean) {
      rim.setEnabled(on); if (on) { put(rim, { x: head.x, y: head.y + up }); rim.scaling.set(W + 2 * RIM, H + 2 * RIM, 1); }
      bars.forEach(({ empty, coming, ready }, i) => {
        const part = i === has ? next : 0, x = head.x - W / 2 + i * (one + GAP), y = head.y + up; empty.setEnabled(on && i >= has); coming.setEnabled(on && part > 0); ready.setEnabled(on && i < has); if (!on) return;
        for (const b of [empty, ready]) { put(b, { x: x + one / 2, y }); b.scaling.set(one, H, 1); }
        if (part > 0) { put(coming, { x: x + one * part / 2, y }); coming.scaling.set(one * part, H, 1); }
      });
    },
  };
}
