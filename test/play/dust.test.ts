import { expect, it } from 'vitest';
import { Dust, MOST } from '../../src/domain/dust';
import { course, SLABS, surface } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
/** Go along level ground and count the clouds and the steps. */
function go(run: number, sprint: number, way = 1, seconds = 5) {
  const x = way > 0 ? 40 : 66, p = new Puppet(course, x, [], SLABS), b = p.brain, d = new Dust((x, y) => surface(course, SLABS, x, y)); b.agility = 1.6; b.control = .5; b.place(x, way as 1 | -1, .95);
  const r = { clouds: 0, steps: 0, most: 0, big: 0, high: 0, far: 0, ahead: 0, below: 0, last: 0, d }; let was = 0, planted = [true, true];
  for (let t = 0; t < seconds; t += DT) {
    Object.assign(b.input, { move: way, run, sprint }); p.step(DT); d.step(DT, b.feet, b.vx, b.heavy);
    b.feet.forEach((q, i) => { const on = q.mode === 'plant'; if (on && !planted[i] && Math.abs(b.vx) > 2.2) r.steps++; planted[i] = on; });
    if (d.puffs.length > was) { r.clouds++; const c = d.puffs[d.puffs.length - 9]; r.far = Math.max(r.far, Math.min(...b.feet.map(q => Math.abs(q.ankle.x - c.at.x)))); } was = d.puffs.length;
    r.most = Math.max(r.most, was);
    for (const q of d.puffs) { r.big = Math.max(r.big, q.r); r.high = Math.max(r.high, q.at.y - 6.5); r.below = Math.min(r.below, q.at.y - 6.5); r.ahead = Math.max(r.ahead, (q.at.x - b.x) * way); }
  }
  return r;
}
it('walking raises none', () => { expect(go(0, 0).clouds).toBe(0); });
for (const way of [1, -1]) it(`running raises one at every step, under that foot, going ${way}`, () => {
  const r = go(1, 0, way); expect(r.steps).toBeGreaterThan(8); expect(r.clouds).toBe(r.steps); expect(r.far).toBeLessThan(.2);
  expect(r.high).toBeGreaterThan(.12); expect(r.high).toBeLessThan(.5); expect(r.below).toBeGreaterThan(-.01); expect(r.ahead).toBeLessThan(.7); expect(r.most).toBeLessThanOrEqual(MOST);
});
it('a sprint raises bigger ones', () => { expect(go(0, 1, 1, 4).big).toBeGreaterThan(go(1, 0, 1, 4).big * 1.15); });
it('it is gone soon after', () => { const { d } = go(1, 0); for (let t = 0; t < .8; t += DT) d.step(DT, [], 0); expect(d.puffs).toHaveLength(0); });
