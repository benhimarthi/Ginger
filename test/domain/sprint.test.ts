import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import { course, type Ground } from '../../src/domain/terrain';
import { SPRINT } from '../../src/domain/style/sprint';
import { sample, swingAnkle } from '../../src/domain/style/style';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, DEG = 180 / Math.PI;
/** Lean of the back, and the widest swing of the near thigh and upper arm, in degrees. */
function watch(style: number, input: object, ground: Ground = () => 0) {
  const b = new Body(ground, 0); b.style = style; Object.assign(b.input, { move: 1 }, input);
  const s = { b, lean: 0, thigh: [9e9, -9e9], arm: [9e9, -9e9], slip: 0, air: 0, n: 0 };
  for (let t = 0; t < 6; t += DT) {
    b.step(DT); const p = b.pose; if (t < 3) continue;
    const down = (a: { x: number; y: number }, c: { x: number; y: number }) => Math.atan2(c.x - a.x, a.y - c.y) * DEG;
    const th = down(p.hips[0], p.knees[0]), ar = down(p.shoulders[0], p.elbows[0]);
    s.thigh = [Math.min(s.thigh[0], th), Math.max(s.thigh[1], th)]; s.arm = [Math.min(s.arm[0], ar), Math.max(s.arm[1], ar)];
    s.lean += Math.atan2(p.spine[3].x - p.pelvis.x, p.spine[3].y - p.pelvis.y) * DEG; s.n++;
    if (b.feet.every(f => f.mode !== 'plant')) s.air++;
    b.feet.forEach((f, i) => { if (f.mode === 'plant' && f.since > .1) s.slip = Math.max(s.slip, Math.hypot(p.ankles[i].x - f.ankle.x, p.ankles[i].y - f.ankle.y)); });
  }
  s.lean /= s.n; s.air /= s.n; return s;
}

describe('sprint', () => {
  it('style curves repeat and pass through the measured poses', () => {
    SPRINT.thigh.forEach((a, i) => expect(sample(SPRINT.thigh, i / 12) * DEG).toBeCloseTo(a, 5));
    expect(sample(SPRINT.knee, 1.3)).toBeCloseTo(sample(SPRINT.knee, .3), 6);
    expect(swingAnkle(SPRINT, .3).x).toBeLessThan(-.4); expect(swingAnkle(SPRINT, .95).x).toBeGreaterThan(.1);
  });
  it('looks like the reference: leans far forward and swings wide', () => {
    const s = watch(1, { sprint: 1 });
    expect(s.b.vx).toBeCloseTo(6, 1); expect(s.lean).toBeGreaterThan(45); expect(s.lean).toBeLessThan(58);
    expect(s.thigh[0]).toBeLessThan(-38); expect(s.thigh[1]).toBeGreaterThan(48); expect(s.arm[0]).toBeLessThan(-95);
    expect(s.slip).toBeLessThan(.03); expect(s.air).toBeGreaterThan(.15);
  });
  for (const [name, input] of [['walk', {}], ['run', { run: 1 }], ['sprint', { sprint: 1 }]] as const) it(`${name}: a lifted foot never folds up against the shin`, () => {
    const b = new Body(() => 0); Object.assign(b.input, { move: 1 }, input); let most = -99, behind = 99;
    for (let t = 0; t < 6; t += DT) {
      b.step(DT); const p = b.pose, q = b.feet[0]; if (t < 2.5 || q.mode !== 'swing' || q.t < .2) continue;
      const shin = Math.atan2(p.ankles[0].x - p.knees[0].x, p.knees[0].y - p.ankles[0].y), up = (p.soles[0] - shin) * DEG;
      most = Math.max(most, up); behind = Math.min(behind, up);
    }
    expect(most).toBeLessThan(32); expect(behind).toBeGreaterThan(-62);
  });
  it('the run takes only a share of it, and none at strength 0', () => {
    const plain = watch(0, { run: 1 }).lean, run = watch(1, { run: 1 }).lean, sprint = watch(1, { sprint: 1 }).lean;
    expect(run).toBeGreaterThan(plain + 5); expect(run).toBeLessThan(sprint - 20);
  });
  for (const [name, g] of [['uphill', x => x * .2], ['downhill', x => -x * .2], ['rolling', x => .1 * Math.sin(x * 1.7)]] as [string, Ground][]) it(`keeps its feet on the ground ${name}`, () => {
    const s = watch(1, { sprint: 1 }, g); expect(s.b.vx).toBeGreaterThan(4.5); expect(s.slip).toBeLessThan(.08); // under two ticks of travel, at lift-off
  });
  for (const style of [0, 1]) for (const seed of [7, 19, 77]) it(`the real body sprints, turns, jumps and stops over the course, style ${style}, seed ${seed}`, () => {
    let s = seed, falls = 0; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course), b = p.brain; b.agility = 1.6; b.style = style;
    for (let t = 0; t < 12; t += DT) {
      if (R() < .012) Object.assign(b.input, { move: Math.floor(R() * 3) - 1, sprint: +(R() < .7), run: 1, crouch: R() < .1 });
      if (R() < .006) b.input.jump = true;
      if (Math.abs(b.x) > 11 && b.x * b.input.move > 0) b.input.move *= -1;
      const was = p.state; p.step(DT); if (was === 'up' && p.state === 'down') falls++;
    }
    expect(falls).toBe(0);
  });
  it('a light hit does not floor a sprinter, a heavy one does', () => {
    const hit = (j: number) => { const p = new Puppet(() => 0, -10); Object.assign(p.brain.input, { move: 1, sprint: 1 }); for (let i = 0; i < 180; i++) p.step(DT); p.punch(3, { x: -j, y: 0 }, p.centre(3)); let down = false; for (let i = 0; i < 60; i++) { p.step(DT); down ||= p.state === 'down'; } return down; };
    expect(hit(15)).toBe(false); expect(hit(230)).toBe(true); // at 190 it depends on where in the stride it lands
  });
});
