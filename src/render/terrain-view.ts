import { EDGE, outline, type LowGap, type Ground, type Slab } from '../domain/terrain';
import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** Drop the points in the middle of straight stretches. */
function corners(pts: Vec[]) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1], len = Math.hypot(c.x - a.x, c.y - a.y) || 1;
    if (Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / len > 5e-4) out.push(b);
  }
  return [...out, pts[pts.length - 1]];
}

export function drawTerrain(S: Shapes, ground: Ground, slabs: readonly Slab[] = [], gaps: readonly LowGap[] = []) {
  for (const g of gaps) for (const [color, depth, grow] of [[COLOR.ink, 4.95, .012], [COLOR.earth, 4.9, 0]] as const) {
    const b = S.box(color, depth); put(b, { x: (g.from + g.to) / 2, y: (g.top + g.under) / 2 }); b.scaling.set(g.to - g.from + grow * 2, g.top - g.under + grow * 2, 1);
  }
  for (const s of slabs) for (const [color, depth, grow] of [[COLOR.ink, 4.95, .012], [COLOR.earth, 4.9, 0]] as const) {
    const b = S.box(color, depth); put(b, { x: (s.from + s.to) / 2, y: s.y - s.thick / 2 }); b.scaling.set(s.to - s.from + grow * 2, s.thick + grow * 2, 1);
  }
  const pts = corners(outline(ground));
  S.area(COLOR.earth, 5, pts, -8);
  for (let i = 1; i < pts.length; i++) { const line = S.box(COLOR.ink, 4.9); span(line, pts[i - 1], pts[i], .012); line.scaling.x += .008; }
  for (let x = -EDGE; x <= EDGE; x++) { // metre marks, so travel is visible
    const m = S.triangle(COLOR.mark, 4.8); put(m, { x, y: ground(x) - .16 }, Math.PI / 2); m.scaling.set(.04, .04, 1);
  }
  for (const s of [-1, 1]) { const w = S.box(COLOR.earth, 4.7); put(w, { x: s * (EDGE + 4), y: 2 }); w.scaling.set(8, 20, 1); }
}
