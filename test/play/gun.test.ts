import { expect, it } from 'vitest';
import { PISTOL } from '../../src/domain/body/gun';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, RANGE, SLABS } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, ...w: number[]) => w.some(q => Math.abs(t - q) < DT / 2);
function range(control = 1, way: 1 | -1 = -1, foes = RANGE.foes.slice(0, 1)) {
  const p = new Puppet(course, RANGE.from, [], SLABS), b = p.brain; b.agility = 1.6; b.control = control; b.place(RANGE.from, way, .95);
  const others = foes.map(x => { const q = new Puppet(course, x, [], SLABS); q.brain.place(x, 1, .95); return q; }), d = new Decks(course, SLABS, GAPS), fight = new Fight(q => d.inside(q), [p, ...others], foes.map(x => ({ x, way: 1 as const })));
  const shots: { y: number; t: number }[] = []; let t = 0;
  const run = (secs: number, act: (t: number) => Partial<Commands>, each?: () => void) => { for (let k = 0; k < secs / DT; k++, t += DT) { Object.assign(b.input, IDLE, act(t)); fight.look(); p.step(DT); if (b.gun.fired) shots.push({ y: b.gun.fired.dir.y, t }); fight.step(DT); each?.(); } };
  return { p, b, q: others[0], others, fight, run, shots };
}

it('a tap draws the pistol, shoots the nearest one and puts it away again', () => {
  const r = range(); let apart = 9; r.run(1.4, t => ({ shoot: once(t, .3) }), () => { if (r.b.gun.out >= 1) apart = Math.min(apart, Math.hypot(r.b.pose.hands[0].x - r.b.pose.hands[1].x, r.b.pose.hands[0].y - r.b.pose.hands[1].y)); });
  expect(r.shots).toHaveLength(1); expect(r.shots[0].t).toBeLessThan(.6); expect(r.q.health).toBeLessThan(100); expect(r.b.gun.rounds).toBe(PISTOL.rounds - 1);
  expect(apart, 'both hands on it').toBeLessThan(.06); r.run(4, () => ({})); expect(r.b.gun.drawn).toBe(false);
});
it('held, it only takes aim, and points where he is told to', () => {
  const r = range(); r.run(1, () => ({ pointing: true, aim: { x: -1, y: 1 } })); expect(r.shots).toHaveLength(0); expect(r.b.gun.tilt).toBeCloseTo(Math.PI / 4, 1);
  r.run(.2, t => ({ shoot: once(t, 1.05), aim: { x: -1, y: 1 } })); expect(r.shots).toHaveLength(1); expect(r.q.health).toBe(100);
});
it.each([['head', .12, false], ['chest', -.6, true], ['leg', -1.04, true]] as const)('a shot in the %s', (part, y, lives) => {
  const r = range(); r.run(1, t => ({ shoot: once(t, .4), pointing: t < .4, aim: { x: -6.3, y } }));
  expect(r.fight.last).not.toBeNull(); if (part === 'head') expect(r.fight.last!.part).toBe(4); expect(r.q.dead).toBe(!lives);
  if (!lives) { r.run(6, () => ({})); expect(r.q.dead, 'whole again for the next shot').toBe(false); }
});
it.each([.05, .5, 1])('his hips and legs stay where they are while he draws, aims up and down and fires (mastery %s)', c => {
  const r = range(c); r.run(1, () => ({})); const legs = () => { const p = r.p.pose(); return [p.pelvis, ...p.knees, ...p.ankles]; }, was = legs(), chest = r.p.pose().spine[3].x; let most = 0, leans = 0;
  r.run(4, t => ({ pointing: t % 1 < .8, shoot: once(t % 1, .85), aim: { x: -1, y: [0, 1.5, -.8, .3][Math.floor(t) % 4] } }), () => { legs().forEach((q, i) => { most = Math.max(most, Math.hypot(q.x - was[i].x, q.y - was[i].y)); }); leans = Math.max(leans, Math.abs(r.p.pose().spine[3].x - chest)); });
  expect(r.shots.length).toBe(4); expect(most).toBeLessThan(.02); expect(leans).toBeGreaterThan(.03);
});
it.each([[0, 1, 0], [0, 1, 1], [30, -1, 0], [-20, 1, 1], [-60, -1, 0]])('on stairs and slopes the legs find the ground as they do without a gun (from %s m, way %s, run %s)', (x, way, run) => {
  const [armed, bare] = [true, false].map(gun => {
    const p = new Puppet(course, x, [], SLABS), b = p.brain, legs: number[][] = [], real: number[][] = []; b.agility = 1.6; b.control = .5; b.place(x, way as 1 | -1, .95); let shots = 0;
    for (let k = 0; k < 9 / DT; k++) { // walks, stops, walks on, stops
      const t = k * DT; Object.assign(b.input, IDLE, { move: t % 3 < 2 ? way : 0, run, ...(gun && { pointing: t > .5 && t % 1 < .7, shoot: once(t % 1, .75), aim: { x: way, y: Math.sin(t) } }) }); p.step(DT); shots += +!!b.gun.fired;
      const flat = (q: typeof b.pose) => [q.pelvis, ...q.knees, ...q.ankles].flatMap(v => [v.x, v.y]); legs.push(flat(b.pose)); real.push(flat(p.pose()));
    }
    return { legs, real, shots, y: b.pose.pelvis.y };
  });
  expect(armed.shots).toBeGreaterThan(6); const apart = (a: number[][], b: number[][]) => Math.max(...a.map((q, i) => Math.max(...q.map((v, j) => Math.abs(v - b[i][j])))));
  expect(apart(armed.legs, bare.legs)).toBeLessThan(1e-9); expect(apart(armed.real, bare.real), 'the rigidbodies too').toBeLessThan(.05);
});
it('a leg that is hit again gives way, and he gets up', () => {
  const r = range(); r.run(1.5, t => ({ shoot: once(t, .4, .8), aim: { x: -6, y: -1.05 } })); expect(r.q.state).toBe('down'); expect(r.q.dead).toBe(false); r.run(7, () => ({})); expect(r.q.state).toBe('up');
});
it('the magazine runs out and is changed', () => {
  const r = range(.5); r.run(5, t => ({ shoot: Math.round(t / DT) % 24 === 0, aim: { x: -1, y: 1 } }), () => { if (r.shots.length === PISTOL.rounds && r.b.gun.loading !== null) expect(r.b.gun.rounds).toBe(0); });
  expect(r.shots.length).toBeGreaterThan(PISTOL.rounds); const pause = r.shots[PISTOL.rounds].t - r.shots[PISTOL.rounds - 1].t; expect(pause).toBeGreaterThan(1.2); expect(pause).toBeLessThan(2.2);
});
it('beginners scatter their shots, masters do not', () => {
  const wide = (c: number) => { const r = range(c); r.run(4, t => ({ shoot: Math.round(t / DT) % 60 === 0, aim: { x: -1, y: .5 } })); const y = r.shots.map(s => Math.asin(s.y)); return Math.max(...y) - Math.min(...y); };
  expect(wide(0)).toBeGreaterThan(3 * wide(1)); expect(wide(1)).toBeLessThan(.03);
});
it('to shoot behind him he stops and turns round, even with the stick held', () => {
  const r = range(.5, 1); r.run(1.6, t => ({ move: 1, shoot: once(t, .8) })); expect(r.shots).toHaveLength(1); expect(r.q.health).toBeLessThan(100);
});
it('shoots on the run, in a crouch and in the air, but not on a rope or in a flip', () => {
  let r = range(.7); r.run(1.4, t => ({ move: -1, run: 1, shoot: once(t, .5) })); expect(r.shots).toHaveLength(1); expect(r.b.vx).toBeLessThan(-2);
  r = range(.7); r.run(1.6, t => ({ crouch: t > .1, shoot: once(t, .8) })); expect(r.shots).toHaveLength(1);
  r = range(.7); let air = false; r.run(1.6, t => ({ move: -1, run: 1, jump: once(t, .6), shoot: once(t, .85) }), () => { if (r.b.gun.fired) air = !r.b.grounded; }); expect(air).toBe(true);
  r = range(.7); let flips = false; r.run(1, t => ({ flip: once(t, .3), shoot: once(t, .5) }), () => { if (r.b.gun.fired && r.b.flipping) flips = true; }); expect(flips).toBe(false);
});
it('one arm is enough, none is not', () => {
  const r = range(1); r.p.sever(13); r.run(8, () => ({})); const n = r.shots.length; r.run(1.5, t => ({ shoot: once(t, 8.3) })); expect(r.shots.length).toBe(n + 1);
  r.p.sever(8); r.run(8, () => ({})); const m = r.shots.length; r.run(1, () => ({ shoot: true })); expect(r.shots.length).toBe(m);
});
it('walls stop bullets, and nobody is hit through his own gun', () => {
  const r = range(); r.fight.shots.add({ from: { x: RANGE.from, y: course(RANGE.from) + .5 }, dir: { x: 0, y: -1 }, power: 1 }, 0); r.run(.1, () => ({})); expect(r.fight.shots.list).toHaveLength(0); expect(r.p.health).toBe(100);
});
