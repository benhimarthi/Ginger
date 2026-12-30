import { describe, expect, it } from 'vitest';
import { SWORD } from '../../src/domain/combat/blades';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, EDGE, GAPS, RIGHT, SLABS, TRACK } from '../../src/domain/terrain';
import { BICYCLE, CAR, MOTORCYCLE, Vehicle, type Spec } from '../../src/domain/vehicle/vehicle';
import { Fight } from '../../src/physics/fight';
import { Garage } from '../../src/physics/garage';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, ALL = [BICYCLE, MOTORCYCLE, CAR].map(s => [s.name, s] as const), TWO = ALL.filter(([, s]) => s.two);
/** He stands beside it, with somebody else further on if asked for. */
function road(spec: Spec, o: { x?: number; skill?: number; foe?: number } = {}) {
  const x = o.x ?? 345, make = (at: number) => { const p = new Puppet(course, at, [], SLABS); p.brain.control = o.skill ?? .5; p.brain.place(at, 1, .95); return p; };
  const q = new Vehicle(spec, x, 1, course(x)), g = new Garage(course, [q], SLABS, GAPS), p = make(x - .4), b = p.brain, foe = o.foe === undefined ? null : make(o.foe), d = new Decks(course, SLABS, GAPS); b.rides = [q];
  const fight = new Fight(v => d.inside(v), foe ? [p, foe] : [p], foe ? [{ x: o.foe!, way: 1 }] : []);
  const run = (secs: number, act: Partial<Commands> = {}, each?: () => void) => { for (let k = 0; k < Math.round(secs / DT); k++) { Object.assign(b.input, IDLE, act); fight.look(); g.step(DT, p.blasts); p.step(DT); fight.step(DT); for (const s of fight.slowed) g.slow(s.q, s.dv); each?.(); } };
  const press = (act: Partial<Commands>) => run(DT, act);
  return { q, g, p, b, foe, fight, run, press, mount: () => { run(.4); press({ stow: true }); run(1); } };
}
const FAST = { move: 1, run: 1, sprint: 1 };

describe('vehicles', () => {
  it.each(ALL)('%s: he gets on, sits still, and gets off on his feet', (_, spec) => {
    const r = road(spec); r.run(.4); expect(r.b.rideNear).toBe(r.q); r.press({ stow: true }); r.run(1); expect(r.b.riding).toBe(true); expect(r.q.driver).not.toBeNull(); expect(Math.abs(r.q.speed)).toBeLessThan(.2);
    r.press({ stow: true }); r.run(1.5); expect(r.b.riding).toBe(false); expect(r.q.driver).toBeNull(); expect(r.p.state).toBe('up'); expect(r.b.grounded).toBe(true); expect(r.p.health).toBe(100);
  });
  it.each(ALL)('%s: faster with Run, fastest with Sprint, and it brakes', (_, spec) => {
    const top = [{ move: 1 }, { move: 1, run: 1 }, FAST].map(a => { const r = road(spec, { x: 340 }); r.mount(); r.run(5, a); return r.q.speed; }); expect(top[0]).toBeGreaterThan(spec.speeds[0] * .8); expect(top[1]).toBeGreaterThan(top[0] * 1.2); expect(top[2]).toBeGreaterThan(top[1] * 1.1);
    const r = road(spec, { x: 340 }); r.mount(); r.run(3, FAST); r.run(3, {}, undefined); const v = r.q.speed; expect(v).toBeGreaterThan(1); let n = 0; while (r.q.speed > .7 && n++ < 600) r.press({ move: -1 }); expect(n * DT).toBeLessThan(3); expect(r.b.riding).toBe(true);
  });
  it.each(ALL)('%s: his hands stay on it and his feet out of the ground, over hills and bumps', (_, spec) => {
    const r = road(spec, { x: TRACK.hills[0] - 25, skill: 1 }); r.mount(); let off = 0, low = 9; r.run(8, { move: 1, run: 1 }, () => { const a = r.p.pose(), w = r.b.pose; for (const i of [0, 1]) { off = Math.max(off, Math.hypot(a.hands[i].x - w.hands[i].x, a.hands[i].y - w.hands[i].y)); low = Math.min(low, a.ankles[i].y - course(a.ankles[i].x)); } });
    expect(r.b.riding).toBe(true); expect(off).toBeLessThan(.15); expect(low).toBeGreaterThan(0);
  });
  it.each(TWO)('%s: stick back turns it round', (_, spec) => { const r = road(spec, { x: 380 }); r.mount(); r.run(2.5, { move: -1 }); expect(r.q.way).toBe(-1); expect(r.q.v.x).toBeLessThan(-1); expect(r.b.facing).toBe(-1); });
  it('the car goes backwards instead, slowly', () => { const r = road(CAR, { x: 380 }); r.mount(); r.run(3, { move: -1 }); expect(r.q.way).toBe(1); expect(r.q.v.x).toBeLessThan(-3); expect(r.q.v.x).toBeGreaterThan(-7); });
  it.each(TWO)('%s: Jump hops with it', (_, spec) => { const r = road(spec); r.mount(); const y = r.q.at.y; let top = 0; r.press({ jump: true }); r.run(1, {}, () => { top = Math.max(top, r.q.at.y - y); }); expect(top).toBeGreaterThan(.2); expect(r.b.riding).toBe(true); });
  it('the front wheel comes up with the stick, and only a beginner goes over backwards', () => {
    const wheelie = (skill: number) => { const r = road(MOTORCYCLE, { x: 334, skill }); r.mount(); r.run(1.5, { move: 1, run: 1 }); let up = 0; r.run(3, { move: 1, run: 1, up: true }, () => { up = Math.max(up, r.q.nose); }); return { up, on: r.b.riding }; };
    const master = wheelie(1); expect(master.up).toBeGreaterThan(.5); expect(master.on).toBe(true); expect(wheelie(0).on).toBe(false);
  });
  it.each(TWO)('%s: a master clears the gap', (_, spec) => { const { jump } = TRACK, r = road(spec, { x: jump.from - 50, skill: 1 }); r.mount(); let air = 0; r.run(11, FAST, () => { air = Math.max(air, r.q.air); }); expect(air).toBeGreaterThan(.4); expect(r.b.riding).toBe(true); expect(r.q.at.x).toBeGreaterThan(jump.land); });
  it.each([MOTORCYCLE, CAR])('$name: off the ramp with the stick back it turns over', spec => {
    const { jump } = TRACK; let turned = 0;
    const s = road(spec, { x: jump.from - 50, skill: 1 }); s.mount(); for (let k = 0; k < 9 / DT && s.b.riding; k++) { s.press({ ...FAST, up: s.q.at.x > jump.lip }); turned = Math.max(turned, s.q.turned); } expect(turned).toBeGreaterThan(spec.two ? 2 : .8);
  });
  it('off at speed he rolls or leaps clear, and it does not run him over', () => {
    for (const secs of [.6, 1.2, 3]) { const r = road(BICYCLE, { x: 345 }); r.mount(); r.run(secs, FAST); r.press({ stow: true }); r.run(4); expect(r.b.riding).toBe(false); expect(r.p.health).toBeGreaterThan(80); expect(r.p.state).toBe('up'); }
  });
  it('whoever is in the way is thrown, harder by the car than by the bicycle; at walking pace only pushed', () => {
    const hit = (spec: Spec, act: Partial<Commands>, secs: number) => { const r = road(spec, { x: 345, foe: 375 }); r.mount(); let down = false; r.run(secs, act, () => { down ||= r.foe!.state !== 'up'; }); return { down, health: r.foe!.health }; };
    const car = hit(CAR, FAST, 5), bike = hit(BICYCLE, FAST, 5); expect(car.down).toBe(true); expect(bike.down).toBe(true); expect(car.health).toBeLessThan(bike.health); expect(hit(BICYCLE, { move: .5 }, 14).down).toBe(false);
  });
  it('a grenade throws him off, and the bicycle flies further than the car', () => {
    const boom = (spec: Spec) => { const r = road(spec, { x: 380 }); r.mount(); r.p.booms.push({ at: { x: 378.6, y: course(378.6) + .1 }, size: 1 }); let top = 0; r.run(2, {}, () => { top = Math.max(top, r.q.at.y); }); return { on: r.b.riding, top: top - course(380), health: r.p.health }; };
    const a = boom(BICYCLE), c = boom(CAR); expect(a.on).toBe(false); expect(a.health).toBeLessThan(100); expect(a.top).toBeGreaterThan(c.top);
  });
  it('lying on its roof it is set up again for him to get on', () => {
    const r = road(CAR, { x: 380 }); r.g.blast({ x: 379, y: course(379) }, 1); const a = r.q; r.run(3); if (!a.upset) { a.rights = true; r.run(.1); } expect(a.upset).toBe(false);
  });
  it('nobody drives off either end of the world', () => {
    for (const [x, move] of [[RIGHT - 14, 1], [-EDGE + 14, -1]] as const) { const r = road(CAR, { x }); r.mount(); r.run(6, { ...FAST, move }); expect(r.q.at.x).toBeGreaterThan(-EDGE); expect(r.q.at.x).toBeLessThan(RIGHT); expect(r.q.at.y).toBeGreaterThan(course(r.q.at.x) - .5); }
  });
  it('riding, he does not strike, shoot or crouch off it', () => { const r = road(MOTORCYCLE); r.b.take(SWORD); r.mount(); expect(r.b.riding).toBe(true); for (const a of [{ strike: true }, { shoot: true }, { crouch: true }]) { r.press(a); r.run(.4); } expect(r.b.riding).toBe(true); expect(r.b.fists.blow ?? null).toBeNull(); });
});
