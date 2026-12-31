import { describe, expect, it } from 'vitest';
import { RUINS as L } from '../../src/domain/zone/ruins';
import { block, Thing } from '../../src/domain/zone/thing';
import { Zone, type Hero } from '../../src/domain/zone/zone';
import { IDLE } from '../../src/domain/pose';
import { Puppet } from '../../src/physics/puppet';
import { Weightless } from '../../src/physics/weightless';

const DT = 1 / 120, { hall, airs } = L.plan, hero = (x: number, y: number): Hero => ({ at: { x, y }, v: { x: 0, y: 0 }, points: [{ x, y }], firm: true, dead: false });
/** Adrift in the second space, beside a light stone when `on` says so. */
function adrift(on?: { mass: number }) {
  const plan = { ...L.plan, loose: on ? [{ kind: 'stone' as const, at: { x: airs[1].from + 2, y: 9.6 }, pts: block(2, 1), mass: on.mass }] : [], rollers: [], airs: L.plan.airs }, p = new Puppet(L.ground, airs[1].from - .3), z = new Zone(plan), w = new Weightless(z, L.ground, [], []), b = p.brain; b.airs = z.airs; b.drifter = w.drifter; b.control = .5;
  const step = (n: number, more: Partial<typeof IDLE> = {}) => { for (let i = 0; i < n; i++) { Object.assign(b.input, IDLE, i ? { ...more, jump: false, hook: false } : more); w.step(DT, p); p.step(DT); } };
  b.place(airs[1].from - .3, 1, .95); for (let i = 0; i < 600 && !(b.drifting && b.x > airs[1].from + 1.8); i++) step(1, { move: 1 }); w.drifter.v = { x: 0, y: on ? -1.2 : 0 }; return { p, b, z, w, step };
}
describe('things', () => {
  it('know their nearest surface from outside and inside, turned or not', () => { const q = new Thing({ kind: 'stone', at: { x: 5, y: 5 }, pts: block(2, 1), mass: 1 }); expect(q.nearest({ x: 5, y: 7 })).toMatchObject({ d: 1.5, n: { y: 1 } }); expect(q.nearest({ x: 5, y: 5.4 }).d).toBeCloseTo(-.1); q.angle = Math.PI / 2; expect(q.nearest({ x: 5, y: 7 }).d).toBeCloseTo(1); expect(q.met({ x: 0, y: 5 }, { x: 10, y: 5 })).toBeCloseTo(.45, 1); });
});
describe('without weight', () => {
  it('he does not fall', () => { const { b, w, step } = adrift(), { y } = w.drifter.at; step(240); expect(b.drifting).toBe(true); expect(Math.abs(w.drifter.at.y - y)).toBeLessThan(.3); });
  it('he keeps the speed he has', () => { const { w, step } = adrift(); w.drifter.v = { x: 3, y: 0 }; step(120); expect(w.drifter.v.x).toBeGreaterThan(2.6); });
  it('pushing off a light stone sends it the other way', () => { const { b, w, z, step } = adrift({ mass: 120 }); step(140); expect(b.landed_).toBe(true); step(20, { jump: true }); expect(w.drifter.v.y).toBeGreaterThan(2); expect(z.loose[0].v.y).toBeLessThan(-1); });
  it('a heavy one gives him more', () => { const push = (mass: number) => { const { w, step } = adrift({ mass }); step(140); step(20, { jump: true }); return w.drifter.v.y; }; expect(push(3000)).toBeGreaterThan(push(80) + 1); });
});
describe('the zone', () => {
  it('never sends more than three minions at once', () => { const z = new Zone({ ...L.plan, rollers: Array.from({ length: 6 }, (_, i) => ({ x: 3090 + i, y: 16 })) }); z.reset(3080, true); for (let i = 0; i < 600; i++) { z.step(DT, hero(3090, 14)); expect(z.rollers.filter(r => r.state !== 'idles').length).toBeLessThanOrEqual(3); } });
  it('a broken heart takes strength from the Colossus and stays broken', () => { const z = new Zone(L.plan); z.reset(3000, true); const all = z.boss.most; z.strike(z.hearts[0], z.hearts[0].at, { x: 1, y: 0 }, 50, 99); expect(z.boss.most).toBeLessThan(all); z.reset(hall.from); expect(z.beating).toBe(2); z.reset(3000, true); expect(z.beating).toBe(3); });
  it('its heart cannot be hurt while it is closed', () => { const z = new Zone(L.plan); z.reset(hall.from + 7, true); z.boss.begin(); z.boss.core.gone = false; expect(z.strike(z.boss.core, z.boss.core.at, { x: 1, y: 0 }, 50, 30)).toBe(0); });
});
