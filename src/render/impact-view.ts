import { clamp, lerp, type Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

interface Mark { at: Vec; age: number; blocked: boolean; way: number; weight: number; seed: number }
const RAYS = 13, POINTS = 13, MOST = 3, RING = 25, CHIPS = 20, STROKES = 24, FRONT = 60, DASHES = 420;
/** How long the star, the rays and the ring are seen, s. */
const STAR = .18, LASTS = .24, WAVE = .26;
/** From what weight on a blow sends out a ring as well. */
const RINGS = .9;
const out = (t: number) => 1 - (1 - t) ** 3;
const uneven = (seed: number, i: number) => { const x = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return x - Math.floor(x); };

/**
 * After drawn sheets of impacts. Where a blow lands: a star with long, uneven spikes and a black edge, lines that shoot out of it, and a ring for
 * the very hardest, all by the weight of the blow; chips; and torn lines, black and pale, behind whatever moves fast.
 */
export function impactView(S: Shapes, along: number) {
  const n = POINTS * 2 + 2, star = (hex: string, z: number) => Array.from({ length: MOST }, () => S.patch(hex, z, n));
  const kinds = [false, true].map(blocked => ({ blocked, rays: S.ribbons(COLOR.ink, .285, RAYS * MOST, 2), rings: S.ribbons(blocked ? COLOR.mark : COLOR.flame, .29, MOST, RING), stars: blocked ? [star(COLOR.steel, .27), star(COLOR.mark, .26), star(COLOR.white, .25)] : [star(COLOR.ink, .27), star(COLOR.flame, .265), star(COLOR.info, .26), star(COLOR.cream, .25)] }));
  const pale = S.ribbons(COLOR.shadows[2], 4.25, STROKES, along), ink = S.ribbons(COLOR.ink, 4.2, STROKES * 2, along), over = [S.ribbons(COLOR.shadows[1], .245, 16, along), S.ribbons(COLOR.ink, .24, FRONT, along)], edge = S.ribbons(COLOR.ink, .235, DASHES, 2), bits = Array.from({ length: CHIPS }, () => S.triangle(COLOR.steel, .3));
  /** Each spike its own length and place, longest the way the blow goes. `edge` keeps the inner layers that much inside, m. */
  const spikes = ({ at, way, seed }: Mark, r: number, edge: number) => {
    const tip = (i: number) => { const a = (i + (uneven(seed, i) - .5) * .6) * 2 * Math.PI / POINTS, l = lerp(.5, 1.15, uneven(seed, i + 20) ** 1.6) * (1 + .4 * Math.cos(a) * way); return { a, l }; };
    const ring = Array.from({ length: POINTS }, (_, i) => { const p = tip(i), q = tip((i + 1) % POINTS), b = (p.a + q.a + (i === POINTS - 1 ? 2 * Math.PI : 0)) / 2, l = Math.max(.01, r * p.l - edge * 2.2), m = Math.max(.008, r * .34 - edge); return [{ x: at.x + Math.cos(p.a) * l, y: at.y + Math.sin(p.a) * l }, { x: at.x + Math.cos(b) * m, y: at.y + Math.sin(b) * m }]; }).flat();
    return [at, ...ring, ring[0]];
  };
  /** Pointed at the end, and at the beginning too when it does not start at the limb. */
  const torn = ({ path, w }: { path: readonly Vec[]; w: number }) => path.flatMap((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = i / (path.length - 1), h = w / 2 * Math.min(1, .35 + t * 4) * (1 - t) ** .8, x = -(b.y - a.y) / l * h, y = (b.x - a.x) / l * h; return [{ x: p.x + x, y: p.y + y }, { x: p.x - x, y: p.y - y }];
  });
  return {
    draw(marks: readonly Mark[], strokes: readonly { path: Vec[]; w: number; ink: boolean; front?: boolean }[], chips: readonly { at: Vec; r: number; turn: number; age: number }[], dashes: readonly { a: Vec; b: Vec; w: number }[]) {
      for (const { blocked, rays, rings, stars } of kinds) {
        const list = marks.filter(m => m.blocked === blocked).slice(-MOST);
        stars.forEach((layer, k) => layer.forEach((p, i) => {
          const m = list[i], t = m ? m.age / STAR : 1; p.show(t < 1); if (t >= 1) return;
          const size = lerp(.13, .55, m.weight) * (blocked ? .75 : 1) * (t < .2 ? lerp(.6, 1, t / .2) : 1 - ((t - .2) / .8) ** 2); p.set(spikes(m, size * [1, 1, .8, .6][k], [0, .014, .02, .03][k] * Math.min(1, size * 3)));
        }));
        rays.set(list.filter(m => m.weight > .15 && m.age < LASTS).flatMap(({ at, age, way, weight, seed }) => {
          const t = clamp(age / LASTS, 0, 1), far = lerp(.22, .95, weight);
          return Array.from({ length: RAYS }, (_, i) => { const a = (i + uneven(seed, i + 50)) * 2 * Math.PI / RAYS, l = far * lerp(.45, 1.1, uneven(seed, i + 70)) * (1 + .45 * Math.cos(a) * way), x = Math.cos(a), y = Math.sin(a), to = .1 + l * out(t), from = .1 + l * clamp(out(t) * 1.3 - .5, 0, 1), w = lerp(.012, .034, weight) * (1 - t * .6); // thick inside, pointed outside
            return [{ x: at.x + x * from - y * w, y: at.y + y * from + x * w }, { x: at.x + x * from + y * w, y: at.y + y * from - x * w }, { x: at.x + x * to, y: at.y + y * to }, { x: at.x + x * to, y: at.y + y * to }]; });
        }));
        rings.set(list.filter(m => m.weight > RINGS && m.age < WAVE).map(({ at, age, weight }) => { const t = age / WAVE, r = lerp(.12, .85, out(t)) * weight, w = .07 * weight * (1 - t); return Array.from({ length: RING }, (_, i) => { const a = i * 2 * Math.PI / (RING - 1), x = Math.cos(a), y = Math.sin(a); return [{ x: at.x + x * (r + w), y: at.y + y * (r + w) }, { x: at.x + x * r, y: at.y + y * r }]; }).flat(); }));
      }
      over[0].set(strokes.filter(s => s.front && !s.ink).slice(0, 16).map(torn)); over[1].set(strokes.filter(s => s.front && s.ink).slice(0, FRONT).map(torn));
      pale.set(strokes.filter(s => !s.front && !s.ink).slice(0, STROKES).map(torn)); ink.set(strokes.filter(s => !s.front && s.ink).slice(0, STROKES * 2).map(torn));
      edge.set((dashes.length > DASHES ? dashes.filter((_, i) => i * DASHES % dashes.length < DASHES) : dashes).map(({ a, b, w }) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; return [{ x: a.x + x, y: a.y + y }, { x: a.x - x, y: a.y - y }, b, b]; }));
      bits.forEach((m, i) => { const c = chips[i]; m.setEnabled(!!c); if (!c) return; put(m, c.at, c.turn); const r = c.r * clamp((.5 - c.age) / .15, 0, 1); m.scaling.set(r, r, 1); });
    },
  };
}
