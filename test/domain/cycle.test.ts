import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import type { Pose } from '../../src/domain/pose';

const DT = 1 / 120, DEG = 180 / Math.PI;
type P = { x: number; y: number };
/** Angle of a limb from hanging straight down, + = forward. */
const ang = (a: P, b: P, f: number) => Math.atan2((b.x - a.x) * f, a.y - b.y) * DEG;
/** One full stride of the near leg, from landing to landing. */
function stride(input: object, way: number) {
  const b = new Body(() => 0); Object.assign(b.input, { move: way }, input); const all: { down: boolean[]; p: Pose }[] = [];
  for (let t = 0; t < 7; t += DT) { b.step(DT); if (t > 3) all.push({ down: b.feet.map(f => f.mode === 'plant'), p: b.pose }); }
  const land = all.flatMap((q, i) => (i && q.down[0] && !all[i - 1].down[0] ? [i] : []));
  return all.slice(land[0], land[1]);
}
/** The poses of the drawn sheet, looked up in the movement. */
describe('walk and run follow the drawn cycles', () => {
  for (const way of [1, -1]) {
    it(`walk, stride pose: long step, both legs nearly straight, arms to both sides (${way})`, () => {
      const c = stride({}, way), { p } = c[Math.round(c.length * .05)];
      expect((p.ankles[0].x - p.ankles[1].x) * way).toBeGreaterThan(.65);
      expect(ang(p.hips[0], p.knees[0], way)).toBeGreaterThan(18); expect(ang(p.hips[1], p.knees[1], way)).toBeLessThan(-10);
      for (const i of [0, 1]) expect(Math.abs(ang(p.hips[i], p.knees[i], way) - ang(p.knees[i], p.ankles[i], way))).toBeLessThan(28);
      expect((p.hands[0].x - p.shoulders[0].x) * way).toBeLessThan(-.12); expect((p.hands[1].x - p.shoulders[1].x) * way).toBeGreaterThan(.15);
    });
    it(`walk, passing pose: highest there, one leg straight, the other knee bent (${way})`, () => {
      const c = stride({}, way), top = c.reduce((a, q) => (q.p.pelvis.y > a.p.pelvis.y ? q : a)); expect(c.every(q => q.down[0] || q.down[1])).toBe(true);
      expect(Math.abs(top.p.ankles[0].x - top.p.ankles[1].x)).toBeLessThan(.35);
    });
    it(`run, suspended pose: legs wide apart in the air, hips near their highest (${way})`, () => {
      const c = stride({ run: 1 }, way), air = c.filter(q => !q.down[0] && !q.down[1]), y = c.map(q => q.p.pelvis.y); expect(air.length / c.length).toBeGreaterThan(.3);
      const open = air.map(q => Math.abs(ang(q.p.hips[0], q.p.knees[0], way) - ang(q.p.hips[1], q.p.knees[1], way))); expect(Math.max(...open)).toBeGreaterThan(75);
      expect(Math.max(...air.map(q => q.p.pelvis.y))).toBeGreaterThan(Math.max(...y) - .005);
      const low = c[y.indexOf(Math.min(...y))]; expect(low.down[0] || low.down[1]).toBe(true);
    });
    for (const [name, input, rise] of [['run', { run: 1 }, [.11, .15]], ['sprint', { sprint: 1 }, [.05, .08]]] as const) it(`${name}: the hips draw a wave, lowest over the bent leg, highest in the air (${way})`, () => {
      const c = stride(input, way), y = c.map(q => q.p.pelvis.y), low = Math.min(...y), high = Math.max(...y), air = (q: { down: boolean[] }) => !q.down[0] && !q.down[1];
      expect(high - low).toBeGreaterThan(rise[0]); expect(high - low).toBeLessThan(rise[1]); expect(air(c[y.indexOf(high)])).toBe(true); expect(air(c[y.indexOf(low)])).toBe(false);
      // Pushing off, it is already on the way up.
      const off = c.findIndex((q, k) => k > 0 && air(q) && !air(c[k - 1])); expect(y[off]).toBeGreaterThan(low + (high - low) * .4); expect(y[off]).toBeGreaterThan(y[off - 4]);
    });
    it(`run, push-off: the leg stretched out long behind, the other knee up in front, the body leaning into it (${way})`, () => {
      const c = stride({ run: 1 }, way), k = c.findIndex((q, n) => n > 0 && !q.down[0] && c[n - 1].down[0]) - 1, { p } = c[k];
      expect(ang(p.hips[0], p.ankles[0], way)).toBeLessThan(-24); expect(Math.abs(ang(p.hips[0], p.knees[0], way) - ang(p.knees[0], p.ankles[0], way))).toBeLessThan(24);
      expect(ang(p.hips[1], p.knees[1], way)).toBeGreaterThan(38); const top = p.spine[p.spine.length - 1], lean = Math.atan2((top.x - p.pelvis.x) * way, top.y - p.pelvis.y) * DEG; expect(lean).toBeGreaterThan(20); expect(lean).toBeLessThan(38);
    });
  }
});
