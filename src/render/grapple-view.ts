import type { Vec } from '../domain/math';
import type { Ground, Ring } from '../domain/terrain';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** The rings with the beams they hang from, and the hook with its line. The ring it would go for is coloured. */
export function grappleView(S: Shapes, rings: readonly Ring[], beams: readonly { y: number; posts: number[] }[], ground: Ground, /** The hook and its line can be drawn in squares. */ squares = false) {
  const own = <T>(make: () => T) => squares ? S.inSquares(make) : make();
  for (const { y, posts } of beams) { span(S.box(COLOR.mark, 5.5), { x: posts[0] - .06, y }, { x: posts[posts.length - 1] + .06, y }, .12); for (const x of posts) span(S.box(COLOR.mark, 5.5), { x, y: ground(x) }, { x, y }, .12); }
  const round = rings.map(r => {
    const top = beams.find(b => r.x > b.posts[0] && r.x < b.posts[b.posts.length - 1])?.y; if (top) span(S.box(COLOR.mark, 5.4), r, { x: r.x, y: top }, .05);
    const ring = S.circle(COLOR.ink, 3.5, .17); put(ring, r); put(S.circle(COLOR.white, 3.45, .1), r); return ring;
  });
  const line = own(() => Array.from({ length: 14 }, () => S.box(COLOR.ink, 1.9))), other = own(() => S.box(COLOR.ink, 1.9)), head = own(() => S.triangle(COLOR.ink, 1.8)); head.scaling.set(.1, .1, 1);
  const marks = Array.from({ length: 24 }, () => S.circle(COLOR.accent, 1.7, .09)), dots = Array.from({ length: 24 }, () => S.circle(COLOR.ink, 1.6, .035)), sight = S.circle(COLOR.accent, 1.5, .24), middle = S.circle(COLOR.white, 1.45, .15), none = S.circle(COLOR.mark, 1.5, .2);
  const loose = own(() => Array.from({ length: 6 }, () => S.box(COLOR.ink, 1.85))), ends = own(() => Array.from({ length: 13 }, () => S.box(COLOR.ink, 1.9))); let thin = false;
  let lit: Vec | null = null, sure = 1;
  return {
    draw(points: readonly Vec[], aim: Vec | null, second: readonly [Vec, Vec] | null, all: readonly Vec[], sees: readonly [Vec, Vec] | null, /** What is left of the rope, 1 to 0, and one that has just snapped. */ left = 1, broken: { points: readonly Vec[]; cut: number } | null = null, /** How well it would hold there, 1 = for sure. */ firm = 1) {
      // Choosing: everything he could catch is dotted, a trail runs to where he points, and a target is ringed.
      marks.forEach((m, i) => { m.setEnabled(!!all[i]); if (all[i]) put(m, all[i]); });
      const [a, b] = sees ?? [], d = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0; dots.forEach((m, i) => { const u = (.7 + i * .4) / d; m.setEnabled(!!d && u < 1); if (a && b && u < 1) put(m, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }); });
      for (const m of [sight, middle]) { m.setEnabled(!!b && !!aim); if (b) put(m, b); } none.setEnabled(!!b && !aim); if (b) put(none, b);
      if (firm !== sure) { sure = firm; S.tint(sight, firm < .4 ? COLOR.sandDark : firm < 1 ? COLOR.soilDark : COLOR.accent); }
      if (aim !== lit) { rings.forEach((r, i) => S.tint(round[i], r === aim ? COLOR.accent : COLOR.ink)); lit = aim; }
      line.forEach((l, i) => { const a = points[i], b = points[i + 1]; l.setEnabled(!!b); if (b) span(l, a, b, .035); });
      // Worn it frays: more and more threads stand off it, and near the end it is red.
      if (left < .25 !== thin) { thin = !thin; for (const m of [...line, ...loose]) S.tint(m, thin ? COLOR.accent : COLOR.ink); }
      loose.forEach((m, i) => { const at = [8, 5, 10, 3, 7, 11][i], a = points[at], b = points[at + 1], on = !!b && left < .7 - i * .11; m.setEnabled(on); if (!on) return; const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, w = i % 2 ? 1 : -1; span(m, a, { x: a.x + u.x * .17 - u.y * .15 * w, y: a.y + u.y * .17 + u.x * .15 * w }, .026); });
      ends.forEach((m, i) => { const a = broken?.points[i], b = broken?.points[i + 1], on = !!a && !!b && i !== broken!.cut; m.setEnabled(on); if (on) span(m, a!, b!, .035); });
      other.setEnabled(!!second); if (second) span(other, second[0], second[1], .035);
      head.setEnabled(points.length > 0); if (points.length) put(head, points[0], Math.atan2(points[0].y - points[1].y, points[0].x - points[1].x));
    },
  };
}
