import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { RUINS } from '../../src/domain/zone/ruins';

const DT = 1 / 120;
/** Goes at a single high stair at 0 with only the stick pushed, starting `from` so far away. */
function over(high: number, input: object, { way = 1, from = 4, seconds = 9, armed = false } = {}) {
  const ground = (x: number) => (x * way > 0) === high > 0 ? Math.abs(high) : 0, p = new Puppet(ground, -from * way), b = p.brain; b.agility = 1.6; b.control = .5; b.place(-from * way, way as 1 | -1, .95); if (armed) b.gun.ready(); Object.assign(b.input, { move: way, ...input });
  let slow = 9, gap = 0, cut = 0, air = 0, jolt = 0, was = b.pose.pelvis, out = 1, hands = 9; const states = new Set<string>();
  for (let t = 0; t < seconds && b.x * way < 2; t += DT) {
    p.step(DT); states.add(p.state); const q = p.pose(), { pelvis } = b.pose; if (b.x * way > -.4) { slow = Math.min(slow, b.vx * way); air += b.grounded ? 0 : DT; if (armed) out = Math.min(out, b.gun.out); }
    gap = Math.max(gap, Math.hypot(q.pelvis.x - pelvis.x, q.pelvis.y - pelvis.y)); for (const a of q.ankles) cut = Math.max(cut, ground(a.x) - a.y); jolt = Math.max(jolt, Math.hypot(pelvis.x - was.x, pelvis.y - was.y)); was = pelvis; if (Math.abs(b.x) < .4) hands = Math.min(hands, ...b.pose.hands.map(h => h.y - Math.max(ground(-1), ground(1))));
  }
  return { b, x: b.x * way, slow, gap, cut, air, jolt, out, hands, states: [...states] };
}
describe('a ledge up to the knee is a stair', () => {
  for (const high of [.55, .6, -.55, -.6]) for (const way of [1, -1]) it.each([['strolling', { move: .5 * way }, .35], ['walking', {}, .8], ['running', { run: 1 }, 2.4], ['sprinting', { sprint: 1 }, 3.8]] as const)(`${high} m, ${way}: %s he goes on without a jump, a fall or a stop, whichever foot comes first`, (_, input, least) => {
    for (const from of [3, 3.13, 3.27, 3.4, 3.55, 3.7, 3.86]) { const r = over(high, input, { way, from }), at = `from ${from}`; expect(r.x, at).toBeGreaterThan(1.9); expect(r.states, at).toEqual(['up']); expect(r.slow, at).toBeGreaterThan(least); expect(r.air, at).toBe(0); expect(r.gap, at).toBeLessThan(.12); expect(r.cut, at).toBeLessThan(.09); expect(r.jolt, at).toBeLessThan(.085); }
  });
  it('also from standing right before it, and with his gun in his hand', () => { for (const high of [.55, -.55]) { expect(over(high, {}, { from: .5 }).x).toBeGreaterThan(1.9); const r = over(high, {}, { armed: true }); expect(r.x).toBeGreaterThan(1.9); expect(r.out).toBe(1); } });
  it('anything higher is still a wall', () => { const r = over(.9, {}); expect(r.x).toBeLessThan(0); });
  it('nor does he walk into a passage that is too low for him', () => { for (const input of [{}, { run: 1 }, { sprint: 1 }]) { const p = new Puppet(() => 0, -4, [], [], [], [{ from: 0, to: 3, top: 3, under: .9 }]), b = p.brain; b.agility = 1.6; b.place(-4, 1, .95); Object.assign(b.input, { move: 1, ...input }); for (let t = 0; t < 5; t += DT) { p.step(DT); expect(b.climbing).toBe(false); } expect(b.x).toBeLessThan(0); } });
  it('the first ledges of the ruins, there and back, with the stick alone', () => {
    const { ground, start } = RUINS, p = new Puppet(ground, start.x), b = p.brain; b.agility = 1.6; b.control = .5; b.place(start.x, 1, .95); const go = (way: number, until: () => boolean) => { b.input.move = way; for (let t = 0; t < 40 && !until(); t += DT) p.step(DT); expect(until()).toBe(true); expect(p.state).toBe('up'); };
    const low = ground(start.x); go(1, () => ground(b.x) > low + 1); go(-1, () => ground(b.x) < low + .1);
  });
});
