import { describe, expect, it } from 'vitest';
import { TEARS, Wounds } from '../../src/domain/wounds';
import { LADDERS } from '../../src/domain/ladder';
import { course, ROPES, SLABS, surface } from '../../src/domain/terrain';
import { HEAD, LIMB } from '../../src/physics/parts';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, flat = () => 0, run = (p: Puppet, seconds: number, each: (t: number) => void = () => {}) => { for (let t = 0; t < seconds; t += DT) { each(t); p.step(DT); } };
const gone = (p: Puppet) => p.broken.size;
/** Whole limbs: near and far leg, near and far arm. */
const ROOT = [5, 10, 8, 13];
/** Lose these limbs, the honest way: hurt them until one blast is enough. */
function maimed(limbs: number[], x = 0, ground = flat as (x: number) => number, control = .5) {
  const p = new Puppet(ground, x), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, 1, .95); run(p, .4);
  for (const l of limbs.map(l => ROOT[l] ?? l)) { p.health = 100; p.wounds.of[l] = TEARS - .01; p.blast({ x: b.x - 1.4, y: ground(b.x) + .3 }, .7); p.wounds.of.forEach((_, i) => { if (!p.broken.has(i)) p.wounds.of[i] = 0; }); run(p, 7); }
  expect([...p.broken]).toEqual(limbs.map(l => ROOT[l] ?? l)); expect(p.state).toBe('up'); return p;
}

describe('damage to each part', () => {
  /** The parts of somebody standing 2 m from the blast. */
  const stand = [.95, .95, 1.1, 1.3, 1.65, .7, .3, .05, 1.2, .95, .7, .3, .05, 1.2, .95].map((y, i) => (i ? { x: i > 9 ? 2.1 : 2, y } : null));
  it('adds up, more on what is nearer, and a tough trunk feels less', () => {
    const sum = Array(15).fill(0) as number[], far = stand.map((v, i) => (v && i > 9 ? { ...v, x: 3 } : v));
    for (let k = 1; k < 60; k++) { const w = new Wounds(); w.seed = k * 7919; let last = 0; for (let i = 0; i < 2; i++) { w.blast(flat, { x: 1, y: .1 }, far, .6); expect(w.of[5]).toBeGreaterThan(last); last = w.of[5]; } w.of.forEach((v, i) => { sum[i] += v; }); }
    for (const i of [5, 6, 7, 8, 9]) expect(sum[i]).toBeGreaterThan(sum[i + 5] * 1.3); expect(sum[5]).toBeGreaterThan(sum[1] * 1.2); expect(sum[4]).toBeGreaterThan(0); expect(sum[0]).toBe(0);
  });
  it('one at a time comes off, and in the end everything has', () => {
    const w = new Wounds(), left = [...stand], order: number[] = [];
    for (let i = 0; i < 90 && order.length < 14; i++) { const l = w.blast(flat, { x: 1, y: .1 }, left, 1); expect(l.length).toBeLessThan(2); for (const k of l) { order.push(k); left[k] = null; } }
    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
  });
  it('hits by hand hurt, but never tear', () => { const w = new Wounds(); for (let i = 0; i < 99; i++) w.knock(6, 200); expect(w.of[6]).toBeLessThan(TEARS); });
});
describe('losing a limb to grenades', () => {
  const count = (d: number, size: number, control = 0) => { const p = new Puppet(flat, 0); p.brain.control = control; run(p, .3); let n = 0; while (!gone(p) && n < 40) { n++; p.health = 100; p.blast({ x: p.brain.x + d * p.brain.facing, y: .1 }, size); run(p, 6); } return { n, p }; };
  it('an unhurt body survives an ordinary one, and loses a limb after a few', () => { const { n, p } = count(1.2, 1); expect(n).toBeGreaterThan(1); expect(n).toBeLessThan(6); expect(gone(p)).toBe(1); });
  it('a huge one right beside it takes one off at once', () => expect(count(.4, 2).n).toBe(1));
  it('far away it takes many more, and skill saves limbs', () => { expect(count(2.6, 1).n).toBeGreaterThan(count(1.2, 1).n); expect(count(1.2, 1, 1).n).toBeGreaterThan(count(1.2, 1).n); });
  it('the blast says what was lost, the limb flies off, and stays lying there', () => {
    const p = new Puppet(flat, 0); run(p, .3); p.wounds.of[5] = 99.9; p.blast({ x: -1, y: .1 }); expect(p.blasted!.lost).toBe('near thigh'); expect(p.state).toBe('down'); run(p, 7);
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
  const p = maimed([0, 1, 2]), b = p.brain; p.mend(); expect(gone(p)).toBe(0); expect(p.wounds.of.every(w => w === 0)).toBe(true); run(p, 1); const x = b.x, q = p.pose(); expect(q.pelvis.y).toBeGreaterThan(.85); expect(q.torn).toBeUndefined();
  for (const i of [0, 1]) expect(Math.hypot(q.hips[i].x - q.pelvis.x, q.hips[i].y - q.pelvis.y)).toBeLessThan(.12);
  run(p, 3, () => { Object.assign(b.input, { move: 1, run: 1 }); }); expect(b.x - x).toBeGreaterThan(6); expect(p.state).toBe('up');
});
describe('smaller pieces', () => {
  for (const [name, part] of [['foot', 7], ['far foot', 12], ['shin', 6]] as const) it(`without a ${name} it hops, the rest of the leg held off the ground`, () => {
    const p = maimed([part]), b = p.brain, x = b.x, i = part > 9 ? 1 : 0; let low = 9; run(p, 1); run(p, 3, () => { b.input.move = 1; const q = p.pose(); low = Math.min(low, q.torn!.ends[LIMB(i) + (part % 5 === 2 ? 1 : 0)].y); });
    expect(b.x - x).toBeGreaterThan(2); expect(low).toBeGreaterThan(.1); expect(p.state).toBe('up'); expect(Math.hypot(p.pose().hips[i].x - p.pose().pelvis.x, p.pose().hips[i].y - p.pose().pelvis.y)).toBeLessThan(.15);
  });
  it('without a forearm it still runs, with the upper arm in place', () => { const p = maimed([9]), b = p.brain, x = b.x; run(p, 3, () => Object.assign(b.input, { move: 1, run: 1 })); expect(b.x - x).toBeGreaterThan(6); expect(b.arms).toBe(1); expect(p.probe()[8].split).toBeLessThan(.05); });
});
describe('what it cannot live without', () => {
  for (const [name, part] of [['head', HEAD], ['belly', 1], ['waist', 2], ['chest', 3]] as const) it(`losing the ${name}: dead, stays down in pieces that come to rest above the ground, until it is mended`, () => {
    const p = new Puppet(flat, 0), b = p.brain; b.agility = 1.6; run(p, .4); p.wounds.of[part] = 99.9; p.blast({ x: -1.2, y: .4 }, .9); expect(p.blasted!.lost).toBe(name); expect(p.dead).toBe(true); expect(p.health).toBe(0);
    run(p, 14, () => { b.input.move = 1; b.input.jump = true; }); expect(p.state).toBe('down'); expect(p.health).toBe(0);
    for (const c of p.probe()) { expect(c.v).toBeLessThan(.35); expect(c.at.y).toBeGreaterThan(-.03); expect(c.at.y).toBeLessThan(.5); expect(c.split).toBeLessThan(.05); }
    const q = p.pose(), { body, piece } = q.torn!.breaks[0]; expect(Math.hypot(body.x - piece.x, body.y - piece.y)).toBeGreaterThan(.15);
    p.mend(); expect(p.dead).toBe(false); run(p, 1); const x = b.x; run(p, 3, () => Object.assign(b.input, { move: 1, run: 1, jump: false })); expect(b.x - x).toBeGreaterThan(5); expect(p.state).toBe('up');
  });
  it('blown up again and again, everything comes apart, and one press puts it together', () => { const p = new Puppet(flat, 0); run(p, .3); for (let i = 0; i < 60; i++) { p.blast({ x: p.centre(i % 15).x + .3, y: .1 }, 1.6); run(p, .4); } expect(p.dead).toBe(true); expect(gone(p)).toBeGreaterThan(9); for (const c of p.probe()) expect(c.at.y).toBeGreaterThan(-.1); p.mend(); run(p, 2); expect(p.state).toBe('up'); expect(p.pose().pelvis.y).toBeGreaterThan(.85); });
});
describe('falling from high up', () => {
  /** Off an edge `h` metres high, walking or with a jump. */
  const off = (h: number, { control = .5, jump = false, run: fast = 0 } = {}) => {
    const p = new Puppet(x => (x < 0 ? h : 0), -2.2 - fast * 3), b = p.brain, how = new Set<unknown>(); b.agility = 1.6; b.control = control; let asked = false, flown = 0, hands = -9;
    run(p, 9, () => { Object.assign(b.input, { move: b.x < .4 ? 1 : 0, run: fast }); if (jump && !asked && b.x > -.5) asked = b.input.jump = true; const q = p.pose(); if (!b.grounded && p.state === 'up') { flown += DT; how.add((b as unknown as { flight: { how?: string } }).flight.how); if (b.pose.pelvis.y < h) hands = Math.max(hands, Math.min(...q.hands.map(v => v.y)) - q.head.y); } });
    return { p, legs: Math.max(...[5, 6, 7, 10, 11, 12].map(i => p.wounds.of[i])), how, hands };
  };
  it('an ordinary height does no harm, a great one hurts the legs, and the higher the more', () => { expect(off(3).legs).toBe(0); const a = off(6.5), b = off(9); expect(a.legs).toBeGreaterThan(10); expect(b.legs).toBeGreaterThan(a.legs); expect(a.p.fell!.speed).toBeGreaterThan(10); });
  it('it costs health as well: nothing from an ordinary height, more from higher up, and in the end his life; mastery saves some', () => {
    const [low, mid, high] = [3, 6.5, 9].map(h => off(h, { control: 0 }).p.fell?.damage ?? 0); expect(low).toBe(0); expect(mid).toBeGreaterThan(20); expect(high).toBeGreaterThan(mid); expect(high).toBeLessThan(100);
    const p = off(15, { control: 0 }).p; expect(p.dead).toBe(true); expect(p.health).toBe(0); expect(p.state).toBe('down'); expect(off(6.5, { control: 1 }).p.fell?.damage ?? 0).toBeLessThan(mid / 2); expect(off(15, { control: 1 }).p.health).toBeGreaterThan(0);
  });
  it('mastery takes more of it', () => expect(off(5.5, { control: 1 }).legs).toBeLessThan(off(5.5, { control: 0 }).legs));
  it('enough of it breaks something off', () => { const p = off(12, { control: 0 }).p; expect(p.fell!.lost).toBeTruthy(); expect(gone(p)).toBeGreaterThan(0); });
  it('lying limp, whatever hits the ground is hurt, arms too', () => { let arms = 0; for (const vx of [-2, 0, 2]) { const p = new Puppet(x => (x < 0 ? 8 : 0), -.4), b = p.brain; run(p, .2); p.drop(); p.parts.forEach(q => q.setLinearVelocity({ x: 4 + vx, y: 1 })); run(p, 4); arms = Math.max(arms, ...[8, 9, 13, 14].map(i => p.wounds.of[i])); expect(b).toBeDefined(); } expect(arms).toBeGreaterThan(5); });
  it('a jump off a great height turns into a fall: arms up; a low one stays a jump', () => { for (const fast of [0, 1]) { const r = off(6, { jump: true, run: fast }); expect(r.how.has('fall')).toBe(true); expect(r.hands).toBeGreaterThan(-.1); } expect(off(1.5, { jump: true }).how.has('fall')).toBe(false); });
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
