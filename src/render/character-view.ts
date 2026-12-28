import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SIZE } from '../domain/anatomy';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

type Maker = Pick<Shapes, 'box' | 'circle' | 'triangle'>;
const limb = (S: Maker, hex: string, z: number, w1: number, w2: number) => ({
  a: S.box(hex, z), b: S.box(hex, z), root: S.circle(hex, z, w1 / 2), mid: S.circle(hex, z, (w1 + w2) / 4), end: S.circle(hex, z, w2 / 2), w1, w2,
});
type Limb = ReturnType<typeof limb>;
const drawLimb = (l: Limb, r: Vec, m: Vec, e: Vec) => {
  span(l.a, r, m, l.w1); span(l.b, m, e, l.w2); put(l.root, r); put(l.mid, m); put(l.end, e);
};

/** The character, built only from boxes, circles and triangles; or only its outline filled with one colour. */
export function characterView(shapes: Shapes, flat?: { hex: string; z: number }) {
  const S = !flat ? shapes : {
    box: (_: string, z: number) => shapes.box(flat.hex, flat.z + z * .01), circle: (_: string, z: number, r: number) => shapes.circle(flat.hex, flat.z + z * .01, r), triangle: (_: string, z: number) => shapes.triangle(flat.hex, flat.z + z * .01),
  };
  const legs = [limb(S, COLOR.near, 1.4, .135, .095), limb(S, COLOR.far, 2.6, .135, .095)];
  const arms = [limb(S, COLOR.near, .6, .095, .075), limb(S, COLOR.far, 3, .095, .075)];
  const palms = [S.circle(COLOR.skin, .5, .05), S.circle(COLOR.skin, 2.95, .05)];
  const feet = [0, 1].map(i => ({ sole: S.box(COLOR.skin, i ? 2.5 : 1.3), toe: S.triangle(COLOR.skin, i ? 2.5 : 1.3) }));
  const trunk = [S.box(COLOR.trunk, 2), S.box(COLOR.trunk, 2), S.box(COLOR.trunk, 2)], trunkW = [.2, .19, .17];
  const trunkJ = [.105, .095, .105, .06].map(r => S.circle(COLOR.trunk, 2, r));
  const chest = S.circle(COLOR.trunk, 2, .125);
  const neck = S.box(COLOR.far, 2.1), skull = S.circle(COLOR.skin, 1.9, SIZE.head), nose = S.triangle(COLOR.skin, 1.9), eye = S.circle(COLOR.white, 1.8, .02);

  const bodyMeshes: Mesh[] = [...[...legs, ...arms].flatMap(l => [l.a, l.b, l.root, l.mid, l.end]), ...palms, ...feet.flatMap(q => [q.sole, q.toe]), ...trunk, ...trunkJ, chest, neck, skull, nose, eye];
  const draw = (p: Pose) => {
    const f = p.facing;
    for (const i of [0, 1]) {
      drawLimb(legs[i], p.hips[i], p.knees[i], p.ankles[i]);
      drawLimb(arms[i], p.shoulders[i], p.elbows[i], p.hands[i]);
      put(palms[i], p.hands[i]);
      const a = p.soles[i] * f, k = p.ankles[i], F = SIZE.foot;
      const at = (x: number, y: number): Vec => ({ x: k.x + f * x * Math.cos(a) - y * Math.sin(a), y: k.y + f * x * Math.sin(a) + y * Math.cos(a) });
      const front = .1;
      put(feet[i].sole, at((front - F.heel) / 2, -.0475), a); feet[i].sole.scaling.set(front + F.heel, .065, 1);
      const len = F.toe - front;
      put(feet[i].toe, at(front + len / 3, -.0475), a); feet[i].toe.scaling.set(f * len / 1.5, .0325 / .866, 1);
    }
    trunk.forEach((m, i) => span(m, p.spine[i], p.spine[i + 1], trunkW[i]));
    trunkJ.forEach((m, i) => put(m, p.spine[i]));
    const s = p.spine;
    put(chest, { x: s[2].x + (s[3].x - s[2].x) * .55 + f * .01, y: s[2].y + (s[3].y - s[2].y) * .55 });
    span(neck, s[3], p.head, .085);
    put(skull, p.head);
    const c = Math.cos(p.headAngle), n = Math.sin(p.headAngle);
    const hd = (x: number, y: number): Vec => ({ x: p.head.x + f * (x * c + y * n), y: p.head.y - x * n + y * c });
    put(nose, hd(SIZE.head + .005, -.012), -p.headAngle * f); nose.scaling.set(f * .03, .03, 1);
    put(eye, hd(.062, .025));
  };
  const fade = (alpha: number) => bodyMeshes.forEach(m => { m.visibility = alpha; });
  const show = (on: boolean) => bodyMeshes.forEach(m => m.setEnabled(on)), tint = (hex: string) => bodyMeshes.forEach(m => shapes.tint(m, hex));
  return { draw, fade, show, tint };
}
