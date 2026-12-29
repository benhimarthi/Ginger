import { describe, expect, it } from 'vitest';
import type { Ground } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, flat = () => 0;
/** A grenade goes off `d` metres in front (or behind, if negative) after a second. */
function boom(d: number, control: number, o: { input?: object; ground?: Ground; size?: number; seconds?: number; at?: number } = {}) {
  const p = new Puppet(o.ground ?? flat, 0), b = p.brain; b.agility = 1.6; b.control = control; Object.assign(b.input, o.input);
  for (let t = 0; t < (o.at ?? 1); t += DT) p.step(DT);
  const x = b.x, face = b.facing, states = new Set<string>(); Object.assign(b.input, { move: 0, run: 0 });
  p.blast({ x: x + d * face, y: .08 }, o.size); const hurt = 100 - p.health; let low = 9, gap = 0, slide = 0, fast = 0, springs = 0, left = -1, prev = p.pose();
  const rub = [0, 0];
  for (let t = 0; t < (o.seconds ?? 6); t += DT) {
    p.step(DT); states.add(p.state); const q = p.pose(), on = b.flipping;
    if (on) {
      low = Math.min(low, q.head.y - .115, ...q.spine.map(v => v.y), ...q.knees.map(v => v.y));
      gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
      for (const i of [0, 1]) { if (b.pose.hands.every(h => h.y < .055) && q.hands[i].y < .05 && prev.hands[i].y < .05) { rub[i] += Math.abs(q.hands[i].x - prev.hands[i].x); slide = Math.max(slide, rub[i]); } else rub[i] = 0; fast = Math.max(fast, Math.hypot(q.knees[i].x - prev.knees[i].x, q.knees[i].y - prev.knees[i].y) / DT); }
    }
    if (on && b.carried !== left) springs++; left = b.carried; prev = q;
  }
  return { p, b, moved: (b.x - x) * face, hurt, states: [...states], low, gap, springs, slide, fast, face };
}

describe('blast next to the character', () => {
  for (const d of [1, 2, 3]) it(`a master handsprings away from one ${d} m in front, stays up, and stands again`, () => {
    const r = boom(d, 1); expect(r.states).toEqual(['up']); expect(r.p.blasted!.result).toBe('recover'); expect(r.moved).toBeLessThan(-1.8 * r.springs); expect(r.springs).toBe({ 1: 4, 2: 3, 3: 2 }[d]);
    expect(r.b.flipping).toBe(false); expect(r.b.grounded).toBe(true); expect(r.b.pose.pelvis.y).toBeGreaterThan(.85);
    expect(r.low).toBeGreaterThan(-.02); expect(r.gap).toBeLessThan(.12); expect(r.slide).toBeLessThan(.15); expect(r.fast).toBeLessThan(22);
  });
  it('from behind it turns to face the blast and still moves away from it', () => { const r = boom(-1.5, 1); expect(r.states).toEqual(['up']); expect(r.b.facing).toBe(-r.face); expect(r.moved).toBeGreaterThan(2); expect(r.gap).toBeLessThan(.15); });
  it('works out of a run, a sprint and a jump', () => {
    for (const input of [{ move: 1, run: 1 }, { move: -1, run: 1 }, { move: 1, sprint: 1 }]) { const r = boom(2, 1, { input }); expect(r.states).toEqual(['up']); expect(r.moved).toBeLessThan(-1); }
    const p = new Puppet(flat, 0), b = p.brain; b.control = 1; b.input.jump = true; for (let i = 0; i < 40; i++) p.step(DT); expect(b.grounded).toBe(false);
    p.blast({ x: b.x + 2, y: .1 }); for (let i = 0; i < 600; i++) p.step(DT); expect(b.x).toBeLessThan(-2); expect(p.state).toBe('up');
  });
  it('without mastery the same blast throws it down, hurts more, and it gets up again', () => {
    const a = boom(2, 0), z = boom(2, 1); expect(a.states).toContain('down'); expect(a.moved).toBeLessThan(-.5); expect(a.p.state).toBe('up'); expect(a.hurt).toBeGreaterThan(z.hurt * 2);
  });
  it('a wall behind leaves no room: thrown', () => { expect(boom(2, 1, { ground: x => (x < -1.5 ? 3 : 0) }).states).toContain('down'); });
  it('works the force off: every handspring is slower than the one before, until nothing is left', () => {
    const p = new Puppet(flat, 0), b = p.brain; b.control = 1; for (let i = 0; i < 60; i++) p.step(DT); p.blast({ x: b.x + 1, y: .1 }); const force = [b.carried], ticks: number[] = [];
    for (let i = 0; i < 700; i++) { p.step(DT); if (b.carried !== force[force.length - 1]) { force.push(b.carried); ticks.push(0); } if (b.flipping) ticks[ticks.length - 1]++; }
    for (let i = 1; i < force.length; i++) expect(force[i]).toBeLessThan(force[i - 1]); for (let i = 1; i < ticks.length; i++) expect(ticks[i]).toBeGreaterThan(ticks[i - 1]); expect(b.carried).toBe(0);
  });
  it('stops when it runs out of room', () => { const r = boom(1, 1, { ground: x => (x < -4 ? 3 : 0) }); expect(r.states).toEqual(['up']); expect(r.b.x).toBeGreaterThan(-3.9); });
  it('on a gentle slope', () => { for (const s of [.12, -.12]) expect(boom(2, 1, { ground: x => x * s }).states).toEqual(['up']); });
  it('an empty health bar is death: it stays down, whatever is pressed, until it is mended', () => {
    const { hurt, p } = boom(.5, 0, { size: 1.6, seconds: 3 }), b = p.brain; expect(hurt).toBe(100); expect(p.dead).toBe(true); for (let i = 0; i < 1500; i++) { b.input.move = 1; b.input.jump = true; p.step(DT); } expect(p.state).toBe('down'); expect(p.health).toBe(0);
    p.mend(); expect(p.dead).toBe(false); expect(p.health).toBe(100); for (let i = 0; i < 240; i++) { b.input.move = 0; b.input.jump = false; p.step(DT); } expect(p.state).toBe('up'); expect(p.pose().pelvis.y).toBeGreaterThan(.85);
  });
  it('three grenades in a row kill without tearing it apart first, with time in between it recovers', () => {
    for (const [wait, dead] of [[2, true], [12, false]] as const) { const p = new Puppet(flat, 0), b = p.brain; b.control = 0; for (let k = 0; k < 3; k++) { p.wounds.heal(); p.blast({ x: b.x + 1.2 * b.facing, y: .1 }); for (let i = 0; i < wait / DT; i++) p.step(DT); } expect(p.broken.size).toBe(0); expect(p.dead).toBe(dead); }
  });
  it('a grenade falls, waits for its fuse, and goes off', () => {
    const p = new Puppet(flat, 0); p.throwGrenade({ x: 2, y: 2 }, { x: 0, y: 0 }); for (let i = 0; i < 100; i++) p.step(DT);
    expect(p.grenadeList()[0].at.y).toBeLessThan(.2); expect(p.health).toBe(100); for (let i = 0; i < 70; i++) p.step(DT); expect(p.grenadeList().length).toBe(0); expect(p.health).toBeLessThan(100);
  });
  it('any number of blasts anywhere: nothing breaks', () => {
    let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(flat, 0), b = p.brain; b.agility = 1.6;
    for (let i = 0; i < 15 / DT; i++) {
      if (R() < .01) { b.control = R(); Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), crouch: R() < .2, jump: R() < .3 }); }
      if (R() < .004) p.blast({ x: b.x + R() * 6 - 3, y: .1 }, .5 + R());
      if (Math.abs(b.x) > 40) b.input.move = -Math.sign(b.x);
      p.step(DT); const q = p.pose(); expect(Number.isFinite(q.pelvis.x) && Number.isFinite(q.hands[0].y)).toBe(true); expect(q.pelvis.y).toBeGreaterThan(-.1); expect(q.pelvis.y).toBeLessThan(9);
    }
  });
});
