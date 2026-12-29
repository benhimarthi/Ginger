import { describe, expect, it } from 'vitest';
import { StayLow } from '../../src/app/play/stay-low';
import { IDLE } from '../../src/domain/pose';
import type { LowGap } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, gap = (from: number, to: number, under: number): LowGap => ({ from, to, under, top: 5 });
/** How deep a pose is inside the wall over a gap. */
const inside = (q: Puppet['brain']['pose'], g: LowGap) => Math.max(0, ...[q.head, q.pelvis, ...q.spine, ...q.knees, ...q.ankles].map(v => Math.min(v.x - g.from, g.to - v.x, v.y + (v === q.head ? .1 : .03) - g.under)));
/** Moving at the gap, with Crouch tapped this far before it (0 = never). */
function go(g: LowGap, input: object, press: number, { way = 1 as 1 | -1, held = false, seconds = 7, weight = 1 } = {}) {
  const near = way > 0 ? g.from : g.to, p = new Puppet(() => 0, near - way * 8, [], [], [], [g]), b = p.brain, stay = new StayLow(); b.place(b.x, way, .9); b.agility = 1.6; b.heavy = weight;
  let since = -1, cut = 0, slid = 0, was = false, rolled = false, low = 9, turns = 0; const states = new Set<string>();
  for (let k = 0; k < seconds / DT; k++) {
    if (since < 0 && press && k > 1 && (near - b.x) * way < press) since = k;
    if (k % 2 === 0) { const button = since >= 0 && (held || k - since < 12), want = { ...IDLE, move: way, ...input, crouch: button }; stay.apply(want, button, b, p.state === 'up'); Object.assign(b.input, want); }
    p.step(DT); cut = Math.max(cut, inside(p.pose(), g)); states.add(p.state); if (b.tumbling && !was) slid++; was = b.tumbling; rolled ||= b.rolling; turns = Math.max(turns, b.turnsUnder); low = Math.min(low, b.pose.head.y);
  }
  return { b, p, stay, cut, slid, rolled, turns, low, states: [...states], past: (b.x - (way > 0 ? g.to : g.from)) * way };
}

describe('low gaps', () => {
  for (const [pace, input, v] of [['walk', {}, 1.4], ['run', { run: 1 }, 3.5], ['sprint', { run: 1, sprint: 1 }, 5.8]] as const) for (const way of [1, -1] as const) for (const wide of [1.2, 3])
    it(`${pace}, ${way > 0 ? 'right' : 'left'}, ${wide} m: crouch rolls through and he goes on`, () => {
      for (const press of pace === 'walk' ? [.9, .6] : [2.6, 1.8, 1, .7]) { const r = go(gap(0, wide, .9), input, press, { way, seconds: 11 }); expect(r.past).toBeGreaterThan(2); expect(r.cut).toBeLessThan(.02); expect(r.slid).toBe(1); expect(r.rolled).toBe(false); expect(r.states).toEqual(['up']); expect(r.stay.low).toBe(false); expect(Math.abs(r.b.vx)).toBeGreaterThan(v); expect(r.b.pose.head.y).toBeGreaterThan(1.15); }
    });
  it('the longer the gap, the more turns', () => { const turns = [1.2, 3, 8].map(w => go(gap(0, w, .9), { run: 1 }, 1.8, { seconds: 9 })).map(r => { expect(r.past).toBeGreaterThan(1); expect(r.cut).toBeLessThan(.02); return r.turns; }); expect(turns).toEqual([2, 3, 5]); });
  it('without crouch it is a wall', () => { for (const input of [{}, { run: 1 }, { run: 1, sprint: 1 }]) for (const high of [.9, 1.5]) { const r = go(gap(0, 1.2, high), input, 0); expect(r.past).toBeLessThan(-1.4); expect(r.cut).toBeLessThan(.02); expect(r.states).toEqual(['up']); } });
  it('heavy and light', () => { for (const weight of [.6, 1.8]) { const r = go(gap(0, 1.2, .9), { run: 1 }, 1.8, { weight, seconds: 9 }); expect(r.past).toBeGreaterThan(2); expect(r.cut).toBeLessThan(.02); } });
  it('crouch held: he stays low after it', () => { const r = go(gap(0, 1.2, .9), { run: 1 }, 1.8, { held: true }); expect(r.past).toBeGreaterThan(2); expect(r.b.ducked).toBeGreaterThan(.95); });
  it('far from a gap crouch still rolls', () => { const r = go(gap(0, 1.2, .9), { run: 1 }, 5); expect(r.rolled).toBe(true); expect(r.past).toBeLessThan(-1); });
  it('a higher one is passed crouched, walking or running', () => { for (const input of [{}, { run: 1 }]) { const r = go(gap(0, 1.4, 1.5), input, 7.97, { seconds: 12 }); expect(r.past).toBeGreaterThan(1); expect(r.cut).toBeLessThan(.02); expect(r.slid).toBe(0); expect(r.stay.low).toBe(true); } });
  it('under it he cannot stand up, jump or flip', () => {
    const g = gap(0, 6, 1.5), p = new Puppet(() => 0, -2, [], [], [], [g]), b = p.brain; b.agility = 1.6; let cut = 0;
    for (let k = 0; k < 1500; k++) { const t = k * DT; Object.assign(b.input, { move: t < 5 ? 1 : 0, crouch: t < 5, sprint: t > 7 && t < 7.2 ? 1 : 0, jump: k === 720, flip: k === 780, forth: k === 1000, back: k === 1100 }); p.step(DT); cut = Math.max(cut, inside(p.pose(), g)); }
    expect(cut).toBeLessThan(.02); expect(b.x).toBeGreaterThan(.5); expect(b.x).toBeLessThan(5.5); expect(p.state).toBe('up'); expect(b.ducked).toBeGreaterThan(.9);
  });
  it('knocked over inside, he drags himself out before he gets up', () => {
    for (const x of [.6, 1.5, 2.5]) { const g = gap(0, 3, .9), p = new Puppet(() => 0, -4, [], [], [], [g]), b = p.brain; b.agility = 1.6; let k = 0, cut = 0;
      for (; k < 900 && b.x < x; k++) { Object.assign(b.input, { move: 1, run: 1, crouch: b.x > -1.8 && b.x < -1.5 }); p.step(DT); }
      expect(b.x).toBeGreaterThan(x - .01); Object.assign(b.input, IDLE); (p as unknown as { fall(t: number): void }).fall(0); for (let j = 0; j < 1800; j++) { p.step(DT); if (p.state !== 'down') cut = Math.max(cut, inside(p.pose(), g)); }
      expect(p.state).toBe('up'); expect(b.x < -.2 || b.x > 3.2).toBe(true); expect(cut).toBeLessThan(.06); }
  });
  for (const part of [0, 1, 2, 3]) it(`whatever is pressed, he ends up on his feet and never deep in the wall, ${part + 1} of 4`, () => {
    for (let seed = part * 4 + 1; seed <= part * 4 + 4; seed++) { let s = seed * 7919; const R = () => (s = s * 16807 % 2147483647) / 2147483647, gs = [gap(0, 1.2, .9), gap(4, 7, .9), gap(10, 11.4, 1.5)], p = new Puppet(() => 0, -3, [], [], [], gs), b = p.brain, stay = new StayLow(); b.agility = 1.6; b.control = R();
      let want = { ...IDLE }, button = false, bad = 0;
      for (let k = 0; k < 3000; k++) {
        if (k % 40 === 0) { want = { ...IDLE, move: R() < .15 ? 0 : R() < .7 ? 1 : -1, run: +(R() < .6), sprint: +(R() < .3), jump: R() < .15, flip: R() < .08, forth: R() < .08, back: R() < .08 }; button = R() < .35; }
        if (k % 2 === 0) { const w = { ...want, crouch: button }; stay.apply(w, button, b, p.state === 'up'); Object.assign(b.input, w); want.jump = want.flip = want.forth = want.back = false; }
        if (R() < .0004) p.blast({ x: b.x + R() * 3 - 1.5, y: .2 }, .5); p.step(DT); if (!Number.isFinite(b.x)) bad++; if (p.state === 'up') for (const g of gs) { const { x, y } = b.pose.pelvis; if (inside(b.pose, g) > .5 || y > g.under && x > g.from && x < g.to) bad++; } // a raised leg may brush the wall, the hips never go in
      }
      expect(bad, `seed ${seed}`).toBe(0); if (p.health > 0) { Object.assign(b.input, IDLE); for (let k = 0; k < 1400; k++) p.step(DT); expect(p.state, `seed ${seed}`).toBe('up'); }
    }
  }, 60000);
});
