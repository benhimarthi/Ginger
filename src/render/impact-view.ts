import { clamp, lerp, type Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

interface Mark { at: Vec; age: number; blocked: boolean; way: number; weight: number; seed: number }
interface Slam { at: Vec; age: number; hard: number; seed: number }
const POINTS = 11, MOST = 3, CHIPS = 10, STROKES = 40, FRONT = 60, DASHES = 420, TEETH = 7, SPRAY = 14;
/** How long the star, the blades and the spray on the ground are seen, s. */
const STAR = .15, BLADE = .2, SPRAYS = .24;
/** From what weight on a blow sends out a blade, and a second one on the far side. */
const ONE = .3, TWO = .7;
const out = (t: number) => 1 - (1 - t) ** 3;
const uneven = (seed: number, i: number) => { const x = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return x - Math.floor(x); };

/**
 * After drawn sheets of impacts; few things, and bold. Where a blow lands: a small star with uneven spikes, and tall torn blades that stand
 * across the way of the blow; what comes down on the ground throws up a flat spray along it; whatever moves fast is drawn out behind in its own colour.
 */
export function impactView(S: Shapes, along: number) {
  const n = POINTS * 2 + 2, star = (hex: string, z: number) => Array.from({ length: MOST }, () => S.patch(hex, z, n));
  const kinds = [false, true].map(blocked => ({ blocked, stars: blocked ? [star(COLOR.steel, .27), star(COLOR.mark, .26), star(COLOR.white, .25)] : [star(COLOR.ink, .27), star(COLOR.flame, .265), star(COLOR.info, .26), star(COLOR.cream, .25)] }));
  const edges = S.ribbons(COLOR.ink, .29, MOST * 2, TEETH * 2 + 1), blades = S.ribbons(COLOR.white, .285, MOST * 2, TEETH * 2 + 1), sprayed = S.ribbons(COLOR.ink, .29, SPRAY * 2, 2), white = S.ribbons(COLOR.white, .285, SPRAY * 2, 2);
  const drawn = COLOR.drawn.map(([own, far]) => [S.ribbons(far, 4.25, STROKES, along), S.ribbons(own, 4.22, STROKES, along)]), ink = S.ribbons(COLOR.ink, 4.2, STROKES, along), over = S.ribbons(COLOR.ink, .24, FRONT, along), edge = S.ribbons(COLOR.ink, .235, DASHES, 2), bits = Array.from({ length: CHIPS }, () => S.triangle(COLOR.steel, .3));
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
  /** Colour stays broad nearly to its torn end. */
  const broad = ({ path, w }: { path: readonly Vec[]; w: number }) => path.flatMap((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = i / (path.length - 1), h = w / 2 * Math.min(1, (1 - t) * 2.2), x = -(b.y - a.y) / l * h, y = (b.x - a.x) / l * h; return [{ x: p.x + x, y: p.y + y }, { x: p.x - x, y: p.y - y }];
  });
  /** A tall blade through (x, y), leaning a little, pointed at both ends and torn on its sides. `more`: that much wider and longer, for its edge. */
  const blade = (x: number, y: number, tall: number, wide: number, lean: number, seed: number, more: number) => Array.from({ length: TEETH * 2 + 1 }, (_, i) => {
    const t = i / TEETH - 1, up = t * (tall + more * 5), h = (wide * (1 - Math.abs(t)) ** .8 + (Math.abs(t) === 1 ? 0 : more)) * (i % 2 ? 1.1 : .8), k = (uneven(seed, i) - .5) * wide * .45 * (1 - Math.abs(t)); return [{ x: x + lean * up + k - h, y: y + up }, { x: x + lean * up + k + h, y: y + up }];
  }).flat();
  return {
    draw(marks: readonly Mark[], strokes: readonly { path: Vec[]; w: number; ink: boolean; front?: boolean; tone?: number; far?: boolean }[], chips: readonly { at: Vec; r: number; turn: number; age: number }[], dashes: readonly { a: Vec; b: Vec; w: number }[], slams: readonly Slam[]) {
      for (const { blocked, stars } of kinds) {
        const list = marks.filter(m => m.blocked === blocked).slice(-MOST);
        stars.forEach((layer, k) => layer.forEach((p, i) => {
          const m = list[i], t = m ? m.age / STAR : 1; p.show(t < 1); if (t >= 1) return;
          const size = lerp(.11, .34, m.weight) * (blocked ? .75 : 1) * (t < .2 ? lerp(.6, 1, t / .2) : 1 - ((t - .2) / .8) ** 2); p.set(spikes(m, size * [1, 1, .8, .6][k], [0, .012, .018, .026][k] * Math.min(1, size * 3)));
        }));
      }
      const stands = marks.filter(m => m.weight > ONE && m.age < BLADE).slice(-MOST).flatMap(({ at, age, way, weight, seed, blocked }) => (weight > TWO ? [0, 1] : [0]).map(k => {
        const t = age / BLADE, far = k ? .34 : .06, tall = lerp(.28, .85, weight) * (k ? 1 : .72) * lerp(.55, 1, out(t)) * (blocked ? .7 : 1), wide = lerp(.03, .075, weight) * (1 - t) ** .7; return { x: at.x + way * (far + (k ? .25 : .06) * out(t)), y: at.y, tall, wide, lean: way * -.1 * (k ? 1 : -.6), seed: seed + k * 9 };
      }));
      edges.set(stands.map(b => blade(b.x, b.y, b.tall, b.wide, b.lean, b.seed, .011 * Math.min(1, b.wide * 40)))); blades.set(stands.map(b => blade(b.x, b.y, b.tall, b.wide, b.lean, b.seed, 0)));
      const sprays = slams.filter(m => m.age < SPRAYS).slice(-2).flatMap(({ at, age, hard, seed }) => Array.from({ length: SPRAY }, (_, i) => {
        const t = age / SPRAYS, side = i % 2 ? 1 : -1, a = lerp(.05, .75, uneven(seed, i) ** 1.7), l = lerp(.35, 1.05, uneven(seed, i + 20)) * (1 - a * .5) * lerp(.5, 1, hard) * out(Math.min(1, t * 1.5)), from = lerp(.05, .4, uneven(seed, i + 40)) + .12 * out(t), w = .1 * (1 - t) ** .7; return { x: at.x + side * from, y: at.y + .015, dx: side * Math.cos(a) * l, dy: Math.sin(a) * l, w };
      }));
      const spike = (more: number) => sprays.map(({ x, y, dx, dy, w }) => { const l = Math.hypot(dx, dy) || 1, h = w / 2 + (w > .01 ? more : 0), nx = -dy / l * h, ny = dx / l * h, tip = { x: x + dx * (1 + more * 6), y: y + dy * (1 + more * 6) }; return [{ x: x + nx, y: Math.max(y, y + ny) }, { x: x - nx, y: Math.max(y, y - ny) }, tip, tip]; });
      sprayed.set(spike(.012)); white.set(spike(0));
      drawn.forEach((two, tone) => two.forEach((r, own) => r.set(strokes.filter(s => !s.front && !s.ink && (s.tone ?? 0) === tone && s.far !== !!own).slice(0, STROKES).map(broad))));
      ink.set(strokes.filter(s => !s.front && s.ink).slice(0, STROKES).map(torn)); over.set(strokes.filter(s => s.front).slice(0, FRONT).map(torn));
      edge.set((dashes.length > DASHES ? dashes.filter((_, i) => i * DASHES % dashes.length < DASHES) : dashes).map(({ a, b, w }) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; return [{ x: a.x + x, y: a.y + y }, { x: a.x - x, y: a.y - y }, b, b]; }));
      bits.forEach((m, i) => { const c = chips[i]; m.setEnabled(!!c); if (!c) return; put(m, c.at, c.turn); const r = c.r * clamp((.5 - c.age) / .15, 0, 1); m.scaling.set(r, r, 1); });
    },
  };
}
