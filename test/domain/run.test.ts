import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import type { Vec } from '../../src/domain/math';
import type { Ground } from '../../src/domain/terrain';

const DT = 1 / 120;
const bend = (h: Vec, k: Vec, a: Vec) => { const d = Math.atan2(k.y - h.y, k.x - h.x) - Math.atan2(a.y - k.y, a.x - k.x); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3; };
const GROUND: [string, Ground, number, number][] = [
  // name, shape, most knee bend at push-off (degrees), fastest the hips may rise or fall (m/s)
  ['flat', () => 0, 34, .68], ['uphill', x => x * .2, 22, 1.8], ['downhill', x => -x * .2, 62, 1.4], ['rolling ground', x => .1 * Math.sin(x * 1.7), 40, 2],
];

describe('natural run', () => {
  for (const [name, ground, knee, limit] of GROUND) for (const run of [.4, 1]) it(`${name} at ${run}: absorbs the landing, pushes off long, spends time in the air`, () => {
    const b = new Body(ground); Object.assign(b.input, { move: 1, run });
    const off: number[] = [], last = [0, 0]; let fastest = 0, y = 0, air = 0, n = 0;
    for (let t = 0; t < 8; t += DT) {
      const was = b.feet.map(f => f.mode); b.step(DT); const p = b.pose;
      if (t > 2) {
        n++; if (b.feet.every(f => f.mode !== 'plant')) air++;
        fastest = Math.max(fastest, Math.abs(p.pelvis.y - y) / DT);
        b.feet.forEach((f, i) => { if (was[i] === 'plant' && f.mode === 'swing') off.push(last[i]); last[i] = bend(p.hips[i], p.knees[i], p.ankles[i]); });
      }
      y = p.pelvis.y;
    }
    expect(off.length).toBeGreaterThan(6); expect(off.reduce((a, v) => a + v, 0) / off.length).toBeLessThan(knee);
    expect(air / n).toBeGreaterThan(.08); expect(fastest).toBeLessThan(limit);
  });
});
