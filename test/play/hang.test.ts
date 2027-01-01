import { describe, expect, it } from 'vitest';
import { StayLow } from '../../src/app/play/stay-low';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, LAST_PIT, SILLS, SLABS } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, OUT = SILLS[0];
type Want = Partial<Commands> & { /** The crouch button. */ tap?: boolean };
/** Play it for some seconds; `each` may look on. */
function play(p: Puppet, seconds: number, want: (t: number) => Want, each: (t: number) => void = () => {}, stay = new StayLow()) {
  const b = p.brain, states = new Set<string>();
  for (let k = 0; k < seconds / DT; k++) { const t = k * DT, { tap = false, ...w } = want(t), c = { ...IDLE, ...w, crouch: tap }; stay.apply(c, tap, b, p.state === 'up'); Object.assign(b.input, c); p.step(DT); states.add(p.state); each(t); }
  return [...states];
}
const once = (t: number, at: number) => Math.abs(t - at) < DT / 2;
/** Standing before a wall this high, or on top of it, at its edge. */
const wall = (high: number, way = 1, on = false) => { const p = new Puppet(x => (x * way > 0 ? high : 0), (on ? 1.2 : -.6) * way), b = p.brain; b.agility = 1.6; b.place(b.x, (on ? -way : way) as 1 | -1, .9); return p; };
const onEdge = (p: Puppet, x: number, y: number) => Math.max(...p.pose().hands.map(h => Math.hypot(h.x - x, h.y - y)));
/** Up at a wall and hanging there. */
const hung = (high = 2.4, way = 1) => { const p = wall(high, way); play(p, 1.6, t => ({ move: t < .5 ? way : 0, jump: once(t, .3) })); expect(p.brain.clinging).toBe(true); return p; };
/** On the ledge over the pit, having jumped up to it. */
const along = () => { const p = new Puppet(course, OUT.from - 1, [], SLABS, [], [], [], SILLS), b = p.brain; b.agility = 1.6; let up = false; play(p, 2.5, () => ({ move: up ? 0 : 1, jump: !up && b.x > OUT.from + .15 && (up = true) })); expect(b.clinging).toBe(true); return p; };

describe('hanging from an edge', () => {
  for (const way of [1, -1]) for (const high of [1.9, 2.4]) it(`letting go of the stick on the way up he stays hanging, pushing on he climbs (${high} m, ${way})`, () => {
    const p = hung(high, way), b = p.brain; let far = 0; expect(play(p, 3, () => ({}), () => { far = Math.max(far, onEdge(p, way * .07, high)); })).toEqual(['up']);
    expect(b.clinging).toBe(true); expect(far).toBeLessThan(.09); expect(p.pose().ankles.every(a => a.x * way < 0 && a.x * way > -.2 && a.y > .05)).toBe(true);
    play(p, 3.5, t => ({ move: t < 2.5 ? way : 0 })); expect(b.grounded && !b.clinging).toBe(true); expect(b.pose.pelvis.y).toBeGreaterThan(high + .8);
  });
  it('up or jump climbs as well', () => { for (const key of ['up', 'jump'] as const) { const p = hung(); play(p, 3, t => ({ [key]: once(t, .1) })); expect(p.brain.pose.pelvis.y).toBeGreaterThan(3.2); } });
  it('a tap on crouch lets go, and he does not catch the edge again', () => { const p = hung(), b = p.brain; let again = 0; expect(play(p, 2, t => ({ tap: t > .1 && t < .2 }), t => { if (t > .2 && b.clinging) again++; })).toEqual(['up']); expect(again).toBe(0); expect(b.grounded).toBe(true); expect(b.pose.pelvis.y).toBeLessThan(1); expect(b.x).toBeLessThan(0); });
  it('leaning away he lets go with one hand; jump then leaps off, facing the other way', () => {
    const p = hung(), b = p.brain; play(p, 1, () => ({ move: -1 })); const on = b.pose.hands.filter(h => Math.hypot(h.x - .07, h.y - 2.4) < .1).length; expect(on).toBe(1); expect(b.clinging).toBe(true);
    expect(play(p, 1.5, t => ({ move: -1, jump: once(t, .05) }))).toEqual(['up']); expect(b.x).toBeLessThan(-1.6); expect(b.facing).toBe(-1); expect(b.grounded).toBe(true);
  });
  for (const way of [1, -1]) it(`creeping over an edge he climbs down and hangs there (${way})`, () => {
    const p = wall(2.4, way, true), b = p.brain, stay = new StayLow(); let into = 0;
    expect(play(p, 5, t => ({ move: t > .8 && t < 3 ? -way : 0, tap: t > .1 && t < .2 }), t => { for (const v of [p.pose().pelvis, p.pose().head, ...p.pose().knees, ...(t > 2.2 ? p.pose().ankles : []) /* a shoe dips while he turns round in a crouch */]) into = Math.max(into, Math.min(v.x * way, 2.4 - v.y)); }, stay)).toEqual(['up']);
    expect(b.clinging).toBe(true); expect(b.facing).toBe(way); expect(onEdge(p, way * .07, 2.4)).toBeLessThan(.09); expect(into).toBeLessThan(.07); expect(stay.low).toBe(false);
  });
  it('from a platform the legs dangle, and he gets back up', () => {
    const s = SLABS[0], p = new Puppet(course, s.from - 2, [], SLABS), b = p.brain; b.agility = 1.6; let asked = false;
    play(p, 3, () => ({ move: b.climbing || b.clinging ? 0 : 1, jump: !asked && b.x > s.from - 1 && (asked = true) })); expect(b.clinging).toBe(true); expect(b.pose.ankles.every(a => a.y < s.y - 1.4)).toBe(true);
    play(p, 3, t => ({ move: t < 2 ? 1 : 0 })); expect(b.raised).toBeGreaterThan(2); play(p, 6, t => ({ move: t > .6 ? -1 : 0, tap: t > .1 && t < .2 })); expect(b.clinging).toBe(true); expect(onEdge(p, s.from + .07, s.y)).toBeLessThan(.1);
  });
  it('off a low step he just walks, and upright he walks off as ever', () => {
    let hang = 0; for (const [high, low] of [[1.2, true], [2.4, false]] as const) { const p = wall(high, 1, true); play(p, 5, t => ({ move: t > .8 ? -1 : 0, tap: low && t > .1 && t < .2 }), () => { if (p.brain.clinging) hang++; }); expect(p.brain.x).toBeLessThan(-1); } expect(hang).toBe(0);
  });
});
describe('along a ledge', () => {
  it('hand over hand both ways: the hand that holds stays where it is, and he turns to go back', () => {
    const p = along(), b = p.brain, x0 = b.x; let slip = 0, was = b.pose.hands.map(h => ({ ...h })), swaps = 0, on = -1;
    const look = () => { const now = b.pose.hands.map(h => ({ ...h })), v = now.map((h, i) => Math.hypot(h.x - was[i].x, h.y - was[i].y) / DT); slip = Math.max(slip, Math.min(...v)); const free = v[0] > v[1] ? 0 : 1; if (v[free] > .8 && free !== on) { on = free; swaps++; } was = now; };
    expect(play(p, 4, t => ({ move: t < 3 ? 1 : 0 }), look)).toEqual(['up']); expect(b.x - x0).toBeGreaterThan(3.6); expect(b.x - x0).toBeLessThan(6); expect(swaps).toBeGreaterThan(5); expect(slip).toBeLessThan(.05); expect(b.facing).toBe(1);
    const x1 = b.x; play(p, 2.5, () => ({ move: -1 })); expect(b.x).toBeLessThan(x1 - 1.2); expect(b.facing).toBe(-1); expect(b.clinging).toBe(true);
  });
  it('faster with run held, slower when heavy', () => { const far = (w: Want, heavy = 1) => { const p = along(), x = p.brain.x; p.brain.heavy = heavy; play(p, 2.5, () => ({ move: 1, ...w })); return p.brain.x - x; }; const a = far({}); expect(far({ run: 1 })).toBeGreaterThan(a * 1.3); expect(far({}, 1.8)).toBeLessThan(a * .9); });
  it('stops at the end, leaps over to the next ledge, and gets across the pit', () => {
    const p = along(), b = p.brain; play(p, 7, () => ({ move: 1, run: 1 })); expect(b.clinging).toBe(true); expect(b.x).toBeLessThan(OUT.to); expect(b.x).toBeGreaterThan(OUT.to - .7);
    play(p, 1.2, t => ({ move: 1, run: 1, jump: once(t, .1) })); expect(b.clinging).toBe(true); expect(b.x).toBeGreaterThan(SILLS[1].from);
    play(p, 6, () => ({ move: 1, run: 1 })); expect(play(p, 1.5, t => ({ tap: t > .1 && t < .2 }))).toEqual(['up']); expect(b.x).toBeGreaterThan(LAST_PIT.to); expect(b.pose.pelvis.y).toBeGreaterThan(7.2);
  });
  it('a running jump takes hold of it and swings', () => { const p = new Puppet(course, OUT.from - 4, [], [], [], [], [], SILLS), b = p.brain; b.agility = 1.6; let asked = false, wide = 0; expect(play(p, 3, () => ({ move: 1, run: 1, jump: !asked && b.x > OUT.from - 1 && (asked = true) }), () => { if (b.clinging) wide = Math.max(wide, b.pose.pelvis.x - b.pose.shoulders[0].x); })).toEqual(['up']); expect(b.clinging).toBe(true); expect(wide).toBeGreaterThan(.15); });
  it('with crouch held he goes by underneath', () => { const p = new Puppet(course, OUT.from + .3, [], [], [], [], [], SILLS), b = p.brain; let on = 0; for (let k = 0; k < 200; k++) { Object.assign(b.input, { ...IDLE, jump: k === 10, crouch: k > 30 }); p.step(DT); on += +b.clinging; } expect(on).toBe(0); });
  it('with one arm he can hang, but not get along', () => { const p = along(), x = p.brain.x; p.sever(8); expect(p.brain.arms).toBe(1); play(p, 2, () => ({ move: 1 })); expect(p.brain.clinging).toBe(true); expect(Math.abs(p.brain.x - x)).toBeLessThan(.3); });
  it('a blast knocks him off', () => { const p = along(); p.blast({ x: p.brain.x + .5, y: p.brain.pose.pelvis.y }, 1); play(p, .3, () => ({})); expect(p.brain.clinging).toBe(false); expect(p.state).not.toBe('up'); });
  for (const part of [0, 1, 2]) it(`whatever is pressed, nothing breaks, ${part + 1} of 3`, () => {
    let all = 0; for (let seed = part * 4 + 1; seed <= part * 4 + 4; seed++) {
      let s = seed * 7919, bad = 0, hang = 0; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = seed % 2 ? along() : hung(2.4), b = p.brain; b.control = R(); let w: Want = {}, last = b.pose;
      play(p, 22, t => { if (Math.round(t / DT) % 45 === 0) w = { move: R() < .3 ? 0 : R() < .5 ? 1 : -1, run: +(R() < .4), jump: R() < .22, up: R() < .1, flip: R() < .1, back: R() < .08, forth: R() < .08, tap: R() < .3 }; else w = { ...w, jump: false, flip: false, back: false, forth: false }; return w; },
        () => { hang += +b.clinging; const q = b.pose; if (!Number.isFinite(q.pelvis.x) || p.state === 'up' && Math.hypot(q.pelvis.x - last.pelvis.x, q.pelvis.y - last.pelvis.y) > .22) bad++; last = q; });
      expect(bad, `seed ${seed}`).toBe(0); all += hang; if (p.health > 0) { play(p, 6, t => ({ tap: t > .1 && t < .2 })); expect(p.state, `seed ${seed}`).toBe('up'); }
    } expect(all).toBeGreaterThan(100);
  }, 60000);
});
