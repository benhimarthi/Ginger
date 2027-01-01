import { expect, it } from 'vitest';
import { TILE, triangle } from '../../src/render/pixel-sheet';
import { MASK } from '../../src/render/skins/mask';

const all = [MASK.thigh, MASK.shin, MASK.shoe, MASK.upper, MASK.fore, MASK.fist, MASK.head, MASK.trunk, ...MASK.worn!];
it('every piece of the mask lies inside the picture, and turned any way it still fits its tile', () => {
  const [W, H] = MASK.size; expect(MASK.pixels!.rgba.length).toBe(W * H * 4);
  for (const { box: [x, y, w, h] } of all) { expect(x + w).toBeLessThanOrEqual(W); expect(y + h).toBeLessThanOrEqual(H); expect(Math.hypot(w, h) * 1.24 + 1).toBeLessThan(TILE); }
});
it('a piece that is not turned comes out pixel for pixel', () => {
  const from = { w: 3, h: 2, rgba: new Uint8Array(24).map((_, i) => i % 4 === 3 ? 255 : i + 1) }, to = new Uint8Array(TILE * TILE * 4);
  triangle(to, TILE, 0, 0, from, [5, 5, 8, 5, 8, 7], [0, 0, 3, 0, 3, 2]); triangle(to, TILE, 0, 0, from, [5, 5, 8, 7, 5, 7], [0, 0, 3, 2, 0, 2]);
  let n = 0; for (let i = 3; i < to.length; i += 4) n += to[i] ? 1 : 0; expect(n).toBe(6);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) for (let k = 0; k < 4; k++) expect(to[((y + 5) * TILE + x + 5) * 4 + k]).toBe(from.rgba[(y * 3 + x) * 4 + k]);
});
