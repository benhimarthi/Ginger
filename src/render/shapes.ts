/** The whole look: circles, boxes, triangles and thin lines, flat colours, 2D camera. */
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import type { Vec } from '../domain/math';
import { type Lamp, Batch, BOX, Flat, HALO, rgb, TRIANGLE, type Form } from './batch';
import { Squares } from './squares';
export type { Flat } from './batch';

export class Shapes {
  engine: Engine; scene: Scene; private camera: FreeCamera;
  /** What never moves, what does, and what one can see through. */
  private fixed: Batch[] = []; private flats: Batch; private glass: Batch; private into: Batch | null = null;
  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, {}, true);
    this.engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1)); // finer than that nobody sees, and it costs a tablet dearly
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(1, 1, 1, 1);
    this.camera = new FreeCamera('cam', new Vector3(0, 0, -10), this.scene);
    this.camera.mode = Camera.ORTHOGRAPHIC_CAMERA; this.scene.skipPointerMovePicking = true;
    this.flats = new Batch(this.scene); this.glass = new Batch(this.scene, true); this.squares = new Squares(this.scene);
    this.scene.onBeforeRenderObservable.add(() => { const { from, to } = this; const { dark } = this; this.squares.flush(this.pixels, this.flats.lamps, from, to); const { pixels } = this; this.flats.flush(f => f.on && !(pixels && f.square) && f.visibility >= 1 && !(dark && f.soft) && !f.beyond(from, to)); this.glass.flush(f => f.on && (f.visibility > 0 && f.visibility < 1 || dark && f.soft && f.visibility >= 1)); });
  }
  /** What is behind everything is not white: soft light must really be seen through. */ dark = false;
  private sharp = Math.min(2, window.devicePixelRatio || 1); private slow = 0;
  /** Once a frame, with the milliseconds this page itself has worked on it. When frames come late although there was little to work out, it is the graphics chip that cannot follow: draw fewer pixels. */
  ease(worked: number) {
    const frame = this.engine.getDeltaTime(); this.slow = Math.max(0, this.slow + (frame > 21 && frame < 250 && worked < frame * .55 ? 1 : -1.5));
    if (this.slow > 70 && this.sharp > 1) { this.slow = 0; this.sharp = Math.max(1, this.sharp * .8); this.engine.setHardwareScalingLevel(1 / this.sharp); }
  }
  private from = -Infinity; private to = Infinity;
  /** Is anything between these two places on the screen? */
  sees(from: number, to: number) { return to > this.from && from < this.to; }
  /** Show a w by h metre window centred on (x, y). */
  look(x: number, y: number, w: number, h: number) {
    const c = this.camera;
    c.position.x = x; c.position.y = y; this.from = x - w / 2; this.to = x + w / 2;
    c.orthoLeft = -w / 2; c.orthoRight = w / 2; c.orthoBottom = -h / 2; c.orthoTop = h / 2;
  }
  /** Is what was made `inSquares` drawn that way? */ pixels = false; private squares: Squares; private marked = false;
  /** What `make` makes can be drawn as pixel art. */
  inSquares<T>(make: () => T): T { const was = this.marked; this.marked = true; try { return make(); } finally { this.marked = was; } }
  private add(form: Form | null, hex: string, z: number) { const f = new Flat(form, hex, z); if (this.marked && f.plain) { f.square = true; this.squares.add(f); } if (this.into) return this.into.add(f); this.glass.add(f); return this.flats.add(f); }
  /** Whatever this draws never moves again. Gives back a switch to show it or not. */
  still(draw: () => void) { const b = this.into = new Batch(this.scene); draw(); this.into = null; b.flush(); this.fixed.push(b); return (on: boolean) => b.show(on); }
  /** Light on everything that moves. */
  light(lamps: readonly Lamp[]) { this.flats.lamps = lamps; }
  /** Another flat colour for a shape. */
  tint(m: Flat, hex: string) { m.tint(hex); }
  circle(hex: string, z: number, r: number) { const m = this.add(null, hex, z); m.scaling.set(r, r, 1); return m; }
  /** A soft light on the white behind everything: `power` says how strong. */
  halo(hex: string, z: number) { const m = this.add(HALO, hex, z); m.bright = true; m.setEnabled(false); return m; }
  /** A soft cloud that one can see through: `visibility` below 1 says how thick. */
  cloud(hex: string, z: number) { const m = this.halo(hex, z); m.visibility = .5; return m; }
  /** A square of side 1 whose colour changes from bottom to top: each stop says how high, 0 to 1, and which colour. */
  gradient(stops: readonly (readonly [number, string])[], z: number) { return this.add({ xy: stops.flatMap(([u]) => [-.5, u - .5, .5, u - .5]), ind: stops.slice(1).flatMap((_, i) => [0, 1, 2, 1, 3, 2].map(k => i * 2 + k)), col: stops.flatMap(([, hex]) => [...rgb(hex), ...rgb(hex)]) }, '#ffffff', z); }
  /** The upper half of a ring from radius a to b, that one can see through. */
  arc(hex: string, z: number, a: number, b: number, thick: number) { const N = 72, m = this.add({ xy: Array.from({ length: N + 1 }, (_, i) => { const w = i * Math.PI / N, x = Math.cos(w), y = Math.sin(w); return [x * a, y * a, x * b, y * b]; }).flat(), ind: Array.from({ length: N }, (_, i) => [0, 1, 2, 1, 3, 2].map(k => i * 2 + k)).flat() }, hex, z); m.bright = true; m.visibility = thick; return m; }
  box(hex: string, z: number) { return this.add(BOX, hex, z); }
  /** Everything between a line of points, left to right, and a level bottom. */
  area(hex: string, z: number, top: Vec[], bottom: number) { return this.add({ xy: top.flatMap(p => [p.x, p.y, p.x, bottom]), ind: top.slice(1).flatMap((_, i) => [0, 1, 2, 1, 3, 2].map(k => i * 2 + k)) }, hex, z); }
  /** Boxes from a to b and discs that never move among themselves, each in its own colour: one mesh for all of them. */
  piece(bars: readonly { a: Vec; b: Vec; w: number; z: number; hex: string }[], discs: readonly { at: Vec; r: number; z: number; hex: string }[] = [], flats: readonly { pts: readonly Vec[]; z: number; hex: string }[] = []) {
    const xy: number[] = [], zs: number[] = [], col: number[] = [], ind: number[] = [], round: number[][] = [];
    const add = (pts: readonly Vec[], z: number, hex: string) => { const n = zs.length; round.push(pts.map((_, i) => n + i)); for (const p of pts) { xy.push(p.x, p.y); zs.push(z); col.push(...rgb(hex)); } for (let i = 2; i < pts.length; i++) ind.push(n, n + i - 1, n + i); };
    for (const { a, b, w, z, hex } of bars) { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; add([{ x: a.x + x, y: a.y + y }, { x: b.x + x, y: b.y + y }, { x: b.x - x, y: b.y - y }, { x: a.x - x, y: a.y - y }], z, hex); }
    for (const { at, r, z, hex } of discs) add(Array.from({ length: 20 }, (_, i) => ({ x: at.x + r * Math.cos(i * Math.PI / 10), y: at.y + r * Math.sin(i * Math.PI / 10) })), z, hex);
    for (const { pts, z, hex } of flats) add(pts, z, hex);
    return this.add({ xy, ind, z: zs, col, round }, '#ffffff', 0);
  }
  /** See-through, between two lines of n points that change every frame. */
  sheet(hex: string, z: number, alpha: number, n: number) {
    const m = new Mesh('sheet', this.scene), d = new VertexData(), pts = new Float32Array(n * 6); d.positions = pts;
    d.indices = Array.from({ length: n - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map(k => i * 2 + k)).flat(); d.applyToMesh(m, true); m.alwaysSelectAsActiveMesh = true;
    const mat = new StandardMaterial(hex + alpha, this.scene); mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.FromHexString(hex); mat.alpha = alpha; m.material = mat; m.position.z = z; m.alphaIndex = 1;
    return { show(on: boolean) { m.setEnabled(on); }, set(x: readonly number[], top: readonly number[], bottom: readonly number[]) { for (let i = 0; i < n; i++) { pts[i * 6] = pts[i * 6 + 3] = x[i]; pts[i * 6 + 1] = top[i]; pts[i * 6 + 4] = bottom[i]; } m.updateVerticesData('position', pts); } };
  }
  /** Corners that change every frame. */
  private loose(hex: string, z: number, n: number, ind: number[], round?: number[][]) { const xy = new Float32Array(n * 2); return { xy, m: this.add({ xy, ind, round }, hex, z) }; }
  /** Up to n round puffs that all change every frame. */
  puffs(hex: string, z: number, n: number) {
    const K = 10, { xy, m } = this.loose(hex, z, n * K, Array.from({ length: n }, (_, i) => Array.from({ length: K - 2 }, (_, k) => [i * K, i * K + k + 1, i * K + k + 2]).flat()).flat()); m.setEnabled(false);
    return { set(list: readonly { at: Vec; r: number }[]) { m.setEnabled(!!list.length); if (!list.length) return; xy.fill(0); list.slice(0, n).forEach(({ at, r }, i) => { for (let k = 0; k < K; k++) { const a = k * 2 * Math.PI / K; xy[(i * K + k) * 2] = at.x + r * Math.cos(a); xy[(i * K + k) * 2 + 1] = at.y + r * Math.sin(a); } }); } };
  }
  /** Up to n boxes that all move every frame. */
  bars(hex: string, z: number, n: number) {
    const { xy, m } = this.loose(hex, z, n * 4, Array.from({ length: n }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat(), Array.from({ length: n }, (_, i) => [0, 1, 2, 3].map(k => i * 4 + k)));
    return { show(on: boolean) { m.setEnabled(on); }, set(list: readonly { a: Vec; b: Vec; w: number }[]) {
      xy.fill(0); list.slice(0, n).forEach(({ a, b, w }, i) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / l * w / 2, y = (b.x - a.x) / l * w / 2; [a.x + x, a.y + y, b.x + x, b.y + y, b.x - x, b.y - y, a.x - x, a.y - y].forEach((v, k) => { xy[i * 8 + k] = v; }); });
    } };
  }
  /** Up to n bands, each between two lines of `along` points that are given by turns; they change every frame. */
  ribbons(hex: string, z: number, n: number, along: number) {
    const { xy, m } = this.loose(hex, z, n * along * 2, Array.from({ length: n }, (_, i) => Array.from({ length: along - 1 }, (_, k) => [0, 1, 2, 1, 3, 2].map(q => (i * along + k) * 2 + q)).flat()).flat()); m.setEnabled(false); m.bright = true; // fire
    return { set(list: readonly (readonly Vec[])[]) { m.setEnabled(!!list.length); if (!list.length) return; xy.fill(0); list.slice(0, n).forEach((pts, i) => pts.forEach((p, k) => { xy[(i * along * 2 + k) * 2] = p.x; xy[(i * along * 2 + k) * 2 + 1] = p.y; })); } };
  }
  /** A flat piece with n corners that change every frame, all of them seen from the first. */
  patch(hex: string, z: number, n: number) {
    const { xy, m } = this.loose(hex, z, n, Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
    return { show(on: boolean) { m.setEnabled(on); }, set(p: readonly Vec[]) { p.forEach((q, i) => { xy[i * 2] = q.x; xy[i * 2 + 1] = q.y; }); } };
  }
  /** Tip at +x (length 1.5), back edge at -0.5. */
  triangle(hex: string, z: number) { return this.add(TRIANGLE, hex, z); }
}
export const put = (m: Flat, p: Vec, angle = 0) => { m.position.x = p.x; m.position.y = p.y; m.rotation.z = angle; };
export const span = (m: Flat, a: Vec, b: Vec, width: number) => {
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
