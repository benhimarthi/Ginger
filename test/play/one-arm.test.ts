import { describe, expect, it } from 'vitest';
import { LADDERS } from '../../src/domain/ladder';
import { course, ROOFS, ROPES } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
function one(ground: (x: number) => number, x: number, way: 1 | -1, lost: number, control: number) {
  const p = new Puppet(ground, x, ROPES, [], LADDERS), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, way, .95);
  if (lost >= 0) p.sever(lost); return p;
}
/** Seconds the climb takes (-1 = never got up), and how often the hips sank back on the way. */
function up(p: Puppet, seconds: number, each: (t: number) => void, there: () => boolean) {
  const b = p.brain, r = { took: -1, back: 0, gap: 0, fast: 0, states: new Set<string>() }; let begun = -1, high = -9, low = 0, sunk = false, last = b.pose;
  for (let t = 0; t < seconds && r.took < 0; t += DT) {
    each(t); p.step(DT); r.states.add(p.state); const q = b.pose, y = q.pelvis.y, real = p.pose(); r.gap = Math.max(r.gap, Math.hypot(real.pelvis.x - q.pelvis.x, real.pelvis.y - y));
    if (b.climbing) { if (begun < 0) { begun = t; high = y; } else r.fast = Math.max(r.fast, Math.hypot(q.pelvis.x - last.pelvis.x, y - last.pelvis.y) / DT); if (y > high) { high = y; sunk = false; } low = high - y; if (low > .2 && !sunk) { sunk = true; r.back++; high = y; } else if (sunk) high = Math.min(high, y); }
    last = q; if (begun >= 0 && there()) r.took = t - begun;
  }
  return r;
}
const wall = (h: number, lost: number, control: number) => { const p = one(x => (x > 0 ? h : 0), -.7, 1, lost, control), b = p.brain; return up(p, 14, t => { b.input.move = 1; if (Math.abs(t - .5) < DT / 2) b.input.jump = true; }, () => b.x > .2 && !b.climbing); };

describe('climbing with one arm', () => {
  for (const lost of [8, 9, 13]) it(`a wall takes longer, and the pull fails: twice for a beginner, once with some skill, never for a master (arm ${lost})`, () => {
    const all = [0, .5, 1].map(c => wall(1.9, lost, c)); expect(all.map(r => r.back)).toEqual([2, 1, 0]);
    all.forEach((r, i) => { const both = wall(1.9, -1, [0, .5, 1][i]); expect(both.back).toBe(0); expect(r.took).toBeGreaterThan(both.took * 1.2); expect([...r.states]).toEqual(['up']); expect(r.gap).toBeLessThan(.12); expect(r.fast).toBeLessThan(6); });
  });
  it('a low one is slower too, but needs no second try', () => { const a = wall(1.3, 8, .5), b = wall(1.3, -1, .5); expect(a.back).toBe(0); expect(a.took).toBeGreaterThan(b.took * 1.2); });
  it('it does not reach as high', () => { expect(wall(2.2, -1, .5).took).toBeGreaterThan(0); expect(wall(2.2, 13, .5).took).toBe(-1); });
  it('still catches the edge of a roof', () => {
    const go = (lost: number) => { const p = one(course, ROOFS[2].to + 8.5, -1, lost, .5), b = p.brain; let asked = false; return up(p, 11, () => { Object.assign(b.input, { move: -1, run: 1 }); if (!asked && b.x <= ROOFS[2].to + 1.26) asked = b.input.jump = true; }, () => b.x < ROOFS[3].from - .3); };
    const a = go(8), b = go(-1); expect(b.took).toBeGreaterThan(0); expect(a.took).toBeGreaterThan(b.took * 1.3); expect(a.back).toBe(b.back + 1); expect([...a.states]).toEqual(['up']);
  });
  it('a ladder at about half the pace, and over the top', () => {
    const go = (lost: number) => { const p = one(course, -75.2, -1, lost, .5), b = p.brain; return up(p, 18, () => { b.input.move = -1; }, () => !b.laddering && b.x < -76.2); };
    const a = go(14), b = go(-1); expect(b.took).toBeGreaterThan(0); expect(a.took).toBeGreaterThan(b.took * 1.6); expect(a.took).toBeLessThan(b.took * 2.6); expect(a.gap).toBeLessThan(.12);
  });
  it('a rope slower, and hanging still the hand slips down, unless it is a master', () => {
    const go = (lost: number, c: number) => { const p = one(course, ROPES[0].x, 1, lost, c), b = p.brain; const y: number[] = []; for (let t = 0; t < 10; t += DT) { if (Math.abs(t - .5) < DT / 2) b.input.jump = true; b.input.up = t > 2 && t < 6; p.step(DT); y.push(b.pose.pelvis.y); } expect(b.hanging).toBe(true); const at = (t: number) => y[Math.floor(t / DT)]; return { rose: at(6) - at(2), slid: at(7.5) - y[y.length - 1] }; };
    const both = go(-1, .5), half = go(8, .5), master = go(8, 1); expect(half.rose).toBeGreaterThan(.5); expect(half.rose).toBeLessThan(both.rose * .75); expect(both.slid).toBeLessThan(.05); expect(half.slid).toBeGreaterThan(.15); expect(master.slid).toBeLessThan(.05);
  });
});
