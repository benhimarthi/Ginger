import { EDGE, outline, type Ground } from '../domain/terrain';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

export function drawTerrain(S: Shapes, ground: Ground) {
  const pts = outline(ground);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const top = Math.min(a.y, b.y), fill = S.box(COLOR.earth, 5);
    put(fill, { x: (a.x + b.x) / 2, y: (top - 4) / 2 }); fill.scaling.set(b.x - a.x + .003, top + 4, 1);
    if (a.y !== b.y && Math.abs(a.y - b.y) < .06) { // slope: fill the wedge above the box
      const w = S.box(COLOR.earth, 5.1); span(w, { x: a.x, y: a.y - .03 }, { x: b.x, y: b.y - .03 }, .06);
    }
    const line = S.box(COLOR.ink, 4.9); span(line, a, b, .012); line.scaling.x += .008;
  }
  for (let x = -EDGE; x <= EDGE; x++) { // metre marks, so travel is visible
    const m = S.triangle(COLOR.mark, 4.8); put(m, { x, y: ground(x) - .16 }, Math.PI / 2); m.scaling.set(.04, .04, 1);
  }
  for (const s of [-1, 1]) { const w = S.box(COLOR.earth, 4.7); put(w, { x: s * (EDGE + 2), y: 2 }); w.scaling.set(4, 12, 1); }
}
