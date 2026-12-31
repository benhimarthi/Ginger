import type { Vec } from '../domain/math';
import type { Span } from '../domain/terrain';
import { COLOR } from './palette';
import type { Shapes } from './shapes';

/** Far away behind a level: mountains, and a city in front of them. The further off, the less they move as he goes by. */
export function horizonView(S: Shapes, { from, to }: Span) {
  const any = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1, LOW = -60;
  const layer = (stays: number, z: number, hex: string, shapes: (wide: number) => Vec[][]) => ({ stays, m: S.piece([], [], shapes((to - from) * (1 - stays) + 60).map(pts => ({ pts, z, hex }))) });
  const box = (x: number, w: number, h: number): Vec[] => [{ x, y: LOW }, { x: x + w, y: LOW }, { x: x + w, y: h }, { x, y: h }];
  const layers = [
    layer(.92, 8.5, COLOR.farther, wide => Array.from({ length: Math.ceil(wide / 9) }, (_, i) => { const x = i * 9 + any(i, 1) * 5, h = 5 + any(i, 2) * 9, w = h * 1.5; return [{ x: x - w, y: LOW }, { x: x + w, y: LOW }, { x: x + w, y: -3 }, { x, y: h }, { x: x - w, y: -3 }]; })),
    layer(.8, 8, COLOR.farOff, wide => { const list: Vec[][] = []; for (let x = 0, i = 0; x < wide; i++) { const w = 1.6 + any(i, 3) * 3.4, h = -1 + any(i, 4) ** 2 * 11; list.push(box(x, w, h)); if (any(i, 5) > .7) list.push(box(x + w * .45, .16, h + 1.6)); else if (any(i, 5) < .2) list.push([{ x, y: h }, { x: x + w, y: h }, { x: x + w / 2, y: h + 1.2 }]); x += w + (any(i, 6) > .75 ? 1.5 + any(i, 7) * 6 : .12); } return list; }),
  ];
  return { draw(on: boolean, at: Vec, home: number) { for (const { stays, m } of layers) { m.setEnabled(on); if (on) { m.position.x = from + (at.x - from) * stays - 30; m.position.y = home + (at.y - home) * (stays + .08); } } } };
}
