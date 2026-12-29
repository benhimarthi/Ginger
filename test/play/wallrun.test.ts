import { describe, expect, it } from 'vitest';
import { CHASMS, course, PANELS } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
/** At a pit, jumping this far before it and kicking off the wall after so long. */
function go(n: number, input: object, { before = 1, kick = 1, control = .5, way = 1 as 1 | -1, wall = true, stop = 9, seconds = 7, weight = 1, jumps = true } = {}) {
  const c = CHASMS[n], near = way > 0 ? c.from : c.to, far = way > 0 ? c.to : c.from, p = new Puppet(course, near - way * 6, [], [], [], [], wall ? PANELS : []), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = weight; b.place(b.x, way, .9);
  let on = 0, runs = 0, was = false, jumped = !jumps, kicked = false, slip = 0, steps = 0, metres = 0, lag = 0; const states = new Set<string>(), held: ({ x: number; y: number } | null)[] = [null, null];
  for (let k = 0; k < seconds / DT; k++) {
    Object.assign(b.input, { move: on > stop ? 0 : way, ...input }); if (!jumped && (near - b.x) * way < before) jumped = b.input.jump = true; if (on > kick && !kicked) kicked = b.input.jump = true;
    const x = b.x; p.step(DT); states.add(p.state); if (b.wallRunning && !was) runs++; was = b.wallRunning;
    if (b.wallRunning) { on += DT; metres += Math.abs(b.x - x); lag = Math.max(lag, Math.hypot(p.pose().pelvis.x - b.pose.pelvis.x, p.pose().pelvis.y - b.pose.pelvis.y)); b.feet.forEach((q, i) => { const a = b.pose.ankles[i]; if (q.mode === 'plant') { if (held[i]) slip = Math.max(slip, Math.hypot(a.x - held[i]!.x, a.y - held[i]!.y)); else { steps++; held[i] = { ...a }; } } else held[i] = null; }); }
  }
  return { b, p, on, runs, metres, slip, steps, lag, states: [...states], past: (b.x - far) * way };
}
describe('running along a wall', () => {
  for (const way of [1, -1] as const) for (const [name, n, input, before] of [['run', 0, { run: 1 }, 1], ['sprint', 1, { run: 1, sprint: 1 }, 1.6]] as const)
    it(`${name}, to the ${way > 0 ? 'right' : 'left'}: along it, a kick, and over`, () => { const r = go(n, input, { before, way }); expect(r.runs).toBe(1); expect(r.past).toBeGreaterThan(1); expect(r.steps).toBeGreaterThan(2); expect(r.slip).toBeLessThan(.06); expect(r.lag).toBeLessThan(.05); expect(r.states).toEqual(['up']); });
  it('without the wall the pit is too wide', () => { for (const [n, input] of [[0, { run: 1 }], [1, { run: 1, sprint: 1 }]] as const) { const r = go(n, input, { wall: false }); expect(r.runs).toBe(0); expect(r.past).toBeLessThan(0); } });
  it('the grip lasts longer with mastery, and shorter with weight', () => {
    const t = (o: object) => go(1, { run: 1 }, { kick: 99, ...o }).on; expect(t({ control: 0 })).toBeLessThan(1); expect(t({ control: 1 })).toBeGreaterThan(t({ control: 0 }) + .5); expect(t({ weight: 1.8 })).toBeLessThan(t({}) - .2);
  });
  it('walking, or walking off the edge, he does not get onto it', () => { expect(go(0, {}, { before: .3 }).runs).toBe(0); expect(go(0, { run: 1 }, { jumps: false }).runs).toBe(0); });
  it('letting go of the stick does not drop him', () => { const all = go(0, { run: 1 }, { kick: 99 }).on; expect(go(0, { run: 1 }, { kick: 99, stop: .3 }).on).toBeCloseTo(all, 1); });
  it('whatever the moment and the speed, nothing breaks', () => {
    for (let k = 0; k < 24; k++) { const r = go(k % 2, k % 3 ? { run: 1 } : { run: 1, sprint: 1 }, { before: .2 + k * .09, kick: .2 + (k * 7 % 11) * .12, control: k / 23, way: k % 4 < 2 ? 1 : -1, seconds: 10 }); expect(Number.isFinite(r.b.x)).toBe(true); expect(r.b.wallRunning).toBe(false); expect(r.p.health).toBeGreaterThan(50); expect(r.p.state).toBe('up'); }
  }, 60000);
  it('hit hard on the wall he falls off it', () => {
    const p = new Puppet(course, CHASMS[0].from - 6, [], [], [], [], PANELS), b = p.brain; b.agility = 1.6; b.place(b.x, 1, .9); let done = false;
    for (let k = 0; k < 900; k++) { Object.assign(b.input, { move: 1, run: 1 }); if (Math.abs(CHASMS[0].from - 1 - b.x) < .02) b.input.jump = true; if (b.wallRunning && b.x > CHASMS[0].from + 2 && !done) { done = true; p.blast({ x: b.x + .5, y: b.pose.pelvis.y }, 1); expect(p.state).toBe('down'); expect(b.wallRunning).toBe(false); } p.step(DT); }
    expect(done).toBe(true);
  });
});
