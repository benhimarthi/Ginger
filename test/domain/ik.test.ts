import { describe, expect, it } from 'vitest';
import { RAD } from '../../src/domain/math';
import { softReach, solveFoot, solveLeg, springStep, type LegConfig } from '../../src/domain/ik';

const base: LegConfig = { thigh: .45, shin: .43, facing: 1, soft: 0, limits: false, hipBack: 30 * RAD, hipForward: 120 * RAD, kneeMax: 150 * RAD };
const hip = { x: 0, y: 1 };
const dist = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const grid = () => {
  const out = [];
  for (let x = -1.2; x <= 1.2; x += .06) for (let y = -.2; y <= 2.2; y += .06) out.push({ x, y });
  return out;
};

describe('leg IK', () => {
  it('lands exactly on every reachable target', () => {
    for (const t of grid()) {
      const d = dist(hip, t);
      if (d > .03 && d < .879) expect(solveLeg(hip, t, base).miss).toBeLessThan(1e-9);
    }
  });
  it('never stretches a bone and never returns NaN', () => {
    for (const limits of [false, true]) for (const soft of [0, .05]) for (const facing of [1, -1] as const)
      for (const t of [...grid(), hip]) {
        const p = solveLeg(hip, t, { ...base, limits, soft, facing });
        expect(dist(hip, p.knee)).toBeCloseTo(.45, 9);
        expect(dist(p.knee, p.ankle)).toBeCloseTo(.43, 9);
      }
  });
  it('stays inside the joint limits everywhere, and the knee never bends backwards', () => {
    for (const t of grid()) {
      const p = solveLeg(hip, t, { ...base, limits: true });
      expect(p.hip).toBeGreaterThanOrEqual(-30 * RAD - 1e-9);
      expect(p.hip).toBeLessThanOrEqual(120 * RAD + 1e-9);
      expect(p.kneeFlex).toBeGreaterThanOrEqual(-1e-9);
      expect(p.kneeFlex).toBeLessThanOrEqual(150 * RAD + 1e-9);
    }
  });
  it('mirrors when it faces the other way', () => {
    const r = solveLeg(hip, { x: .3, y: .4 }, { ...base, limits: true });
    const l = solveLeg(hip, { x: -.3, y: .4 }, { ...base, limits: true, facing: -1 });
    expect(l.knee.x).toBeCloseTo(-r.knee.x, 9);
    expect(l.ankle.y).toBeCloseTo(r.ankle.y, 9);
  });
  it('soft reach is smooth and never passes full length', () => {
    let last = 0;
    for (let d = 0; d < 3; d += .001) {
      const s = softReach(d, .88, .05);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s - last).toBeLessThanOrEqual(.001 + 1e-9);
      expect(s).toBeLessThanOrEqual(.88);
      last = s;
    }
  });
  it('keeps the sole out of the ground', () => {
    const s = { toe: .19, heel: .06, height: .08 };
    for (let h = .08; h < .6; h += .01) for (let a = -180; a < 180; a += 10) {
      const p = solveFoot(h, a * RAD, 1, s);
      expect(h - s.height + Math.min(s.toe * Math.sin(p), -s.heel * Math.sin(p))).toBeGreaterThan(-1e-9);
    }
  });
  it('spring settles at the extremes of the sliders', () => {
    for (const hz of [1, 12]) for (const z of [.2, 1.5]) {
      const p = { x: 0, y: 0 }, v = { x: 0, y: 0 };
      for (let i = 0; i < 240 * 6; i++) springStep(p, v, { x: 1, y: 0 }, hz, z, 1 / 240);
      expect(p.x).toBeCloseTo(1, 2);
    }
  });
});
