import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, TOP = 2.35;

/** After a climb the legs go straight into the stride: no foot darts back and forth, and the body keeps up with what is asked of it. */
describe('from a climb into the stride', () => {
  for (const kind of ['platform', 'wall']) for (const pace of ['walk', 'run', 'sprint']) for (const control of [0, .5, 1]) it(`${kind}, ${pace}, mastery ${control}`, { timeout: 30000 }, () => {
    const p = new Puppet(x => (kind === 'wall' && x > 0 ? TOP : 0), -6, [], kind === 'wall' ? [] : [{ from: 0, to: 60, y: TOP, thick: .2 }]), b = p.brain; b.agility = 1.6; b.control = control;
    Object.assign(b.input, { move: 1, run: +(pace === 'run'), sprint: +(pace === 'sprint') });
    let asked = false, on = -1, gap = 0, fastest = 0, was = b.pose;
    for (let t = 0; t < 14 && (on < 0 || t < on + 2.5); t += DT) {
      if (!asked && b.x > (pace === 'walk' ? -.9 : -1.8)) asked = b.input.jump = true;
      if (on < 0 && b.x > .3 && b.grounded && !b.climbing) on = t;
      p.step(DT); const q = p.pose();
      if (on >= 0) for (const i of [0, 1]) {
        gap = Math.max(gap, Math.hypot(q.ankles[i].x - b.pose.ankles[i].x, q.ankles[i].y - b.pose.ankles[i].y));
        fastest = Math.max(fastest, Math.hypot(b.pose.ankles[i].x - was.ankles[i].x, b.pose.ankles[i].y - was.ankles[i].y) / DT);
      }
      was = b.pose;
    }
    expect(on).toBeGreaterThan(0); expect(gap).toBeLessThan(.13); expect(fastest).toBeLessThan(pace === 'walk' ? 14 : 22);
  });
});
