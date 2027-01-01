/** A realistic look over the character: pictures of his parts, cut out, each one laid along the bone that carries it. One mesh, one picture. */
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { pixelSheet } from './pixel-sheet';
import type { Shapes } from './shapes';

type At = readonly [number, number];
/** Where a part is in the picture, px: its corner and its size; the two places in it that lie on the ends of the bone; and how wide a pixel is, m. */
interface Cut { box: readonly [number, number, number, number]; a: At; b: At; wide: number }
export interface Skin {
  /** A picture to load; or, for pixel art, its pixels, and how many metres one is. */ src?: string; pixels?: { rgba: Uint8Array; size: number }; size: At;
  /** How far back the head and the trunk are, if not in front of the legs. */ depth?: { head: number; trunk: number };
  thigh: Cut; shin: Cut; upper: Cut; fore: Cut;
  /** These keep their own size: `a` lies on the hand, the ankle or the middle of the head, and a pixel is `wide` both ways. */
  fist: Cut; shoe: Cut; head: Cut;
  /** The trunk bends with the back: how far down the picture the hips and the three joints above are, px, and where its middle is. */
  trunk: { box: readonly [number, number, number, number]; rows: readonly [number, number, number, number]; mid: number; wide: number };
  /** What he wears besides: pixel `a` lies `x` and `y` of its pixels away from the neck or the hips. `hangs`: 0 = it turns with him, 1 = it hangs down loose. */
  worn?: readonly { box: readonly [number, number, number, number]; a: At; wide: number; on: 'neck' | 'hips'; x: number; y: number; z: number; hangs: number }[];
}
/** Near arm, its hand, head, trunk, near leg, near shoe, then the far ones: smaller is nearer. */
const Z = { upper: [.62, 3], fore: [.58, 2.97], fist: [.55, 2.94], head: 1.33, trunk: 1.36, thigh: [1.4, 2.6], shin: [1.42, 2.62], shoe: [1.41, 2.61] }, /** What is further away is darker. */ FAR = .62, BANDS = 5, FIXED = 12 + 1 + BANDS;
/** From behind to the front, so that the soft edges lie over what is behind them: far arm, far leg, near leg, trunk, head, near arm. */
const ORDER = [7, 9, 11, 3, 5, 1, 2, 4, 0, 13, 14, 15, 16, 17, 12, 6, 8, 10];

export function skinView(shapes: Shapes, skin: Skin, deep: number) {
  const worn = skin.worn ?? [], QUADS = FIXED + worn.length, order = [...ORDER, ...worn.map((_, i) => FIXED + i)], DEPTH = { ...Z, ...skin.depth };
  const n = QUADS * 4, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 4).fill(1), [W, H] = skin.size, sheet = skin.pixels ? pixelSheet(shapes.scene, QUADS, order, { rgba: skin.pixels.rgba, w: W, h: H }, uv, skin.pixels.size) : null, mesh = sheet?.mesh ?? new Mesh('skin', shapes.scene);
  let ready = !!sheet, wanted = false;
  if (!sheet) {
  const d = new VertexData(); d.positions = pos; d.uvs = uv; d.colors = col; d.indices = order.flatMap(i => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)); d.applyToMesh(mesh, true); mesh.alwaysSelectAsActiveMesh = true; mesh.isPickable = false; mesh.setEnabled(false);
  const mat = new StandardMaterial('skin', shapes.scene), pic = new DynamicTexture('skin', { width: W, height: H }, shapes.scene, true); pic.hasAlpha = true;
  mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.White(); mat.diffuseTexture = pic; mat.transparencyMode = 3; mat.useAlphaFromDiffuseTexture = true; mat.alphaCutOff = .12; mat.forceDepthWrite = true; mesh.material = mat; mesh.alphaIndex = -1; pic.anisotropicFilteringLevel = 4;
  const img = new Image(); img.onload = () => { pic.getContext().drawImage(img, 0, 0); pic.update(); ready = true; mesh.setEnabled(wanted); }; img.src = skin.src!;
  }
  // Which part of the picture each corner shows never changes.
  const texel = (q: number, k: number, x: number, y: number) => { uv[(q * 4 + k) * 2] = sheet ? x : x / W; uv[(q * 4 + k) * 2 + 1] = sheet ? y : 1 - y / H; };
  const whole = (q: number, [x, y, w, h]: Cut['box']) => { texel(q, 0, x, y); texel(q, 1, x + w, y); texel(q, 2, x + w, y + h); texel(q, 3, x, y + h); };
  const quad = (part: number, i: number) => part * 2 + i; // thigh, shin, shoe, upper, fore, fist
  const CUTS = [skin.thigh, skin.shin, skin.shoe, skin.upper, skin.fore, skin.fist], DEEP = [Z.thigh, Z.shin, Z.shoe, Z.upper, Z.fore, Z.fist];
  CUTS.forEach((c, p) => { for (const i of [0, 1]) whole(quad(p, i), c.box); }); whole(12, skin.head.box);
  const T = skin.trunk, [tx, ty, tw, th] = T.box, marks = [th, ...T.rows, 0]; for (let k = 0; k < BANDS; k++) { const q = 13 + k, lo = ty + marks[k], hi = ty + marks[k + 1]; texel(q, 0, tx, hi); texel(q, 1, tx + tw, hi); texel(q, 2, tx + tw, lo); texel(q, 3, tx, lo); }
  worn.forEach((o, i) => whole(FIXED + i, o.box)); if (!sheet) mesh.updateVerticesData('uv', uv);
  /** Part of the body, 0 to 14, that each quad belongs to: it bleeds with it. */
  const OF = [...[5, 6, 7, 8, 9, 9].flatMap(p => [p, p + 5]), 4, 1, 1, 2, 3, 3, ...worn.map(o => o.on === 'neck' ? 3 : 1)], far = (q: number) => q < 12 && q % 2 === 1; let hurt: readonly number[] = [], washed = -1, was = '';
  const paint = (pale: number) => {
    const now = OF.map(p => Math.round((hurt[p] ?? 0) / 10)).join(); if (pale === washed && now === was) return; washed = pale; was = now;
    OF.forEach((p, q) => { const k = Math.min(1, (hurt[p] ?? 0) / 100), dark = (far(q) ? FAR : 1) * (1 + 2.2 * pale), c = [dark * (1 + .12 * k), dark * (1 - .42 * k), dark * (1 - .42 * k)]; for (let i = 0; i < 4; i++) { const o = (q * 4 + i) * 4; col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2]; col[o + 3] = 1; } });
    mesh.updateVerticesData('color', col);
  };
  const set = (q: number, k: number, x: number, y: number, z: number) => { const o = (q * 4 + k) * 3; pos[o] = x; pos[o + 1] = y; pos[o + 2] = deep ? deep + z * .1 : z; };
  /** So that pixel `a` lies at `o`, down the picture goes along `u` and to the right along `r`, each with its own length of a pixel. */
  const lay = (q: number, [, , w, h]: Cut['box'], a: At, o: Vec, u: Vec, r: Vec, z: number) => { ([[0, 0], [w, 0], [w, h], [0, h]] as const).forEach(([x, y], k) => { const X = x - a[0], Y = y - a[1]; set(q, k, o.x + r.x * X + u.x * Y, o.y + r.y * X + u.y * Y, z); }); };
  /** Stretched from one end of the bone to the other. */
  const bone = (q: number, c: Cut, a: Vec, b: Vec, f: number, z: number) => {
    const X = c.b[0] - c.a[0], Y = c.b[1] - c.a[1], L = Math.hypot(X, Y), long = Math.hypot(b.x - a.x, b.y - a.y) || 1e-3, e = { x: (b.x - a.x) / long, y: (b.y - a.y) / long }, s = { x: -e.y * f, y: e.x * f }; // along it, and to where he faces
    const cos = Y / L, sin = X / L, per = long / L, { wide } = c, at = (x: number, y: number): Vec => { const along = (x * sin + y * cos) * per, side = (x * cos - y * sin) * wide; return { x: e.x * along + s.x * side, y: e.y * along + s.y * side }; };
    lay(q, c.box, c.a, a, at(0, 1), at(1, 0), z); return e;
  };
  const own = (q: number, c: Cut, o: Vec, turn: number, f: number, z: number, x = 1, y = 1) => { const C = Math.cos(turn), S = Math.sin(turn); lay(q, c.box, c.a, o, { x: f * S * -c.wide * y, y: -C * c.wide * y }, { x: f * C * c.wide * x, y: -S * c.wide * x }, z); };
  /** The lower ends of what hangs, now and a moment ago. */ const tips: { x: number; y: number; X: number; Y: number }[] = [];
  let head = 0, trunk = 0, last: Pose | null = null;
  const draw = (p: Pose, wounds?: readonly number[]) => {
    last = p; if (wounds) hurt = wounds; const f = p.facing, { torn } = p, s = p.spine, ends = (part: number, joined: Vec) => torn?.ends[part] ?? joined;
    for (const i of [0, 1]) {
      const m = 5 + i * 5, knee = ends(m, p.knees[i]), ankle = ends(m + 1, p.ankles[i]), elbow = ends(m + 3, p.elbows[i]), z = (k: number) => DEEP[k][i];
      bone(quad(0, i), skin.thigh, p.hips[i], knee, f, z(0)); bone(quad(1, i), skin.shin, p.knees[i], ankle, f, z(1)); own(quad(2, i), skin.shoe, p.ankles[i], -p.soles[i], torn?.loose[m + 2] || f, z(2));
      bone(quad(3, i), skin.upper, p.shoulders[i], elbow, f, z(3)); const e = bone(quad(4, i), skin.fore, p.elbows[i], p.hands[i], f, z(4)), { wide } = skin.fist;
      lay(quad(5, i), skin.fist.box, skin.fist.a, p.hands[i], { x: e.x * wide, y: e.y * wide }, { x: -e.y * f * wide, y: e.x * f * wide }, z(5));
    }
    own(12, skin.head, p.head, p.headAngle, torn?.loose[4] || f, DEPTH.head, 1 - .38 * head, 1 + .24 * head);
    // The trunk: a band for each part of the back, and what hangs over the hips and stands up at the neck.
    const per = [0, 1, 2].map(i => Math.hypot(s[i + 1].x - s[i].x, s[i + 1].y - s[i].y) / (T.rows[i] - T.rows[i + 1])), up = [0, 1, 2].map(i => { const b = ends(i + 1, s[i + 1]), x = b.x - s[i].x, y = b.y - s[i].y, l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; });
    const between = (a: Vec, b: Vec): Vec => { const x = a.x + b.x, y = a.y + b.y, l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; }, ways = [up[0], up[0], between(up[0], up[1]), between(up[1], up[2]), up[2], up[2]];
    const hem: Vec = { x: s[0].x - up[0].x * (th - T.rows[0]) * per[0], y: s[0].y - up[0].y * (th - T.rows[0]) * per[0] }, top: Vec = { x: s[3].x + up[2].x * T.rows[3] * per[2], y: s[3].y + up[2].y * T.rows[3] * per[2] }, split = !!torn?.breaks.some(q => q.part > 0 && q.part < 4), line = [hem, ...s.slice(0, 4), top], w = T.wide * (1 - .3 * trunk);
    for (let k = 0; k < BANDS; k++) { const a = line[k], b = split && k > 0 && k < 4 ? ends(k, line[k + 1]) : line[k + 1], own_ = up[Math.max(0, Math.min(2, k - 1))], ua = split ? own_ : ways[k], ub = split ? own_ : ways[k + 1], edge = (o: Vec, u: Vec, x: number): At => [o.x + u.y * f * x * w, o.y - u.x * f * x * w], l = -T.mid, r = tw - T.mid; ([edge(b, ub, l), edge(b, ub, r), edge(a, ua, r), edge(a, ua, l)]).forEach(([x, y], c) => set(13 + k, c, x, y, DEPTH.trunk)); }
    const floor = worn.length ? Math.min(s[0].y, s[3].y, p.head.y, ...p.ankles.map(q => q.y), ...p.knees.map(q => q.y)) - .07 : 0; // nothing that hangs goes through what he stands or lies on
    worn.forEach((o, i) => {
      const neck = o.on === 'neck', u = up[neck ? 2 : 0], at = neck ? s[3] : s[0], q: Vec = { x: at.x + (u.y * f * o.x + u.x * o.y) * o.wide, y: at.y + (-u.x * f * o.x + u.y * o.y) * o.wide }, long = o.box[3] * o.wide, e = tips[i] ??= { x: q.x, y: q.y - long, X: q.x, Y: q.y - long };
      let w: Vec = { x: -u.x, y: -u.y }; // which way it goes down
      if (o.hangs) { if (Math.hypot(e.x - q.x, e.y - q.y) > long * 4) Object.assign(e, { x: q.x, y: q.y - long, X: q.x, Y: q.y - long }); const x = e.x + (e.x - e.X) * .93, y = e.y + (e.y - e.Y) * .93 - .0027, l = Math.hypot(x - q.x, y - q.y) || 1; e.X = e.x; e.Y = e.y; e.x = q.x + (x - q.x) / l * long; e.y = q.y + (y - q.y) / l * long; const low = Math.min(floor, q.y); if (e.y < low) { e.y = low; e.x = q.x + Math.sign(e.x - q.x || -f) * Math.sqrt(Math.max(0, long * long - (q.y - low) ** 2)); } w = between({ x: w.x * (1 - o.hangs), y: w.y * (1 - o.hangs) }, { x: (e.x - q.x) / long * o.hangs, y: (e.y - q.y) / long * o.hangs }); }
      lay(FIXED + i, o.box, o.a, q, { x: w.x * o.wide, y: w.y * o.wide }, { x: -w.y * f * o.wide, y: w.x * f * o.wide }, o.z);
    });
    if (sheet) sheet.draw(pos); else mesh.updateVerticesData('position', pos); paint(Math.max(0, washed));
  };
  return {
    draw, show(on: boolean) { wanted = on; mesh.setEnabled(on && ready); }, pale(k: number) { paint(k); },
    /** After `draw`. */ squeeze(q: { head: number; trunk: number }) { if (q.head === head && q.trunk === trunk) return; head = q.head; trunk = q.trunk; if (last) draw(last); },
  };
}
