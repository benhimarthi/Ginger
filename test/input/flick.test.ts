import { expect, it } from 'vitest';
import { Flick } from '../../src/input/flick';
/** Pushes as [from, to, how far], s; read so many times a second. */
const flicks = (pushes: [number, number, number][], rate = 60) => { const f = new Flick(), out: number[] = []; for (let t = 0; t < 2; t += 1 / rate) { const w = f.read(pushes.find(([a, b]) => t >= a && t < b)?.[2] ?? 0, t); if (w) out.push(w); } return out; };
it.each([60, 30, 20])('two quick pushes the same way count once, at %s pictures a second', rate => { for (const w of [1, -1]) expect(flicks([[.1, .2, w], [.28, .9, w]], rate)).toEqual([w]); });
it('one push, two slow ones, or one each way are only walking', () => { expect(flicks([[.1, 1.5, 1]])).toEqual([]); expect(flicks([[.1, .3, 1], [.7, 1, 1]])).toEqual([]); expect(flicks([[.1, .2, 1], [.25, .4, -1]])).toEqual([]); });
it('a light touch is none, and a third push does not count again', () => { expect(flicks([[.1, .2, .4], [.28, .4, .4]])).toEqual([]); expect(flicks([[.1, .2, 1], [.28, .38, 1], [.46, .6, 1]])).toEqual([1]); });
