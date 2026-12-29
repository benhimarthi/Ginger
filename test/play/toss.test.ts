import { expect, it } from 'vitest';
import { lob, NADES, PULL } from '../../src/domain/body/toss';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, RANGE, SLABS } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, w: number) => Math.abs(t - w) < DT / 2;
function scene(control = 1, foes: number[] = [RANGE.foes[0]], way: 1 | -1 = -1) {
  const make = (x: number, f: 1 | -1) => { const q = new Puppet(course, x, [], SLABS); q.brain.control = .5; q.brain.place(x, f, .95); return q; }, p = make(RANGE.from, way), b = p.brain, others = foes.map(x => make(x, 1)), d = new Decks(course, SLABS, GAPS), fight = new Fight(q => d.inside(q), [p, ...others]);
  b.control = control; const thrown: { t: number; vel: { x: number; y: number }; from: { x: number; y: number }; hand: { x: number; y: number } }[] = [], booms: { t: number; x: number }[] = []; let t = 0;
  return { p, b, others, fight, thrown, booms, run(s: number, does: (t: number) => Partial<Commands>, each: () => void = () => {}) { for (const end = t + s; t < end - DT / 2; t += DT) { Object.assign(b.input, IDLE, does(t)); fight.look(); p.step(DT); if (b.toss.thrown) thrown.push({ t, vel: b.toss.thrown.vel, from: b.toss.thrown.from, hand: { ...b.pose.hands[b.toss.hand] } }); fight.step(DT); for (const g of p.blasts) if (g.age <= DT) booms.push({ t, x: g.at.x }); each(); } } };
}
it('a lob comes down where it should, and no harder than he can', () => {
  for (const [x, y] of [[8, -1], [-5, 0], [12, 3], [2, -2]]) { const v = lob({ x, y }, 40), t = x / v.x; expect(v.y * t - PULL * t * t / 2).toBeCloseTo(y, 3); } const v = lob({ x: 90, y: 0 }, 15); expect(Math.hypot(v.x, v.y)).toBeCloseTo(15, 5);
});
it.each([0, .5, 1])('a tap: from the belt, the pin, the arm back, and it lands by the nearest one and blows them up (mastery %s)', c => {
  const r = scene(c), seen = new Set<string>(); r.run(5, t => ({ tossing: t > .3 && t < .35, nade: once(t, .35) }), () => { if (r.b.toss.stage) seen.add(r.b.toss.stage); });
  expect([...seen]).toEqual(['reach', 'pin', 'wind', 'hurl', 'after']); expect(r.thrown).toHaveLength(1); expect(r.thrown[0].t).toBeLessThan(c ? 1.4 : 1.6); expect(Math.hypot(r.thrown[0].hand.x - r.thrown[0].from.x, r.thrown[0].hand.y - r.thrown[0].from.y), 'out of his hand').toBeLessThan(.12);
  expect(r.booms).toHaveLength(1); expect(Math.abs(r.booms[0].x - RANGE.foes[0])).toBeLessThan(2.6); expect(r.booms[0].t - r.thrown[0].t).toBeCloseTo(2.6, 1); expect(r.others[0].health).toBeLessThan(75); expect(r.fight.last!.part).toBe(-1); expect(r.p.health).toBe(100); expect(r.b.toss.left).toBe(NADES - 1); expect(r.p.state).toBe('up');
});
it('held, he waits with his arm back and shows where it will land', () => {
  const r = scene(1, []); r.run(3, t => ({ tossing: t > .2, aim: { x: -7, y: -1.3 } })); expect(r.thrown).toHaveLength(0); expect(r.b.toss.ready).toBe(true); const c = r.b.pose.shoulders[0], h = r.b.pose.hands[0]; expect((h.x - c.x) * r.b.facing, 'behind him').toBeLessThan(-.15); expect(h.y).toBeGreaterThan(c.y + .1);
  const end = r.b.arc!.end!; expect(end.x).toBeCloseTo(c.x - 7, 0); let first: number | null = null; r.run(3, t => ({ nade: once(t, 3), aim: { x: -7, y: -1.3 } }), () => { const k = r.p.clinks[0]; if (k) first ??= k.at.x; }); expect(r.thrown).toHaveLength(1); expect(Math.abs(first! - end.x), 'and there it lands').toBeLessThan(.5);
});
it('a stick or a finger says which way and how hard', () => { const far = (k: number) => { const r = scene(1, []); r.run(4, t => ({ tossing: t < 1, nade: once(t, 1), aim: { x: -.7 * k, y: .7 * k } })); return RANGE.from - r.booms[0].x; }; expect(far(1)).toBeGreaterThan(far(.4) + 5); });
it('behind him: he turns round first', () => { const r = scene(1, []); r.run(3, t => ({ tossing: t < .5, nade: once(t, .5), aim: { x: 6, y: -1.3 } })); expect(r.thrown[0].vel.x).toBeGreaterThan(0); expect(r.b.facing).toBe(1); });
it('with a rifle in his hands he puts it away, throws, and takes it out again', () => { const r = scene(.5, []); r.b.gun = r.b.guns[3]; r.run(1, t => ({ stow: once(t, .1) })); expect(r.b.gun.out).toBe(1); let both = 0; r.run(3, t => ({ nade: once(t, 1.1) }), () => { both += +(r.b.gun.drawn && r.b.toss.held); }); expect(r.thrown).toHaveLength(1); expect(both).toBe(0); expect(r.b.gun.out).toBe(1); });
it.each([['walking', { move: -1 }], ['running', { move: -1, run: 1 }], ['crouching', { crouch: true }]] as const)('%s he can throw as well', (_, does) => { const r = scene(.5, []); r.run(5, t => ({ ...does, nade: once(t, 1) })); expect(r.thrown).toHaveLength(1); expect(r.booms).toHaveLength(1); expect(r.p.state).toBe('up'); });
it('knocked down with the pin out he drops it at his feet; before that it stays on his belt', () => {
  for (const live of [true, false]) { const r = scene(.5, []); r.run(live ? 1.5 : .3, () => ({ tossing: true })); expect(r.b.toss.live).toBe(live); r.p.drop(); expect(r.p.grenadeList()).toHaveLength(+live); expect(r.b.toss.left).toBe(NADES - +live); expect(r.b.toss.busy).toBe(false); r.run(3, () => ({})); expect(r.booms).toHaveLength(+live); expect(r.p.health < 100).toBe(live); }
});
it('four, then none, then another one after a while', () => { const r = scene(1, []), aim = { x: -1, y: 1 }; let n = 0; r.run(8, t => ({ nade: Math.abs(t % 1 - .1) < DT / 2, aim }), () => { n = Math.max(n, r.p.grenadeList().length); }); expect(r.thrown).toHaveLength(NADES); expect(n).toBeGreaterThan(1); r.run(4, () => ({})); expect(r.b.toss.left).toBe(1); });
it('with one arm he still can', () => { const r = scene(.5, []); r.b.missing[2] = true; r.b.toss.start(1); r.run(3, t => ({ nade: once(t, .1) })); expect(r.thrown).toHaveLength(1); });
it('it comes off a body it flies into', () => { const r = scene(1); let near = 9; r.run(2.4, t => ({ nade: once(t, .2), tossing: t < .2, aim: { x: -.95, y: -.03 } }), () => { for (const g of r.p.grenadeList()) near = Math.min(near, g.at.x - RANGE.foes[0]); }); expect(r.thrown).toHaveLength(1); expect(near).toBeGreaterThan(-.4); });
