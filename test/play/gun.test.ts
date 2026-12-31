import { expect, it } from 'vitest';
import { AK47, CARBINE, PISTOL, RPG, SHOTGUN } from '../../src/domain/body/gun';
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

it('a tap draws the pistol, shoots the nearest one, and he keeps it in his hand until told to holster it', () => {
  const r = range(); let apart = 9; r.run(1.4, t => ({ shoot: once(t, .3) }), () => { if (r.b.gun.out >= 1) apart = Math.min(apart, Math.hypot(r.b.pose.hands[0].x - r.b.pose.hands[1].x, r.b.pose.hands[0].y - r.b.pose.hands[1].y)); });
  expect(r.shots).toHaveLength(1); expect(r.shots[0].t).toBeLessThan(.6); expect(r.q.health).toBeLessThan(100); expect(r.b.gun.rounds).toBe(PISTOL.rounds - 1);
  expect(apart, 'both hands on it').toBeLessThan(.06); r.run(12, () => ({})); expect(r.b.gun.out, 'still in his hand').toBe(1); expect(r.b.gun.carried).toBe(1);
  r.run(1, t => ({ stow: once(t, 13.5) })); expect(r.b.gun.drawn).toBe(false); r.run(1, t => ({ stow: once(t, 14.5) })); expect(r.b.gun.out, 'and the same button takes it out').toBe(1); expect(r.shots).toHaveLength(1);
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
it.each([.05, .5, 1])('his hips and legs stay where they are, once he stands ready, while he aims up and down and fires (mastery %s)', c => {
  const r = range(c); r.run(1.6, () => ({ pointing: true, aim: { x: -1, y: 0 } })); const legs = () => { const p = r.p.pose(); return [p.pelvis, ...p.knees, ...p.ankles]; }, was = legs(), chest = r.p.pose().spine[3].x; let most = 0, leans = 0;
  r.run(4, t => ({ pointing: t % 1 < .8, shoot: once(t % 1, .85), aim: { x: -1, y: [0, 1.5, -.8, .3][Math.floor(t) % 4] } }), () => { legs().forEach((q, i) => { most = Math.max(most, Math.hypot(q.x - was[i].x, q.y - was[i].y)); }); leans = Math.max(leans, Math.abs(r.p.pose().spine[3].x - chest)); });
  expect(r.shots.length).toBe(4); expect(most).toBeLessThan(.02); expect(leans).toBeGreaterThan(.03);
});
it('stands ready with his feet apart and his knees soft, and closes them again', () => {
  const r = range(.5); r.run(1, () => ({})); const wide = () => Math.abs(r.b.pose.ankles[0].x - r.b.pose.ankles[1].x), was = wide(), high = r.b.pose.pelvis.y;
  r.run(1, () => ({ pointing: true, aim: { x: -1, y: 0 } })); expect(wide()).toBeGreaterThan(.44); expect(high - r.b.pose.pelvis.y).toBeGreaterThan(.03); expect(high - r.b.pose.pelvis.y).toBeLessThan(.12);
  r.run(5, () => ({})); expect(wide()).toBeLessThan(was + .06); expect(Math.abs(high - r.b.pose.pelvis.y)).toBeLessThan(.01);
});
it.each([[0, 1, 0], [0, 1, 1], [30, -1, 0], [-20, 1, 1], [-60, -1, 0]])('on stairs and slopes the legs go on finding the ground (from %s m, way %s, run %s)', (x, way, run) => {
  const [armed, bare] = [true, false].map(gun => {
    const p = new Puppet(course, x, [], SLABS), b = p.brain; b.agility = 1.6; b.control = .5; b.place(x, way as 1 | -1, .95); let shots = 0, slips = 0, off = 0, was = b.feet.map(q => ({ mode: q.mode, x: q.x }));
    for (let k = 0; k < 9 / DT; k++) { // walks, stops, walks on, stops
      const t = k * DT; Object.assign(b.input, IDLE, { move: t % 3 < 2 ? way : 0, run, ...(gun && { pointing: t > .5 && t % 1 < .7, shoot: once(t % 1, .75), aim: { x: way, y: Math.sin(t) } }) }); p.step(DT); shots += +!!b.gun.fired;
      b.feet.forEach((q, i) => { if (q.mode === 'plant') { if (was[i].mode === 'plant') slips = Math.max(slips, Math.abs(q.x - was[i].x)); if (q.since > .05) off = Math.max(off, Math.hypot(b.pose.ankles[i].x - q.ankle.x, b.pose.ankles[i].y - q.ankle.y)); } }); was = b.feet.map(q => ({ mode: q.mode, x: q.x }));
    }
    return { shots, slips, off, x: b.x };
  });
  expect(armed.shots).toBeGreaterThan(6); expect(armed.slips, 'planted feet stay').toBeLessThan(1e-9); expect(armed.off, 'the legs reach them').toBeLessThan(bare.off + .02); if (!run) expect(Math.abs(armed.x - bare.x)).toBeLessThan(.2);
});
it.each([[0, 1.05], [1, 1.9]])('takes aim one way and walks the other way backwards (run %s)', (run, speed) => {
  const r = range(.5), steps = [0, 0]; let turned = 0, level = 0, was = r.b.feet.map(q => q.mode); r.run(.5, () => ({ pointing: true, aim: { x: -1, y: 0 } })); const from = r.b.x;
  r.run(3, () => ({ move: 1, run, pointing: true, aim: { x: -1, y: 0 } }), () => { turned += +(r.b.facing > 0); level = Math.max(level, Math.abs(r.b.gun.tilt)); r.b.feet.forEach((q, i) => { if (q.mode === 'plant' && was[i] === 'swing') steps[i]++; }); was = r.b.feet.map(q => q.mode); });
  expect(turned).toBe(0); expect(r.b.vx).toBeCloseTo(speed, 1); expect(r.b.x - from).toBeGreaterThan(speed * 2.6); expect(Math.min(...steps)).toBeGreaterThan(1); expect(Math.abs(steps[0] - steps[1])).toBeLessThan(2); expect(level).toBeLessThan(.12);
  r.run(.5, () => ({ move: 1, run, shoot: true, aim: { x: -1, y: 0 } })); expect(r.q.health, 'and hits').toBeLessThan(100);
  r.run(2, () => ({ move: 1, run })); expect(r.b.facing, 'then he turns round and goes on').toBe(1);
});
it.each([[14, -1], [30, 1], [34, -1], [-24, 1], [-80, 1], [-90, 1], [-88, -1], [86, -1], [57, 1]])('backs over stairs, slopes and edges and up to walls on his feet (from %s m, aiming %s)', (x, way) => {
  const p = new Puppet(course, x, [], SLABS), b = p.brain; b.agility = 1.6; b.control = .7; b.place(x, way as 1 | -1, .95); let apart = 0, down = 0, sunk = 0;
  for (let k = 0; k < 7 / DT; k++) { Object.assign(b.input, IDLE, { move: k * DT > .4 ? -way : 0, run: k * DT > 4 ? 1 : 0, pointing: true, aim: { x: way, y: .1 } }); p.step(DT); down += +(p.state === 'down'); if (p.state !== 'up') continue; apart = Math.max(apart, Math.hypot(p.pose().pelvis.x - b.pose.pelvis.x, p.pose().pelvis.y - b.pose.pelvis.y)); if (b.grounded) b.pose.ankles.forEach(q => { sunk = Math.max(sunk, course(q.x) - q.y); }); }
  expect(down).toBe(0); expect(apart).toBeLessThan(.3); expect(sunk).toBeLessThan(.05); expect((b.x - x) * way).toBeLessThan(.1);
});
it('dummies left alone cost nothing, and still answer to a bullet or a blast', () => {
  const r = range(1, -1, RANGE.foes); r.run(2, () => ({})); expect(r.others.map(q => r.fight.resting(q))).toEqual([true, true, true]);
  let steps = 0; const { q } = r, was = q.step.bind(q); q.step = dt => { steps++; was(dt); }; r.run(1, () => ({})); expect(steps).toBe(0);
  r.run(.6, t => ({ shoot: t < 3.1, aim: { x: -1, y: -.08 } })); expect(q.health).toBeLessThan(100); expect(q.dead).toBe(false); expect(steps).toBeGreaterThan(5); r.run(6, () => ({})); expect(r.fight.resting(q)).toBe(true); expect(q.state).toBe('up');
  const h = q.health; r.p.blast({ x: q.centre(0).x + 1, y: q.centre(0).y - .8 }, 1); r.run(.3, () => ({})); expect(q.health).toBeLessThan(h);
});
it('a leg that is hit again gives way, and he gets up', () => {
  const r = range(); r.run(1, t => ({ shoot: once(t, .4), aim: { x: -6, y: -1.05 } })); const { part } = r.fight.last!; expect(r.q.state, 'once: down on one knee').toBe('up'); r.q.shot(part, r.q.centre(part), { x: -1, y: 0 }, 1); expect(r.q.state).toBe('down'); expect(r.q.dead).toBe(false); r.run(7, () => ({})); expect(r.q.state).toBe('up');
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
it('shoots on the move, in a crouch and in the air, but not on a rope or in a flip', () => {
  let r = range(.7); r.run(1.4, t => ({ move: -1, run: 1, shoot: once(t, .5) })); expect(r.shots).toHaveLength(1); expect(r.b.vx).toBeLessThan(-1.9);
  r = range(.7); r.run(1.6, t => ({ crouch: t > .1, shoot: once(t, .8) })); expect(r.shots).toHaveLength(1);
  r = range(.7); let air = false; r.run(1.6, t => ({ move: -1, run: 1, jump: once(t, .6), shoot: once(t, .85) }), () => { if (r.b.gun.fired) air = !r.b.grounded; }); expect(air).toBe(true);
  r = range(.7); let flips = false; r.run(1, t => ({ flip: once(t, .3), shoot: once(t, .5) }), () => { if (r.b.gun.fired && r.b.flipping) flips = true; }); expect(flips).toBe(false);
});
it('one arm is enough, none is not', () => {
  const r = range(1); r.p.sever(13); r.run(8, () => ({})); const n = r.shots.length; r.run(1.5, t => ({ shoot: once(t, 8.3) })); expect(r.shots.length).toBe(n + 1);
  r.p.sever(8); r.run(8, () => ({})); const m = r.shots.length; r.run(1, () => ({ shoot: true })); expect(r.shots.length).toBe(m);
});
it('walls stop bullets, and nobody is hit through his own gun', () => {
  const r = range(); r.fight.shots.add({ from: { x: RANGE.from, y: course(RANGE.from) + .5 }, dir: { x: 0, y: -1 }, power: 1, speed: 75, range: 60, behind: .4 }, 0); r.run(.1, () => ({})); expect(r.fight.shots.list).toHaveLength(0); expect(r.p.health).toBe(100);
});

it.each([[0, 2], [.5, 2], [.8, 2], [1, 2.8]])('while he aims he walks fast but does not run, a master runs a little (mastery %s)', (c, most) => {
  const r = range(c, 1); let air = 0; r.run(1.5, () => ({ move: 1, run: 1, sprint: 1, pointing: true, aim: { x: 1, y: 0 } })); r.run(2, () => ({ move: 1, run: 1, sprint: 1, pointing: true, aim: { x: 1, y: 0 } }), () => { air += +!r.b.feet.some(q => q.mode === 'plant'); }); expect(r.b.vx).toBeCloseTo(most, 1); if (most === 2) expect(air, 'one foot always on the ground').toBe(0); else expect(air).toBeGreaterThan(0);
  r.run(2, () => ({ move: 1, run: 1 })); expect(r.b.vx, 'gun away, off he runs').toBeGreaterThan(3.4); r.run(1, () => ({ move: 1, run: 1, pointing: true, aim: { x: 1, y: 0 } })); expect(r.b.vx, 'and slows down to aim').toBeCloseTo(most, 1);
});
it.each([[.5, 1.9], [1, 2.5]])('backwards too only a master runs a little (mastery %s)', (c, most) => {
  const r = range(c, -1); let air = 0, off = 0; r.run(1.5, () => ({ move: 1, run: 1, pointing: true, aim: { x: -1, y: 0 } })); r.run(2.5, () => ({ move: 1, run: 1, pointing: true, aim: { x: -1, y: 0 } }), () => { air += +!r.b.feet.some(q => q.mode === 'plant'); r.b.feet.forEach((q, i) => { if (q.mode === 'plant' && q.since > .05) off = Math.max(off, Math.hypot(r.b.pose.ankles[i].x - q.ankle.x, r.b.pose.ankles[i].y - q.ankle.y)); }); });
  expect(r.b.vx).toBeCloseTo(most, 1); expect(r.b.facing).toBe(-1); expect(off, 'the legs reach their feet').toBeLessThan(.05); expect(r.p.state).toBe('up'); if (c < 1) expect(air).toBe(0); else expect(air).toBeGreaterThan(0);
});
it('changes from the pistol to the carbine and back: one away, the other out', () => {
  const r = range(.5), { b } = r, [pistol, carbine] = b.guns; r.run(.5, () => ({ pointing: true })); expect(pistol.out).toBe(1);
  let both = 0; r.run(1, t => ({ swap: once(t, .6) }), () => { both += +(pistol.drawn && carbine.drawn); }); expect(b.gun).toBe(carbine); expect(carbine.out).toBe(1); expect(pistol.drawn).toBe(false); expect(both).toBe(0);
  r.run(4, t => ({ stow: once(t, 2) })); expect(carbine.drawn).toBe(false); r.run(1, t => ({ swap: once(t, 5.6, 5.65, 5.7, 5.75) })); expect(b.gun, 'four times: past the others and round').toBe(pistol);
});
it('asked to shoot while he changes, he does it with the other one, as soon as he has it', () => {
  const r = range(.5); r.run(.5, () => ({ pointing: true, aim: { x: -1, y: 0 } })); r.run(1.2, t => ({ swap: once(t, .55), shoot: once(t, .6), aim: { x: -1, y: 0 } })); expect(r.shots).toHaveLength(1); expect(r.b.guns.map(g => g.rounds)).toEqual([PISTOL.rounds, CARBINE.rounds - 1, SHOTGUN.rounds, AK47.rounds, RPG.rounds]);
});
it('the carbine: in both hands, the stock in his shoulder, wherever he points it', () => {
  const r = range(1); r.b.gun = r.b.guns[1]; for (const y of [0, 1, -.7]) { r.run(1.2, () => ({ pointing: true, aim: { x: -1, y } })); const p = r.b.pose, g = r.b.gun, d = g.dir(-1), on = (q: { x: number; y: number }, out: number) => Math.hypot(q.x - p.hands[0].x - d.x * out, q.y - p.hands[0].y - d.y * out); expect(on(p.hands[1], CARBINE.fore.out)).toBeLessThan(.05); expect(on(p.shoulders[0], -.25), 'the stock').toBeLessThan(.16); }
});
it('the carbine hits much harder, straighter and further than the pistol', () => {
  const tries = [0, 1].map(n => { const r = range(.3); r.b.gun = r.b.guns[n]; r.run(9, t => ({ pointing: true, aim: { x: -1, y: 0 }, shoot: t > 1 && t % 1.6 < DT })); const spread = Math.max(...r.shots.map(s => s.y)) - Math.min(...r.shots.map(s => s.y)); const q = range(1); q.b.gun = q.b.guns[n]; q.run(1.6, t => ({ shoot: once(t, .9), pointing: t < .9, aim: { x: -6.3, y: -.5 } })); return { spread, hurt: 100 - q.q.health }; });
  expect(tries[1].spread).toBeLessThan(tries[0].spread * .6); expect(tries[1].hurt).toBeGreaterThan(tries[0].hurt * 2.5); expect(tries[1].hurt).toBeLessThan(100); expect(CARBINE.range).toBeGreaterThan(PISTOL.range);
});
it.each([[0, 1.35], [1, .65]])('after every shot he works the bolt by hand, and only then can he shoot again (mastery %s)', (c, takes) => {
  const r = range(c); r.b.gun = r.b.guns[1]; r.run(1, () => ({ pointing: true, aim: { x: -1, y: 1 } })); let far = 0, apart = 9;
  r.run(6, () => ({ shoot: true, aim: { x: -1, y: 1 } }), () => { const g = r.b.gun, p = r.b.pose; if (g.bolt.back > .95) { far = Math.max(far, Math.hypot(p.hands[0].x - g.grip.x, p.hands[0].y - g.grip.y)); apart = Math.min(apart, Math.hypot(p.hands[1].x - g.grip.x, p.hands[1].y - g.grip.y)); } });
  const gaps = r.shots.slice(1, 4).map((s, i) => s.t - r.shots[i].t); expect(Math.min(...gaps)).toBeGreaterThan(takes); expect(Math.max(...gaps)).toBeLessThan(takes + .2); expect(far, 'the hand goes with the bolt').toBeGreaterThan(.12); expect(apart, 'the other one holds the barrel').toBeGreaterThan(.2);
});
it('he loads it round by round, and stops to shoot with what is in it', () => {
  const r = range(1); r.b.gun = r.b.guns[1]; r.run(9, () => ({ shoot: r.shots.length < CARBINE.rounds, aim: { x: -1, y: 1 } })); expect(r.shots).toHaveLength(CARBINE.rounds); expect(r.b.gun.rounds, 'full again').toBe(CARBINE.rounds);
  const q = range(1); q.b.gun = q.b.guns[1]; q.run(12, () => ({ shoot: q.shots.length < CARBINE.rounds || q.b.gun.rounds === 2, aim: { x: -1, y: 1 } })); expect(q.shots.length).toBeGreaterThan(CARBINE.rounds);
});
it('it stays on his back through a roll, a jump and a fall', () => {
  const r = range(.7, 1); r.b.gun = r.b.guns[1]; r.run(5, t => ({ move: 1, run: 1, jump: once(t, 1), crouch: t > 2 && t < 2.2, forth: once(t, 3.6) }), () => { const p = r.b.pose, w = r.b.gun.stowed(p); expect(Math.hypot(w.at.x - p.pelvis.x, w.at.y - p.pelvis.y)).toBeLessThan(.3); }); (r.p as unknown as { fall(vx: number): void }).fall(0); r.run(1, () => ({})); expect(r.b.gun.drawn).toBe(false);
});

/** What one shotgun shell does to a dummy so far away. */
const blast = (away: number, c = .5) => { const r = range(c, -1, [RANGE.from - away]); r.b.gun = r.b.guns[2]; r.run(1.4, t => ({ shoot: once(t, .9) })); return { r, hurt: 100 - r.q.health }; };
it('the shotgun: one shell puts him down up close, and hardly scratches him far away', () => {
  const [near, some, far] = [2.5, 10, 18].map(d => blast(d)); expect(near.r.q.dead).toBe(true); expect(near.r.fight.last!.damage, 'all its pellets together').toBeGreaterThan(80); expect(some.r.q.dead).toBe(false); expect(some.hurt).toBeGreaterThan(20); expect(far.hurt).toBeLessThan(some.hurt * .7); expect(far.hurt).toBeLessThan(35); expect(far.r.q.state).toBe('up');
});
it.each([[0, .85], [1, .42]])('he pumps it with the hand under the barrel after every shot (mastery %s)', (c, takes) => {
  const r = range(c); r.b.gun = r.b.guns[2]; r.run(1, () => ({ pointing: true, aim: { x: -1, y: 1 } })); let [min, max] = [9, 0], grip = 0;
  r.run(5, () => ({ shoot: r.shots.length < 4, aim: { x: -1, y: 1 } }), () => { const p = r.b.pose, g = r.b.gun; if (r.shots.length > 3 || !r.shots.length || g.loading !== null) return; const d = Math.hypot(p.hands[1].x - p.hands[0].x, p.hands[1].y - p.hands[0].y); min = Math.min(min, d); max = Math.max(max, d); grip = Math.max(grip, Math.hypot(p.hands[0].x - g.grip.x, p.hands[0].y - g.grip.y)); });
  expect(max - min).toBeGreaterThan(.08); expect(grip, 'the other hand stays').toBeLessThan(.001); const gaps = r.shots.slice(1).map((s, i) => s.t - r.shots[i].t); expect(Math.min(...gaps)).toBeGreaterThan(takes); expect(Math.max(...gaps)).toBeLessThan(takes + .2);
});
it('the shotgun is loaded shell by shell, and he stops to shoot', () => {
  const r = range(1); r.b.gun = r.b.guns[2]; r.run(9, () => ({ shoot: r.shots.length < SHOTGUN.rounds, aim: { x: -1, y: 1 } })); expect(r.shots).toHaveLength(SHOTGUN.rounds); expect(r.b.gun.rounds).toBe(SHOTGUN.rounds);
  const q = range(1); q.b.gun = q.b.guns[2]; q.run(9, () => ({ shoot: q.shots.length < SHOTGUN.rounds || q.b.gun.rounds === 2, aim: { x: -1, y: 1 } })); expect(q.shots.length).toBeGreaterThan(SHOTGUN.rounds);
});

const ak = (c: number, foes?: number[]) => { const r = range(c, -1, foes); r.b.gun = r.b.guns[3]; return r; };
it('the AK-47 fires for as long as the trigger is held, and not a round more', () => {
  const r = ak(1); r.run(1.6, t => ({ pointing: t < 1.5, shoot: once(t, 1.5), aim: { x: -1, y: 1 } })); const n = r.shots.length; expect(n).toBeGreaterThan(9); expect(n).toBeLessThan(15); expect(Math.max(...r.shots.map(s => s.t))).toBeLessThan(1.5); r.run(1, () => ({})); expect(r.shots).toHaveLength(n);
  const gaps = r.shots.slice(1).map((s, i) => s.t - r.shots[i].t); expect(Math.max(...gaps)).toBeLessThan(.12); expect(Math.min(...gaps)).toBeGreaterThan(.09);
});
it('a quick tap of it is one shot', () => { const r = ak(.5); r.run(1.5, t => ({ pointing: t > .3 && t < .35, shoot: once(t, .35) })); expect(r.shots).toHaveLength(1); r.run(1, t => ({ pointing: t > 1.8 && t < 1.85, shoot: once(t, 1.85) })); expect(r.shots).toHaveLength(2); });
it('its muzzle climbs in a beginner\'s hands, a master holds it down', () => {
  const climb = (c: number) => { const r = ak(c, []); r.run(2, () => ({ pointing: true, aim: { x: -1, y: 0 } })); return r.shots.slice(5).reduce((s, q) => s + q.y, 0) / (r.shots.length - 5); }; expect(climb(0)).toBeGreaterThan(.12); expect(climb(0)).toBeLessThan(.4); expect(Math.abs(climb(1))).toBeLessThan(.05);
});
it('empties 30 rounds, takes another magazine and goes on while the trigger is held', () => {
  const r = ak(1, []); r.run(7, () => ({ pointing: true, aim: { x: -1, y: 0 } })); expect(r.shots.length).toBeGreaterThan(AK47.rounds + 5); const gap = Math.max(...r.shots.slice(1).map((s, i) => s.t - r.shots[i].t)); expect(gap).toBeGreaterThan(1.4); expect(gap).toBeLessThan(1.9);
  const q = ak(1); q.run(1.5, () => ({ pointing: true })); expect(q.q.dead).toBe(true);
});

it.each([[0, 1], [0, 0], [1, 1], [2, 1], [3, 1], [3, 0]])('not aiming, the pistol swings with his arm and a long gun is carried before the chest with both hands (gun %s, run %s)', (n, run) => {
  const r = range(.5, -1, []); r.b.gun = r.b.guns[n]; r.run(.7, t => ({ move: -1, run, pointing: t < .5, shoot: once(t, .5), aim: { x: -1, y: 0 } })); expect(r.b.gun.carried, 'still aiming').toBe(0);
  r.run(4, () => ({ move: -1, run }), () => {}); r.b.gun.ready(); r.run(1, () => ({ move: -1, run })); let [near, far, low, high] = [9, -9, 9, -9], off = 0, other = 0; const { fore } = r.b.gun.kind;
  r.run(1, () => ({ move: -1, run }), () => { const p = r.b.pose, g = r.b.gun, x = (p.hands[0].x - p.shoulders[0].x) * r.b.facing; expect(g.carried).toBe(1); near = Math.min(near, x); far = Math.max(far, x); low = Math.min(low, g.tilt); high = Math.max(high, g.tilt); off = Math.max(off, Math.hypot(g.grip.x - p.hands[0].x, g.grip.y - p.hands[0].y)); const d = g.dir(r.b.facing); other = Math.max(other, Math.hypot(p.hands[1].x - g.grip.x - d.x * fore.out, p.hands[1].y - g.grip.y - d.y * fore.out)); });
  if (n) { expect(far - near, 'close to the chest').toBeLessThan(.08); expect(high - low, 'it rocks a little').toBeGreaterThan(.02); expect(high - low).toBeLessThan(.25); expect(other, 'the other hand on it').toBeLessThan(.05); if (run) expect(Math.abs((high + low) / 2), 'about level').toBeLessThan(.2); else expect(high, 'pointing down').toBeLessThan(-.35); }
  else { expect(far - near, 'the arm swings').toBeGreaterThan(.25); expect(high - low, 'and the gun turns with it').toBeGreaterThan(.3); } expect(off).toBeLessThan(.001);
  const before = r.shots.length; r.run(.6, t => ({ move: -1, run, pointing: true, shoot: once(t, 7), aim: { x: -1, y: 0 } })); expect(r.shots.length, 'and up it comes to shoot').toBeGreaterThan(before); expect(Math.abs(r.shots[before].y)).toBeLessThan(.2);
});

it('he keeps it while he runs, jumps, crouches and dashes', () => {
  const r = range(.7, 1, []); r.b.gun = r.b.guns[3]; r.b.gun.ready(); r.run(1, () => ({ move: 1, run: 1 })); let least = 1; r.run(6, t => ({ move: 1, run: t < 2.6 || t > 5 ? 1 : 0, jump: once(t, 1.5), crouch: t > 3.7 && t < 5, forth: once(t, 6) }), () => { least = Math.min(least, r.b.gun.out); }); expect(least).toBe(1); expect(r.p.state).toBe('up');
});
it('for the hook he needs his hands: it goes away and stays there', () => {
  const r = range(.8, 1, []); r.b.gun = r.b.guns[1]; r.b.gun.ready(); r.run(1, () => ({})); expect(r.b.gun.out).toBe(1);
  r.run(1, t => ({ aiming: t < 1.5 })); expect(r.b.gun.drawn).toBe(false); r.run(3, () => ({})); expect(r.b.gun.drawn).toBe(false); expect(r.b.gun.raised).toBe(false);
});
it('holstered while he loads, he goes on with it when it is out again', () => {
  const r = range(1, -1, []); r.b.gun = r.b.guns[3]; r.b.gun.rounds = 1; r.run(1, t => ({ pointing: t < .6 })); expect(r.b.gun.loading).not.toBeNull(); r.run(1, t => ({ stow: once(t, 1.05) })); expect(r.b.gun.drawn).toBe(false); expect(r.b.gun.rounds).toBe(0); r.run(3, t => ({ stow: once(t, 2.1) })); expect(r.b.gun.rounds).toBe(AK47.rounds);
});

it.each([1, 3])('the muzzle stays off the ground up and down the hills (gun %s)', n => {
  for (const [x, way] of [[0, 1], [40, 1], [40, -1]] as const) {
    const p = new Puppet(course, x, [], SLABS), b = p.brain; b.control = .5; b.place(x, way, .95); b.gun = b.guns[n]; b.gun.ready(); let deep = -9;
    for (let k = 0; k < 6 / DT; k++) { Object.assign(b.input, IDLE, { move: way, run: 1 }); p.step(DT); if (b.gun.out < 1 || !b.grounded) continue; const m = b.gun.muzzle(b.facing); deep = Math.max(deep, course(m.x) - m.y); } expect(deep).toBeLessThan(0);
  }
});

it.each([['a flip', { move: 0, run: 0 }, { flip: true }], ['a roll', { move: 1, run: 1 }, { crouch: true }]] as const)('after %s he draws it again by himself, unless told to holster it', (_, goes, does) => {
  for (const told of [false, true]) {
    const r = range(1, 1, []); r.b.gun = r.b.guns[3]; r.b.gun.ready(); r.run(1.5, () => goes); expect(r.b.gun.out).toBe(1); let least = 1;
    r.run(4, t => ({ ...goes, ...(once(t, 1.6) ? does : {}), stow: told && once(t, 1.9) }), () => { least = Math.min(least, r.b.gun.out); }); expect(least, 'his hands were free for it').toBe(0); expect(r.b.gun.out).toBe(told ? 0 : 1); expect(r.b.armed).toBe(!told); expect(r.b.gun.base).toBe(AK47);
  }
});

it('what he does not hold lies on his back, against his trunk, however he moves', () => {
  const r = range(.7, 1, []); let off = 0, sunk = 9; r.run(6, t => ({ move: t < 4 ? 1 : 0, run: t > 1 ? 1 : 0, jump: once(t, 2), crouch: t > 4.4 }), () => {
    const p = r.b.pose, f = p.facing, [a, , , b] = p.spine, l = Math.hypot(b.x - a.x, b.y - a.y), x = (b.x - a.x) / l, y = (b.y - a.y) / l;
    for (const g of r.b.guns.slice(1)) { const s = g.stowed(p), c = Math.cos(s.tilt), n = Math.sin(s.tilt); for (const along of [-.2, 0, .25]) { const q = { x: s.at.x + (c * along - n * g.kind.muzzle.up) * f - a.x, y: s.at.y + n * along + c * g.kind.muzzle.up - a.y }, behind = -(q.x * y - q.y * x) * f; off = Math.max(off, behind); sunk = Math.min(sunk, behind); } }
  }); expect(off, 'no gap: the back is .1 from the middle').toBeLessThan(.2); expect(sunk, 'but behind him').toBeGreaterThan(.05);
});
it('aiming with one button and shooting with the other: the automatic keeps quiet until the trigger is pulled, and stops with it', () => {
  const r = range(1); r.b.gun = r.b.guns[3]; const aim = { x: -1, y: 1 };
  r.run(1.5, () => ({ pointing: true, pulling: false, aim })); expect(r.shots).toHaveLength(0); expect(r.b.gun.tilt).toBeCloseTo(Math.PI / 4, 1);
  r.run(1, t => ({ pointing: true, pulling: true, shoot: once(t, 1.5), aim })); const n = r.shots.length; expect(n).toBeGreaterThan(5);
  r.run(1, () => ({ pointing: true, pulling: false, aim })); expect(r.shots.length - n).toBeLessThan(2); expect(r.b.gun.raised).toBe(true);
});
it('to use his fists he puts the gun away at once, and it stays away', () => { const r = range(1); r.run(1, () => ({ pointing: true, aim: { x: -1, y: 0 } })); expect(r.b.armed).toBe(true); r.run(1, t => ({ unarm: once(t, 1.1) })); expect(r.b.armed || r.b.gun.drawn).toBe(false); });
