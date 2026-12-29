import { describe, expect, it } from 'vitest';
import { StayLow } from '../../src/app/play/stay-low';
import { IDLE } from '../../src/domain/pose';
import { course, GAPS, SLABS, TUNNEL, type LowGap } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, FLAT = () => 0, gap = (from: number, to: number, under: number): LowGap => ({ from, to, under, top: 5 }); type Now = Partial<typeof IDLE> & { button?: boolean };
function play(seconds: number, now: (t: number, p: Puppet) => Now, { ground = FLAT as (x: number) => number, x = 0, way = 1 as 1 | -1, gaps = [] as readonly LowGap[], heavy = 1 } = {}) {
  const p = new Puppet(ground, x, [], SLABS, [], gaps), b = p.brain, stay = new StayLow(); b.agility = 1.6; b.heavy = heavy; b.place(x, way, .95);
  const r = { p, b, stay, roof: 0, where: '', deep: 0, lag: 0, high: 0, slip: 0, flat: 0, crept: 0, states: new Set<string>() }; let last = b.pose, on = 0;
  for (let k = 0; k * DT < seconds; k++) {
    if (k % 2 === 0) { const { button = false, ...rest } = now(k * DT, p), want = { ...IDLE, ...rest, crouch: button }; stay.apply(want, button, b, p.state === 'up'); Object.assign(b.input, want); }
    p.step(DT); r.states.add(p.state); const q = b.pose, joints = [q.head, q.pelvis, ...q.spine, ...q.knees, ...q.ankles, ...q.hands, ...q.elbows]; on = b.creeping ? on + DT : 0;
    if (b.creeping) { r.crept += DT; r.flat = Math.max(r.flat, b.flat); r.lag = Math.max(r.lag, Math.hypot(p.pose().pelvis.x - q.pelvis.x, p.pose().pelvis.y - q.pelvis.y)); for (const v of joints) { r.deep = Math.max(r.deep, ground(v.x) - v.y); for (const g of gaps) if (v.x > g.from && v.x < g.to && v.y < g.top) { const d = Math.min(v.x - g.from, g.to - v.x, v.y + (v === q.head ? .11 : .03) - g.under); if (d > r.roof) { r.roof = d; r.where = `${(k * DT).toFixed(2)} joint ${joints.indexOf(v)} at ${v.x.toFixed(2)} ${v.y.toFixed(2)}, hips ${b.x.toFixed(2)}, facing ${b.facing}, flat ${b.flat.toFixed(2)}`; } } } }
    if (on > 1 && !b.flat) { r.high = Math.max(r.high, q.head.y - ground(q.head.x)); r.slip = Math.max(r.slip, Math.min(...[0, 1].map(i => Math.abs(q.hands[i].x - last.hands[i].x) / DT))); } last = q;
  }
  return r;
}
const from = (t: number, a: number, b = 1e9) => t >= a && t < b;

describe('crawling', () => {
  it('holding crouch goes down on hands and knees, and the next press gets him up', () => {
    const r = play(3, t => ({ button: from(t, .5, 1.2) })); expect(r.b.creeping).toBe(true); expect(r.b.flat).toBeLessThan(.05); expect(r.b.pose.pelvis.y).toBeLessThan(.6); expect(r.high).toBeLessThan(.9); expect(r.deep).toBeLessThan(.02);
    const up = play(5, t => ({ button: from(t, .5, 1.2) || from(t, 3, 3.1) })); expect(up.b.creeping).toBe(false); expect(up.b.pose.pelvis.y).toBeGreaterThan(.92); expect(up.stay.low).toBe(false);
  });
  it('a tap only crouches; held from a crouch he goes down as well', () => { expect(play(3, t => ({ button: from(t, .5, .6) })).crept).toBe(0); const r = play(4, t => ({ button: from(t, .5, .6) || from(t, 2, 2.6) })); expect(r.b.creeping).toBe(true); });
  for (const way of [1, -1] as const) it(`goes along with a hand always on the ground where it was put, faster in a hurry (${way})`, () => {
    const [walk, run] = [0, 1].map(run => play(6, t => ({ button: from(t, .5, 1.2), move: t > 2 ? way : 0, run }), { way })); expect(walk.b.x * way).toBeGreaterThan(2.8); expect(run.b.x * way).toBeGreaterThan(walk.b.x * way + 1.5);
    for (const r of [walk, run]) { expect(r.slip).toBeLessThan(.25); expect(r.deep).toBeLessThan(.02); expect(r.lag).toBeLessThan(.05); expect([...r.states]).toEqual(['up']); }
  });
  it('turns round on his knees', () => { const r = play(6, t => ({ button: from(t, .5, 1.2), move: t > 2 ? -1 : 0 })); expect(r.b.facing).toBe(-1); expect(r.b.x).toBeLessThan(-1.5); expect(r.b.creeping).toBe(true); });
  it('jump gets him up without a jump', () => { let high = 0; const r = play(5, (t, p) => { high = Math.max(high, p.brain.pose.pelvis.y); return { button: from(t, .5, 1.2), jump: from(t, 3, 3.02) }; }); expect(r.b.creeping).toBe(false); expect(high).toBeLessThan(1.02); });
  for (const way of [1, -1] as const) it(`under something very low he goes flat, and through (${way})`, () => {
    const r = play(16, t => ({ button: from(t, .5, 1.2), move: t > 2 ? way : 0 }), { way, x: -2 * way, gaps: [way > 0 ? gap(0, 3, .62) : gap(-3, 0, .62)] }); expect(r.b.x * way).toBeGreaterThan(4); expect(r.flat).toBeGreaterThan(.95); expect(r.b.flat).toBeLessThan(.05); expect(r.roof).toBeLessThan(.02); expect(r.deep).toBeLessThan(.02); expect(r.lag).toBeLessThan(.05);
  });
  it('crouched, he goes down by himself in front of it and gets up behind it', () => { const r = play(16, t => ({ button: from(t, .5, .6), move: t > 1 ? 1 : 0 }), { x: -2, gaps: [gap(0, 3, .62)] }); expect(r.b.x).toBeGreaterThan(4); expect(r.crept).toBeGreaterThan(4); expect(r.b.creeping).toBe(false); expect(r.b.ducked).toBeGreaterThan(.9); expect(r.roof).toBeLessThan(.02); });
  it('standing, it is a wall, and one too low even to lie under stops him', () => { expect(play(5, () => ({ move: 1 }), { x: -2, gaps: [gap(0, 3, .62)] }).b.x).toBeLessThan(0); const r = play(8, t => ({ button: from(t, .5, 1.2), move: t > 2 ? 1 : 0 }), { x: -2, gaps: [gap(0, 3, .4)] }); expect(r.b.x).toBeLessThan(-.5); expect(r.roof).toBeLessThan(.02); });
  it('inside he cannot get up, and backs out the way he came', () => {
    const r = play(14, t => ({ button: from(t, .5, 1.2) || from(t, 6, 6.1), jump: from(t, 5, 5.02), move: t > 2 && t < 5 ? 1 : t > 7 ? -1 : 0 }), { x: -1.2, gaps: [gap(0, 6, .62)] }); expect(r.roof, r.where).toBeLessThan(.02); expect(r.b.x).toBeLessThan(-.4); expect([...r.states]).toEqual(['up']);
  });
  it('the tunnel on the roof, lower half way, at any weight', { timeout: 30000 }, () => { for (const heavy of [.6, 1.8]) { const r = play(26, t => ({ button: from(t, .5, 1.2), move: t > 2 ? -1 : 0, run: 1 }), { ground: course, gaps: GAPS, x: TUNNEL[2][1] + 1.5, way: -1, heavy }); expect(r.b.x).toBeLessThan(TUNNEL[1][0] - 1); expect(r.roof).toBeLessThan(.02); expect(r.deep).toBeLessThan(.02); expect([...r.states]).toEqual(['up']); } });
  it('stops at an edge and at a wall', () => { for (const end of [-3, 3]) { const r = play(8, t => ({ button: from(t, .5, 1.2), move: t > 2 ? 1 : 0, run: 1 }), { ground: x => (x > 3 ? end : 0) }); expect(r.b.creeping).toBe(true); expect(r.b.x).toBeLessThan(2.6); expect(r.b.x).toBeGreaterThan(1.5); expect(r.deep).toBeLessThan(.03); } });
  it('over the hills he follows the ground', () => { const r = play(10, t => ({ button: from(t, .5, 1.2), move: t > 2 ? -1 : 0, run: 1 }), { ground: course, x: -3, way: -1 }); expect(r.b.x).toBeLessThan(-11); expect(r.deep).toBeLessThan(.05); });
  it('a blast knocks him over, and he gets up again', () => { const r = play(9, (t, p) => { if (Math.abs(t - 3) < DT / 2) p.blast({ x: p.brain.x + 1, y: .1 }, .5); return { button: from(t, .5, 1.2) }; }); expect(r.states.has('down')).toBe(true); expect(r.p.state).toBe('up'); expect(r.b.creeping).toBe(false); });
  for (const part of [0, 1, 2]) it(`whatever is pressed, never through a ceiling or into the ground, ${part + 1} of 3`, { timeout: 60000 }, () => {
    for (let seed = part * 3 + 1; seed <= part * 3 + 3; seed++) {
      let s = seed * 7919, want: Now = {}, bad = 0; const R = () => (s = s * 16807 % 2147483647) / 2147483647, gs = [gap(0, 2.5, .62), gap(5, 7, .95), gap(7, 9, .62), gap(12, 13.4, 1.5)];
      const r = play(28, (t, p) => {
        const q = p.brain.pose; if (!Number.isFinite(q.pelvis.x + q.head.y)) bad++; if (p.state === 'up') for (const g of gs) if (q.pelvis.x > g.from + .1 && q.pelvis.x < g.to - .1 && q.pelvis.y > g.under && q.pelvis.y < g.top) bad++;
        const n: Now = R() < .03 ? { move: R() < .2 ? 0 : R() < .7 ? 1 : -1, run: +(R() < .5), sprint: +(R() < .2), button: R() < .4 } : { ...want }; want = { ...n }; return { ...n, jump: R() < .004, flip: R() < .002, forth: R() < .002, back: R() < .002, aiming: R() < .3, hook: R() < .004 };
      }, { x: -2, gaps: gs }); expect(bad, `seed ${seed}`).toBe(0); expect(r.roof, `seed ${seed} ${r.where}`).toBeLessThan(.25);
    }
  });
});
