import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import { course } from '../../src/domain/terrain';

const DT = 1 / 120;
/** Average forward lean of the back in degrees, and speed, once settled. */
function go(slope: number, input: object, dir = 1) {
  const b = new Body(x => x * slope * dir); Object.assign(b.input, { move: dir }, input); let lean = 0, n = 0;
  for (let t = 0; t < 5; t += DT) { b.step(DT); const p = b.pose; if (t > 2.5) { lean += Math.atan2((p.spine[3].x - p.pelvis.x) * p.facing, p.spine[3].y - p.pelvis.y) * 180 / Math.PI; n++; } }
  return { lean: lean / n, speed: Math.abs(b.vx) };
}

describe('slopes', () => {
  for (const [name, input] of [['walk', {}], ['run', { run: 1 }], ['sprint', { sprint: 1 }]] as const) it(`${name}: leans into a climb and back on a descent, more on steeper ground`, () => {
    const [down2, down, flat, up, up2] = [-.35, -.2, 0, .2, .35].map(s => go(s, input));
    expect(up.lean).toBeGreaterThan(flat.lean + 2.5); expect(up2.lean).toBeGreaterThan(up.lean + 1.5);
    expect(down.lean).toBeLessThan(flat.lean - 5); expect(down2.lean).toBeLessThan(down.lean - 3);
    expect(up.speed).toBeLessThan(flat.speed * .85); expect(up2.speed).toBeLessThan(up.speed); expect(down.speed).toBeLessThan(flat.speed); expect(down.speed).toBeGreaterThan(up.speed);
  });
  for (const input of [{ run: 1 }, { sprint: 1 }]) it(`${Object.keys(input)[0]}: still runs up a gentle hill, but walks up a steep one`, () => {
    // Walking means there is always a foot on the ground.
    const air = (slope: number) => { const b = new Body(x => x * slope); b.input.move = 1; Object.assign(b.input, input); let n = 0; for (let t = 0; t < 5; t += DT) { b.step(DT); if (t > 2.5 && b.feet.every(f => f.mode === 'swing')) n++; } return n; };
    expect(air(.2)).toBeGreaterThan(5); expect(air(.7)).toBe(0);
    const fast = go(.7, input).speed, slow = go(.7, {}).speed; expect(fast).toBeGreaterThan(slow * 1.4); expect(fast).toBeLessThan(1.9);
  });
  it('is the same in both directions', () => { const a = go(.2, {}), b = go(.2, {}, -1); expect(a.lean).toBeCloseTo(b.lean, 0); expect(a.speed).toBeCloseTo(b.speed, 2); });
  it('stands upright on a hill, and never jerks the back over hills and stairs', () => {
    const s = new Body(x => x * .3), flat = new Body(() => 0); for (let t = 0; t < 2; t += DT) { s.step(DT); flat.step(DT); }
    expect(Math.abs(s.pose.tilt - flat.pose.tilt)).toBeLessThan(.12);
    const b = new Body(course, -12); Object.assign(b.input, { move: 1, run: 1 }); let was = b.pose.tilt, fastest = 0;
    while (b.x < 11) { b.step(DT); fastest = Math.max(fastest, Math.abs(b.pose.tilt - was) / DT); was = b.pose.tilt; }
    expect(fastest).toBeLessThan(2.5);
  });
});
