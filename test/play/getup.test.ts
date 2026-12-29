import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import type { Ground } from '../../src/domain/terrain';

const DT = 1 / 120;
/** Knocked over, then left to get up. */
function knock(push: number, o: { ground?: Ground; part?: number; up?: number; before?: object; control?: number; each?: (p: Puppet, t: number) => void } = {}) {
  const p = new Puppet(o.ground ?? (() => 0), 0), b = p.brain, g = o.ground ?? (() => 0); b.agility = 1.6; b.control = o.control ?? .5; Object.assign(b.input, o.before);
  for (let i = 0; i < 120; i++) p.step(DT);
  Object.assign(b.input, { move: 0, run: 0 }); p.punch(o.part ?? 3, { x: push, y: o.up ?? 0 }, p.centre(o.part ?? 3));
  const r = { p, falls: 0, lying: '' as '' | 'front' | 'back', facing: 0, time: 0, gap: 0, low: 9, fast: 0, sat: 0, knelt: 0, hands: 0 }; let was = 'up', prev = p.pose();
  for (let t = 0; t < 9; t += DT) {
    p.step(DT); const q = p.pose(), f = q.facing, now = p.state; if (p.state === 'down' && was !== 'down') r.falls++;
    if (p.state === 'rising') {
      if (was !== 'rising') { r.lying = (q.spine[3].x - q.pelvis.x) * f < 0 ? 'back' : 'front'; r.facing = f; r.time = 0; o.each?.(p, -1); }
      r.time += DT; o.each?.(p, r.time); const h = q.pelvis.y - g(q.pelvis.x), chest = Math.atan2((q.spine[3].x - q.pelvis.x) * f, q.spine[3].y - q.pelvis.y);
      if (h < .16 && Math.abs(chest) < .6) r.sat++;
      if (h > .35 && h < .62 && q.hands.some(v => v.y - g(v.x) < .1) && Math.abs(q.ankles[0].x - q.ankles[1].x) > .35) r.knelt++;
      if (h < .2 && chest > .5 && q.hands.every(v => v.y - g(v.x) < .1)) r.hands++;
      r.gap = Math.max(r.gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
      r.low = Math.min(r.low, ...[q.head, ...q.spine, ...q.knees, ...q.elbows].map(v => v.y - g(v.x)));
      for (const k of ['ankles', 'hands'] as const) q[k].forEach((v, i) => { r.fast = Math.max(r.fast, Math.hypot(v.x - prev[k][i].x, v.y - prev[k][i].y) / DT); });
    }
    was = now; prev = q;
  }
  return r;
}
const stands = (r: ReturnType<typeof knock>) => { const q = r.p.pose(), b = r.p.brain; expect(r.p.state).toBe('up'); expect(b.grounded).toBe(true); expect(q.pelvis.y - q.ankles[0].y).toBeGreaterThan(.72); };

describe('getting up', () => {
  it('from the back: sits up, then rises over its feet, still facing the same way', () => {
    let n = 0; const all = [-170, -190, -210, -230, -250, -270]; for (const push of all) { const r = knock(push); stands(r); if (r.lying !== 'back') continue; n++; expect(r.sat).toBeGreaterThan(20); expect(r.p.brain.facing).toBe(r.facing); }
    expect(n, 'knocked backwards he mostly lands on his back').toBeGreaterThan(all.length / 2);
  });
  it('from the front: pushes the chest up, plants one foot, then stands', () => {
    let n = 0; for (const [part, push] of [[3, 240], [3, 255], [3, 270], [3, 300], [4, 255], [4, 285], [4, 315]]) { const r = knock(push, { part }); if (r.lying !== 'front' || r.time < 1.8) continue; n++; expect(r.hands).toBeGreaterThan(15); expect(r.knelt).toBeGreaterThan(15); expect(r.p.brain.facing).toBe(r.facing); stands(r); }
    expect(n).toBeGreaterThan(1);
  });
  it('from any fall: smooth, above the ground, and at the first try', () => {
    let off = 0; for (let n = 0; n < 24; n++) { const r = knock((n % 2 ? 1 : -1) * (190 + n * 7), { part: [3, 4, 0, 6][n % 4], up: n * 5, before: { move: [0, 1, -1][n % 3], run: 1 } }); if (!r.falls) continue; expect(r.falls).toBe(1); expect(r.time).toBeLessThan(2.3); expect(r.low).toBeGreaterThan(-.03); if (r.gap > .25) off++; expect(r.gap).toBeLessThan(.45); expect(r.fast).toBeLessThan(11); stands(r); }
    expect(off, 'started from lying propped up on something').toBeLessThan(2);
  });
  it('mastery makes it quick, the lack of it slow and heavy', () => {
    for (const push of [-230, 300]) {
      const [a, m, z] = [0, .5, 1].map(control => knock(push, { control })); expect(a.time).toBeGreaterThan(m.time * 1.4); expect(z.time).toBeLessThan(m.time * .72);
      for (const r of [a, m, z]) { stands(r); expect(r.falls).toBe(1); expect(r.gap).toBeLessThan(.25); expect(r.low).toBeGreaterThan(-.03); expect(r.fast).toBeLessThan(16); }
    }
  });
  it('on slopes and stairs, and beside walls', () => {
    const grounds: Ground[] = [x => x * .25, x => -x * .25, x => (x > 1 ? 3 : 0), x => (x < -1 ? 3 : 0), x => Math.floor(x / .4) * .15];
    for (const ground of grounds) for (const push of [-240, 240]) { const r = knock(push, { ground }); expect(r.falls).toBeLessThan(3); stands(r); }
  });
  it('a hit on the way up knocks it down again, and it still gets up', () => {
    let hit = false; const r = knock(-230, { each: (p, t) => { if (t > .8 && !hit) { hit = true; p.punch(3, { x: -200, y: 0 }, p.centre(3)); } } }); expect(hit).toBe(true); expect(r.falls).toBe(2); stands(r);
  });
});
