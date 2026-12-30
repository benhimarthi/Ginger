import { expect, it } from 'vitest';
import { FOREGRIP, SILENCER } from '../../src/domain/body/attachments';
import { AK47, CARBINE } from '../../src/domain/body/gun';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, RANGE, SLABS } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { LIMB } from '../../src/physics/parts';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, ...w: number[]) => w.some(q => Math.abs(t - q) < DT / 2);
function range(control = 1, n = 0, foe = true) {
  const p = new Puppet(course, RANGE.from, [], SLABS), b = p.brain; b.control = control; b.gun = b.guns[n]; b.place(RANGE.from, -1, .95); const x = RANGE.foes[0], q = new Puppet(course, x, [], SLABS); q.brain.place(x, 1, .95);
  const d = new Decks(course, SLABS, GAPS), fight = new Fight(o => d.inside(o), foe ? [p, q] : [p], [{ x, way: 1 }]), shots: { t: number; tracer: boolean }[] = []; let t = 0;
  const run = (secs: number, act: (t: number) => Partial<Commands>, each?: () => void) => { for (let k = 0; k < secs / DT; k++, t += DT) { Object.assign(b.input, IDLE, act(t)); fight.look(); p.step(DT); if (b.gun.fired) shots.push({ t, tracer: !!b.gun.fired.tracer }); fight.step(DT); each?.(); } };
  return { p, b, q, fight, run, shots };
}
const up = { x: -1, y: 1 };
it('three at a time, or one: held he only aims, letting go fires', () => {
  const r = range(1, 3, false), g = r.b.gun; g.change(); expect(g.mode).toBe('burst'); r.run(1, () => ({ pointing: true, aim: up })); expect(r.shots).toHaveLength(0); r.run(1.5, t => ({ shoot: once(t, 1.05), aim: up })); expect(r.shots).toHaveLength(3); expect(r.shots[2].t - r.shots[0].t).toBeLessThan(.3);
  g.change(); expect(g.mode).toBe('single'); r.run(1.5, t => ({ shoot: once(t, 2.8), aim: up })); expect(r.shots).toHaveLength(4); g.change(); expect(g.mode).toBe('auto');
});
it('a burst stops when nothing is left', () => { const r = range(1, 3, false), g = r.b.gun; g.change(); g.rounds = 2; r.run(4, t => ({ shoot: once(t, .3), aim: up })); expect(r.shots).toHaveLength(2); expect(g.rounds).toBe(AK47.rounds); });
it('one in three can be seen all the way, and the last ones', () => { const r = range(1, 3, false); r.run(3.6, () => ({ pointing: true, aim: up })); const n = r.shots.slice(0, 30).map(s => s.tracer); expect(n.slice(0, 24).filter(Boolean)).toHaveLength(8); expect(n.slice(-4)).toEqual([true, true, true, true]); });
it('hot it jams, he clears it by himself and goes on, one round poorer; cold it never does', () => {
  let cold = 0, jams = 0; for (let n = 0; n < 8; n++) {
    const r = range(0, 3, false), g = r.b.gun; let s = n * 977 + 5; r.b.luck = s; let was: number | null = null, left = 0, long = 0; g.heat = .8;
    r.run(6, () => ({ pointing: true, aim: up }), () => { const again = was !== null && g.stuck !== null && g.stuck < was; if (was !== null && (g.stuck === null || again)) { expect(g.rounds).toBe(left - 1 - +!!g.fired); expect(long).toBeGreaterThan(1.5); expect(long).toBeLessThan(2.2); } if (g.stuck !== null) { if (was === null || again) { jams++; left = g.rounds; long = 0; } else expect(g.fired).toBeNull(); long += DT; } was = g.stuck; });
    const c = range(0, 3, false); c.b.luck = s; c.run(2, () => ({ pointing: true, aim: up }), () => { cold += +(c.b.gun.stuck !== null); }); expect(r.shots.length).toBeGreaterThan(8);
  }
  expect(jams).toBeGreaterThan(3); expect(cold).toBe(0);
});
it('it cools down', () => { const r = range(1, 3, false); r.run(2, () => ({ pointing: true, aim: up })); const h = r.b.gun.heat; expect(h).toBeGreaterThan(.3); r.run(12, () => ({})); expect(r.b.gun.heat).toBe(0); });
it('the bullet leaves the silencer at its end; both hands keep hold of the front grip', () => {
  const r = range(1, 3, false), g = r.b.gun, gap = () => Math.hypot(g.muzzle(-1).x - g.grip.x, g.muzzle(-1).y - g.grip.y); r.run(1, () => ({ pointing: true, aim: { x: -1, y: 0 } })); const bare = gap(); g.attach(SILENCER); g.attach(FOREGRIP); r.run(.5, () => ({ aim: { x: -1, y: 0 } })); expect(gap() - bare).toBeCloseTo(.17, 1);
  const far = r.b.pose.hands[1]; expect(Math.hypot(far.x - g.grip.x, far.y - g.grip.y)).toBeCloseTo(.24, 1);
});
const hit = (y: number, n = 0) => { const r = range(1, n); r.run(.55, t => ({ pointing: t < .4, shoot: once(t, .4), aim: { x: -6.3, y } })); return r; };
it('hit in the belly he bends over and holds it, then stands up again', () => {
  const r = range(1); r.run(.3, () => ({})); r.q.shot(2, r.q.centre(2), { x: -1, y: 0 }, 1); const lean = () => { const p = r.q.pose(); return p.spine[3].x - p.pelvis.x; }; let most = 0, near = 9, t = 0; r.run(1.6, () => ({}), () => { t += DT; most = Math.max(most, lean()); if (t > .5) near = Math.min(near, Math.hypot(r.q.pose().hands[0].x - r.q.centre(2).x, r.q.pose().hands[0].y - r.q.centre(2).y)); });
  expect(most).toBeGreaterThan(.12); expect(near).toBeLessThan(.3); expect(r.q.state).toBe('up'); r.run(5, () => ({})); expect(r.q.aches).toBe(false); expect(lean()).toBeLessThan(.08); expect(r.fight.resting(r.q)).toBe(true);
});
it('hit in the leg he goes down on one knee and gets up again', () => {
  const r = hit(-1.04); const high = r.q.pose().pelvis.y; let low = 9; r.run(1.6, () => ({}), () => { low = Math.min(low, r.q.pose().pelvis.y); }); expect(low).toBeLessThan(high - .25); expect(r.q.state).toBe('up'); r.run(5, () => ({})); expect(r.q.pose().pelvis.y).toBeGreaterThan(high - .06);
});
it('hit in the arm it hangs without strength, the other hand holds it, and it comes back', () => {
  const r = range(1); r.run(.2, () => ({})); r.q.shot(LIMB(0) + 4, r.q.centre(LIMB(0) + 4), { x: -1, y: 0 }, 1); r.run(1, () => ({})); expect(r.q.state).toBe('up'); expect(r.q.strength[LIMB(0) + 3]).toBeLessThan(.5); const p = r.q.pose(); expect(p.hands[0].y, 'it hangs').toBeLessThan(p.elbows[0].y - .1); const c = r.q.centre(LIMB(0) + 3); expect(Math.hypot(p.hands[1].x - c.x, p.hands[1].y - c.y)).toBeLessThan(.3);
  r.run(5, () => ({})); expect(r.q.strength[LIMB(0) + 3]).toBe(1); expect(r.q.aches).toBe(false);
});
it('the carbine still goes with everything that fits on it', () => { const r = range(1, 1); r.b.gun.attach(SILENCER); r.run(1.5, t => ({ shoot: once(t, 1) })); expect(r.shots).toHaveLength(1); expect(r.q.health).toBeLessThan(100); expect(r.b.gun.kind.power).toBeLessThan(CARBINE.power); });
