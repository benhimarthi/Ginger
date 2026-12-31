import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course } from '../../src/domain/terrain';

const DT = 1 / 120;
/** The real body on the mountain: foot at 11, face too steep to stand on from 17 to 19, summit to 21.5, long slide to 26. */
function go(x: number, input: object, seconds: number, each: (p: Puppet, t: number) => void = () => {}) {
  const p = new Puppet(course, x); p.brain.agility = 1.6;
  for (let t = 0; t < seconds; t += DT) { Object.assign(p.brain.input, input); if (p.brain.x > 32) p.brain.input.move = 0; p.step(DT); each(p, t); }
  return p;
}

describe('mountain', () => {
  it('walking climbs the face slowly, always holding on with a hand that stays where it is', () => {
    let last: number[] = [], held = 0, n = 0, fastest = 0, slid = false;
    const p = go(15, { move: 1 }, 12, q => {
      const b = q.brain, hands = b.pose.hands;
      if (b.x > 17.3 && b.x < 18.4) {
        n++; fastest = Math.max(fastest, b.vx); slid ||= b.sliding;
        if (hands.some((h, i) => h.y - course(h.x) < .07 && Math.abs(h.x - last[i]) / DT < .1)) held++;
      }
      last = hands.map(h => h.x);
    });
    expect(n).toBeGreaterThan(120); expect(held / n).toBeGreaterThan(.7); expect(fastest).toBeLessThan(1.05); expect(slid).toBe(false); expect(p.brain.x).toBeGreaterThan(19.5);
  });
  for (const [name, input] of [['walk', {}], ['run', { run: 1 }], ['sprint', { sprint: 1 }], ['jump', { run: 1, hop: true }]] as const) it(`nobody gets up the 70 degree wall: ${name}`, () => {
    let top = 0, slips = 0, was = false; const { hop, ...rest } = input as any;
    const p = new Puppet(course, 31); p.brain.agility = 1.6;
    for (let k = 0; k < 14 / DT; k++) {
      const b = p.brain; Object.assign(b.input, { move: 1, ...rest }); if (hop && k % 100 === 0) b.input.jump = true;
      p.step(DT); top = Math.max(top, b.x); expect(p.pose().head.y - course(p.pose().head.x)).toBeGreaterThan(.12); if (b.sliding && !was) slips++; was = b.sliding;
    }
    expect(top).toBeGreaterThan(34); expect(top).toBeLessThan(35.6); expect(slips).toBeGreaterThan(1); expect(p.state).toBe('up');
  });
  it('jumping at the 70 degree wall, whatever the rhythm, never puts the head or the hips into it', { timeout: 30000 }, () => {
    for (const every of [80, 87, 93, 107, 121]) {
      const p = new Puppet(course, 31), b = p.brain; b.agility = 1.6; let top = 0, clear = 9;
      for (let k = 0; k < 6 / DT; k++) { b.input.move = b.input.run = 1; if (k % every === 0) b.input.jump = true; p.step(DT); const q = p.pose(); top = Math.max(top, b.x); clear = Math.min(clear, q.head.y - course(q.head.x), b.pose.pelvis.y - course(b.pose.pelvis.x) + .1); }
      expect(clear).toBeGreaterThan(.12); expect(top).toBeLessThan(35.6);
    }
  });
  for (const [name, input] of [['run', { run: 1 }], ['sprint', { sprint: 1 }]] as const) it(`a ${name} scrambles up slowly with the hands on the ground, then slides down the far side`, () => {
    let face = 0, hand = 9, slid = false, far = 0; const states = new Set<string>();
    go(10, { move: 1, ...input }, 11, p => {
      const b = p.brain; states.add(p.state); far = Math.max(far, b.x);
      if (b.x > 17.3 && b.x < 18.4) { face = Math.max(face, b.vx); hand = Math.min(hand, ...p.pose().hands.map(h => h.y - course(h.x))); }
      if (b.sliding && b.x > 22) slid = true;
    });
    expect(face).toBeLessThan(name === 'run' ? 1.5 : 2.6); expect(hand).toBeLessThan(.08); expect(slid).toBe(true); expect(far).toBeGreaterThan(30); expect([...states]).toEqual(['up']);
  });
  it('letting go on the face slides all the way off it, facing down, and stops by itself', () => {
    let fastest = 0; const p = go(18.3, {}, 5, q => { fastest = Math.max(fastest, -q.brain.vx); });
    expect(fastest).toBeGreaterThan(2.5); expect(p.brain.x).toBeLessThan(16.6); expect(p.brain.facing).toBe(-1);
    expect(p.brain.sliding).toBe(false); expect(Math.abs(p.brain.vx)).toBeLessThan(.02); expect(p.state).toBe('up');
  });
  it('slides on both feet, leaning back from the slope', () => {
    let n = 0; go(23, {}, 1.1, (p, t) => {
      if (t < .7 || !p.brain.sliding) return; n++;
      const q = p.brain.pose; for (const a of q.ankles) { expect(a.y - course(a.x)).toBeGreaterThan(.02); expect(a.y - course(a.x)).toBeLessThan(.16); }
      expect(q.tilt).toBeLessThan(-.1);
    });
    expect(n).toBeGreaterThan(30);
  });
  it('can jump out of a slide', () => {
    let air = 0; const p = go(23, {}, 5, (q, t) => { if (Math.abs(t - .6) < DT / 2) q.brain.input.jump = true; if (!q.brain.grounded) air++; });
    expect(air).toBeGreaterThan(30); expect(p.state).toBe('up');
  });
  for (const x of [18, 24]) it(`knocked down on steep ground at ${x}, it still gets up again`, () => {
    const p = new Puppet(course, x); for (let t = 0; t < 12; t += DT) { if (Math.abs(t - .5) < DT / 2) p.drop(); p.step(DT); }
    expect(p.state).toBe('up'); expect(p.pose().head.y - course(p.pose().head.x)).toBeGreaterThan(1.2);
  });
  for (const seed of [5, 23, 61]) it(`survives random play on the mountain, ${seed}`, { timeout: 30000 }, () => {
    let s = seed, falls = 0; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, 14 + R() * 12), b = p.brain; b.agility = 1.6; let input: object = {};
    for (let k = 0, was = 'up'; k < 40 * 120; k++) {
      if (k % 90 === 0) input = { move: [-1, 0, 1][Math.floor(R() * 3)], run: R() > .5 ? 1 : 0, sprint: R() > .7 ? 1 : 0, crouch: R() > .85 };
      Object.assign(b.input, input); if (R() < .004) b.input.jump = true;
      if (Math.abs(b.x - 21) > 11) b.input.move = Math.sign(21 - b.x);
      p.step(DT); if (p.state !== was) { was = p.state; if (was === 'down') falls++; }
      for (const q of p.probe()) { expect(Number.isFinite(q.at.x)).toBe(true); expect(q.at.y).toBeGreaterThan(course(q.at.x) - .3); }
    }
    expect(falls).toBe(0);
  });
});
