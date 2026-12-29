import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course } from '../../src/domain/terrain';

const DT = 1 / 120;
/** Crouch is pressed at 1.5 s for `hold` seconds. */
function duck(input: object, hold: number, x = 0, ground = (_: number) => 0, seconds = 4) {
  const p = new Puppet(ground, x), b = p.brain; b.agility = 1.6; Object.assign(b.input, input);
  let rolls = 0, was = false, turned = 0, tilt = 0, before = 0, after = 0, gap = 0, up = false, crouch = 9, start = 0;
  for (let t = 0; t < seconds; t += DT) {
    b.input.crouch = t > 1.5 && t < 1.5 + hold; if (t < 1.5) before = Math.abs(b.vx);
    p.step(DT); const q = p.pose();
    if (b.rolling && !was) { rolls++; start = t; } if (!b.rolling && was) after = Math.abs(b.vx); was = b.rolling;
    turned += Math.atan2(Math.sin(q.tilt - tilt), Math.cos(q.tilt - tilt)); tilt = q.tilt;
    gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y)); if (p.state !== 'up') up = true;
    if (t > 3) crouch = Math.min(crouch, q.pelvis.y - ground(q.pelvis.x));
  }
  return { p, b, rolls, turned: Math.abs(turned), before, after, gap, fell: up, low: crouch, delay: start - 1.5 };
}

describe('roll on purpose', () => {
  for (const [name, input] of [['run', { move: 1, run: 1 }], ['sprint', { move: 1, sprint: 1 }], ['run left', { move: -1, run: 1 }]] as const) it(`${name}: crouch rolls once, at once, and it runs on`, () => {
    const r = duck(input, .1); expect(r.rolls).toBe(1); expect(r.delay).toBeLessThan(.03); expect(r.turned).toBeGreaterThan(5.8); expect(r.turned).toBeLessThan(7);
    expect(r.after).toBeGreaterThan(r.before - 1); expect(r.gap).toBeLessThan(.12); expect(r.fell).toBe(false); expect(Math.abs(r.b.vx)).toBeGreaterThan(r.before - .3);
  });
  it('rolls in its own way at every speed, turning steadily and never sinking in', () => {
    const seen = new Set<string>();
    for (const [input, ground, crouches] of [[{ move: 1, sprint: 1 }, () => 0, true], [{ move: 1, run: 1 }, () => 0, true], [{ move: 1, run: .7 }, () => 0, true], [{ move: 1, run: 1 }, (x: number) => (x > 5 ? -2 : 0), false]] as const) {
      const p = new Puppet(ground, 0), b = p.brain; b.agility = 1.6; Object.assign(b.input, input); let last = 0, turned = 0, rolled = false;
      for (let t = 0; t < 4; t += DT) {
        b.input.crouch = crouches && t > 1.5 && t < 1.6; p.step(DT); const q = b.pose, roll = (b as unknown as { roll: { manner: string } | null }).roll, d = Math.atan2(Math.sin(q.tilt - last), Math.cos(q.tilt - last)); last = q.tilt;
        if (!roll) continue; rolled = true; seen.add(roll.manner); turned += d; expect(d).toBeGreaterThan(-.03); expect(d).toBeLessThan(.25); expect(Math.min(...[q.head, q.pelvis, ...q.knees, ...q.hands].map(v => v.y - ground(b.x)))).toBeGreaterThan(-.03);
      }
      expect(rolled).toBe(true); expect(p.state).toBe('up'); expect(turned).toBeGreaterThan(5);
    }
    expect([...seen].sort()).toEqual(['land', 'run', 'sprint', 'stand']);
  });
  it('holding crouch rolls once and stays low after it', () => { const r = duck({ move: 1, run: 1 }, 5); expect(r.rolls).toBe(1); expect(r.low).toBeLessThan(.75); });
  it('walking or standing, crouch only crouches', () => { for (const input of [{ move: 1 }, {}]) { const r = duck(input, 5); expect(r.rolls).toBe(0); expect(r.low).toBeLessThan(.75); } });
  it('does not roll into a wall or over an edge', () => { expect(duck({ move: -1, run: 1 }, .1, -71.6, course).rolls).toBe(0); });
  it('rolls again and again over hills, stairs and mountain without falling', { timeout: 30000 }, () => {
    for (const [x, move] of [[-14, 1], [10, -1], [-1, -1], [0, 1]] as const) {
      const p = new Puppet(course, x), b = p.brain; b.agility = 1.6; Object.assign(b.input, { move, run: 1 }); let rolls = 0, was = false;
      for (let t = 0; t < 9; t += DT) { b.input.crouch = t % 1.1 < .1; p.step(DT); if (b.rolling && !was) rolls++; was = b.rolling; if (!b.crash) expect(p.state).toBe('up'); }
      expect(rolls).toBeGreaterThan(1);
    }
  });
});
