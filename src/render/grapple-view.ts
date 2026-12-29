import type { Vec } from '../domain/math';
import type { Ground, Ring } from '../domain/terrain';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** The rings with the beams they hang from, and the hook with its line. The ring it would go for is coloured. */
export function grappleView(S: Shapes, rings: readonly Ring[], beams: readonly { y: number; posts: number[] }[], ground: Ground) {
  for (const { y, posts } of beams) { span(S.box(COLOR.mark, 5.5), { x: posts[0] - .06, y }, { x: posts[posts.length - 1] + .06, y }, .12); for (const x of posts) span(S.box(COLOR.mark, 5.5), { x, y: ground(x) }, { x, y }, .12); }
  const round = rings.map(r => {
    const top = beams.find(b => r.x > b.posts[0] && r.x < b.posts[b.posts.length - 1])?.y; if (top) span(S.box(COLOR.mark, 5.4), r, { x: r.x, y: top }, .05);
    const ring = S.circle(COLOR.ink, 3.5, .17); put(ring, r); put(S.circle(COLOR.white, 3.45, .1), r); return ring;
  });
  const line = Array.from({ length: 14 }, () => S.box(COLOR.ink, 1.9)), other = S.box(COLOR.ink, 1.9), head = S.triangle(COLOR.ink, 1.8); head.scaling.set(.1, .1, 1);
  let lit: Ring | null = null;
  return {
    draw(points: readonly Vec[], aim: Ring | null, second: readonly [Vec, Vec] | null) {
      if (aim !== lit) { rings.forEach((r, i) => S.tint(round[i], r === aim ? COLOR.accent : COLOR.ink)); lit = aim; }
      line.forEach((l, i) => { const a = points[i], b = points[i + 1]; l.setEnabled(!!b); if (b) span(l, a, b, .035); });
      other.setEnabled(!!second); if (second) span(other, second[0], second[1], .035);
      head.setEnabled(points.length > 0); if (points.length) put(head, points[0], Math.atan2(points[0].y - points[1].y, points[0].x - points[1].x));
    },
  };
}
