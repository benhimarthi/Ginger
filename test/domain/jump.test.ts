import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
/** One held jump from a steady pace, sampled every tick from the press until well after landing. */
function jump(input: object) {
  const b = new Body(() => 0, 0); b.agility = 1.6; b.jumpHeight = .75; Object.assign(b.input, input);
  for (let t = 0; t < 1.6; t += DT) b.step(DT);
  b.input.jump = true; const log = [];
  for (let t = 0; t < 1.6; t += DT) {
    b.step(DT); const p = b.pose;
    log.push({ t, air: !b.grounded, y: p.pelvis.y, split: Math.abs(p.ankles[0].x - p.ankles[1].x), down: b.feet.filter(f => f.mode === 'plant').length, feet: b.feet.map(f => f.x), vx: b.vx, hands: Math.max(p.hands[0].y, p.hands[1].y) - p.shoulders[0].y,
      legs: Math.max(...[0, 1].map(i => Math.hypot(p.hips[i].x - p.ankles[i].x, p.hips[i].y - p.ankles[i].y))) });
  }
  const first = log.findIndex(q => q.air), last = log.map(q => q.air).lastIndexOf(true);
  return { b, log, off: log[first], flight: log.slice(first, last + 1), after: log.slice(last + 1) };
}

describe('jump', () => {
  it('standing: dips, stretches, swings the arms up, then absorbs the landing on the same spot', () => {
    const j = jump({});
    expect(j.off.y).toBeLessThan(.84); expect(j.off.t).toBeLessThan(.2);
    expect(Math.max(...j.flight.slice(0, 20).map(q => q.legs))).toBeGreaterThan(.83);
    expect(Math.max(...j.flight.map(q => q.hands))).toBeGreaterThan(.1);
    expect(j.after[0].down).toBe(2); expect(Math.min(...j.after.map(q => q.y))).toBeLessThan(.8);
    const [a, z] = [j.after[0].feet, j.after.at(-1)!.feet]; a.forEach((x, i) => expect(Math.abs(x - z[i])).toBeLessThan(.02));
  });
  for (const [name, input, speed] of [['run', { move: 1, run: 1 }, 3.6], ['sprint', { move: 1, sprint: 1 }, 6]] as const) it(`${name}: leaps from one foot, legs split, and runs on without a stop`, () => {
    const j = jump(input);
    expect(j.off.t).toBeLessThan(.16); expect(Math.max(...j.flight.map(q => q.split))).toBeGreaterThan(.9);
    expect(j.after[0].down).toBe(1); expect(Math.min(...j.after.map(q => q.vx))).toBeGreaterThan(speed - .1); expect(j.b.moving).toBe(true);
    expect(Math.min(...j.after.map(q => q.y))).toBeGreaterThan(.68);
  });
  for (const seed of [4, 9]) it(`keeps leaping over stairs and hills without falling, seed ${seed}`, () => {
    let s = seed, falls = 0, jumps = 0, lost = -9; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, -12), b = p.brain;
    b.agility = 1.6; b.jumpHeight = .75; Object.assign(b.input, { move: 1, run: 1 });
    for (let t = 0; t < 14; t += DT) {
      if (R() < .02) { b.input.jump = true; jumps++; } if (R() < .01) { b.input.sprint = +(R() < .5); b.input.shortJump = R() < .4; }
      if (Math.abs(b.x) > 12) b.input.move = -Math.sign(b.x);
      const was = p.state, g = b.grounded; p.step(DT); if (was === 'up' && p.state === 'down') falls++;
      if (g && b.grounded) lost = Math.max(lost, course(b.x) + .5 - b.pose.pelvis.y);
    }
    expect(jumps).toBeGreaterThan(15); expect(falls).toBe(0); expect(lost).toBeLessThan(0);
  });
});
