import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/domain/math';
import { IDLE } from '../../src/domain/pose';
import { course, SLABS, type LowGap } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, FLAT = () => 0; type B = Puppet['brain']; type Want = Partial<typeof IDLE>;
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2;
/** Points at a spot `far` metres ahead (or that way), from half a second to one second, then throws. */
function play(seconds: number, aim: Vec, more: (t: number, b: B, p: Puppet) => Want = () => ({}), { ground = FLAT as (x: number) => number, x = 0, way = 1 as 1 | -1, control = .5, heavy = 1, gaps = [] as LowGap[] } = {}) {
  const p = new Puppet(ground, x, [], ground === course ? SLABS : [], [], gaps), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = heavy; b.place(x, way, .95);
  const r = { p, b, states: new Set<string>(), top: 0, time: 0, deep: 0, lag: 0, high: 0, fast: 0, aim: null as Vec | null, jerk: 0, where: '' }; let towing = 0; let last: Vec[] | null = null, speeds: number[] = [];
  for (let k = 0; k * DT < seconds; k++) {
    const t = k * DT; Object.assign(b.input, IDLE, { aiming: t > .5 && t < 1, aim, hook: at(t, 1), ...more(t, b, p) }); p.step(DT); r.states.add(p.state); if (at(t, .95)) r.aim = b.hook.aim; r.high = Math.max(r.high, b.pose.pelvis.y);
    const q = b.pose, all = [q.pelvis, q.head, ...q.knees, ...q.ankles, ...q.hands];
    if (b.towed) { r.time += DT; r.top = Math.max(r.top, Math.abs(b.vx)); r.fast += +b.streaking * DT; r.lag = Math.max(r.lag, Math.hypot(p.pose().pelvis.x - q.pelvis.x, p.pose().pelvis.y - q.pelvis.y)); for (const v of all) r.deep = Math.max(r.deep, ground(v.x) - v.y); }
    if (b.towed || towing) towing++;
    const now = last && all.map((v, i) => Math.hypot(v.x - last![i].x, v.y - last![i].y) / DT); if (now && speeds.length && towing > (b.facing === way ? 2 : 8) && /* turning round is instant */ towing < 40 + r.time / DT) now.forEach((v, i) => { const d = Math.abs(v - speeds[i]); if (d > r.jerk) { r.jerk = d; r.where = `joint ${i} at ${t.toFixed(2)}`; } }); if (now) speeds = now; last = all.map(v => ({ ...v }));
  }
  return r;
}
const spot = (far: number): Vec => ({ x: far, y: -1.4 });

describe('the hook on the ground', () => {
  for (const far of [2.5, 5, 8]) for (const way of [1, -1]) it(`drags him to a spot ${far * way} m away, on his feet`, () => {
    const r = play(5, spot(far * way)); expect(r.aim).toMatchObject({ floor: true }); expect(Math.abs(r.aim!.x - far * way)).toBeLessThan(.3); expect(Math.abs(r.b.x - r.aim!.x)).toBeLessThan(.45); expect(r.b.facing).toBe(way);
    expect([...r.states]).toEqual(['up']); expect(r.deep).toBeLessThan(.05); expect(r.lag).toBeLessThan(.12); expect(r.b.hook.state).toBe('in'); expect(r.p.health).toBe(100); expect(r.jerk, r.where).toBeLessThan(9);
  });
  it('is much faster than a sprint, more so the better he is', () => { const [a, b] = [0, 1].map(control => play(5, spot(8.5), undefined, { control })); expect(a.top).toBeGreaterThan(7.5); expect(b.top).toBeGreaterThan(a.top + 2); expect(b.time).toBeLessThan(1.35); expect(b.fast).toBeGreaterThan(.3); });
  it('pointing about level goes as far as it reaches', () => { const r = play(5, { x: 1, y: 0 }); expect(r.b.x).toBeGreaterThan(8); expect(r.b.x).toBeLessThan(9.6); });
  it('with the stick held he runs on out of it', () => { const r = play(3.5, spot(6), t => ({ move: t > 1.3 ? 1 : 0, run: 1 })); expect(r.b.x).toBeGreaterThan(9); expect([...r.states]).toEqual(['up']); });
  it('jump lets go and leaps with the speed', () => { let from = 0; const r = play(4, spot(8), (t, b) => { const go = b.towed && b.x > 3 && !from; if (go) from = b.x; return { jump: go, run: 1, move: 1 }; }); expect(from).toBeGreaterThan(2.9); expect(r.high).toBeGreaterThan(1.3); expect([...r.states]).toEqual(['up']); });
  it('he can throw it again while he slides, and go on', () => { const r = play(6, spot(8), (t, b) => ({ aiming: t > .5 && t < 1 || t > 1.4 && t < 1.75, hook: at(t, 1) || at(t, 1.75) })); expect(r.b.x).toBeGreaterThan(9); expect(r.time).toBeGreaterThan(1.1); expect([...r.states]).toEqual(['up']); expect(r.deep).toBeLessThan(.05); });
  it('a hole, a step, a low gap or a wall in the way: it goes for the last spot in front of it', () => {
    for (const ground of [(x: number) => (x > 3 && x < 4 ? -3 : 0), (x: number) => (x > 3 ? .5 : 0)]) { const r = play(5, spot(7), undefined, { ground }); expect(r.b.x).toBeGreaterThan(2); expect(r.b.x).toBeLessThan(2.75); expect([...r.states]).toEqual(['up']); }
    const low = play(5, spot(7), undefined, { gaps: [{ from: 3, to: 4, under: 1, top: 5 }] }); expect(low.b.x).toBeGreaterThan(2); expect(low.b.x).toBeLessThan(2.75);
    const r = play(5, spot(5.9), undefined, { ground: x => (x > 6 ? 4 : 0) }); expect(r.b.x).toBeGreaterThan(5); expect(r.b.x).toBeLessThan(5.7); expect([...r.states]).toEqual(['up']);
  });
  it('too close or in the air it does not take', () => { expect(play(3, spot(1)).b.x).toBeCloseTo(0, 1); const up = play(3, spot(5), (t, b) => ({ jump: at(t, .6), aiming: !b.grounded, hook: at(t, .95) })); expect(up.high).toBeGreaterThan(1.1); expect(up.time).toBe(0); });
  it('up and down the hills, at any weight', () => { for (const heavy of [.6, 1.8]) for (const way of [1, -1]) { const r = play(5, { x: way, y: -.18 }, undefined, { ground: course, x: way > 0 ? -11 : -3, heavy }); expect(r.time).toBeGreaterThan(.2); expect(r.deep).toBeLessThan(.06); expect([...r.states]).toEqual(['up']); } });
  it('a blast on the way tears him off the line', () => { const r = play(8, spot(8), (t, b, p) => { if (b.towed && b.x > 3 && p.state === 'up' && t < 3) p.blast({ x: b.x + 1, y: .2 }, 1); return {}; }); expect(r.states.has('down')).toBe(true); expect(r.b.hook.state).toBe('in'); });
  it('a tap never picks the ground', () => { const r = play(3, spot(5), t => ({ aiming: false, hook: at(t, 1) })); expect(r.time).toBe(0); expect(r.b.x).toBeCloseTo(0, 1); });
});
