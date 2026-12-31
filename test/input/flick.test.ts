import { expect, it } from 'vitest';
import { Flick, upward } from '../../src/input/flick';
/** Pushes as [from, to, how far], s; read so many times a second. */
const flicks = (pushes: [number, number, number][], rate = 60) => { const f = new Flick(), out: number[] = []; for (let t = 0; t < 2; t += 1 / rate) { const w = f.read(pushes.find(([a, b]) => t >= a && t < b)?.[2] ?? 0, t); if (w) out.push(w); } return out; };
it.each([60, 30, 20])('two quick pushes the same way count once, at %s pictures a second', rate => { for (const w of [1, -1]) expect(flicks([[.1, .2, w], [.28, .9, w]], rate)).toEqual([w]); });
it('one push, two slow ones, or one each way are only walking', () => { expect(flicks([[.1, 1.5, 1]])).toEqual([]); expect(flicks([[.1, .3, 1], [.7, 1, 1]])).toEqual([]); expect(flicks([[.1, .2, 1], [.25, .4, -1]])).toEqual([]); });
it('a light touch is none, and a third push does not count again', () => { expect(flicks([[.1, .2, .4], [.28, .4, .4]])).toEqual([]); expect(flicks([[.1, .2, 1], [.28, .38, 1], [.46, .6, 1]])).toEqual([1]); });
it('twice up is counted too, but not on the way round to the side', () => {
  const ups = (path: [number, number, number, number][]) => { const f = new Flick(); let n = 0; for (let t = 0; t < 1; t += 1 / 60) { const p = path.find(([a, b]) => t >= a && t < b); n += +(f.read(upward(p?.[2] ?? 0, p?.[3] ?? 0), t) > 0); } return n; };
  expect(ups([[.1, .2, .1, .95], [.28, .5, -.2, .9]])).toBe(1); expect(ups([[.1, .8, 0, 1]])).toBe(0);
  expect(ups([[.1, .2, 0, 1], [.2, .3, .9, .45], [.3, .5, 0, 1]]), 'up, side, up without letting go').toBe(0); expect(ups([[.1, .2, 1, .1], [.28, .5, 1, .1]])).toBe(0); expect(ups([[.1, .2, 0, -1], [.28, .5, 0, -1]]), 'down').toBe(0);
});
