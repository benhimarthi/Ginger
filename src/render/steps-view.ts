import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Over the head of the other one, in a soft curve: a dot for each quick step back. Blue and shining while he has it; used, it pops and stays behind small and grey. */
export function stepsView(S: Shapes, count: number, up = .64) {
  const BIG = .042, SMALL = .025, APART = .13, LASTS = .3;
  const dots = Array.from({ length: count }, () => ({ pop: S.circle(COLOR.near, -2.44, BIG), rim: S.circle(COLOR.far, -2.46, BIG), dot: S.circle(COLOR.near, -2.5, BIG), shine: S.circle(COLOR.white, -2.54, .011), /** 1 = blue, 0 = grey. */ k: 1, /** Since it was used, s. */ since: 9, blue: true }));
  return {
    draw(has: number, head: Vec, on: boolean, dt: number, calm: boolean) {
      dots.forEach((d, i) => {
        const blue = i < has; if (blue !== d.blue) { d.blue = blue; d.since = blue ? 9 : 0; S.tint(d.dot, blue ? COLOR.near : COLOR.mark); } d.since += dt; d.k = calm ? +blue : Math.min(1, Math.max(0, d.k + (blue ? dt : -dt) / .18));
        const u = i - (count - 1) / 2, at = { x: head.x + u * APART, y: head.y + up - u * u * .012 }, swell = blue ? 1 + .35 * Math.sin(Math.PI * d.k) : 1, r = (SMALL + (BIG - SMALL) * d.k) * swell, pops = on && !calm && d.since < LASTS;
        d.dot.setEnabled(on); d.rim.setEnabled(on && blue); d.shine.setEnabled(on && blue); d.pop.setEnabled(pops); if (!on) return;
        put(d.dot, at); d.dot.scaling.set(r, r, 1); put(d.rim, at); d.rim.scaling.set(r + .009, r + .009, 1); put(d.shine, { x: at.x - r * .32, y: at.y + r * .36 }); d.shine.scaling.set(r * .27, r * .27, 1);
        if (pops) { const q = d.since / LASTS, w = BIG * (1 + 1.3 * q); put(d.pop, at); d.pop.scaling.set(w, w, 1); d.pop.visibility = .55 * (1 - q); }
      });
    },
  };
}
