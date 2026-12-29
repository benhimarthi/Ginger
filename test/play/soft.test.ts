import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/domain/math';
import { IDLE } from '../../src/domain/pose';
import { CLIFF, course, EARTH, firmness, SAND, SOFT, type Soft } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120; type B = Puppet['brain'];
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2, flat = () => 0, ground = (firm: number): Soft[] => [{ from: -50, to: 50, low: -1, high: 0, firm }];
/** Aims, throws, charges for `hold` seconds once it has caught, lets go. */
function pull(soft: Soft[], hold: number, { control = .8, aim = { x: 7, y: -1.4 } as Vec, seconds = 6, luck = 0, on = flat as (x: number) => number, x = 0, way = 1 as 1 | -1 } = {}) {
  const p = new Puppet(on, x, [], [], [], [], [], [], [], [], [], soft), b: B = p.brain; b.agility = 1.6; b.control = control; b.luck = 1e8 + luck * 2.4e8; b.place(x, way, .95); let c = 0;
  const r = { p, b, out: 0, how: '', states: new Set<string>(), far: 0, soft: false, held: 0, high: 0 };
  for (let k = 0; k * DT < seconds; k++) { const t = k * DT; if (b.tension !== null) c ||= t; const u = c ? t - c : -1, how = b.tension !== null ? 'taut' : b.towed ? 'tow' : b.clinging ? 'zip' : '';
    Object.assign(b.input, IDLE, c ? { aiming: u > .1 && u < .1 + hold, hook: hold > 0 ? at(u, .1 + hold) : at(u, .1) } : { aiming: t > .5 && t < 1, hook: at(t, 1), aim }); p.step(DT); r.states.add(p.state); r.high = Math.max(r.high, b.pose.pelvis.y);
    if (p.ripped) { r.out++; r.how = how; r.soft = !!p.tore?.soft || p.scraped?.why === 'crumbled'; } if (b.strength !== null && b.clinging) r.held += DT; }
  r.far = Math.abs(b.x - x); return r;
}
const LUCK = [0, 1, 2, 3, 4, 5];
describe('weak ground', () => {
  it('earth holds a gentle pull, and half the tension', () => { for (const hold of [0, .35]) for (const luck of LUCK) { const r = pull(ground(EARTH), hold, { luck }); expect(r.out).toBe(0); expect(r.far).toBeGreaterThan(5); } });
  it('charged further it loosens and comes out, sooner than in firm ground', () => { for (const luck of LUCK) { const r = pull(ground(EARTH), 3, { luck }), firm = pull([], 3, { luck }); expect(r.out).toBe(1); expect(r.how).toBe('taut'); expect(r.soft).toBe(true); expect(firm.out).toBe(1); expect(firm.soft).toBe(false); expect(r.far).toBeLessThan(2); } });
  it('sand gives way even under a gentle pull, a little on the way: skilled he runs out of it, a beginner falls', () => {
    for (const luck of LUCK) { const r = pull(ground(SAND), 0, { luck }); expect(r.out).toBe(1); expect(r.how).toBe('tow'); expect([...r.states]).toEqual(['up']); expect(r.b.hook.state).toBe('in'); expect(r.p.tore?.soft).toBe(true); }
    const bad = LUCK.map(luck => pull(ground(SAND), 0, { luck, control: .1, seconds: 10 })); expect(bad.map(r => r.p.dead)).not.toContain(true); expect(bad.map(r => r.p.state)).toEqual(LUCK.map(() => 'up')); expect(bad.filter(r => r.states.has('down')).length).toBeGreaterThan(3);
  });
  it('firm ground next to it is as firm as ever', () => { expect(firmness(SOFT, { x: SOFT[0].to + 1, y: 1.8 })).toBe(1); expect(firmness(SOFT, { x: SOFT[0].to - 1, y: 1.8 })).toBe(SAND); for (const s of SOFT) if (s.high < 2) for (const x of [s.from, (s.from + s.to) / 2, s.to]) expect(course(x)).toBeCloseTo(s.high, 5); });
});
describe('weak walls', () => {
  const wall = (x: number) => (x > 5 ? 9 : 0), face = (firm: number): Soft[] => [{ from: 5, to: 6, low: 0, high: 9, firm }], aim = { x: 5, y: 3.5 };
  it('sand: he falls off on the way up; earth: he gets there but cannot hold on for long', () => {
    for (const luck of LUCK) { const s = pull(face(SAND), 0, { on: wall, aim, luck }); expect(s.out).toBe(1); expect(s.how).toBe('zip'); expect(s.p.dead).toBe(false); expect(s.b.pose.pelvis.y).toBeLessThan(1.2); }
    const e = pull(face(EARTH), 0, { on: wall, aim, seconds: 9 }), f = pull([], 0, { on: wall, aim, seconds: 9 }); expect(e.out).toBe(0); expect(e.high).toBeGreaterThan(2.5); expect(e.held).toBeLessThan(f.held - .3);
  });
});
describe('weak ground from the air', () => {
  const fly = (firm: number) => { const soft: Soft[] = [{ from: -400, to: 0, low: 1, high: 1.8, firm }], p = new Puppet(course, CLIFF.to - 2, [], [], [], [], [], [], [], [], [], soft), b = p.brain; b.agility = 1.6; b.control = .7; b.place(CLIFF.to - 2, 1, .95); let off = 0, fast = 0, held = 0, out = 0, air = 0;
    for (let k = 0; k < 1400; k++) { const t = k * DT; if (!off && b.x > CLIFF.to) off = t; const u = off ? t - off : -1; Object.assign(b.input, IDLE, { move: off ? 0 : 1, run: 1, jump: at(u, .5), hook: at(u, 2.8) }); p.step(DT); if (b.gliding) { air += DT; if (u > 2.8) fast = Math.max(fast, b.vx); if (b.hook.state === 'held') held += DT; } if (p.ripped) out++; } return { fast, held, out, air, p }; };
  it('earth slings him on as well as rock; sand hardly, and he flies on', () => { const e = fly(EARTH), r = fly(1), s = fly(SAND); expect(e.fast).toBeCloseTo(r.fast, 1); expect(e.out).toBe(0); expect(s.out).toBe(1); expect(s.held).toBeLessThan(.4); expect(s.fast).toBeLessThan(e.fast - 2); expect(s.air).toBeGreaterThan(5); expect(s.p.dead).toBe(false); });
});
