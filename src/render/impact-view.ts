import { clamp, lerp, type Vec } from '../domain/math';
import { COLOR } from './palette';
import type { Shapes } from './shapes';

interface Mark { at: Vec; age: number; blocked: boolean; way: number; weight: number }
const RAYS = 9, POINTS = 8, MOST = 3, RING = 25;
/** How long the star, the rays and the ring are seen, s. */
const STAR = .16, LASTS = .22, WAVE = .26;
/** From what weight on a blow sends out a ring. */
const RINGS = .55;
const out = (t: number) => 1 - (1 - t) ** 3;

/** Where a blow lands: a star, rays that shoot out from it and, for a hard one, a ring that runs outwards, all by the weight of the blow; and the swoosh behind the foot or the fist. */
export function impactView(S: Shapes, along: number) {
  const n = POINTS * 2 + 2, star = (hex: string, z: number) => Array.from({ length: MOST }, () => S.patch(hex, z, n));
  const layers = [star(COLOR.accent, .27), star(COLOR.info, .26), star(COLOR.cream, .25)], dull = [star(COLOR.steel, .27), star(COLOR.mark, .26), star(COLOR.white, .25)];
  const kinds = [false, true].map(blocked => ({ blocked, rays: S.bars(blocked ? COLOR.steel : COLOR.accent, .28, RAYS * MOST), rings: S.ribbons(blocked ? COLOR.mark : COLOR.flame, .29, MOST, RING), stars: blocked ? dull : layers }));
  const swoosh = S.ribbons(COLOR.shadows[2], 4.2, 3, along);
  /** A star that is longer the way the blow goes; every other point is shorter. */
  const spikes = ({ at, way }: Mark, r: number) => [at, ...Array.from({ length: POINTS * 2 + 1 }, (_, i) => { const a = i * Math.PI / POINTS, long = i % 2 ? .42 : i % 4 ? .78 : 1, on = 1 + .35 * Math.cos(a) * way; return { x: at.x + Math.cos(a) * r * long * on, y: at.y + Math.sin(a) * r * long }; })];
  return {
    draw(marks: readonly Mark[], swooshes: readonly (readonly Vec[])[]) {
      for (const { blocked, rays, rings, stars } of kinds) {
        const list = marks.filter(m => m.blocked === blocked).slice(-MOST);
        stars.forEach((layer, l) => layer.forEach((p, i) => { const m = list[i], t = m ? m.age / STAR : 1; p.show(t < 1); if (t < 1) p.set(spikes(m, lerp(.1, .4, m.weight) * (blocked ? .75 : 1) * [1, .72, .42][l] * (t < .25 ? lerp(.55, 1, t / .25) : 1 - ((t - .25) / .75) ** 2))); }));
        const bars = list.filter(m => m.weight > .15 && m.age < LASTS).flatMap(({ at, age, way, weight }) => {
          const t = clamp(age / LASTS, 0, 1), far = lerp(.2, .8, weight);
          return Array.from({ length: RAYS }, (_, i) => { const a = (i + .5) * 2 * Math.PI / RAYS, l = far * (.8 + .4 * Math.cos(a) * way + (i % 2 ? .16 : -.1)), x = Math.cos(a), y = Math.sin(a), to = .08 + l * out(t), from = .08 + l * clamp(out(t) * 1.3 - .45, 0, 1); return { a: { x: at.x + x * from, y: at.y + y * from }, b: { x: at.x + x * to, y: at.y + y * to }, w: lerp(.02, .05, weight) * (1 - t * .7) }; });
        });
        rays.show(!!bars.length); if (bars.length) rays.set(bars);
        rings.set(list.filter(m => m.weight > RINGS && m.age < WAVE).map(({ at, age, weight }) => { const t = age / WAVE, r = lerp(.12, .85, out(t)) * weight, w = .07 * weight * (1 - t); return Array.from({ length: RING }, (_, i) => { const a = i * 2 * Math.PI / (RING - 1), x = Math.cos(a), y = Math.sin(a); return [{ x: at.x + x * (r + w), y: at.y + y * (r + w) }, { x: at.x + x * r, y: at.y + y * r }]; }).flat(); }));
      }
      swoosh.set(swooshes.slice(0, 3));
    },
  };
}
