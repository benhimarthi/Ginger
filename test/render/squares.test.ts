import { expect, it } from 'vitest';
import { fill, underside } from '../../src/render/squares';

const squares = (p: number[]) => { const all: string[] = []; fill(p, (row, a, b) => { for (let x = a; x < b; x++) all.push(`${x},${row}`); }); return all; };
it('a box on the grid is filled exactly, and two that touch never share a square', () => {
  expect(squares([2, 3, 5, 3, 5, 5, 2, 5])).toHaveLength(6);
  const turn = (x: number, y: number) => [x * .8 - y * .6, x * .6 + y * .8], a = squares([turn(0, 0), turn(9, 0), turn(9, 4), turn(0, 4)].flat()), b = squares([turn(9, 0), turn(18, 0), turn(18, 4), turn(9, 4)].flat());
  expect(a.length).toBeGreaterThan(30); expect(a.filter(q => b.includes(q))).toEqual([]);
});
it('the dark side is the lower half, whichever way it lies, and a thin one has none', () => {
  for (const s of [1, -1]) { const low = underside([0, 0, 10 * s, 0, 10 * s, 4, 0, 4])!; expect(Math.max(...low.filter((_, i) => i % 2))).toBeCloseTo(2); }
  expect(underside([0, 0, 10, 0, 10, 1, 0, 1])).toBeNull();
});
