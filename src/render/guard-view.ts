import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** The bar of his guard, in a frame so that it is seen when it is empty too. Broken, the frame turns orange and blinks while the guard comes back. */
export function guardView(S: Shapes, up: number) {
  const W = .5, H = .05, RIM = .016, rim = S.box(COLOR.ink, -1.9), empty = S.box(COLOR.white, -2), fill = S.box(COLOR.steel, -2.1); let time = 0, shown = '', filled = '';
  return {
    /** `back`: how much of it has come back while it is broken; null: it is not. `calm`: nothing may blink. */
    draw(level: number, back: number | null, head: Vec, on: boolean, dt: number, calm: boolean) {
      const broken = back !== null, full = broken ? back : level; for (const m of [rim, empty]) m.setEnabled(on); fill.setEnabled(on && full > 0); if (!on) return;
      time = broken ? time + dt : 0; const hex = broken && (calm || time % .3 < .2) ? COLOR.flame : COLOR.ink, into = broken ? COLOR.flame : COLOR.steel; if (hex !== shown) S.tint(rim, shown = hex); if (into !== filled) S.tint(fill, filled = into);
      const y = head.y + up; put(rim, { x: head.x, y }); rim.scaling.set(W + 2 * RIM, H + 2 * RIM, 1); put(empty, { x: head.x, y }); empty.scaling.set(W, H, 1); put(fill, { x: head.x - W * (1 - full) / 2, y }); fill.scaling.set(W * full, H, 1);
    },
  };
}
