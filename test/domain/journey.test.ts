import { describe, expect, it } from 'vitest';
import { FIRST } from '../../src/domain/level/first';
import { clock, Journey } from '../../src/domain/level/journey';

const { chapters: C, voids, goal } = FIRST, at = (i: number) => ({ x: C[i].x + .5, y: C[i].y + .9 });
describe('the way through a level', () => {
  it('goes on from part to part on firm ground only, and never back', () => {
    const j = new Journey(FIRST); expect(j.step(.1, at(0), true, false)).toBeNull(); expect(j.step(.1, at(1), false, false)).toBeNull(); expect(j.step(.1, at(1), true, false)).toBe('on'); expect(j.part).toBe(1); expect(j.step(.1, at(0), true, false)).toBeNull(); expect(j.part).toBe(1);
    expect(j.step(.1, { x: at(2).x, y: C[2].y - 5 }, true, false)).toBeNull(); expect(j.part).toBe(1); // far below the flag does not count
  });
  it('whoever drops into the deep is back at once, and it counts', () => { const j = new Journey(FIRST), v = voids[0]; expect(j.step(.1, { x: v.from + 2, y: v.y + 3 }, false, false)).toBeNull(); expect(j.step(.1, { x: v.from + 2, y: v.y - .1 }, false, false)).toBe('back'); expect(j.falls).toBe(1); });
  it('the dead are back after a moment', () => { const j = new Journey(FIRST); let t = 0; while (j.step(.1, at(0), false, true) !== 'back') t += .1; expect(t).toBeGreaterThan(1.5); expect(t).toBeLessThan(4); expect(j.step(.1, at(0), true, false)).toBeNull(); });
  it('at the flag it is won once, and the clock stops', () => { const j = new Journey(FIRST); for (let i = 0; i < 100; i++) j.step(.1, at(0), true, false); const top = { x: goal.x + .2, y: goal.y + .9 }; expect(j.step(.1, top, true, false)).toBe('won'); const { time } = j; expect(j.step(.1, top, true, false)).toBeNull(); expect(j.time).toBe(time); expect(clock(time)).toBe('0:10'); j.begin(3); expect(j.part).toBe(3); expect(j.done).toBe(false); });
});
