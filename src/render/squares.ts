/** Flat shapes drawn as pixel art: everything straight or round is filled square by square, on the one grid that stands still in the world. What is thinner than a square becomes one square thick. */
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { type Flat, type Lamp, SOAKS, WARM } from './batch';

/** Metres a square. */
export const PIXEL = .025;
type Corners = number[]; /** Row by row: where a run of squares begins, how far it goes. */ type Run = (row: number, from: number, to: number) => void;
/** Every square whose middle lies inside. Corners in squares, x and y by turns, round a shape without dents. */
export function fill(p: Corners, run: Run) {
  let lo = Infinity, hi = -Infinity; for (let i = 1; i < p.length; i += 2) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } const n = p.length;
  for (let row = Math.ceil(lo - .5); row + .5 < hi; row++) {
    const y = row + .5; let a = Infinity, b = -Infinity;
    for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, y0 = p[i + 1], y1 = p[j + 1]; if (y0 <= y === y1 <= y) continue; const x = p[i] + (p[j] - p[i]) * (y - y0) / (y1 - y0); a = Math.min(a, x); b = Math.max(b, x); }
    const from = Math.ceil(a - .5), to = Math.ceil(b - .5); if (to > from) run(row, from, to);
  }
}
/** A bar that is too thin or too short grows to one square. */
function stout(p: Corners) {
  for (const k of [0, 2]) { const x = p[k + 2] - p[k], y = p[k + 3] - p[k + 1], l = Math.hypot(x, y); if (l >= 1.02) continue; const o = (k + 4) % 8, e = (k + 6) % 8, other = { x: p[o] - p[k + 2], y: p[o + 1] - p[k + 3] }, m = Math.hypot(other.x, other.y) || 1, u = l > 1e-6 ? { x: x / l, y: y / l } : { x: -other.y / m, y: other.x / m }, by = (1.02 - l) / 2; for (const [i, s] of [[k, -1], [k + 2, 1], [o, 1], [e, -1]] as const) { p[i] += u.x * by * s; p[i + 1] += u.y * by * s; } }
}
/** The part of it below a line along it; null where it is too thin for two shades. */
export function underside(p: Corners): Corners | null {
  const n = p.length; let cx = 0, cy = 0, best = 0, ux = 1, uy = 0; for (let i = 0; i < n; i += 2) { cx += p[i] * 2 / n; cy += p[i + 1] * 2 / n; const j = (i + 2) % n, x = p[j] - p[i], y = p[j + 1] - p[i + 1], l = Math.hypot(x, y); if (n <= 16 && l > best) { best = l; ux = x / l; uy = y / l; } }
  let nx = -uy, ny = ux; if (ny < 0) { nx = -nx; ny = -ny; } const d = (i: number) => (p[i] - cx) * nx + (p[i + 1] - cy) * ny; let lo = 0, hi = 0; for (let i = 0; i < n; i += 2) { lo = Math.min(lo, d(i)); hi = Math.max(hi, d(i)); } if (hi - lo < 1.9) return null;
  const out: Corners = []; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, a = d(i), b = d(j); if (a <= 0) out.push(p[i], p[i + 1]); if (a < 0 !== b < 0 && a !== b) { const u = a / (a - b); out.push(p[i] + (p[j] - p[i]) * u, p[i + 1] + (p[j + 1] - p[i + 1]) * u); } } return out.length >= 6 ? out : null;
}
/** The most runs of squares at a time. */
const MOST = 5000;
export class Squares {
  readonly list: Flat[] = []; private mesh: Mesh; private pos = new Float32Array(MOST * 12); private col = new Float32Array(MOST * 16).fill(1);
  constructor(scene: Scene) {
    const mesh = this.mesh = new Mesh('squares', scene), d = new VertexData(), ind = new Uint16Array(MOST * 6); for (let i = 0; i < MOST; i++) [0, 1, 2, 0, 2, 3].forEach((k, q) => { ind[i * 6 + q] = i * 4 + k; });
    d.positions = this.pos; d.colors = this.col; d.indices = ind; d.applyToMesh(mesh, true); mesh.alwaysSelectAsActiveMesh = true; mesh.doNotSyncBoundingInfo = true; mesh.isPickable = false; mesh.freezeWorldMatrix(); mesh.setEnabled(false);
    const mat = new StandardMaterial('squares', scene); mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.White(); mesh.material = mat; mat.freeze();
  }
  add(f: Flat) { this.list.push(f); }
  /** `from` and `to`: what is to be seen, m. */
  flush(on: boolean, lamps: readonly Lamp[], from: number, to: number) {
    let n = 0; const { pos, col } = this, left = Math.floor(from / PIXEL) - 1, right = Math.ceil(to / PIXEL) + 1;
    if (on) for (const f of this.list) {
      if (!f.on || f.beyond(from, to)) continue; const g = f.now, { xy } = g, c = Math.cos(f.rotation.z), s = Math.sin(f.rotation.z), a = f.scaling.x, b = f.scaling.y;
      for (const shape of g.round!) {
        const p: Corners = []; let size = 0; for (const q of shape) { const x = xy[q * 2] * a, y = xy[q * 2 + 1] * b; p.push((f.position.x + x * c - y * s) / PIXEL, (f.position.y + x * s + y * c) / PIXEL); size = Math.max(size, Math.abs(p[p.length - 2] - p[0]), Math.abs(p[p.length - 1] - p[1])); }
        if (size < 1e-4) continue; if (shape.length === 4) stout(p); const first = shape[0], z = f.position.z + (g.z ? g.z[first] : 0), tone = [0, 1, 2].map(e => (g.col ? g.col[first * 3 + e] : 1) * f.color[e]);
        const paint = (r: number, gr: number, bl: number, deep: number): Run => (row, x0, x1) => {
          x0 = Math.max(x0, left); x1 = Math.min(x1, right); if (x1 <= x0 || n >= MOST) return; let R = r, G = gr, B = bl; const X0 = x0 * PIXEL, X1 = x1 * PIXEL, Y0 = row * PIXEL, Y1 = Y0 + PIXEL;
          if (!f.bright) for (const { at, reach, power } of lamps) { const d = Math.hypot((X0 + X1) / 2 - at.x, Y0 - at.y); if (d < reach) { const k = Math.min(1, (1 - d / reach) ** 1.4 * power * SOAKS); R += (WARM[0] - R) * k; G += (WARM[1] - G) * k; B += (WARM[2] - B) * k; } }
          const o = n * 12; pos[o] = pos[o + 9] = X0; pos[o + 3] = pos[o + 6] = X1; pos[o + 1] = pos[o + 4] = Y0; pos[o + 7] = pos[o + 10] = Y1; pos[o + 2] = pos[o + 5] = pos[o + 8] = pos[o + 11] = deep; for (let k = n * 16; k < n * 16 + 16; k += 4) { col[k] = R; col[k + 1] = G; col[k + 2] = B; } n++;
        };
        const before = n, low = underside(p), up = low ? .13 : 0, [r, gr, bl] = tone.map(v => v + (1 - v) * up); fill(p, paint(r, gr, bl, z)); if (low) fill(low, paint(tone[0] * .74, tone[1] * .74, tone[2] * .78, z - .002));
        if (n === before) { const x = Math.floor(p.reduce((t, v, i) => t + (i % 2 ? 0 : v), 0) / shape.length), y = Math.floor(p.reduce((t, v, i) => t + (i % 2 ? v : 0), 0) / shape.length); paint(r, gr, bl, z)(y, x, x + 1); } // smaller than a square, but there
      }
    }
    this.mesh.setEnabled(n > 0); if (!n) return; this.mesh.updateVerticesData('position', pos.subarray(0, n * 12)); this.mesh.updateVerticesData('color', col.subarray(0, n * 16)); const sub = this.mesh.subMeshes[0]; sub.indexCount = n * 6; sub.verticesCount = n * 4;
  }
}
