/** The whole look: circles, boxes, triangles and thin lines, flat colours, 2D camera. */
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import type { Vec } from '../domain/math';

export class Shapes {
  engine: Engine; scene: Scene; private camera: FreeCamera;
  private mats = new Map<string, StandardMaterial>();
  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, {}, true);
    this.engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1)); // finer than that nobody sees, and it costs a tablet dearly
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(1, 1, 1, 1);
    this.camera = new FreeCamera('cam', new Vector3(0, 0, -10), this.scene);
    this.camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  }
  /** Show a w by h metre window centred on (x, y). */
  look(x: number, y: number, w: number, h: number) {
    const c = this.camera;
    c.position.x = x; c.position.y = y;
    c.orthoLeft = -w / 2; c.orthoRight = w / 2; c.orthoBottom = -h / 2; c.orthoTop = h / 2;
  }
  private paint(m: Mesh, hex: string, z: number) {
    let mat = this.mats.get(hex);
    if (!mat) {
      mat = new StandardMaterial(hex, this.scene);
      mat.disableLighting = true; mat.backFaceCulling = false;
      mat.emissiveColor = Color3.FromHexString(hex);
      mat.freeze(); this.mats.set(hex, mat); // a flat colour never changes
    }
    m.material = mat; m.position.z = z;
    return m;
  }
  /** Whatever this draws never moves again: one mesh for each colour, instead of hundreds to look through every frame. */
  still(draw: () => void) {
    const n = this.scene.meshes.length; draw();
    const rest = (m: Mesh) => { m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; }, all = this.scene.meshes.slice(n) as Mesh[], small = all.filter(m => m.isVerticesDataPresent('normal')); // an area is one mesh already
    all.filter(m => !small.includes(m)).forEach(rest);
    for (const c of new Set(small.map(m => m.material))) { const m = Mesh.MergeMeshes(small.filter(q => q.material === c), true, true); if (m) { m.material = c; rest(m); } }
  }
  /** Another flat colour for a shape. */
  tint(m: Mesh, hex: string) { this.paint(m, hex, m.position.z); }
  circle(hex: string, z: number, r: number) {
    const m = this.paint(CreateDisc('circle', { radius: 1, tessellation: 40 }, this.scene), hex, z);
    m.scaling.set(r, r, 1);
    return m;
  }
  box(hex: string, z: number) { return this.paint(CreatePlane('box', { size: 1 }, this.scene), hex, z); }
  /** Everything between a line of points, left to right, and a level bottom: one mesh however long. */
  area(hex: string, z: number, top: Vec[], bottom: number) {
    const m = new Mesh('area', this.scene), d = new VertexData();
    d.positions = top.flatMap(p => [p.x, p.y, 0, p.x, bottom, 0]);
    d.indices = top.slice(1).flatMap((_, i) => [0, 1, 2, 1, 3, 2].map(k => i * 2 + k));
    d.applyToMesh(m);
    return this.paint(m, hex, z);
  }
  /** Boxes from a to b and discs that never move among themselves, each in its own colour: one mesh for all of them. */
  piece(bars: readonly { a: Vec; b: Vec; w: number; z: number; hex: string }[], discs: readonly { at: Vec; r: number; z: number; hex: string }[] = [], flats: readonly { pts: readonly Vec[]; z: number; hex: string }[] = []) {
    const m = new Mesh('piece', this.scene), d = new VertexData(), pos: number[] = [], col: number[] = [], ind: number[] = [];
    const add = (pts: readonly Vec[], z: number, hex: string) => { const c = Color3.FromHexString(hex), n = pos.length / 3; for (const p of pts) { pos.push(p.x, p.y, z); col.push(c.r, c.g, c.b, 1); } for (let i = 2; i < pts.length; i++) ind.push(n, n + i - 1, n + i); };
    for (const { a, b, w, z, hex } of bars) { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; add([{ x: a.x + x, y: a.y + y }, { x: b.x + x, y: b.y + y }, { x: b.x - x, y: b.y - y }, { x: a.x - x, y: a.y - y }], z, hex); }
    for (const { at, r, z, hex } of discs) add(Array.from({ length: 20 }, (_, i) => ({ x: at.x + r * Math.cos(i * Math.PI / 10), y: at.y + r * Math.sin(i * Math.PI / 10) })), z, hex);
    for (const { pts, z, hex } of flats) add(pts, z, hex);
    d.positions = pos; d.colors = col; d.indices = ind; d.applyToMesh(m); return this.paint(m, '#ffffff', 0);
  }
  /** See-through, between two lines of n points that change every frame. */
  sheet(hex: string, z: number, alpha: number, n: number) {
    const m = new Mesh('sheet', this.scene), d = new VertexData(), pts = new Float32Array(n * 6); d.positions = pts;
    d.indices = Array.from({ length: n - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map(k => i * 2 + k)).flat(); d.applyToMesh(m, true); m.alwaysSelectAsActiveMesh = true;
    const mat = new StandardMaterial(hex + alpha, this.scene); mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.FromHexString(hex); mat.alpha = alpha; m.material = mat; m.position.z = z;
    return { set(x: readonly number[], top: readonly number[], bottom: readonly number[]) { for (let i = 0; i < n; i++) { pts[i * 6] = pts[i * 6 + 3] = x[i]; pts[i * 6 + 1] = top[i]; pts[i * 6 + 4] = bottom[i]; } m.updateVerticesData('position', pts); } };
  }
  /** Up to n round puffs that all change every frame, in one mesh. */
  puffs(hex: string, z: number, n: number) {
    const K = 10, m = new Mesh('puffs', this.scene), d = new VertexData(), pts = new Float32Array(n * K * 3); d.positions = pts;
    d.indices = Array.from({ length: n }, (_, i) => Array.from({ length: K - 2 }, (_, k) => [i * K, i * K + k + 1, i * K + k + 2]).flat()).flat(); d.applyToMesh(m, true); m.alwaysSelectAsActiveMesh = true; this.paint(m, hex, z); m.setEnabled(false);
    return { set(list: readonly { at: Vec; r: number }[]) { m.setEnabled(!!list.length); if (!list.length) return; pts.fill(0); list.slice(0, n).forEach(({ at, r }, i) => { for (let k = 0; k < K; k++) { const a = k * 2 * Math.PI / K; pts[(i * K + k) * 3] = at.x + r * Math.cos(a); pts[(i * K + k) * 3 + 1] = at.y + r * Math.sin(a); } }); m.updateVerticesData('position', pts); } };
  }
  /** Up to n boxes that all move every frame, in one mesh. */
  bars(hex: string, z: number, n: number) {
    const m = new Mesh('bars', this.scene), d = new VertexData(), pts = new Float32Array(n * 12); d.positions = pts;
    d.indices = Array.from({ length: n }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat(); d.applyToMesh(m, true); m.alwaysSelectAsActiveMesh = true; this.paint(m, hex, z);
    return { show(on: boolean) { m.setEnabled(on); }, set(list: readonly { a: Vec; b: Vec; w: number }[]) {
      pts.fill(0); list.slice(0, n).forEach(({ a, b, w }, i) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; [a.x + x, a.y + y, 0, b.x + x, b.y + y, 0, b.x - x, b.y - y, 0, a.x - x, a.y - y, 0].forEach((v, k) => { pts[i * 12 + k] = v; }); }); m.updateVerticesData('position', pts);
    } };
  }
  /** A flat piece with n corners that change every frame, all of them seen from the first. */
  patch(hex: string, z: number, n: number) {
    const m = new Mesh('patch', this.scene), d = new VertexData(), pts = new Float32Array(n * 3); d.positions = pts;
    d.indices = Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat(); d.applyToMesh(m, true); m.alwaysSelectAsActiveMesh = true; this.paint(m, hex, z);
    return { show(on: boolean) { m.setEnabled(on); }, set(p: readonly Vec[]) { p.forEach((q, i) => { pts[i * 3] = q.x; pts[i * 3 + 1] = q.y; }); m.updateVerticesData('position', pts); } };
  }
  /** Tip at +x (length 1.5), back edge at -0.5. */
  triangle(hex: string, z: number) { return this.paint(CreateDisc('triangle', { radius: 1, tessellation: 3 }, this.scene), hex, z); }
}
export const put = (m: Mesh, p: Vec, angle = 0) => { m.position.x = p.x; m.position.y = p.y; m.rotation.z = angle; };
export const span = (m: Mesh, a: Vec, b: Vec, width: number) => {
  put(m, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, Math.atan2(b.y - a.y, b.x - a.x));
  m.scaling.set(Math.hypot(b.x - a.x, b.y - a.y), width, 1);
};

type RGB = [number, number, number];
/** A thin line through points that change every frame. */
export class Line {
  private pts: Vector3[]; private mesh: LinesMesh;
  constructor(s: Shapes, private n: number, z: number, hex = '#000000', private closed = false) {
    this.pts = Array.from({ length: n }, () => new Vector3(0, 0, z));
    this.mesh = CreateLines('line', { points: this.pts, updatable: true }, s.scene);
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.color = Color3.FromHexString(hex);
  }
  show(on: boolean) { this.mesh.setEnabled(on); }
  color(c: RGB) { this.mesh.color.set(...c); }
  /** Unused points collapse onto the first (closed) or last point. */
  set(p: Vec[]) {
    for (let i = 0; i < this.n; i++) { const q = p[i] ?? (this.closed ? p[0] : p[p.length - 1]); this.pts[i].x = q.x; this.pts[i].y = q.y; }
    CreateLines('line', { points: this.pts, instance: this.mesh });
  }
  arc(c: Vec, r: number, from: number, to: number) {
    this.set(this.pts.map((_, i) => { const a = from + (to - from) * i / (this.n - 1); return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }; }));
  }
}
