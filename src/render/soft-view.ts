import type { Soft } from '../domain/terrain';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Where the hook does not hold well: earth, brown with stones in it, and sand, yellow with fine grains. */
export function drawSoft(S: Shapes, areas: readonly Soft[]) {
  for (const s of areas) {
    const sand = s.firm < .4, w = s.to - s.from, h = s.high - s.low, b = S.box(sand ? COLOR.sand : COLOR.soil, 4.88); put(b, { x: (s.from + s.to) / 2, y: (s.low + s.high) / 2 }); b.scaling.set(w, h, 1);
    const n = Math.round(w * h * (sand ? 9 : 3.5)), any = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233 + s.from) * 43758.5453) % 1;
    for (let i = 0; i < n; i++) { const m = sand ? S.circle(COLOR.sandDark, 4.86, .035) : S.triangle(COLOR.soilDark, 4.86); put(m, { x: s.from + .06 + (i + any(i, 1)) / n * (w - .12) * (w > h ? 1 : 0) + (w > h ? 0 : any(i, 1) * (w - .12)), y: s.low + .06 + (w > h ? any(i, 2) : (i + any(i, 2)) / n) * (h - .12) }, any(i, 3) * 6); if (!sand) m.scaling.set(.05 + any(i, 4) * .04, .05 + any(i, 5) * .04, 1); }
  }
}
