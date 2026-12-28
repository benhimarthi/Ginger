import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PARTS } from '../../src/physics/parts';
import { Puppet } from '../../src/physics/puppet';
import { course, wayOut } from '../../src/domain/terrain';
const DT = 1 / 120, D = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const log = (...a: unknown[]) => process.env.LOG && appendFileSync(process.env.LOG, a.join(' ') + '\n');
const flat = () => 0;

function run(p: Puppet, secs: number, each?: (t: number) => void) {
  const r = { gap: 0, off: 0, foot: 0, low: 9, where: '', gapAt: '', states: new Set<string>(), speed: 0 };
  for (let t = 0; t < secs; t += DT) {
    each?.(t); p.step(DT);
    const q = p.pose(), g = p.brain.pose;
    r.states.add(p.state);
    for (const i of [0, 1]) {
      const g0 = r.gap; r.gap = Math.max(r.gap, D(q.hips[i], q.knees[i]) - .45, Math.abs(D(q.knees[i], q.ankles[i]) - .43), Math.abs(D(q.shoulders[i], q.elbows[i]) - .3)); if (r.gap > g0) r.gapAt = p.state + p.probe().map((q, k) => q.split > .1 ? PARTS[k].name : '').join('') + t.toFixed(1) + '@' + q.pelvis.x.toFixed(1);
      if (p.brain.feet[i].mode === 'plant' && p.brain.feet[i].since > .04) r.foot = Math.max(r.foot, D(q.ankles[i], g.ankles[i]));
    }
    r.off = Math.max(r.off, D(q.head, g.head), D(q.pelvis, g.pelvis));
    p.probe().forEach(({ at: c, v }, i) => { expect(Number.isFinite(c.x + c.y)).toBe(true); const o = wayOut((p as any).ground, c), h = o.x || o.y ? -Math.hypot(o.x, o.y) : c.y - (p as any).ground(c.x); if (h < r.low) { r.low = h; r.where = p.state + ' ' + PARTS[i].name; } r.speed = Math.max(r.speed, v); });
  }
  return r;
}
const show = (n: string, r: any, p: Puppet) => log(n, 'gap', r.gap.toFixed(3), r.gapAt, 'off', r.off.toFixed(3), 'foot', r.foot.toFixed(3), 'low', r.low.toFixed(2), r.where, 'speed', r.speed.toFixed(1), [...r.states].join('>'), 'x', p.brain.x.toFixed(2), p.last.result);
const standing = (p: Puppet) => { const q = p.pose(); expect(p.state).toBe('up'); expect(q.head.y - (p as any).ground(q.head.x)).toBeGreaterThan(1.45); expect(Math.min(...p.strength)).toBeGreaterThan(.99); };

describe('physical body', () => {
  for (const [n, set] of [['stand', {}], ['walk', { move: 1 }], ['run', { move: 1, run: 1 }], ['run left', { move: -1, run: 1 }]] as const)
    it(`${n}: the real parts follow the IK pose`, () => {
      const p = new Puppet(course), go = () => Object.assign(p.brain.input, set, { move: Math.abs(p.brain.x) > 11.5 ? 0 : (set as any).move ?? 0 }); run(p, 1, go); const r = run(p, 4, go); show(n, r, p);
      expect(r.off).toBeLessThan(.06); expect(r.foot).toBeLessThan(.05); expect([...r.states]).toEqual(['up']);
    });
  for (const [part, name] of [[4, 'head'], [3, 'chest'], [0, 'pelvis'], [6, 'shin'], [9, 'forearm']] as const)
    for (const [j, res] of [[10, 'light'], [45, 'medium'], [70, 'hard'], [170, 'huge']] as const) for (const dir of [1, -1])
      it(`${name} hit ${res} ${dir}`, () => {
        const p = new Puppet(flat); run(p, .5);
        p.punch(part, { x: dir * j, y: 0 }, p.centre(part));
        const r = run(p, .6), s = p.state; const r2 = run(p, 7);
        show(`${name} ${j * dir} [${s}]`, { ...r, gap: Math.max(r.gap, r2.gap), low: Math.min(r.low, r2.low), where: r.low < r2.low ? r.where : r2.where, speed: Math.max(r.speed, r2.speed), states: new Set([...r.states, ...r2.states]) }, p);
        if (j <= 45) expect(r2.states.has('down')).toBe(false);
        if (j === 170) expect(r.states.has('down')).toBe(true);
        if (part === 3 && j === 45) { expect(r.off).toBeGreaterThan(.06); expect(p.brain.x * dir).toBeGreaterThan(.05); }
        expect(Math.max(r.gap, r2.gap)).toBeLessThan(.06); expect(r2.low).toBeGreaterThan(-.2);
        standing(p);
      });
  it('a thrown ball knocks it, and walking into a resting ball does not', () => {
    const p = new Puppet(flat); p.throwBall({ x: -2, y: 1.4 }, { x: 9, y: 1 }, 5);
    const r = run(p, 1.5); show('ball', r, p); log('ball impulse', p.last.impulse.toFixed(0), 'of', 45); expect(p.last.impulse).toBeGreaterThan(20); expect(p.last.impulse).toBeLessThan(75);
    const q = new Puppet(flat); q.throwBall({ x: 1.2, y: .2 }, { x: 0, y: 0 }, 6); q.brain.input.move = 1;
    const r2 = run(q, 3); show('kick', r2, q); expect(r2.states.has('down')).toBe(false);
  });
  for (const seed of [11, 42, 77]) it(`survives a beating while moving over the course, ${seed}`, { timeout: 30000 }, () => {
    let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    const p = new Puppet(course);
    const r = run(p, 12, () => {
      if (R() < .006) { const i = Math.floor(R() * PARTS.length), a = R() * 6.28, j = 15 + R() * 150; p.punch(i, { x: Math.cos(a) * j, y: Math.sin(a) * j }, p.centre(i)); }
      if (R() < .004) p.throwBall({ x: p.brain.x + (R() < .5 ? -2 : 2), y: p.brain.pose.pelvis.y + R() }, { x: 0, y: 0 }, 2 + R() * 10);
      if (R() < .008) Object.assign(p.brain.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), crouch: R() < .2, jump: R() < .3 });
      if (Math.abs(p.brain.x) > 11.5) p.brain.input.move = -Math.sign(p.brain.x);
    });
    show('beating', r, p); expect(r.gap).toBeLessThan(.12); expect(r.low).toBeGreaterThan(-.2);
    Object.assign(p.brain.input, { move: 0, run: 0, crouch: false }); run(p, 9); standing(p);
  });
});
