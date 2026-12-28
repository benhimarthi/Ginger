import { describe, expect, it } from 'vitest';
import { blastForce, outcome } from '../../src/domain/blast';

describe('blast', () => {
  it('fades with distance, and a wall in between keeps it off', () => {
    const f = (d: number) => blastForce(() => 0, { x: d, y: .1 }, { x: 0, y: 1 }, 1);
    expect(f(.3)).toBeGreaterThan(f(2)); expect(f(2)).toBeGreaterThan(f(4)); expect(f(6)).toBe(0);
    expect(blastForce(x => (x > .8 && x < 1.2 ? 2 : 0), { x: 2, y: .1 }, { x: 0, y: 1 }, 1)).toBeLessThan(f(2) / 4);
  });
  it('mastery decides how big a blast can be ridden out', () => {
    expect(outcome(.5, 0, true).result).toBe('thrown'); expect(outcome(.5, .5, true).result).toBe('recover');
    expect(outcome(.85, .5, true).result).toBe('thrown'); expect(outcome(.85, 1, true).result).toBe('recover');
    expect(outcome(.5, 1, false).result).toBe('thrown'); expect(outcome(.1, 0, true).result).toBe('stagger');
  });
  it('recovering costs less health, the less the higher the mastery', () => {
    const thrown = outcome(.5, 0, true), half = outcome(.5, .5, true), full = outcome(.5, 1, true);
    expect(half.damage).toBeLessThan(thrown.damage * .6); expect(full.damage).toBeLessThan(half.damage); expect(half.damage + half.saved).toBe(thrown.damage);
  });
});
