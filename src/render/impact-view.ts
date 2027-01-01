import { clamp, lerp, type Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';
import { LINES, sign, type Outcome } from './ticks';

interface Mark { at: Vec; age: number; blocked: boolean; way: number; weight: number; seed: number; great: boolean; from: Vec }
interface Slam { at: Vec; age: number; hard: number; seed: number }
const POINTS = 11, MOST = 3, CHIPS = 24, RINGS = 3, ROUND = 16, RUSH = 64, STROKES = 40, DASHES = 900, SPRAY = 26, PUFFS = 6, PLAIN = 6;
/** How long the star and the spray on the ground are seen, s. */
const STAR = .15, SPRAYS = .24, AIR = .28, SMOKE = [.08, .42];
const out = (t: number) => 1 - (1 - t) ** 3;
const uneven = (seed: number, i: number) => { const x = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return x - Math.floor(x); };

/**
 * After drawn sheets of impacts; few things, and bold. Where a blow lands: a small burst, white in the middle, that shoots out the way of the blow and melts into soft smoke; what comes down on the ground throws up a flat spray of lines along it; whatever moves fast leaves fine lines like hair. No outlines, and no colour in the lines.
 * Only the hardest blows shove soft rings of smoke ahead of them, from who strikes through whom they hit, with lines all around that point there.
 */
export function impactView(S: Shapes, along: number) {
  const n = POINTS * 2 + 2, star = (hex: string, z: number) => Array.from({ length: MOST }, () => S.patch(hex, z, n));
  const kinds = [false, true].map(blocked => ({ blocked, stars: blocked ? [star(COLOR.steel, .27), star(COLOR.mark, .26), star(COLOR.white, .25)] : [star(COLOR.flame, .232), star(COLOR.glow, .23), star(COLOR.cream, .228), star(COLOR.white, .226)] }));
  const smoke = Array.from({ length: MOST * PUFFS }, (_, i) => S.cloud(i % 3 ? COLOR.glow : COLOR.cream, .22 - i * .0005));
  const sprayed = S.ribbons(COLOR.ink, .29, SPRAY * 2, 2), rush = S.ribbons(COLOR.rush, 9, RUSH, 2), rings = Array.from({ length: RINGS * ROUND }, () => S.cloud(COLOR.air, .28));
  const ink = S.ribbons(COLOR.ink, 4.2, STROKES, along), edge = S.ribbons(COLOR.ink, .235, DASHES, 2), bits = Array.from({ length: CHIPS }, () => S.triangle(COLOR.steel, .3)), plain = S.ribbons(COLOR.ink, .2, PLAIN * LINES, 2);
  /** Each spike its own length and place, longest the way the blow goes. `edge` keeps the inner layers that much inside, m. */
  const spikes = ({ at, way, seed, weight, blocked }: Mark, r: number, edge: number) => {
    const tip = (i: number) => { const a = (i + (uneven(seed, i) - .5) * .6) * 2 * Math.PI / POINTS, l = lerp(.5, 1.15, uneven(seed, i + 20) ** 1.6) * (1 + .4 * Math.cos(a) * way + (blocked ? 0 : 2.4 * weight * Math.max(0, Math.cos(a) * way) ** 6)); return { a, l }; };
    const ring = Array.from({ length: POINTS }, (_, i) => { const p = tip(i), q = tip((i + 1) % POINTS), b = (p.a + q.a + (i === POINTS - 1 ? 2 * Math.PI : 0)) / 2, l = Math.max(.01, r * p.l - edge * 2.2), m = Math.max(.008, r * (blocked ? .34 : .5) - edge); return [{ x: at.x + Math.cos(p.a) * l, y: at.y + Math.sin(p.a) * l }, { x: at.x + Math.cos(b) * m, y: at.y + Math.sin(b) * m }]; }).flat();
    return [at, ...ring, ring[0]];
  };
  /** Even all along, and thinner only at its very end. */
  const hair = ({ path, w }: { path: readonly Vec[]; w: number }) => path.flatMap((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = i / (path.length - 1), h = w / 2 * Math.min(1, (1 - t) * 3 + .25), x = -(b.y - a.y) / l * h, y = (b.x - a.x) / l * h; return [{ x: p.x + x, y: p.y + y }, { x: p.x - x, y: p.y - y }];
  });
  const straight = ({ a, b, w }: { a: Vec; b: Vec; w: number }) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; return [{ x: a.x + x, y: a.y + y }, { x: a.x - x, y: a.y - y }, { x: b.x + x * .5, y: b.y + y * .5 }, { x: b.x - x * .5, y: b.y - y * .5 }]; };
  /** One of the lines all around: broad far out, pointed towards the blow. */
  const line = (m: Mark, i: number): Vec[] => {
    const t = m.age / AIR, a = (i + uneven(m.seed, i) * .8) * 2 * Math.PI / RUSH, near = lerp(1.35, 2.5, uneven(m.seed, i + 60)) + 1.6 * t * t, far = 9, w = lerp(.006, .036, uneven(m.seed, i + 90) ** 1.5) * (1 - t) ** .6, x = Math.cos(a), y = Math.sin(a), tip = { x: m.at.x + x * near * 1.25, y: m.at.y + y * near };
    return [{ x: m.at.x + x * far - y * w * far, y: m.at.y + y * far + x * w * far }, { x: m.at.x + x * far + y * w * far, y: m.at.y + y * far - x * w * far }, tip, tip];
  };
  const even = ({ a, b, w }: { a: Vec; b: Vec; w: number }) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; return [{ x: a.x + x, y: a.y + y }, { x: a.x - x, y: a.y - y }, { x: b.x + x, y: b.y + y }, { x: b.x - x, y: b.y - y }]; };
  return {
    /** The simple version: only a plain sign for each. */
    simple(signs: readonly { what: Outcome; at: Vec; age: number; way: number; weight: number }[]) { this.draw([], [], [], [], []); plain.set(signs.slice(-PLAIN).flatMap(s => sign(s.what, s.at, s.age, s.way, s.weight)).map(even)); },
    draw(marks: readonly Mark[], strokes: readonly { path: Vec[]; w: number }[], chips: readonly { at: Vec; r: number; turn: number; age: number }[], dashes: readonly { a: Vec; b: Vec; w: number }[], slams: readonly Slam[], /** No lines all over the picture. */ calm = false) {
      plain.set([]);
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
        const t = age / SPRAYS, side = i % 2 ? 1 : -1, a = lerp(.05, .75, uneven(seed, i) ** 1.7), l = lerp(.35, 1.05, uneven(seed, i + 20)) * (1 - a * .5) * lerp(.5, 1, hard) * out(Math.min(1, t * 1.5)), from = lerp(.05, .4, uneven(seed, i + 40)) + .12 * out(t), p = { x: at.x + side * from, y: at.y + .015 }; return { a: p, b: { x: p.x + side * Math.cos(a) * l * (1 - t), y: p.y + Math.sin(a) * l * (1 - t) }, w: .01 };
      }));
      sprayed.set(sprays.map(straight));
      ink.set(strokes.slice(0, STROKES).map(hair));
      const great = marks.filter(m => m.great && m.age < AIR).slice(-1);
      const ring = great[0]; rings.forEach((c, i) => {
        const k = Math.floor(i / ROUND), t = ring ? (ring.age - k * .02) / (AIR - k * .02) : 1; c.setEnabled(t > 0 && t < 1); if (t <= 0 || t >= 1) return;
        const go = out(t), a = (i % ROUND + uneven(ring.seed, i) * .5) * 2 * Math.PI / ROUND, r = lerp(.2, .75, k / (RINGS - 1)) * lerp(.55, 1.2, go), x = Math.cos(a) * r * .34, y = Math.sin(a) * r, turn = ring.way * -.12, big = lerp(.11, .24, k / (RINGS - 1)) * lerp(.8, 1.3, go) * lerp(.8, 1.2, uneven(ring.seed, i + 70));
        put(c, { x: lerp(ring.from.x, ring.at.x, .55) + ring.way * (k * .5 + .25 * go) + x - y * turn, y: ring.at.y + x * turn + y }); c.position.z = x * ring.way < 0 ? 4.3 : .28; c.scaling.set(big, big, 1); c.visibility = .75 * (1 - t) ** 1.2;
      });
      rush.set(calm ? [] : great.flatMap(m => Array.from({ length: RUSH }, (_, i) => line(m, i))));
      edge.set((dashes.length > DASHES ? dashes.filter((_, i) => i * DASHES % dashes.length < DASHES) : dashes).map(straight));
      bits.forEach((m, i) => { const c = chips[i]; m.setEnabled(!!c); if (!c) return; put(m, c.at, c.turn); const r = c.r * clamp((.5 - c.age) / .15, 0, 1); m.scaling.set(r, r, 1); });
    },
  };
}
