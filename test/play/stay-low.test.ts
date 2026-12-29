import { describe, expect, it } from 'vitest';
import { StayLow } from '../../src/app/play/stay-low';
import { LADDERS } from '../../src/domain/ladder';
import { IDLE } from '../../src/domain/pose';
import { course, TOWER } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
type Now = { button?: boolean; stick?: boolean } & Partial<typeof IDLE>;
/** Two ticks a frame, like the page. */
function play(seconds: number, now: (t: number) => Now, x = 0, ground = (_: number) => 0, ladders = false) {
  const p = new Puppet(ground, x, [], [], ladders ? LADDERS : []), stay = new StayLow(); p.brain.agility = 1.6; const low: number[] = []; let burst = false, rolled = 0, was = false;
  for (let k = 0; k < seconds / DT; k += 2) {
    const { button = false, stick = false, ...rest } = now(k * DT), want = { ...IDLE, ...rest, crouch: button || stick };
    stay.apply(want, button, p.brain, p.state === 'up'); Object.assign(p.brain.input, want); p.step(DT); p.step(DT); low.push(p.brain.ducked); burst ||= p.brain.breaking; if (p.brain.rolling && !was) rolled++; was = p.brain.rolling;
  }
  return { p, stay, burst, rolled, at: (t: number) => low[Math.floor(t / DT / 2)] };
}
const tap = (t: number, ...at: number[]) => at.some(a => t >= a && t < a + .1);

describe('the crouch button', () => {
  it('one press keeps him down, the next gets him up', () => { const r = play(5, t => ({ button: tap(t, .5, 3) })); expect(r.at(1.5)).toBeGreaterThan(.95); expect(r.at(2.9)).toBeGreaterThan(.95); expect(r.at(4)).toBeLessThan(.05); expect(r.p.brain.pose.pelvis.y).toBeGreaterThan(.92); });
  it('stays down while walking, running and stopping', () => { const r = play(6, t => ({ button: tap(t, .5), move: t > 1 && t < 5 ? 1 : 0, run: t > 3 ? 1 : 0 })); for (const t of [2, 4, 5.9]) expect(r.at(t)).toBeGreaterThan(.95); expect(r.p.brain.kneeling).toBeGreaterThan(.5); });
  it('a long press is one press', () => { const r = play(5, t => ({ button: t > .5 && t < 2 || t > 3 && t < 4.5 })); expect(r.at(2.8)).toBeGreaterThan(.95); expect(r.at(4)).toBeLessThan(.05); expect(r.at(4.9)).toBeLessThan(.05); });
  for (const pace of ['run', 'sprint'] as const) it(`${pace}: a press rolls, and he gets up and goes on`, () => { const r = play(6, t => ({ button: tap(t, 1.5, 4), move: 1, [pace]: 1 })); expect(r.rolled).toBe(2); expect(r.at(3.5)).toBeLessThan(.05); expect(r.at(5.9)).toBeLessThan(.05); expect(r.stay.low).toBe(false); expect(r.p.brain.vx).toBeGreaterThan(pace === 'run' ? 3.4 : 5.5); });
  it('held on after the roll he stays low until it is let go', () => { const r = play(6, t => ({ button: t > 1.5 && t < 4, move: 1, run: 1 })); expect(r.rolled).toBe(1); expect(r.at(3.8)).toBeGreaterThan(.95); expect(r.at(5.8)).toBeLessThan(.05); });
  it('in a crouched run a press gets him up without a roll', () => { const r = play(6, t => ({ button: tap(t, .5, 4), move: t > 1 ? 1 : 0, run: 1 })); expect(r.rolled).toBe(0); expect(r.at(3.8)).toBeGreaterThan(.95); expect(r.at(5.8)).toBeLessThan(.05); expect(r.p.brain.vx).toBeGreaterThan(3.4); });
  it('sprint, jump and flip get him up, and he stays up', () => {
    const s = play(4, t => ({ button: tap(t, .5), move: t > 2 ? 1 : 0, run: t > 2 ? 1 : 0, sprint: t > 2 ? 1 : 0 })); expect(s.burst).toBe(true); expect(s.stay.low).toBe(false); expect(s.p.brain.vx).toBeGreaterThan(5.5);
    for (const key of ['jump', 'flip'] as const) { const r = play(5, t => ({ button: tap(t, .5), [key]: Math.abs(t - 2) < DT })); expect(r.at(1.9)).toBeGreaterThan(.95); expect(r.stay.low).toBe(false); expect(r.at(4.9)).toBeLessThan(.05); }
  });
  it('the stick pulled down crouches only while it is held', () => { const r = play(3, t => ({ stick: t > .5 && t < 1.5 })); expect(r.at(1.4)).toBeGreaterThan(.95); expect(r.at(2.9)).toBeLessThan(.05); });
  it('on a ladder it is held to climb down, and a tap does not go on', () => {
    const r = play(8, t => ({ move: t < 3 ? 1 : 0, button: tap(t, 4) }), TOWER.from - 2, course, true), y = r.p.brain.pose.pelvis.y; expect(r.p.brain.laddering).toBe(true); expect(r.stay.low).toBe(false); expect(y).toBeGreaterThan(TOWER.foot + 1);
  });
  it('knocked over, he gets up on his feet', () => { const p = new Puppet(() => 0, 0), stay = new StayLow(); const go = (b: boolean, up: boolean) => { const w = { ...IDLE, crouch: b }; stay.apply(w, b, p.brain, up); return w.crouch; }; go(false, true); expect(go(true, true)).toBe(true); expect(go(false, true)).toBe(true); expect(go(false, false)).toBe(false); expect(go(false, true)).toBe(false); });
});
