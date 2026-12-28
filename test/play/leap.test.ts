import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course, ROOFS } from '../../src/domain/terrain';

const DT = 1 / 120;
interface Sample { t: number; s: number; q: ReturnType<Puppet['pose']> }
/** Runs left over the roofs and presses jump `before` metres from the edge of roof `n`. */
function leap(n: number, input: object, before: number, { ground = course as (x: number) => number, edge = ROOFS[n].to, far = ROOFS[n + 1]?.from ?? 0, control = 0, hold = 0, stop = false } = {}) {
  const p = new Puppet(ground, edge + 8.5), b = p.brain; b.agility = 1.6; b.control = control; b.place(b.x, -1, .9); Object.assign(b.input, { move: -1, ...input });
  for (let t = 0; t < 5 && b.x > edge + before; t += DT) p.step(DT);
  b.input.jump = true; const states = new Set<string>(), air: Sample[] = []; let off = 0, stood = false, down = 0, low = 9, gap = 0, cut = 0, leaps = 0, was = true, push = 9;
  for (let t = 0; t < 2.4; t += DT) {
    b.input.charge = t < hold; const feet = b.feet.map(f => f.x), modes = b.feet.map(f => f.mode); p.step(DT); const q = p.pose(); states.add(p.state);
    if (!b.grounded && was) { leaps++; off = t; push = Math.min(...feet.map(x => x - edge)); stood = b.feet.some((_, i) => modes[i] === 'plant'); } if (b.grounded && !was) { down = t; if (stop) b.input.move = 0; } was = b.grounded;
    if (!b.grounded && !down) air.push({ t: t - off, s: 0, q });
    if (down) low = Math.min(low, q.pelvis.y - ground(q.pelvis.x));
    gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
    if (!b.grounded) for (const v of [q.head, ...q.knees, ...q.hands]) cut = Math.max(cut, ground(v.x) - v.y);
  }
  air.forEach(a => a.s = a.t / (down - off));
  return { p, b, states: [...states], air, low, gap, cut, leaps, push, stood, feet: air.at(-1)?.q.ankles.map(a => far - a.x) ?? [], past: far - b.x, at: (s: number) => air.reduce((a, z) => Math.abs(z.s - s) < Math.abs(a.s - s) ? z : a).q };
}
const RUN = { run: 1 }, SPRINT = { sprint: 1 };

describe('leaping from one rooftop to the next', () => {
  for (const [n, name, input] of [[0, 'run', RUN], [0, 'sprint', SPRINT], [1, 'run', RUN], [1, 'sprint', SPRINT], [2, 'sprint', SPRINT]] as const) it(`gap ${n + 1} at a ${name}: off the edge, down on both feet just past the other one, and on, wherever jump was pressed`, () => {
    for (const lead of [.1, .15, .2, .25, .3, .4, .5, .55, .6, .7]) {
      const r = leap(n, input, lead * (input === RUN ? 3.6 : 6));
      expect(r.states).toEqual(['up']); expect(r.leaps).toBe(1); expect(r.push).toBeGreaterThan(0); if (lead > .1) { expect(r.push).toBeLessThan(.5); expect(r.stood).toBe(true); } // any later, and both feet can be off the ground already
      for (const f of r.feet) { expect(f).toBeGreaterThan(0); expect(f).toBeLessThan(.9); }
      expect(r.low).toBeGreaterThan(.5); expect(r.low).toBeLessThan(.75); expect(r.past).toBeGreaterThan(2); expect(Math.abs(r.b.vx)).toBeGreaterThan(input === RUN ? 3.4 : 5.7); expect(r.gap).toBeLessThan(.1); expect(r.cut).toBeLessThan(.04);
    }
  });
  it('the poses of the photo', () => {
    const r = leap(1, RUN, 1.5), way = -1, fore = (a: { x: number }, b: { x: number }) => (a.x - b.x) * way;
    const rise = r.at(.22); // front knee up, the other leg trailing, both arms thrown forward
    expect(Math.max(...rise.knees.map((k, i) => fore(k, rise.hips[i])))).toBeGreaterThan(.3); expect(Math.min(...rise.ankles.map(a => fore(a, rise.pelvis)))).toBeLessThan(-.35);
    for (const [i, h] of rise.hands.entries()) { expect(fore(h, rise.shoulders[i])).toBeGreaterThan(.35); expect(h.y).toBeGreaterThan(rise.shoulders[i].y - .15); }
    const top = r.at(.55); // tucked, one shin reaching out in front
    for (const [i, k] of top.knees.entries()) { expect(fore(k, top.hips[i])).toBeGreaterThan(.25); expect(top.pelvis.y - top.ankles[i].y).toBeLessThan(.65); } expect(Math.max(...top.ankles.map(a => fore(a, top.pelvis)))).toBeGreaterThan(.5);
    const land = r.at(.97); // feet together under a body leaning forward, arms back
    expect(Math.abs(land.ankles[0].x - land.ankles[1].x)).toBeLessThan(.3); expect(fore(land.head, land.pelvis)).toBeGreaterThan(.25); expect(Math.min(...land.hands.map((h, i) => fore(h, land.shoulders[i])))).toBeLessThan(-.2);
  });
  it('all the roofs in one go at a sprint', () => {
    const p = new Puppet(course, ROOFS[0].from - 1), b = p.brain; b.agility = 1.6; let low = 9; const seen = new Set<string>();
    for (let t = 0; t < 12; t += DT) { Object.assign(b.input, { move: -1, sprint: 1 }); for (const r of ROOFS.slice(0, 3)) if (Math.abs(b.x - r.to - 2.5) < .06) b.input.jump = true; p.step(DT); low = Math.min(low, b.pose.pelvis.y); seen.add(p.state); if (b.x < -132) break; }
    expect(b.x).toBeLessThan(-132); expect(low).toBeGreaterThan(1.9); expect([...seen]).toEqual(['up']);
  });
  it('holding the button does not make it run off the edge', () => { for (const hold of [.3, .8, 2]) { const r = leap(0, RUN, 2.4, { hold }); expect(r.states).toEqual(['up']); expect(r.past).toBeGreaterThan(1); } });
  it('letting go of the stick on landing stops on the roof', () => { const r = leap(0, RUN, 1.5, { stop: true }); expect(r.states).toEqual(['up']); expect(r.past).toBeGreaterThan(0); expect(r.past).toBeLessThan(3); expect(Math.abs(r.b.vx)).toBeLessThan(.1); });
  it('works to the right as well, and up to a slightly higher platform', () => {
    const p = new Puppet(x => (x < 8 ? 2 : x < 10.4 ? 0 : 2.5), 0), b = p.brain; b.agility = 1.6; Object.assign(b.input, { move: 1, run: 1 }); while (b.x < 6.5) p.step(DT); b.input.jump = true; for (let t = 0; t < 2; t += DT) p.step(DT);
    expect(p.state).toBe('up'); expect(b.x).toBeGreaterThan(11); expect(b.pose.pelvis.y).toBeGreaterThan(3);
  });
  it('too wide at a run: it falls short, and gets out of the street again', () => {
    for (const control of [0, .5]) {
      const r = leap(2, RUN, 1.5, { control }), { b, p } = r; expect(r.past).toBeLessThan(0);
      for (let t = 0; t < 14; t += DT) { b.input.move = -1; b.input.run = 0; if (Math.round(t / DT) % 60 === 0) b.input.jump = true; p.step(DT); }
      expect(p.state).toBe('up'); expect(b.x).toBeLessThan(ROOFS[3].from); expect(b.pose.pelvis.y).toBeGreaterThan(2);
    }
  });
  it('jumping early on the roof is still an ordinary jump', () => { const r = leap(0, RUN, 6, { stop: true }); expect(r.leaps).toBe(1); expect(r.b.x).toBeGreaterThan(ROOFS[0].to); expect(r.states).toEqual(['up']); });
  it('mashed all over the roofs, it never breaks', { timeout: 30000 }, () => {
    let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, -84), b = p.brain; b.agility = 1.6; b.control = .5;
    for (let k = 0; k < 60 / DT; k++) {
      if (R() < .01) Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), sprint: +(R() < .3), crouch: R() < .1, charge: R() < .2 }); if (R() < .015) b.input.jump = true; if (R() < .004) b.input.flip = true; p.step(DT);
      for (const v of p.probe()) if (!Number.isFinite(v.at.x + v.at.y) || v.at.y < Math.min(...[-.15, 0, .15].map(d => course(v.at.x + d))) - .1) throw new Error(`broken at ${b.x}`);
    }
  });
});
