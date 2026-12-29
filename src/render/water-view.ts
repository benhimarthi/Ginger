import { CELL, MOST_BUBBLES, MOST_DROPS, type Water } from '../domain/water';
import type { Ground } from '../domain/terrain';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Water you can see through, in front of everything that is in it, with its surface as a darker band that moves with the waves. */
export function waterView(S: Shapes, waters: readonly Water[], ground: Ground) {
  const views = waters.map(w => {
    const xs = Array.from(w.h, (_, i) => w.pool.from + i * CELL), bed = xs.map((x, i) => Math.min(w.pool.y, ground(i === xs.length - 1 ? x - .01 : x)));
    return { w, xs, bed, body: S.sheet(COLOR.water, -1, .34, xs.length), skin: S.sheet(COLOR.waterEdge, -1.1, .85, xs.length) };
  });
  const drops = Array.from({ length: MOST_DROPS }, () => S.circle(COLOR.waterEdge, -1.2, .01));
  const bubbles = Array.from({ length: MOST_BUBBLES }, () => S.circle(COLOR.white, -1.05, .01));
  return {
    draw(now: readonly Water[]) {
      views.forEach((v, k) => {
        const { h, pool } = now[k], on = S.sees(v.xs[0], v.xs[v.xs.length - 1]); v.body.show(on); v.skin.show(on); if (!on) return;
        const top = v.xs.map((_, i) => Math.max(v.bed[i], pool.y + h[i]));
        v.body.set(v.xs, top, v.bed); v.skin.set(v.xs, top, top.map((y, i) => Math.max(v.bed[i] - .001, y - .028)));
      });
      for (const [round, list] of [[drops, now.flatMap(w => w.drops)], [bubbles, now.flatMap(w => w.bubbles)]] as const) round.forEach((m, i) => { const d = list[i]; m.setEnabled(!!d); if (d) { put(m, d.at); m.scaling.set(d.r, d.r, 1); } });
    },
  };
}
