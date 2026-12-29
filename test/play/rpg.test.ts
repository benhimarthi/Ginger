import { expect, it } from 'vitest';
import { RPG } from '../../src/domain/body/gun';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, RANGE, SLABS } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, w: number) => Math.abs(t - w) < DT / 2;
function scene(control = 1, foes: number[] = [...RANGE.foes]) {
  const make = (x: number, way: 1 | -1) => { const q = new Puppet(course, x, [], SLABS); q.brain.control = .5; q.brain.place(x, way, .95); return q; }, p = make(RANGE.from, -1), b = p.brain, others = foes.map(x => make(x, 1)), d = new Decks(course, SLABS, GAPS), fight = new Fight(q => d.inside(q), [p, ...others]);
  b.control = control; b.gun = b.guns[4]; const booms: { t: number; x: number; y: number }[] = [], shots: number[] = []; let t = 0;
  return { p, b, others, fight, booms, shots, run(s: number, does: (t: number) => Partial<Commands>, each: () => void = () => {}) { for (const end = t + s; t < end - DT / 2; t += DT) { Object.assign(b.input, IDLE, does(t)); fight.look(); p.step(DT); if (b.gun.fired) shots.push(t); fight.step(DT); for (const q of fight.shots.booms) booms.push({ t, ...q.at }); each(); } } };
}
it('the fifth he carries is the RPG: one rocket, that flies to where he points and goes off there', () => {
  const r = scene(); expect(r.b.gun.kind).toBe(RPG); const speeds: number[] = [];
  r.run(3, t => ({ pointing: t > .3 && t < 1.2, shoot: once(t, 1.2), aim: { x: -12, y: -.5 } }), () => { const q = r.fight.shots.list[0]; if (q) speeds.push(q.speed); });
  expect(r.shots).toHaveLength(1); expect(r.booms).toHaveLength(1); expect(speeds[0]).toBeLessThan(20); expect(Math.max(...speeds)).toBeGreaterThan(speeds[0]); const { x, t } = r.booms[0]; expect(Math.abs(x - RANGE.foes[0]), 'the first in its way').toBeLessThan(.8); expect(t - r.shots[0], 'slow enough to see').toBeGreaterThan(.15);
  expect(r.others[0].dead).toBe(true); expect(r.fight.last).toMatchObject({ part: -1, dead: true }); expect(r.p.health, 'far enough away').toBe(100); expect(r.p.state).toBe('up');
});
it('whoever stands near is thrown too, those further away are not', () => { const r = scene(1, [-186, -188.2, -195]); r.run(2, t => ({ shoot: once(t, .5), aim: { x: -8, y: -.3 } })); expect(r.booms).toHaveLength(1); expect(r.others[0].dead).toBe(true); expect(r.others[1].health).toBeLessThan(80); expect(r.others[2].health).toBe(100); });
it('shot at the ground before his feet it blows him up as well', () => { const r = scene(0, []); r.run(2.5, t => ({ pointing: t > .3 && t < 2, shoot: once(t, 2), aim: { x: -1, y: -1.4 } })); expect(r.booms).toHaveLength(1); expect(r.p.health).toBeLessThan(60); expect(r.p.state).not.toBe('up'); });
it('into the air, it goes off by itself far away', () => { const r = scene(1, []); r.run(5, t => ({ pointing: t > .3 && t < 1.2, shoot: once(t, 1.2), aim: { x: -1, y: 1 } })); expect(r.booms).toHaveLength(1); expect(RANGE.from - r.booms[0].x).toBeGreaterThan(40); expect(r.fight.shots.list).toHaveLength(0); });
it.each([[0, 4], [1, 2.2]])('then he puts the next one in (mastery %s), and shoots again', (c, secs) => {
  const r = scene(c, []); r.run(1.6, t => ({ shoot: once(t, .3), aim: { x: -1, y: .3 } })); expect(r.shots).toHaveLength(1); expect(r.b.gun.loading).not.toBeNull(); let there = 9; r.run(secs + .2, () => ({}), () => { const g = r.b.gun, p = r.b.pose; if (g.loading !== null && g.loading > .76 && g.loading < .8) { const d = g.dir(p.facing); there = Math.min(there, Math.hypot(p.hands[1].x - g.grip.x - d.x * .4, p.hands[1].y - g.grip.y - d.y * .4)); } });
  expect(there, 'his hand at its mouth').toBeLessThan(.15); expect(r.b.gun.rounds).toBe(1); const now = 1.6 + secs + .2; r.run(2, t => ({ shoot: once(t, now + .1), aim: { x: -1, y: .3 } })); expect(r.shots).toHaveLength(2);
});
it('the gas behind it knocks over whoever stands there', () => { const r = scene(1, [RANGE.from + 1.9]); r.run(1.5, t => ({ shoot: once(t, .3), pointing: t < .3, aim: { x: -1, y: .2 } })); expect(r.shots).toHaveLength(1); expect(r.others[0].health).toBeLessThan(100); expect(r.p.health).toBe(100); });
it.each([['stands', {}], ['walks', { move: -1 }], ['runs', { move: -1, run: 1 }], ['crouches', { crouch: true }]] as const)('he %s with it on his shoulder, held by both hands, and it touches neither the ground nor his head', (_, does) => {
  const r = scene(.5, []); let hands = 0, low = 9, head = 9; r.run(2.5, t => ({ ...(t > 1 ? does : {}), stow: once(t, .2) }), () => {
    const g = r.b.gun, p = r.b.pose; if (g.out < 1 || g.carried < 1) return; const d = g.dir(p.facing), f = p.facing, at = (x: number, y: number) => ({ x: g.grip.x + d.x * x - d.y * f * y, y: g.grip.y + d.y * x + d.x * f * y }), fore = at(.15, 0); hands = Math.max(hands, Math.hypot(p.hands[1].x - fore.x, p.hands[1].y - fore.y));
    for (let x = -.5; x <= .7; x += .05) { const q = at(x, .075); low = Math.min(low, q.y - course(q.x)); head = Math.min(head, Math.hypot(q.x - p.head.x, q.y - p.head.y)); }
  }); expect(hands).toBeLessThan(.06); expect(low).toBeGreaterThan(.2); expect(head).toBeGreaterThan(.08); expect(r.shots).toHaveLength(0);
});
