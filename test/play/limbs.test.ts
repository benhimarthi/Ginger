import { describe, expect, it } from 'vitest';
import { TEARS, Wounds } from '../../src/domain/wounds';
import { LADDERS } from '../../src/domain/ladder';
import { course, ROPES, SLABS, surface } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, flat = () => 0, run = (p: Puppet, seconds: number, each: (t: number) => void = () => {}) => { for (let t = 0; t < seconds; t += DT) { each(t); p.step(DT); } };
const gone = (p: Puppet) => p.torn.filter(Boolean).length;
/** Lose these limbs, the honest way: hurt them until one blast is enough. */
function maimed(limbs: number[], x = 0, ground = flat as (x: number) => number, control = .5) {
  const p = new Puppet(ground, x), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, 1, .95); run(p, .4);
  for (const l of limbs) { p.wounds.of[l] = TEARS - 1; p.blast({ x: b.x - 1.4, y: ground(b.x) + .3 }, .7); p.wounds.of.forEach((_, i) => { if (!p.torn[i]) p.wounds.of[i] = 0; }); run(p, 7); }
  expect(limbs.every(l => p.torn[l])).toBe(true); expect(gone(p)).toBe(limbs.length); expect(p.state).toBe('up'); return p;
}

describe('damage to each limb', () => {
  const p = [{ x: 1, y: .4 }, { x: 1.4, y: .4 }, { x: 1, y: 1.2 }, { x: 1.4, y: 1.2 }];
  it('adds up, more on the limbs nearer to the blast', () => { const w = new Wounds(); for (let i = 0; i < 3; i++) w.blast(flat, { x: -1, y: .1 }, p, .6); expect(w.of[0]).toBeGreaterThan(w.of[1]); expect(w.of[0]).toBeGreaterThan(w.of[2]); expect(w.of[3]).toBeGreaterThan(0); });
  it('one limb at a time comes off, and a lost one takes no more', () => {
    const w = new Wounds(), left = [...p] as ((typeof p)[0] | null)[]; const order: number[] = [];
    for (let i = 0; i < 30 && order.length < 4; i++) { const l = w.blast(flat, { x: 0, y: .1 }, left, 1); if (l >= 0) { order.push(l); left[l] = null; } }
    expect([...order].sort()).toEqual([0, 1, 2, 3]);
  });
  it('hits by hand hurt, but never tear', () => { const w = new Wounds(); for (let i = 0; i < 99; i++) w.knock(1, 200); expect(w.of[1]).toBeLessThan(TEARS); });
});
describe('losing a limb to grenades', () => {
  const count = (d: number, size: number, control = 0) => { const p = new Puppet(flat, 0); p.brain.control = control; run(p, .3); let n = 0; while (!gone(p) && n < 40) { n++; p.blast({ x: p.brain.x + d * p.brain.facing, y: .1 }, size); run(p, 6); } return { n, p }; };
  it('an unhurt body survives an ordinary one, and loses a limb after a few', () => { const { n, p } = count(1.2, 1); expect(n).toBeGreaterThan(1); expect(n).toBeLessThan(6); expect(gone(p)).toBe(1); });
  it('a huge one right beside it takes one off at once', () => expect(count(.4, 2).n).toBe(1));
  it('far away it takes many more, and skill saves limbs', () => { expect(count(2.6, 1).n).toBeGreaterThan(count(1.2, 1).n); expect(count(1.2, 1, 1).n).toBeGreaterThan(count(1.2, 1).n); });
  it('the blast says what was lost, the limb flies off, and stays lying there', () => {
    const p = new Puppet(flat, 0); run(p, .3); p.wounds.of[0] = 99; p.blast({ x: -1, y: .1 }); expect(p.blasted!.lost).toBe('leg'); expect(p.state).toBe('down'); run(p, 7);
    const q = p.pose(), foot = { ...q.ankles[0] }; expect(Math.hypot(q.hips[0].x - q.pelvis.x, q.hips[0].y - q.pelvis.y)).toBeGreaterThan(.4); expect(foot.y).toBeGreaterThan(-.02); expect(foot.y).toBeLessThan(.25);
    run(p, 2, () => { p.brain.input.move = 1; }); const z = p.pose(); expect(Math.abs(z.ankles[0].x - foot.x)).toBeLessThan(.1); expect(Math.hypot(z.knees[0].x - z.hips[0].x, z.knees[0].y - z.hips[0].y)).toBeCloseTo(.45, 1);
  });
});
describe('getting about without it', () => {
  it('one arm: gets up, walks, runs and jumps', () => { const p = maimed([2]), x = p.brain.x; run(p, 4, t => { Object.assign(p.brain.input, { move: 1, run: 1 }); if (Math.abs(t - 2) < DT / 2) p.brain.input.jump = true; }); expect(p.brain.x - x).toBeGreaterThan(8); expect(p.state).toBe('up'); });
  for (const leg of [0, 1]) it(`leg ${leg} gone: hops on the other, both ways, and stands still on it`, () => {
    const p = maimed([leg]), b = p.brain; let x = b.x, hops = 0, air = false, gap = 0; run(p, 1); expect(Math.abs(b.x - x)).toBeLessThan(.1); expect(b.pose.pelvis.y).toBeGreaterThan(.8); x = b.x;
    run(p, 4, () => { b.input.move = 1; if (!b.grounded && !air) hops++; air = !b.grounded; const q = p.pose(); gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y)); });
    expect(b.x - x).toBeGreaterThan(2.5); expect(b.x - x).toBeLessThan(6); expect(hops).toBeGreaterThan(5); expect(gap).toBeLessThan(.1); x = b.x;
    run(p, 3, () => { b.input.move = -1; b.input.run = 1; }); expect(b.x).toBeLessThan(x - 2.5); expect(b.facing).toBe(-1); expect(p.state).toBe('up');
  });
  it('jumping on one leg goes higher than a hop', () => { const p = maimed([0]), b = p.brain; let high = 0; run(p, 2, t => { if (Math.abs(t - .3) < DT / 2) b.input.jump = true; high = Math.max(high, p.pose().pelvis.y); }); expect(high).toBeGreaterThan(1.25); expect(p.state).toBe('up'); });
  it('up and down the stairs on one leg, and stopped by a wall', () => {
    const p = maimed([1], 0, course), b = p.brain; run(p, 11, () => { b.input.move = 1; }); expect(b.x).toBeGreaterThan(9); expect(p.state).toBe('up');
    const q = maimed([1], -73, course), c = q.brain; run(q, 8, () => { c.input.move = -1; c.input.run = 1; }); expect(c.x).toBeGreaterThan(-75.9); expect(c.x).toBeLessThan(-75);
  });
  it('a long drop is too much for one leg', () => { const g = (x: number) => (x < 1.5 ? 2.6 : 0), p = maimed([0], -4, g, 0), seen = new Set<string>(); run(p, 9, () => { p.brain.input.move = 1; seen.add(p.state); }); expect(p.brain.x).toBeGreaterThan(1.5); expect(seen.has('down')).toBe(true); });
  it('both legs gone: crawls, faster with two arms than with one, and barely at all without', () => {
    const far = [[0, 1], [0, 1, 2], [0, 1, 2, 3]].map(l => { const p = maimed(l), b = p.brain, x = b.x, d = b.facing; run(p, 6, () => { b.input.move = d; expect(b.pose.pelvis.y).toBeLessThan(.3); }); expect(b.crawling).toBe(true); expect(p.state).toBe('up'); return (b.x - x) * d; });
    expect(far[0]).toBeGreaterThan(far[1] * 1.2); expect(far[1]).toBeGreaterThan(far[2] * 1.5); expect(far[2]).toBeGreaterThan(.2);
  });
  it('without arms it does not climb a ladder', () => {
    const p = new Puppet(course, -75, [], [], LADDERS), b = p.brain; b.place(-75, -1, .95); b.missing[2] = b.missing[3] = true; run(p, 3, () => { b.input.up = true; b.input.move = -1; }); expect(b.laddering).toBe(false);
  });
});
it('mending puts every limb back on, and it runs again', () => {
  const p = maimed([0, 1, 2]), b = p.brain; p.mend(); expect(gone(p)).toBe(0); expect(p.wounds.of).toEqual([0, 0, 0, 0]); run(p, 1); const x = b.x, q = p.pose(); expect(q.pelvis.y).toBeGreaterThan(.85); expect(q.torn).toBeUndefined();
  for (const i of [0, 1]) expect(Math.hypot(q.hips[i].x - q.pelvis.x, q.hips[i].y - q.pelvis.y)).toBeLessThan(.12);
  run(p, 3, () => { Object.assign(b.input, { move: 1, run: 1 }); }); expect(b.x - x).toBeGreaterThan(6); expect(p.state).toBe('up');
});
for (const seed of [3, 8]) it(`grenades and buttons at random all over the course: nothing breaks, ${seed}`, { timeout: 60000 }, () => {
  let s = seed * 7919; const R = () => (s = s * 16807 % 2147483647) / 2147483647; const p = new Puppet(course, 40, ROPES, SLABS, LADDERS), b = p.brain; b.agility = 1.6; let most = 0, split = 0;
  run(p, 60, t => {
    if (Math.round(t / DT) % 1200 === 0) { if (t && R() < .5) p.mend(); }
    if (R() < .012) { b.control = R(); Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), sprint: +(R() < .2), crouch: R() < .15, up: R() < .2, jump: R() < .3, flip: R() < .1, forth: R() < .05, back: R() < .05 }); }
    if (R() < .004) p.blast({ x: b.x + R() * 4 - 2, y: surface(course, SLABS, b.x, b.pose.pelvis.y) + .2 }, .5 + R());
    const q = p.pose(); for (const v of [q.pelvis, q.head, ...q.hands, ...q.ankles, ...q.hips]) { expect(Number.isFinite(v.x + v.y)).toBe(true); expect(v.y).toBeGreaterThan(-.4); expect(v.y).toBeLessThan(40); }
    most = Math.max(most, gone(p)); split = Math.max(split, ...p.probe().map(c => c.split));
  });
  expect(most).toBeGreaterThan(0); expect(split).toBeLessThan(2);
});
