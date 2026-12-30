import { clamp, lerp, type Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

interface Mark { at: Vec; age: number; blocked: boolean; way: number; weight: number; seed: number; great: boolean; from: Vec }
interface Slam { at: Vec; age: number; hard: number; seed: number }
const POINTS = 11, MOST = 3, CHIPS = 24, RINGS = 3, ROUND = 15, RUSH = 64, STROKES = 40, DASHES = 420, SPRAY = 14, PUFFS = 6;
/** How long the star and the spray on the ground are seen, s. */
const STAR = .15, SPRAYS = .24, AIR = .28, SMOKE = [.08, .42];
const out = (t: number) => 1 - (1 - t) ** 3;
const uneven = (seed: number, i: number) => { const x = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return x - Math.floor(x); };

/**
 * After drawn sheets of impacts; few things, and bold. Where a blow lands: a small burst, white in the middle, that shoots out the way of the blow and melts into soft smoke; what comes down on the ground throws up a flat spray along it; whatever moves fast is drawn out behind in its own colour.
 * Only the hardest blows shove rings of air ahead of them, from who strikes through whom they hit, with lines all around that point there.
 */
export function impactView(S: Shapes, along: number) {
  const n = POINTS * 2 + 2, star = (hex: string, z: number) => Array.from({ length: MOST }, () => S.patch(hex, z, n));
  const kinds = [false, true].map(blocked => ({ blocked, stars: blocked ? [star(COLOR.steel, .27), star(COLOR.mark, .26), star(COLOR.white, .25)] : [star(COLOR.flame, .232), star(COLOR.glow, .23), star(COLOR.cream, .228), star(COLOR.white, .226)] }));
  const smoke = Array.from({ length: MOST * PUFFS }, (_, i) => S.cloud(i % 3 ? COLOR.glow : COLOR.cream, .22 - i * .0005));
  const sprayed = S.ribbons(COLOR.ink, .29, SPRAY * 2, 2), white = S.ribbons(COLOR.white, .285, SPRAY * 2, 2);
  const rings = [4.3, .28].map(z => [S.ribbons(COLOR.air, z, RINGS * 2, ROUND), S.ribbons(COLOR.airLight, z - .005, RINGS * 2, ROUND)]), rush = S.ribbons(COLOR.rush, 9, RUSH, 2), lit = COLOR.drawn.map(([own]) => S.ribbons(own, .236, DASHES >> 1, 2));
  const drawn = COLOR.drawn.map(([own, far]) => [S.ribbons(far, 4.25, STROKES, along), S.ribbons(own, 4.22, STROKES, along)]), ink = S.ribbons(COLOR.ink, 4.2, STROKES, along), edge = S.ribbons(COLOR.ink, .235, DASHES, 2), bits = Array.from({ length: CHIPS }, () => S.triangle(COLOR.steel, .3));
  /** Each spike its own length and place, longest the way the blow goes. `edge` keeps the inner layers that much inside, m. */
  const spikes = ({ at, way, seed, weight, blocked }: Mark, r: number, edge: number) => {
    const tip = (i: number) => { const a = (i + (uneven(seed, i) - .5) * .6) * 2 * Math.PI / POINTS, l = lerp(.5, 1.15, uneven(seed, i + 20) ** 1.6) * (1 + .4 * Math.cos(a) * way + (blocked ? 0 : 2.4 * weight * Math.max(0, Math.cos(a) * way) ** 6)); return { a, l }; };
    const ring = Array.from({ length: POINTS }, (_, i) => { const p = tip(i), q = tip((i + 1) % POINTS), b = (p.a + q.a + (i === POINTS - 1 ? 2 * Math.PI : 0)) / 2, l = Math.max(.01, r * p.l - edge * 2.2), m = Math.max(.008, r * (blocked ? .34 : .5) - edge); return [{ x: at.x + Math.cos(p.a) * l, y: at.y + Math.sin(p.a) * l }, { x: at.x + Math.cos(b) * m, y: at.y + Math.sin(b) * m }]; }).flat();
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
  /** Half of a ring of air seen nearly from the side, brushed: broad in the middle and pointed at its ends. The further along the way of the blow, the larger; all of them open out. `front`: the half on this side of the figures. */
  const band = (m: Mark, k: number, front: boolean, light: boolean): Vec[] => {
    const t = clamp((m.age - k * .02) / (AIR - k * .02), 0, 1); if (t <= 0 && m.age < k * .02) return []; const go = out(t), c = { x: lerp(m.from.x, m.at.x, .55) + m.way * (k * .5 + .25 * go), y: m.at.y }, r = lerp(.2, .75, k / (RINGS - 1)) * lerp(.55, 1.15, go), w = lerp(.09, .26, k / (RINGS - 1)) * (1 - t) ** .6 * (light ? .5 : 1), turn = m.way * -.12, tilt = .36;
    return Array.from({ length: ROUND }, (_, i) => { const u = i / (ROUND - 1), a = (front ? Math.PI / 2 : -Math.PI / 2) + Math.PI * u + .35 * uneven(m.seed, k), h = w / 2 * Math.sin(Math.PI * u) ** .7 * (.85 + .3 * uneven(m.seed, i + k * 20)); const at = (q: number) => { const x = Math.cos(a) * q * tilt, y = Math.sin(a) * q; return { x: c.x + x * Math.cos(turn) - y * Math.sin(turn), y: c.y + x * Math.sin(turn) + y * Math.cos(turn) }; }; return [at(r + h), at(r - h)]; }).flat();
  };
  /** One of the lines all around: broad far out, pointed towards the blow. */
  const line = (m: Mark, i: number): Vec[] => {
    const t = m.age / AIR, a = (i + uneven(m.seed, i) * .8) * 2 * Math.PI / RUSH, near = lerp(1.35, 2.5, uneven(m.seed, i + 60)) + 1.6 * t * t, far = 9, w = lerp(.006, .036, uneven(m.seed, i + 90) ** 1.5) * (1 - t) ** .6, x = Math.cos(a), y = Math.sin(a), tip = { x: m.at.x + x * near * 1.25, y: m.at.y + y * near };
    return [{ x: m.at.x + x * far - y * w * far, y: m.at.y + y * far + x * w * far }, { x: m.at.x + x * far + y * w * far, y: m.at.y + y * far - x * w * far }, tip, tip];
  };
  return {
    draw(marks: readonly Mark[], strokes: readonly { path: Vec[]; w: number; ink: boolean; tone?: number; far?: boolean }[], chips: readonly { at: Vec; r: number; turn: number; age: number }[], dashes: readonly { a: Vec; b: Vec; w: number; light?: number }[], slams: readonly Slam[], /** No lines all over the picture. */ calm = false) {
      for (const { blocked, stars } of kinds) {
        const list = marks.filter(m => m.blocked === blocked).slice(-MOST);
        stars.forEach((layer, k) => layer.forEach((p, i) => {
          const m = list[i], t = m ? m.age / STAR : 1; p.show(t < 1); if (t >= 1) return;
          const size = lerp(.13, .38, m.weight) * (blocked ? .75 : 1) * (t < .2 ? lerp(.6, 1, t / .2) : 1 - ((t - .2) / .8) ** 2); p.set(spikes(m, size * [1, 1, .8, .6][k], (m.blocked ? [0, .012, .018, .026] : [0, .018, .04, .065])[k] * Math.min(1, size * 3)));
        }));
      }
      const burnt = marks.filter(m => !m.blocked).slice(-MOST);
      smoke.forEach((c, i) => {
        const m = burnt[Math.floor(i / PUFFS)], t = m ? (m.age - SMOKE[0]) / (SMOKE[1] - SMOKE[0]) : 1; c.setEnabled(t > 0 && t < 1); if (t <= 0 || t >= 1) return;
        const k = i % PUFFS, go = out(t), a = lerp(-1.2, 1.2, (k + uneven(m.seed, k)) / PUFFS), far = lerp(.05, .42, m.weight) * go * lerp(.4, 1.2, uneven(m.seed, k + 9)), r = lerp(.1, .3, m.weight) * lerp(.6, 1.3, go) * lerp(.7, 1.2, uneven(m.seed, k + 5)); put(c, { x: m.at.x + m.way * Math.cos(a) * far, y: m.at.y + Math.sin(a) * far + .08 * t }); c.scaling.set(r, r, 1); c.visibility = .62 * (1 - t) ** 1.3;
      });
      const sprays = slams.filter(m => m.age < SPRAYS).slice(-2).flatMap(({ at, age, hard, seed }) => Array.from({ length: SPRAY }, (_, i) => {
        const t = age / SPRAYS, side = i % 2 ? 1 : -1, a = lerp(.05, .75, uneven(seed, i) ** 1.7), l = lerp(.35, 1.05, uneven(seed, i + 20)) * (1 - a * .5) * lerp(.5, 1, hard) * out(Math.min(1, t * 1.5)), from = lerp(.05, .4, uneven(seed, i + 40)) + .12 * out(t), w = .1 * (1 - t) ** .7; return { x: at.x + side * from, y: at.y + .015, dx: side * Math.cos(a) * l, dy: Math.sin(a) * l, w };
      }));
      const spike = (more: number) => sprays.map(({ x, y, dx, dy, w }) => { const l = Math.hypot(dx, dy) || 1, h = w / 2 + (w > .01 ? more : 0), nx = -dy / l * h, ny = dx / l * h, tip = { x: x + dx * (1 + more * 6), y: y + dy * (1 + more * 6) }; return [{ x: x + nx, y: Math.max(y, y + ny) }, { x: x - nx, y: Math.max(y, y - ny) }, tip, tip]; });
      sprayed.set(spike(.012)); white.set(spike(0));
      drawn.forEach((two, tone) => two.forEach((r, own) => r.set(strokes.filter(s => !s.ink && (s.tone ?? 0) === tone && s.far !== !!own).slice(0, STROKES).map(broad))));
      ink.set(strokes.filter(s => s.ink).slice(0, STROKES).map(torn));
      const great = marks.filter(m => m.great && m.age < AIR).slice(-1), black = dashes.filter(d => d.light === undefined);
      rings.forEach((two, front) => two.forEach((r, light) => r.set(great.flatMap(m => Array.from({ length: RINGS }, (_, k) => band(m, k, !!front, !!light)).filter(b => b.length)))));
      rush.set(calm ? [] : great.flatMap(m => Array.from({ length: RUSH }, (_, i) => line(m, i))));
      const wedge = ({ a, b, w }: { a: Vec; b: Vec; w: number }) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; return [{ x: a.x + x, y: a.y + y }, { x: a.x - x, y: a.y - y }, b, b]; };
      lit.forEach((r, tone) => r.set(dashes.filter(d => d.light === tone).slice(0, DASHES >> 1).map(wedge))); edge.set((black.length > DASHES ? black.filter((_, i) => i * DASHES % black.length < DASHES) : black).map(wedge));
      bits.forEach((m, i) => { const c = chips[i]; m.setEnabled(!!c); if (!c) return; put(m, c.at, c.turn); const r = c.r * clamp((.5 - c.age) / .15, 0, 1); m.scaling.set(r, r, 1); });
    },
  };
}
