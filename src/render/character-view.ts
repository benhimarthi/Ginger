import { SIZE } from '../domain/anatomy';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { COLOR } from './palette';
import { put, span, type Shapes, type Flat } from './shapes';

type Maker = Pick<Shapes, 'box' | 'circle' | 'triangle'>;
const limb = (S: Maker, hex: string, z: number, w1: number, w2: number) => ({
  a: S.box(hex, z), b: S.box(hex, z), root: S.circle(hex, z, w1 / 2), mid: S.circle(hex, z, (w1 + w2) / 4), end: S.circle(hex, z, w2 / 2), w1, w2,
});

/** The character, built only from boxes, circles and triangles; or only its outline filled with one colour. */
export function characterView(shapes: Shapes, flat?: { hex: string; z: number } | null, C: Pick<typeof COLOR, 'near' | 'far' | 'trunk' | 'skin' | 'hurt' | 'hurtTrunk' | 'hurtSkin'> = COLOR, deep = 0) {
  const S: Maker = !flat ? deep ? { box: (h, z) => shapes.box(h, deep + z * .1), circle: (h, z, r) => shapes.circle(h, deep + z * .1, r), triangle: (h, z) => shapes.triangle(h, deep + z * .1) } : shapes : {
    box: (_: string, z: number) => shapes.box(flat.hex, flat.z + z * .01), circle: (_: string, z: number, r: number) => shapes.circle(flat.hex, flat.z + z * .01, r), triangle: (_: string, z: number) => shapes.triangle(flat.hex, flat.z + z * .01),
  };
  const legs = [limb(S, C.near, 1.4, .135, .095), limb(S, C.far, 2.6, .135, .095)];
  const arms = [limb(S, C.near, .6, .095, .075), limb(S, C.far, 3, .095, .075)];
  const palms = [S.circle(C.skin, .5, .05), S.circle(C.skin, 2.95, .05)];
  const feet = [0, 1].map(i => ({ sole: S.box(C.skin, i ? 2.5 : 1.3), toe: S.triangle(C.skin, i ? 2.5 : 1.3) }));
  const trunk = [S.box(C.trunk, 2), S.box(C.trunk, 2), S.box(C.trunk, 2)], trunkW = [.2, .19, .17];
  const JOINTS = [.105, .095, .105, .06], trunkJ = JOINTS.map(r => S.circle(C.trunk, 2, r));
  const chest = S.circle(C.trunk, 2, .125);
  const neck = S.box(C.far, 2.1), skull = S.circle(C.skin, 1.9, SIZE.head), nose = S.triangle(C.skin, 1.9), eye = S.circle(COLOR.white, 1.8, .02);

  const bodyMeshes: Flat[] = [...[...legs, ...arms].flatMap(l => [l.a, l.b, l.root, l.mid, l.end]), ...palms, ...feet.flatMap(q => [q.sole, q.toe]), ...trunk, ...trunkJ, chest, neck, skull, nose, eye];
  /** Which shapes show which part, by its number, and in which colours from unhurt to nearly torn off. */
  const showing: [Flat[], string[]][] = [[[], []], [[trunk[0]], C.hurtTrunk], [[trunk[1], trunkJ[1]], C.hurtTrunk], [[trunk[2], trunkJ[2], trunkJ[3], chest], C.hurtTrunk], [[skull, nose], C.hurtSkin]];
  for (const i of [0, 1]) for (const [m, c] of [[[legs[i].a, legs[i].root, legs[i].mid], C.hurt[i]], [[legs[i].b, legs[i].end], C.hurt[i]], [[feet[i].sole, feet[i].toe], C.hurtSkin], [[arms[i].a, arms[i].root, arms[i].mid], C.hurt[i]], [[arms[i].b, arms[i].end], C.hurt[i]]] as [Flat[], string[]][]) showing.push([m, c]);
  const shade = showing.map(() => 0);
  // Where a part came off: a mark on the body and one on the piece.
  const DEPTH = [0, 1.8, 1.8, 1.8, 1.8, 1.35, 1.35, 1.25, .55, .55, 2.05, 2.55, 2.45, 2.05, 2.95], WIDE = [0, .085, .085, .08, .045, .052, .045, .035, .045, .04, .052, .045, .035, .045, .04];
  const marks = flat ? [] : WIDE.map((r, i) => (i ? [S.circle(COLOR.accent, DEPTH[i], r), S.circle(COLOR.accent, i === 10 || i === 13 ? DEPTH[i] + .5 : DEPTH[i], r)] : []));
  marks.flat().forEach(m => m.setEnabled(false)); let cut = false;
  /** `wounds`: 0 to 100 for every part. */
  const draw = (p: Pose, wounds?: readonly number[]) => {
    const f = p.facing, { torn } = p, s = p.spine, far = (part: number, joined: Vec) => torn?.ends[part] ?? joined;
    wounds?.forEach((w, i) => { // the more a part has been through, the redder
      const k = Math.min(4, Math.floor(w / 25 + .4)); if (k !== shade[i] && showing[i][0].length) { shade[i] = k; showing[i][0].forEach(m => shapes.tint(m, showing[i][1][k])); }
    });
    if (cut || torn) marks.forEach((m, i) => { const b = torn?.breaks.find(q => q.part === i); m.forEach((c, k) => { c.setEnabled(!!b); if (b) put(c, k ? b.piece : b.body); }); });
    cut = !!torn;
    for (const i of [0, 1]) {
      const n = 5 + i * 5, { a, b, root, mid, end, w1, w2 } = legs[i], arm = arms[i], knee = far(n, p.knees[i]), ankle = far(n + 1, p.ankles[i]), elbow = far(n + 3, p.elbows[i]);
      span(a, p.hips[i], knee, w1); span(b, p.knees[i], ankle, w2); put(root, p.hips[i]); put(mid, knee); put(end, ankle);
      span(arm.a, p.shoulders[i], elbow, arm.w1); span(arm.b, p.elbows[i], p.hands[i], arm.w2); put(arm.root, p.shoulders[i]); put(arm.mid, elbow); put(arm.end, p.hands[i]);
      put(palms[i], p.hands[i]);
      const f = torn?.loose[n + 2] || p.facing, sole = p.soles[i] * f, k = p.ankles[i], F = SIZE.foot;
      const at = (x: number, y: number): Vec => ({ x: k.x + f * x * Math.cos(sole) - y * Math.sin(sole), y: k.y + f * x * Math.sin(sole) + y * Math.cos(sole) });
      const front = .1;
      put(feet[i].sole, at((front - F.heel) / 2, -.0475), sole); feet[i].sole.scaling.set(front + F.heel, .065, 1);
      const len = F.toe - front;
      put(feet[i].toe, at(front + len / 3, -.0475), sole); feet[i].toe.scaling.set(f * len / 1.5, .0325 / .866, 1);
    }
    trunk.forEach((m, i) => span(m, s[i], far(i + 1, s[i + 1]), trunkW[i]));
    trunkJ.forEach((m, i) => put(m, i ? s[i] : p.pelvis));
    put(chest, { x: s[2].x + (s[3].x - s[2].x) * .55 + f * .01, y: s[2].y + (s[3].y - s[2].y) * .55 });
    const c = Math.cos(p.headAngle), n = Math.sin(p.headAngle), fh = torn?.loose[4] || f;
    const hd = (x: number, y: number): Vec => ({ x: p.head.x + fh * (x * c + y * n), y: p.head.y - x * n + y * c });
    span(neck, torn?.breaks.find(q => q.part === 4)?.piece ?? s[3], p.head, .085);
    put(skull, p.head);
    put(nose, hd(SIZE.head + .005, -.012), -p.headAngle * fh); nose.scaling.set(fh * .03, .03, 1);
    put(eye, hd(.062, .025));
  };
  const fade = (alpha: number) => bodyMeshes.forEach(m => { m.visibility = alpha; });
  const show = (on: boolean) => bodyMeshes.forEach(m => m.setEnabled(on)), tint = (hex: string) => bodyMeshes.forEach(m => shapes.tint(m, hex));
  /** Washed out to white, 0 to 1. */
  const pale = (k: number) => bodyMeshes.forEach(m => { m.pale = k; });
  /** After `draw`: squeezed flat by a blow from the side, head and trunk, each 0 to 1: narrower, and bulging up and down. */
  let flattened = false;
  const squeeze = ({ head, trunk: k }: { head: number; trunk: number }) => {
    if (!head && !k && !flattened) return; flattened = head + k > 0;
    const near = 1 - .38 * head; skull.scaling.set(SIZE.head * near, SIZE.head * (1 + .24 * head), 1); for (const m of [eye, nose]) m.position.x = skull.position.x + (m.position.x - skull.position.x) * near;
    trunk.forEach((m, i) => { m.scaling.y = trunkW[i] * (1 - [.3, .42, .2][i] * k); }); trunkJ.forEach((m, i) => m.scaling.set(JOINTS[i] * (1 - [.25, .4, .35, .1][i] * k), JOINTS[i], 1)); chest.scaling.set(.125 * (1 - .2 * k), .125 * (1 + .1 * k), 1);
  };
  return { draw, fade, show, tint, pale, squeeze };
}
