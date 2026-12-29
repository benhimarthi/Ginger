import type { Vec } from '../domain/math';
import type { Ground } from '../domain/terrain';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** Ropes, each hanging from a beam on two posts that stand behind everything. */
export function ropeView(S: Shapes, ropes: readonly { points: Vec[] }[], ground: Ground) {
  const HALF = 4.6, drawn = ropes.map(r => {
    const top = r.points[0], beam = S.box(COLOR.mark, 5.5), hook = S.circle(COLOR.ink, 3.4, .06);
    span(beam, { x: top.x - HALF - .06, y: top.y + .06 }, { x: top.x + HALF + .06, y: top.y + .06 }, .12);
    for (const s of [-1, 1]) { const x = top.x + s * HALF; span(S.box(COLOR.mark, 5.5), { x, y: ground(x) }, { x, y: top.y + .06 }, .12); }
    put(hook, top);
    return { placed: false, links: r.points.slice(1).map(() => S.box(COLOR.rope, 1.9)), joints: r.points.map(() => S.circle(COLOR.rope, 1.9, .025)) };
  });
  return {
    draw(now: readonly { points: Vec[] }[]) {
      now.forEach((r, k) => { const x = r.points[0].x; const d = drawn[k]; if (d.placed && !S.sees(x - HALF - 1, x + HALF + 1)) return; d.placed = true; d.links.forEach((l, i) => span(l, r.points[i], r.points[i + 1], .05)); d.joints.forEach((j, i) => put(j, r.points[i])); });
    },
  };
}
