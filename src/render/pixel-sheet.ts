/** Real pixel art of things that turn: every frame each piece is painted anew into its own tile, on one grid that stands still in the world. So the pixels never turn, however he moves. */
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

/** Pixels a tile is wide and high. */
export const TILE = 48;
export interface Picture { rgba: Uint8Array; w: number; h: number }
/** Paints the triangle with corners `p` (pixels of the grid) out of `from`, where its corners are `t`. Only whole pixels, each from one pixel of the picture. */
export function triangle(to: Uint8Array, wide: number, ox: number, oy: number, from: Picture, p: readonly number[], t: readonly number[]) {
  const [ax, ay, bx, by, cx, cy] = p, area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-6) return;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(TILE - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(TILE - 1, Math.ceil(Math.max(ay, by, cy)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const X = x + .5, Y = y + .5, u = ((bx - X) * (cy - Y) - (cx - X) * (by - Y)) / area, v = ((cx - X) * (ay - Y) - (ax - X) * (cy - Y)) / area, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
    const s = Math.floor(t[0] * u + t[2] * v + t[4] * w), r = Math.floor(t[1] * u + t[3] * v + t[5] * w); if (s < 0 || r < 0 || s >= from.w || r >= from.h) continue;
    const i = (r * from.w + s) * 4; if (!from.rgba[i + 3]) continue; const o = ((oy + y) * wide + ox + x) * 4; for (let k = 0; k < 4; k++) to[o + k] = from.rgba[i + k];
  }
}
/** `quads` pieces with four corners each; `uv` says, in pixels of the picture, what each corner shows. `size`: metres a pixel. */
export function pixelSheet(scene: Scene, quads: number, order: readonly number[], from: Picture, uv: Float32Array, size: number) {
  const across = Math.ceil(Math.sqrt(quads)), W = across * TILE, H = Math.ceil(quads / across) * TILE, rgba = new Uint8Array(W * H * 4), n = quads * 4, pos = new Float32Array(n * 3), st = new Float32Array(n * 2), mesh = new Mesh('pixels', scene);
  const d = new VertexData(); d.positions = pos; d.uvs = st; d.colors = new Float32Array(n * 4).fill(1); d.indices = order.flatMap(i => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)); d.applyToMesh(mesh, true); mesh.alwaysSelectAsActiveMesh = true; mesh.isPickable = false; mesh.setEnabled(false);
  const pic = RawTexture.CreateRGBATexture(rgba, W, H, scene, false, false, 1 /* nearest */), mat = new StandardMaterial('pixels', scene); pic.hasAlpha = true; mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.White(); mat.diffuseTexture = pic; mat.useAlphaFromDiffuseTexture = true; mat.transparencyMode = 1; mat.alphaCutOff = .5; mesh.material = mat;
  return { mesh, draw(corners: Float32Array) {
    rgba.fill(0);
    for (let q = 0; q < quads; q++) {
      const ox = q % across * TILE, oy = Math.floor(q / across) * TILE, p: number[] = [], t: number[] = []; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 4; k++) { const x = corners[(q * 4 + k) * 3] / size, y = corners[(q * 4 + k) * 3 + 1] / size; p.push(x, y); t.push(uv[(q * 4 + k) * 2], uv[(q * 4 + k) * 2 + 1]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      x0 = Math.floor(x0); y0 = Math.floor(y0); const w = Math.min(TILE, Math.ceil(x1) - x0), h = Math.min(TILE, Math.ceil(y1) - y0), at = (k: number) => [p[k * 2] - x0, p[k * 2 + 1] - y0], of = (k: number) => [t[k * 2], t[k * 2 + 1]];
      triangle(rgba, W, ox, oy, from, [...at(0), ...at(1), ...at(2)], [...of(0), ...of(1), ...of(2)]); triangle(rgba, W, ox, oy, from, [...at(0), ...at(2), ...at(3)], [...of(0), ...of(2), ...of(3)]);
      [[0, 0], [w, 0], [w, h], [0, h]].forEach(([x, y], k) => { const o = (q * 4 + k) * 3; pos[o] = (x0 + x) * size; pos[o + 1] = (y0 + y) * size; pos[o + 2] = corners[o + 2]; st[(q * 4 + k) * 2] = (ox + x) / W; st[(q * 4 + k) * 2 + 1] = (oy + y) / H; });
    }
    pic.update(rgba); mesh.updateVerticesData('position', pos); mesh.updateVerticesData('uv', st);
  } };
}
