import { describe, expect, it } from 'vitest';
import { IDLE } from '../../src/domain/pose';
import { course, SLABS } from '../../src/domain/terrain';
import { LIMP, PARTS } from '../../src/physics/parts';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, DEG = 180 / Math.PI;
/** Real angle of a joint from what is drawn, for a body facing right, between -180 and 180. */
const angle = (p: any, i: number) => { const a = (p.parts[i].getAngle() - p.parts[PARTS[i].parent].getAngle()) * p.facing; return Math.atan2(Math.sin(a), Math.cos(a)) * DEG; };
const spin = (p: any, w: number, vx: number, vy: number) => { const o = p.parts[0].getPosition(), ox = o.x, oy = o.y; p.parts.forEach((q: any) => { const s = q.getPosition(); q.setLinearVelocity({ x: vx - w * (s.y - oy), y: vy + w * (s.x - ox) }); q.setAngularVelocity(w); }); };
const HOW: [string, (p: any) => void][] = [
  ...[.6, -.6, 1.2, -1.2, .1].map(d => [`a blast ${d} m away`, (p: any) => p.blast({ x: p.brain.x + d, y: course(p.brain.x) + .08 }, 1.2)] as [string, (p: any) => void]),
  ...[6, -6, 10, -10, 14].map(w => [`thrown, spinning at ${w} rad/s`, (p: any) => { p.drop(); spin(p, w, 4, 5); }] as [string, (p: any) => void]),
  ...[5, 8, 11].map(d => [`dropped from ${d} m`, (p: any) => { p.drop(); p.parts.forEach((q: any) => { const s = q.getPosition(); q.setTransform({ x: s.x, y: s.y + d }, q.getAngle()); }); }] as [string, (p: any) => void]),
];
describe('a limp body bends like a human one', () => {
  it.each(HOW)('%s', (_, does) => {
    for (const f of [1, -1] as const) for (const go of [0, 2.5]) {
      const p: any = new Puppet(course, 0, [], SLABS), b = p.brain; b.control = 0; b.place(0, f, .95); let worst = 0, what = '', down = 0;
      for (let k = 0; k < 500; k++) {
        Object.assign(b.input, IDLE, { move: go * f }); if (k === 110) does(p); p.step(DT); if (p.state !== 'down' || p.timer < .4) continue; down++;
        for (let i = 1; i < PARTS.length; i++) { if (p.off(i)) continue; const [lo, hi] = LIMP[i], a = angle(p, i), over = Math.min(Math.abs(a - Math.min(hi, Math.max(lo, a))), Math.abs(a + 360 - Math.min(hi, Math.max(lo, a + 360)))); if (over > worst) { worst = over; what = `${PARTS[i].name} at ${Math.round(a)} after ${p.timer.toFixed(2)} s`; } }
      }
      expect(down).toBeGreaterThan(20); expect(worst, what).toBeLessThan(5);
    }
  });
  it('knees and elbows never bend backwards, and nobody folds in two', () => { for (const [i, side] of [[6, -1], [11, -1], [9, 1], [14, 1]]) expect(LIMP[i][side < 0 ? 1 : 0]).toBe(0); expect(LIMP.slice(1, 4).reduce((s, r) => s + r[1], 0)).toBeLessThanOrEqual(30); });
  it('a dead body comes to rest and lies still', { timeout: 30000 }, () => {
    const moved: string[] = []; for (const push of [-170, -200, -230, -260, -300, 200, 230, 260, 300, 340]) for (const part of [3, 4, 0]) {
      const p: any = new Puppet(() => 0); for (let k = 0; k < 60; k++) p.step(DT); p.health = 0; p.punch(part, { x: push, y: 20 }, p.centre(part)); p.drop(); for (let k = 0; k < 600; k++) p.step(DT);
      const lo = PARTS.map((_, i) => p.parts[i].getAngle()), hi = [...lo]; let was = [...lo], way = lo.map(() => 0); const turns = lo.map(() => 0); for (let k = 0; k < 120; k++) { p.step(DT); PARTS.forEach((_, i) => { const a = p.parts[i].getAngle(); lo[i] = Math.min(lo[i], a); hi[i] = Math.max(hi[i], a); const d = a - was[i]; if (Math.abs(d) * DEG > .5) { if (d * way[i] < 0) turns[i]++; way[i] = d; } was[i] = a; }); }
      PARTS.forEach((q, i) => { const by = (hi[i] - lo[i]) * DEG; if (by > 18 || turns[i] > 3) moved.push(`${push}/${part} ${q.name} ${by.toFixed(1)}, ${turns[i]} times to and fro`); });
    } expect(moved).toEqual([]);
  });
  it('goes limp without a jerk, also out of a pose no limp body could hold', () => {
    const p: any = new Puppet(course, 0, [], SLABS); for (let k = 0; k < 60; k++) p.step(DT); let was = PARTS.map((_, i) => p.parts[i].getAngle()), most = 0; p.drop(); for (let k = 0; k < 12; k++) { p.step(DT); PARTS.forEach((_, i) => { most = Math.max(most, Math.abs(p.parts[i].getAngle() - was[i])); was[i] = p.parts[i].getAngle(); }); } expect(most).toBeLessThan(.12);
  });
});
