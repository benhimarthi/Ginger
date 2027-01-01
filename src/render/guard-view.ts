import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** The bar of his guard, in a frame so that it is seen when it is empty too. Broken, the frame turns orange and blinks while the guard comes back. */
export function guardView(S: Shapes, up: number) {
  const W = .5, H = .042, RIM = .01; let time = 0, shown = '', filled = '';
  /** A bar with round ends. */
  const round = (hex: string, z: number) => { const parts = [S.box(hex, z), S.circle(hex, z, 1), S.circle(hex, z, 1)], [bar, ...ends] = parts; return {
    tint: (to: string) => parts.forEach(m => S.tint(m, to)), show: (on: boolean) => parts.forEach(m => m.setEnabled(on)),
    lay(x0: number, x1: number, y: number, h: number) { const r = Math.min(h, x1 - x0) / 2; put(bar, { x: (x0 + x1) / 2, y }); bar.scaling.set(Math.max(0, x1 - x0 - 2 * r), 2 * r, 1); ends.forEach((m, i) => { put(m, { x: i ? x1 - r : x0 + r, y }); m.scaling.set(r, r, 1); }); },
  }; };
  const rim = round(COLOR.ink, -1.9), empty = round(COLOR.white, -2), fill = round(COLOR.steel, -2.1);
  return {
    /** `back`: how much of it has come back while it is broken; null: it is not. `calm`: nothing may blink. */
    draw(level: number, back: number | null, head: Vec, on: boolean, dt: number, calm: boolean) {
      const broken = back !== null, full = broken ? back : level; rim.show(on); empty.show(on); fill.show(on && full > 0); if (!on) return;
      time = broken ? time + dt : 0; const hex = broken && (calm || time % .3 < .2) ? COLOR.flame : COLOR.ink, into = broken ? COLOR.flame : COLOR.steel; if (hex !== shown) rim.tint(shown = hex); if (into !== filled) fill.tint(filled = into);
      const y = head.y + up, x = head.x - W / 2; rim.lay(x - RIM, x + W + RIM, y, H + 2 * RIM); empty.lay(x, x + W, y, H); fill.lay(x, x + W * full, y, H);
    },
  };
}
