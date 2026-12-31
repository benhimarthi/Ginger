import { RIGHT, spanOf, TRACK, type Span, shapeOfGround, type LowGap, type Ground, type Panel, type Sill, type Slab } from '../domain/terrain';
import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

export function drawTerrain(S: Shapes, ground: Ground, slabs: readonly Slab[] = [], gaps: readonly LowGap[] = [], panels: readonly Panel[] = [], sills: readonly Sill[] = [], /** With posts beside it. */ road: Span | null = ground(TRACK.from + 9) === TRACK.y ? { from: TRACK.from + 4, to: RIGHT } : null) {
  const span_ = spanOf(ground);
  for (const s of sills) for (const [color, depth, grow] of [[COLOR.ink, 5.7, .012], [COLOR.earth, 5.6, 0]] as const) {
    const b = S.box(color, depth); put(b, { x: (s.from + s.to) / 2, y: s.y - .07 }); b.scaling.set(s.to - s.from + grow * 2, .14 + grow * 2, 1);
  }
  for (const q of [...panels, ...sills.map(s => ({ from: s.from - .2, to: s.to + .2, y: s.foot, top: s.y + 1.4 }))]) { // behind everything, in courses, so that it reads as a wall and not as an obstacle
    const w = S.box(COLOR.panel, 6); put(w, { x: (q.from + q.to) / 2, y: (q.y + q.top) / 2 }); w.scaling.set(q.to - q.from, q.top - q.y, 1);
    for (let y = q.y + .5, n = 0; y < q.top; y += .5, n++) {
      const line = S.box(COLOR.joint, 5.9); put(line, { x: (q.from + q.to) / 2, y }); line.scaling.set(q.to - q.from, .015, 1);
      for (let x = q.from + (n % 2 ? .6 : 1.2); x < q.to; x += 1.2) { const s = S.box(COLOR.joint, 5.9); put(s, { x, y: y - .25 }); s.scaling.set(.015, .5, 1); }
    }
  }
  for (const g of gaps) for (const [color, depth, grow] of [[COLOR.ink, 4.95, .012], [COLOR.earth, 4.9, 0]] as const) {
    const b = S.box(color, depth); put(b, { x: (g.from + g.to) / 2, y: (g.top + g.under) / 2 }); b.scaling.set(g.to - g.from + grow * 2, g.top - g.under + grow * 2, 1);
  }
  for (const s of slabs) for (const [color, depth, grow] of [[COLOR.ink, 4.95, .012], [COLOR.earth, 4.9, 0]] as const) {
    const b = S.box(color, depth); put(b, { x: (s.from + s.to) / 2, y: s.y - s.thick / 2 }); b.scaling.set(s.to - s.from + grow * 2, s.thick + grow * 2, 1);
  }
  const pts = shapeOfGround(ground) as Vec[];
  S.area(COLOR.earth, 5, pts, -8);
  for (let i = 1; i < pts.length; i++) { const line = S.box(COLOR.ink, 4.9); span(line, pts[i - 1], pts[i], .012); line.scaling.x += .008; }
  for (let x = span_.from; x <= span_.to; x += x < 330 ? 1 : 2) { // metre marks, so travel is visible
    const m = S.triangle(COLOR.mark, 4.8); put(m, { x, y: ground(x) - .16 }, Math.PI / 2); m.scaling.set(.04, .04, 1);
  }
  if (road) for (let x = road.from; x < road.to; x += 10) { // posts along the road, so that speed can be seen
    const g = ground(x), p = S.box(COLOR.mark, 5.2), top = S.box(COLOR.accent, 5.1); put(p, { x, y: g + .3 }); p.scaling.set(.07, .62, 1); put(top, { x, y: g + .52 }); top.scaling.set(.072, .09, 1);
  }
  for (const [x, at] of [[span_.from - 4, span_.from], [span_.to + 4, span_.to]]) { const w = S.box(COLOR.earth, 4.7); put(w, { x, y: at < 0 ? 2 : ground(at) }); w.scaling.set(8, 20, 1); }
}
