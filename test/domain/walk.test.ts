import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import type { Vec } from '../../src/domain/math';
import type { Ground } from '../../src/domain/terrain';

const DT = 1 / 120;
const bend = (h: Vec, k: Vec, a: Vec) => { const d = Math.atan2(k.y - h.y, k.x - h.x) - Math.atan2(a.y - k.y, a.x - k.x); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3; };
const GROUND: [string, Ground, number, number][] = [
  // name, shape, most knee bend as the body passes over the foot (degrees), fastest the hips may rise or fall (m/s)
  ['flat', () => 0, 22, 1], ['uphill', x => x * .2, 24, 1], ['rolling ground', x => .06 * Math.sin(x * 1.7), 24, 1.3],
  // Here the leg has to lower or lift the body, so it bends more, as people's do.
  ['downhill', x => -x * .2, 35, 1.4], ['stairs up', x => .14 * Math.floor(x / .45), 45, 1.2],
];

describe('natural walk', () => {
  for (const [name, ground, knee, limit] of GROUND) for (const move of [.6, 1]) it(`${name} at ${move}: the leg passes under the body nearly straight, the hips do not jerk`, () => {
    const b = new Body(ground); b.input.move = move;
    const under: number[] = []; let fastest = 0, y = 0;
    for (let t = 0; t < 8; t += DT) {
      const before = b.feet.map(f => f.x - b.pose.pelvis.x); b.step(DT); const p = b.pose;
      if (t > 2) {
        fastest = Math.max(fastest, Math.abs(p.pelvis.y - y) / DT);
        b.feet.forEach((f, i) => { if (f.mode === 'plant' && before[i] >= 0 && f.x - p.pelvis.x < 0) under.push(bend(p.hips[i], p.knees[i], p.ankles[i])); });
      }
      y = p.pelvis.y;
    }
    const mean = under.reduce((a, v) => a + v, 0) / under.length;
    if (process.env.LOG) appendFileSync(process.env.LOG, `natural ${name} ${move} knee ${mean.toFixed(0)} hips ${fastest.toFixed(2)}\n`);
    expect(under.length).toBeGreaterThan(4); expect(mean).toBeLessThan(knee); expect(fastest).toBeLessThan(limit);
  });
});
