import { expect, it } from 'vitest';
import { Heavy, HEAVY } from '../../src/domain/body/heavy';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, RANGE, SLABS } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, ...at: number[]) => at.some(w => Math.abs(t - w) < DT / 2), AT = RANGE.heavy;
function scene(control = .5, from = AT + 1.2, foes: number[] = [...RANGE.foes]) {
  const p = new Puppet(course, from, [], SLABS), b = p.brain, m = new Heavy(AT, -1, course(AT)), d = new Decks(course, SLABS, GAPS); b.control = control; b.place(from, -1, .95); b.mounts = [m];
  const all = foes.map(x => { const q = new Puppet(course, x, [], SLABS); q.brain.place(x, 1, .95); return q; }), fight = new Fight(q => d.inside(q), [p, ...all]), shots: { t: number; dir: { x: number; y: number }; from: { x: number; y: number } }[] = []; let t = 0;
  return { p, b, m, all, shots, run(s: number, does: (t: number) => Partial<Commands>, each: () => void = () => {}) { for (const end = t + s; t < end - DT / 2; t += DT) { Object.assign(b.input, IDLE, does(t)); fight.look(); p.step(DT); if (b.gun.fired) shots.push({ t, dir: b.gun.fired.dir, from: b.gun.fired.from }); fight.step(DT); each(); } } };
}
it('next to it he takes hold of it: both hands on the handles, his own gun put away', () => {
  const r = scene(); r.b.gun.ready(); r.run(1, () => ({})); expect(r.b.gun.drawn).toBe(true); expect(r.b.mountNear).toBe(r.m); r.run(1.2, t => ({ stow: once(t, 1) }));
  expect(r.b.post).toBe(r.m); expect(r.b.gun).toBe(r.m); expect(r.b.guns.every(g => !g.drawn)).toBe(true); for (const h of r.b.pose.hands) expect(Math.hypot(h.x - r.m.handles.x, h.y - r.m.handles.y)).toBeLessThan(.06);
});
it('too far away there is nothing to take hold of', () => { const r = scene(.5, AT + 3); r.run(1, t => ({ stow: once(t, .5) })); expect(r.b.post).toBeNull(); expect(r.b.gun.raised, 'he draws his own').toBe(true); });
it('it goes on firing while the trigger is held, and hits hard', () => {
  const r = scene(); r.run(3.2, t => ({ stow: once(t, .2), pointing: t > 1.2 && t < 3 })); expect(r.shots.length).toBeGreaterThan(12); expect(r.shots.length).toBeLessThan(18); expect(r.all.every(q => q.dead)).toBe(true); for (const s of r.shots) expect(s.dir.x).toBeLessThan(0); const n = r.shots.length; r.run(1, () => ({})); expect(r.shots).toHaveLength(n);
});
it('told to shoot the other way he walks round it first, and never fires the wrong way', () => {
  const r = scene(1); r.run(1.2, t => ({ stow: once(t, .2) })); r.run(4, () => ({ pointing: true, aim: { x: 9, y: 1 } })); expect(r.b.facing).toBe(1); expect(r.b.x).toBeLessThan(AT); expect(r.shots.length).toBeGreaterThan(5); for (const s of r.shots) { expect(s.dir.x).toBeGreaterThan(0); expect(s.from.x).toBeGreaterThan(AT); }
});
it('it points only so high and so low', () => { const r = scene(1); r.run(1.2, t => ({ stow: once(t, .2) })); for (const [y, most] of [[9, 48], [-9, -24]]) { r.run(1.5, () => ({ pointing: true, aim: { x: -1.5, y } })); expect(Math.abs(r.m.tilt * 180 / Math.PI - most)).toBeLessThan(4); } });
it('after too long a burst it has to cool down, and the belt runs out after a hundred', () => {
  const r = scene(1, AT + 1.2, []); let hot = 0; r.run(1, t => ({ stow: once(t, .2) })); r.run(8, () => ({ pointing: true, aim: { x: -9, y: 0 } }), () => { hot += +r.m.overheated; }); expect(hot * DT).toBeGreaterThan(1.5); expect(r.shots.length).toBeGreaterThan(45); expect(r.shots.length).toBeLessThan(65);
  r.m.rounds = 3; r.m.heat = 0; r.m.overheated = false; const n = r.shots.length; r.run(1.5, () => ({ pointing: true, aim: { x: -9, y: 0 } })); expect(r.shots.length - n).toBe(3); expect(r.m.loading).not.toBeNull(); r.run(2.5, () => ({})); expect(r.m.rounds).toBe(HEAVY.rounds);
});
it.each([0, 1])('he picks it up, carries it slowly and sets it down somewhere else (mastery %s)', c => {
  const r = scene(c); r.run(1.2, t => ({ stow: once(t, .2) })); r.run(1.6, t => ({ swap: once(t, 1.4) })); expect(r.m.lift).toBe(1); let fast = 0; r.run(3, () => ({ move: -1, run: 1, sprint: 1 }), () => { fast = Math.max(fast, -r.b.vx); }); expect(fast).toBeGreaterThan(.5); expect(fast).toBeLessThan(1.2); expect(r.p.state).toBe('up');
  for (const [i, h] of r.b.pose.hands.entries()) expect(Math.hypot(h.x - r.m.pivot.x, h.y - r.m.pivot.y), `hand ${i} on it`).toBeLessThan(.32);
  r.run(1.6, t => ({ swap: once(t, 5.9) })); expect(r.m.lift).toBe(0); expect(r.m.at.x).toBeLessThan(AT - 1); expect(r.m.at.y).toBeCloseTo(course(r.m.at.x), 2); expect(r.b.post, 'and he is behind it').toBe(r.m); r.run(1.5, () => ({ pointing: true })); expect(r.shots.length).toBeGreaterThan(5);
});
it.each([['walks away', { move: 1 }], ['jumps', { jump: true }], ['flips', { flip: true }]] as const)('he lets go when he %s, and has his own gun again', (_, does) => {
  const r = scene(.8); r.run(1.2, t => ({ stow: once(t, .2) })); expect(r.b.post).toBe(r.m); r.run(.5, () => does); r.run(1.5, () => ({})); expect(r.b.post).toBeNull(); expect(r.b.gun).toBe(r.b.guns[0]); expect(r.m.manned).toBe(false); expect(r.p.state).toBe('up');
});
it('dropped or knocked down with it, it comes to stand on the ground, and he can take it again', () => {
  for (const knocked of [false, true]) {
    const r = scene(.8); r.run(1.2, t => ({ stow: once(t, .2) })); r.run(2, t => ({ swap: once(t, 1.4) })); expect(r.m.lift).toBe(1); if (knocked) r.p.blast({ x: r.b.x + .7, y: r.b.pose.pelvis.y }, 1); r.run(1, t => ({ jump: !knocked && once(t, 3.3) })); expect(r.b.post).toBeNull();
    r.run(1, () => ({})); expect(r.m.lift).toBe(0); expect(r.m.pivot.y - course(r.m.at.x)).toBeCloseTo(1.14, 1); expect(r.shots).toHaveLength(0);
  }
});

it('its belt hangs from it to the ground, holds together while he shoots and carries it, and gets shorter at the end', () => {
  const r = scene(1); let stretch = 0, under = 0; const look = () => { const { belt } = r.m; for (let i = 1; i < belt.length; i++) { stretch = Math.max(stretch, Math.hypot(belt[i].x - belt[i - 1].x, belt[i].y - belt[i - 1].y)); under = Math.max(under, course(belt[i].x) - belt[i].y); } };
  r.run(3, t => ({ stow: once(t, .2), pointing: t > 1 }), look); r.run(5, t => ({ swap: once(t, 3.1, 7), move: t > 4 && t < 6.5 ? -1 : 0 }), look); expect(stretch).toBeLessThan(.11); expect(under).toBeLessThan(.01); expect(Math.abs(r.m.belt[0].x - r.m.pivot.x)).toBeLessThan(.1); expect(r.m.links).toBe(15);
  r.m.rounds = 6; expect(r.m.links).toBe(3); r.run(6, () => ({ move: 1 })); expect(r.b.post).toBeNull(); expect(r.m.still, 'left alone it rests').toBe(true);
});
it.each([0, 1])('it does not kick: only a light shake, as much down as up, and he keeps his place (mastery %s)', c => {
  const r = scene(c, AT + 1.2, []), aim = () => ({ pointing: true, aim: { x: -9, y: 0 } }); r.run(1.6, t => ({ stow: once(t, .2) })); r.run(1.5, aim); const tilt: number[] = [], hips: number[] = [], up: number[] = [], apart: number[] = [], wants = (r.m as unknown as { level: number }).level * 180 / Math.PI;
  r.run(2.5, aim, () => { tilt.push(r.m.tilt * 180 / Math.PI - wants); hips.push(r.b.pose.pelvis.x); up.push(r.m.pivot.y - r.m.at.y - 1.14); apart.push(Math.min(...r.b.pose.hands.map(h => Math.hypot(h.x - r.m.handles.x, h.y - r.m.handles.y)))); });
  const mean = (n: number[]) => n.reduce((a, b) => a + b) / n.length, most = (n: number[]) => Math.max(...n.map(Math.abs)); expect(r.shots.length).toBeGreaterThan(25);
  expect(Math.abs(mean(tilt)), 'the aim does not climb').toBeLessThan(.15); expect(most(tilt)).toBeGreaterThan(.2); expect(most(tilt)).toBeLessThan(1.6); expect(most(up), 'one can see it').toBeGreaterThan(.004); expect(most(up), 'but light').toBeLessThan(.02); expect(Math.max(...hips) - Math.min(...hips)).toBeLessThan(.03); expect(most(apart), 'his hands shake with it').toBeLessThan(.06);
  r.run(1, () => ({})); expect(Math.abs(r.m.pivot.y - r.m.at.y - 1.14)).toBeLessThan(.0005);
});

it.each([[.5, true], [2, false], [3.5, false]])('a grenade going off %s m from it: destroyed %s', (d, gone) => {
  const r = scene(.5, AT + 12, []); r.p.blast({ x: AT + d, y: course(AT + d) + .08 }, 1); expect(r.m.broken).toBe(gone); expect(r.m.health).toBeLessThan(100); if (gone) return expect(r.m.health).toBe(0); expect(r.m.health).toBeGreaterThan(20); const h = r.m.health; r.run(2, () => ({})); expect(r.m.health, 'it does not heal').toBe(h);
  r.p.blast({ x: AT + .5, y: course(AT) + .08 }, 1); expect(r.m.broken, 'and the next one ends it').toBe(true);
});
it('far away it does nothing', () => { const r = scene(.5, AT + 12, []); r.p.blast({ x: AT + 6, y: course(AT) }, 1); expect(r.m.health).toBe(100); });
it('a rocket shot at it goes off on it and destroys it; bullets do not', () => {
  for (const [gun, gone] of [[4, true], [1, false]] as const) { const r = scene(1, AT + 9, []); r.b.gun = r.b.guns[gun]; r.run(2.5, t => ({ shoot: once(t, .3), aim: { x: -9, y: -.35 } })); expect(r.shots).toHaveLength(1); expect(r.m.broken).toBe(gone); expect(r.m.health).toBe(gone ? 0 : 100); }
});
it('in pieces it lies on the ground, nobody can take it, and after a while there is another one', () => {
  const r = scene(.5, AT + 12, []), first = { ...r.m.at }; r.p.blast({ x: AT + .4, y: course(AT) + .08 }, 1); let long = 0; r.run(4, () => ({}), () => { for (const { ends: [a, b], long: l } of r.m.wreck) long = Math.max(long, Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - l)); });
  expect(r.m.wreck).toHaveLength(5); expect(long, 'no piece stretches').toBeLessThan(.06); for (const { ends, was } of r.m.wreck) ends.forEach((p, i) => { expect(p.y - course(p.x)).toBeGreaterThan(0); expect(p.y - course(p.x)).toBeLessThan(.12); expect(Math.hypot(p.x - was[i].x, p.y - was[i].y), 'at rest').toBeLessThan(.002); });
  r.run(16, () => ({ move: r.b.x > AT + 1 ? -1 : 0 }), () => { if (r.m.broken) expect(r.b.mountNear).toBeNull(); }); expect(r.m.broken).toBe(false); expect(r.m.health).toBe(100); expect(r.m.at.x).toBeCloseTo(first.x, 5); expect(r.b.mountNear).toBe(r.m);
});
it.each([false, true])('blown up under his hands (carrying it: %s) he has lost it', carries => {
  const r = scene(1); r.run(1.2, t => ({ stow: once(t, .2) })); if (carries) r.run(1.5, t => ({ swap: once(t, 1.4) })); expect(r.b.post).toBe(r.m); const c = r.m.pivot; r.p.blast({ x: c.x - .9, y: c.y - .3 }, 1.7); expect(r.m.broken).toBe(true); expect(r.b.post).toBeNull(); expect(r.b.gun).toBe(r.b.guns[0]); r.run(5, () => ({})); expect(r.p.health).toBeLessThan(100);
});

it.each([[0, 1.5], [1, 1.5], [1, 3]])('a grenade throws whoever is on it off it, also a master (mastery %s, %s m)', (c, d) => {
  const r = scene(c, AT + 1.2, []); r.run(1.4, t => ({ stow: once(t, .2) })); expect(r.b.post).toBe(r.m); const x = r.b.x + d; r.p.blast({ x, y: course(x) + .08 }, 1);
  expect(r.p.state).toBe('down'); expect(r.p.blasted!.result).toBe('thrown'); expect(r.b.post).toBeNull(); expect(r.p.health).toBeLessThan(100); r.run(6, () => ({})); if (!r.p.dead) expect(r.p.state).toBe('up'); expect(r.b.post).toBeNull();
});
