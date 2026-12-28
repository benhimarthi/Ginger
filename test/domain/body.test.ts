import { describe, expect, it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { SIZE } from '../../src/domain/anatomy';
import { Body } from '../../src/domain/body/body';
import type { Handle } from '../../src/domain/pose';
import { course } from '../../src/domain/terrain';
const DT = 1 / 120, D = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const log = (...a: unknown[]) => process.env.LOG && appendFileSync(process.env.LOG, a.join(' ') + '\n');
const flat = () => 0;

/** Run and check what must hold on every tick, whatever the player does. */
function run(b: Body, secs: number, each?: (t: number) => void) {
  const g = (b as any).ground;
  let knee = 9, slip = 0, jump = 0, sink = 0, prev = b.pose;
  for (let t = 0; t < secs; t += DT) {
    each?.(t); const f0 = b.facing; b.step(DT);
    const p = b.pose;
    for (const i of [0, 1]) {
      expect(D(p.hips[i], p.knees[i])).toBeCloseTo(SIZE.thigh, 6);
      expect(D(p.knees[i], p.ankles[i])).toBeCloseTo(SIZE.shin, 6);
      expect(D(p.shoulders[i], p.elbows[i])).toBeCloseTo(SIZE.upper, 6);
      if (b.feet[i].mode === 'plant' && b.feet[i].since > .1) slip = Math.max(slip, D(p.ankles[i], b.feet[i].ankle));
    }
    for (const k of ['pelvis', 'head'] as const) jump = Math.max(jump, D(p[k], prev[k]) / DT);
    if (f0 === b.facing) for (const i of [0, 1]) jump = Math.max(jump, D(p.knees[i], prev.knees[i]) / DT / 2);
    for (const k of p.knees) knee = Math.min(knee, k.y - g(k.x));
    if (!b.rolling) sink = Math.max(sink, .3 - p.pelvis.y); // rolling, the hips do touch the ground
    prev = p;
  }
  expect(sink).toBeLessThan(.05);
  return { slip, jump, knee };
}

describe('full body', () => {
  it('stands still without stepping or drifting', () => {
    const b = new Body(flat); run(b, 5);
    const x = b.feet.map(f => f.x); run(b, 5);
    expect(b.feet.map(f => f.x)).toEqual(x);
    expect(b.pose.support![0]).toBeLessThan(b.pose.com.x);
    expect(b.pose.support![1]).toBeGreaterThan(b.pose.com.x);
    expect(b.pose.head.y).toBeGreaterThan(1.5);
  });
  for (const [name, set] of [['walk', {}], ['run', { run: 1 }], ['crouch walk', { crouch: true }]] as const)
    for (const [gname, g] of [['flat', flat], ['course', course]] as const) for (const dir of [1, -1])
      it(`${name} ${dir > 0 ? 'right' : 'left'} on ${gname}: feet do not slide, nothing pops`, () => {
        const b = new Body(g); Object.assign(b.input, set, { move: dir });
        const r = run(b, 6);
        log(name, gname, dir, 'slip', r.slip.toFixed(3), 'speed', r.jump.toFixed(1), 'knee', r.knee.toFixed(2), 'x', b.x.toFixed(1));
        expect(r.slip).toBeLessThan(.04); expect(r.knee).toBeGreaterThan(.04); expect(r.jump).toBeLessThan(9); expect(b.x * dir).toBeGreaterThan(3);
        b.input.move = 0; run(b, 3); const x = b.x; run(b, 1);
        expect(b.x).toBeCloseTo(x, 2); expect(b.feet.every(f => f.mode === 'plant')).toBe(true);
      });
  for (const [x, y, name] of [[.45, 1.3, 'near'], [1, 1.2, 'far in front'], [.6, .1, 'floor'], [.3, .1, 'floor close'], [.9, .1, 'floor far'], [.15, 2.0, 'overhead'], [3, 1, 'metres away'], [-2, 1.1, 'behind']] as const)
    it(`hand gets to a target: ${name}`, () => {
      const b = new Body(flat); b.targets.hand0 = { x, y }; const r = run(b, 6);
      log('hand', name, 'miss', D(b.pose.hands[0], { x, y }).toFixed(3), 'slip', r.slip.toFixed(3), 'speed', r.jump.toFixed(1), 'knee', r.knee.toFixed(2), 'x', b.x.toFixed(2));
      // Known limit: right beside the toes the knees are in the way, so the hand stops a little short.
      expect(D(b.pose.hands[0], { x, y })).toBeLessThan(name === 'floor close' ? .12 : .05); expect(r.knee).toBeGreaterThan(.04); expect(r.jump).toBeLessThan(9);
      const s = b.feet.map(f => f.x); run(b, 2); expect(b.feet.map(f => f.x)).toEqual(s);
    });
  it('jumps, lands and recovers', () => {
    const b = new Body(flat); let top = 0; b.input.jump = true;
    run(b, 2.5, () => { top = Math.max(top, b.pose.pelvis.y); });
    log('jump top', top.toFixed(2));
    expect(top).toBeGreaterThan(1.3); expect(b.grounded).toBe(true); expect(b.pose.pelvis.y).toBeGreaterThan(.88);
  });
  it('survives random dragging and buttons', () => {
    let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    const b = new Body(course), keys: Handle[] = ['head', 'chest', 'pelvis', 'hand0', 'hand1', 'foot0', 'foot1'];
    run(b, 90, () => {
      if (R() < .01) { b.targets = {}; if (R() < .6) b.targets[keys[Math.floor(R() * 7)]] = { x: b.x + (R() - .5) * 4, y: R() * 2.5 }; }
      if (R() < .01) Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), crouch: R() < .3, jump: R() < .4 });
    });
    b.targets = {}; Object.assign(b.input, { move: 0, crouch: false, run: 0 }); run(b, 4);
    expect(b.pose.head.y - course(b.x)).toBeGreaterThan(1.45);
  });
});
