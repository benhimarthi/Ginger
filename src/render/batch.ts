/** Hundreds of flat shapes in one mesh: every frame their corners are written one after the other and drawn in one go. */
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

export type RGB = readonly [number, number, number];
const seen = new Map<string, RGB>();
export const rgb = (hex: string): RGB => { let c = seen.get(hex); if (!c) { const q = Color3.FromHexString(hex); seen.set(hex, c = [q.r, q.g, q.b]); } return c; };

/** What a shape is made of, before it is moved, turned and scaled. `z` and `col` only where the corners differ. */
export interface Form { xy: ArrayLike<number>; ind: ArrayLike<number>; z?: ArrayLike<number>; col?: ArrayLike<number>; /** How much of its colour each corner has, 0 to 1; the rest is the white behind everything. */ a?: ArrayLike<number>; /** The corners of each part of it that has no dents, going round: then it can be drawn in squares too. */ round?: readonly (readonly number[])[] }
const fan = (n: number) => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat();
const ring = (n: number): Form => ({ xy: Array.from({ length: n }, (_, i) => [Math.cos(i * 2 * Math.PI / n), Math.sin(i * 2 * Math.PI / n)]).flat(), ind: fan(n), round: [Array.from({ length: n }, (_, i) => i)] });
export const BOX: Form = { xy: [-.5, -.5, .5, -.5, .5, .5, -.5, .5], ind: [0, 1, 2, 0, 2, 3], round: [[0, 1, 2, 3]] }, TRIANGLE = ring(3);
/** Round, and fading smoothly from the middle into the white behind everything at the rim: cheaper than to draw it see-through. */
export const HALO: Form = (() => {
  const N = 24, steps = [.15, .35, .55, .77, 1], xy = [0, 0], a = [1], ind: number[] = [];
  steps.forEach((r, k) => { for (let i = 0; i < N; i++) { const w = i * 2 * Math.PI / N; xy.push(r * Math.cos(w), r * Math.sin(w)); a.push((1 - r) ** 1.7); const p = 1 + k * N + i, n = 1 + k * N + (i + 1) % N; if (k) ind.push(p - N, p, n, p - N, n, n - N); else ind.push(0, p, n); } });
  return { xy, ind, a };
})();
/** A small circle needs fewer corners to look round: up to which radius, m. */
const RINGS: [number, Form][] = [[.03, ring(10)], [.09, ring(16)], [.3, ring(28)], [Infinity, ring(48)]];

class XYZ { constructor(public x: number, public y: number, public z: number) {} set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } }
/** Light from a shot falls on the shapes around it: warm, and weaker further away. */
export interface Lamp { at: { x: number; y: number }; reach: number; power: number }
export const WARM: RGB = [1, .74, .36], SOAKS = .72;
/** One shape in the batch. */
export class Flat {
  readonly position = new XYZ(0, 0, 0); readonly scaling = new XYZ(1, 1, 1); readonly rotation = { z: 0 };
  on = true; /** Drawn in squares, when those are wanted. */ square = false; /** How far its colour is washed out to white for a moment, 0 to 1. */ pale = 0; /** 1 = solid. */ visibility = 1; color: RGB; /** Its colour has changed. */ fresh = true; /** It is light itself: none falls on it. */ bright = false; /** It was washed out in the last picture. */ washed = false; /** For one that fades: how strong, 0 to 1. */ power = 1; /** Light fell on it in the last picture. */ lit = false;
  /** `form` null: a circle, as fine as its size needs. */
  constructor(private form: Form | null, hex: string, z: number) { this.color = rgb(hex); this.position.z = z; }
  setEnabled(on: boolean) { this.on = on; }
  /** Fades towards its rim. */ get soft() { return !!this.form?.a; }
  /** Certainly not between these two places. */
  beyond(from: number, to: number) { if (this.form && this.form !== BOX && this.form !== TRIANGLE) return false; const r = Math.max(Math.abs(this.scaling.x), Math.abs(this.scaling.y)); return this.position.x + r < from || this.position.x - r > to; }
  tint(hex: string) { this.color = rgb(hex); this.fresh = true; }
  /** Can be drawn in squares. */ get plain() { return !this.form || !!this.form.round; }
  get now(): Form { if (this.form) return this.form; const r = Math.abs(this.scaling.x); return RINGS.find(q => r < q[0])![1]; }
}

export class Batch {
  readonly list: Flat[] = []; private mesh: Mesh; private pos = new Float32Array(0); private col = new Float32Array(0); private ind = new Uint16Array(0) as Uint16Array | Uint32Array;
  /** What shines right now. */
  lamps: readonly Lamp[] = [];
  /** What was written last time: while it is the same, only the places of the corners go to the graphics card again. */
  private was: Form[] = []; private who: Flat[] = [];
  constructor(private scene: Scene, private glass = false) {
    this.mesh = new Mesh(glass ? 'glass' : 'flats', scene); this.mesh.alwaysSelectAsActiveMesh = true; this.mesh.doNotSyncBoundingInfo = true; this.mesh.isPickable = false; this.mesh.freezeWorldMatrix(); this.mesh.setEnabled(false);
    const mat = new StandardMaterial(this.mesh.name, scene); mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.White(); this.mesh.material = mat;
    if (glass) { this.mesh.hasVertexAlpha = true; this.mesh.alphaIndex = 0; } else mat.freeze();
  }
  show(on: boolean) { this.mesh.setEnabled(on); }
  add(f: Flat) { this.list.push(f); return f; }
  /** Write what is to be seen now. */
  flush(shown: (f: Flat) => boolean = f => f.on) {
    let nv = 0, ni = 0, k = 0, same = true; const { was, who } = this;
    for (const f of this.list) { if (!shown(f)) continue; const g = f.now; if (was[k] !== g || who[k] !== f || f.fresh) { same = false; was[k] = g; who[k] = f; } k++; nv += g.xy.length / 2; ni += g.ind.length; }
    const { lamps } = this; let painted = !same || this.glass;
    if (was.length !== k) { same = false; was.length = who.length = k; }
    this.mesh.setEnabled(k > 0); if (!k) return;
    if (nv * 3 > this.pos.length || ni > this.ind.length) { this.make(Math.ceil(nv * 1.4), Math.ceil(ni * 1.4)); same = false; }
    const { pos, col, ind } = this; let v = 0, i = 0;
    for (let n = 0; n < k; n++) {
      const f = who[n], g = was[n], { xy } = g, c = Math.cos(f.rotation.z), s = Math.sin(f.rotation.z), a = f.scaling.x, b = f.scaling.y, { x, y, z } = f.position, m = xy.length / 2; let L = Infinity, H = -Infinity, D = Infinity, U = -Infinity; // how far it reaches to each side
      for (let q = 0, o = v * 3; q < m; q++, o += 3) { const px = xy[q * 2] * a, py = xy[q * 2 + 1] * b, X = x + px * c - py * s, Y = y + px * s + py * c; pos[o] = X; pos[o + 1] = Y; if (X < L) L = X; if (X > H) H = X; if (Y < D) D = Y; if (Y > U) U = Y; pos[o + 2] = g.z ? z + g.z[q] : z; }
      let lit = false; if (!f.bright) for (const { at, reach } of lamps) if (at.x + reach > L && at.x - reach < H && at.y + reach > D && at.y - reach < U) { lit = true; break; }
      const paint = !same || this.glass || lit || f.lit || f.washed || f.pale > 0 || !!g.a, w = f.pale, r = f.color[0] + (1 - f.color[0]) * w, gr = f.color[1] + (1 - f.color[1]) * w, bl = f.color[2] + (1 - f.color[2]) * w; f.lit = lit; f.washed = w > 0; if (paint) painted = true;
      if (paint) for (let q = 0, o = v * 4; q < m; q++, o += 4) { const t = g.col; col[o] = t ? t[q * 3] * r : r; col[o + 1] = t ? t[q * 3 + 1] * gr : gr; col[o + 2] = t ? t[q * 3 + 2] * bl : bl; col[o + 3] = f.visibility * (g.a && this.glass ? g.a[q] : 1); if (g.a && !this.glass) for (let e = 0; e < 3; e++) col[o + e] = 1 + (col[o + e] - 1) * g.a[q] * f.power; }
      if (lit) for (const { at, reach, power } of lamps) for (let q = 0, o = v * 4, p = v * 3; q < m; q++, o += 4, p += 3) { const dx = pos[p] - at.x, dy = pos[p + 1] - at.y, dd = dx * dx + dy * dy; if (dd >= reach * reach) continue; const by = (1 - Math.sqrt(dd) / reach) ** 1.4 * power * SOAKS; for (let e = 0; e < 3; e++) col[o + e] += (WARM[e] - col[o + e]) * by; }
      if (!same) { for (let q = 0; q < g.ind.length; q++) ind[i++] = v + g.ind[q]; f.fresh = false; }
      v += m;
    }
    this.mesh.updateVerticesData('position', pos.subarray(0, nv * 3));
    if (painted) this.mesh.updateVerticesData('color', col.subarray(0, nv * 4));
    if (!same) { this.mesh.updateIndices(ind, 0, true); const sub = this.mesh.subMeshes[0]; sub.indexCount = ni; sub.verticesCount = nv; }
  }
  private make(nv: number, ni: number) {
    this.pos = new Float32Array(nv * 3); this.col = new Float32Array(nv * 4); this.ind = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
    const d = new VertexData(); d.positions = this.pos; d.colors = this.col; d.indices = this.ind; d.applyToMesh(this.mesh, true); this.mesh.alwaysSelectAsActiveMesh = true;
  }
}
