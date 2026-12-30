import { describe, expect, it } from 'vitest';
import { Impact, weight } from '../../src/app/play/impact';

/** How long the game stands still after a blow, and how far the picture jolts, for a screen of 60 pictures a second. */
function felt(push: number, blocked = false) { const i = new Impact(), dt = 1 / 60; i.feel(push, 1, blocked); let lost = 0, far = 0; for (let k = 0; k < 60; k++) { lost += dt - i.pass(dt); far = Math.max(far, Math.hypot(i.jolt.x, i.jolt.y)); } return { lost, far, rest: Math.hypot(i.jolt.x, i.jolt.y) }; }

describe('a blow is felt by its weight', () => {
  it('the harder, the longer time stands still and the more the picture jolts', () => {
    const all = [28, 52, 81, 120, 147].map(p => felt(p)); for (let k = 1; k < all.length; k++) { expect(all[k].lost).toBeGreaterThan(all[k - 1].lost); expect(all[k].far).toBeGreaterThan(all[k - 1].far); }
    expect(all[0].lost).toBeLessThan(.04); expect(all[0].far).toBeLessThan(.003); expect(all[4].lost).toBeGreaterThan(.11); expect(all[4].lost).toBeLessThan(.16); expect(all[4].far).toBeLessThan(.11);
    for (const a of all) expect(a.rest).toBeLessThan(.002);
  });
  it('less on a guard, and not at all for a touch', () => { expect(felt(120, true).lost).toBeLessThan(felt(120).lost); expect(felt(10).lost).toBe(0); expect(weight(400)).toBe(1); });
  it('no time is lost without a blow', () => { const i = new Impact(); expect(i.pass(.016)).toBe(.016); expect(i.jolt).toEqual({ x: 0, y: 0 }); });
});
