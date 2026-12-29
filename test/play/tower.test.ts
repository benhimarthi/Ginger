import { describe, expect, it } from 'vitest';
import { LADDERS } from '../../src/domain/ladder';
import { course, EDGE, ROPES, SLABS, TOWER } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, HIGH = TOWER.y + .95;
const at = (x: number, way: 1 | -1, control: number) => { const p = new Puppet(course, x, ROPES, SLABS, LADDERS), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, way, .95); return p; };
const run = (p: Puppet, seconds: number, each: (t: number) => void = () => {}) => { for (let t = 0; t < seconds; t += DT) { each(t); p.step(DT); } };

describe('the tower', () => {
  it('stands 16 m above the ground on both sides, inside the course', () => { for (const x of [TOWER.from - 1, TOWER.to + 1]) expect(TOWER.y - course(x)).toBeCloseTo(16, 5); expect(EDGE - TOWER.to).toBeGreaterThan(10); });
  it('is climbed by its ladder to the top, and down again', () => {
    const p = at(147, 1, .5), b = p.brain; let gap = 0; run(p, 22, () => { Object.assign(b.input, { move: b.x > TOWER.from + .8 ? 0 : 1, run: 1 }); const q = p.pose(); gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y)); });
    expect(b.x).toBeGreaterThan(TOWER.from + .5); expect(b.pose.pelvis.y).toBeCloseTo(HIGH, 0); expect(p.state).toBe('up'); expect(gap).toBeLessThan(.12);
    run(p, 24, t => { Object.assign(b.input, { run: 1, move: b.laddering || b.x < TOWER.from + .5 ? 0 : -.6, crouch: t < 20 && (b.laddering || b.x < TOWER.from + .6) }); }); expect(b.pose.pelvis.y).toBeLessThan(TOWER.foot + 1.2); expect(p.health).toBe(100);
  });
  for (const [control, dead] of [[0, true], [.5, true], [1, false]] as const) for (const jump of [false, true]) it(`${jump ? 'jumping' : 'walking'} off it at mastery ${control}: falling all the way, ${dead ? 'and dead' : 'and just alive'}`, () => {
    const p = at(TOWER.to - 1.5, 1, control), b = p.brain, seen = new Set<unknown>(); b.jumpHeight = .8; let asked = false;
    run(p, 6, () => { b.input.move = b.x < TOWER.to + .3 ? 1 : 0; if (jump && !asked && b.x > TOWER.to - .4) asked = b.input.jump = true; if (!b.grounded) seen.add((b as unknown as { flight: { how?: string } }).flight.how); });
    expect(seen.has('fall')).toBe(true); if (!jump || dead) expect(p.dead).toBe(dead); expect(p.pose().pelvis.y).toBeLessThan(TOWER.foot + 1.2); expect(p.pose().pelvis.y).toBeGreaterThan(TOWER.foot);
  });
});
