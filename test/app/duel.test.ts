import { describe, expect, it } from 'vitest';
import { CLOSEST, duel, ENDS, FURTHEST } from '../../src/app/shared/duel';

describe('the picture of a fight', () => {
  for (const usual of [3.2, 6, 20]) it(`with ${usual} m to see it stays between closest and furthest, and he is always in it`, () => {
    for (let d = -ENDS; d <= ENDS; d += .25) { const { size, ahead } = duel(d, usual), half = usual * size / 2; expect(size).toBeGreaterThanOrEqual(CLOSEST); expect(size).toBeLessThanOrEqual(FURTHEST); expect(Math.abs(ahead)).toBeLessThan(half - .3); if (Math.abs(d) + 2.2 <= usual * FURTHEST) expect(Math.abs(d - ahead)).toBeLessThan(half); }
  });
  it('at arm\'s length on a wide screen it comes closer than usual', () => { expect(duel(1.2, 20).size).toBe(CLOSEST); });
  it('it changes without a jump', () => { for (const usual of [3.2, 20]) for (let d = -9; d < 9; d += .05) { const a = duel(d, usual), b = duel(d + .05, usual); expect(Math.abs(a.size - b.size)).toBeLessThan(.03); expect(Math.abs(a.ahead - b.ahead)).toBeLessThan(.06); } });
});
