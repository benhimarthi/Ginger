import { describe, expect, it } from 'vitest';
import type { Pose } from '../../src/domain/pose';
import { SLABS, type Slab } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, TOP = 2.35, THICK = .2, LONG = 8;
/** A platform from 0 to 8 m with nothing underneath, or mirrored. */
const world = (way = 1, x = -2.5, control = .5): Puppet => {
  const s: Slab = way > 0 ? { from: 0, to: LONG, y: TOP, thick: THICK } : { from: -LONG, to: 0, y: TOP, thick: THICK }, p = new Puppet(() => 0, x * way, [], [s]), b = p.brain; b.agility = 1.6; b.control = control; b.place(x * way, way as 1 | -1, .95); return p;
};
/** How deep a point is inside it. */
const inside = (v: { x: number; y: number }, way: number) => Math.max(0, Math.min(v.x * way, LONG - v.x * way, TOP - v.y, v.y - TOP + THICK));
function play(p: Puppet, way: number, seconds: number, each: (t: number) => void) {
  const seen: { t: number; q: Pose; climbing: boolean }[] = [], states = new Set<string>(); let cut = 0, gap = 0;
  for (let t = 0; t < seconds; t += DT) {
    each(t); p.step(DT); const q = p.pose(), b = p.brain; seen.push({ t, q, climbing: b.climbing }); states.add(p.state);
    if (p.state === 'up') { cut = Math.max(cut, ...[q.head, q.pelvis, ...q.spine, ...q.knees, ...q.ankles].map(v => inside(v, way))); gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y)); }
  }
  return { p, b: p.brain, seen, states: [...states], cut, gap, x: p.brain.x * way, y: p.pose().pelvis.y };
}
/** Jump tapped, or held for `hold` seconds, `away` metres before the edge. */
function up(input: object, away: number, { way = 1, control = .5, hold = 0, seconds = 5, stop = false } = {}) {
  const p = world(way, Object.keys(input).length ? -8 : -2.5, control), b = p.brain; Object.assign(b.input, { move: way, ...input }); let at = -1;
  return play(p, way, seconds, t => { if (at < 0 && b.x * way > -away) { at = t; b.input.jump = true; } b.input.charge = at >= 0 && t - at < hold; if (stop && b.climbing || at >= 0 && b.x * way > 3) b.input.move = 0; });
}

describe('a platform with nothing underneath', () => {
  for (const way of [1, -1]) for (const [name, input, away] of [['walk', {}, .9], ['run', { run: 1 }, 1.8], ['sprint', { sprint: 1 }, 2.2]] as const) it(`${name}: the legs swing through under it, out straight in front, back, and over the edge (${way})`, () => {
    const r = up(input, away, { way }), climb = r.seen.filter(s => s.climbing), u = (v: { x: number }) => v.x * way; let k = 0;
    const find = (w: (q: Pose) => boolean) => { while (k < climb.length && !w(climb[k].q)) k++; return k < climb.length; }, holds = (q: Pose) => q.hands.every(h => Math.abs(h.y - TOP) < .09 && u(h) > -.04 && u(h) < .16);
    const leg = (q: Pose, i: number) => Math.hypot(q.ankles[i].x - q.hips[i].x, q.ankles[i].y - q.hips[i].y);
    expect(find(q => holds(q) && q.pelvis.y < TOP - .8)).toBe(true);
    expect(find(q => holds(q) && [0, 1].every(i => u(q.ankles[i]) > .3 && q.ankles[i].y > q.pelvis.y - .3 && leg(q, i) > .75))).toBe(true);
    expect(find(q => holds(q) && q.ankles.every(a => u(a) < .1 && a.y < q.pelvis.y - .4))).toBe(true);
    expect(find(q => q.ankles.some(a => u(a) < -.6 && a.y > TOP - .15))).toBe(true);
    expect(r.states).toEqual(['up']); expect(r.cut).toBeLessThan(.04); expect(r.gap).toBeLessThan(.12); expect(r.x).toBeGreaterThan(1); expect(r.y).toBeGreaterThan(TOP + .8); expect(r.b.raised).toBeCloseTo(TOP);
  });
  it('mastery makes it quicker; without the stick it stands at the edge', () => {
    const took = (control: number) => up({}, .9, { control }).seen.filter(s => s.climbing).length * DT; expect(took(0)).toBeGreaterThan(took(.5) + .2);
    const r = up({}, .9, { stop: true }); expect(r.x).toBeGreaterThan(.1); expect(r.x).toBeLessThan(.7); expect(r.y).toBeGreaterThan(TOP + .8);
  });
  it('flying at it from further away it catches the edge as well', () => { for (const [input, away, hold] of [[{ run: 1 }, 2.8, .5], [{ run: 1 }, 4.5, .9]] as const) { const r = up(input, away, { hold }); expect(r.seen.some(s => s.climbing)).toBe(true); expect(r.states).toEqual(['up']); expect(r.y).toBeGreaterThan(TOP + .8); expect(r.cut).toBeLessThan(.09); } }); // in full flight a knee may brush the edge
  it('walks and runs through underneath without noticing', () => { for (const input of [{}, { run: 1 }, { sprint: 1 }]) { const p = world(1, -3); Object.assign(p.brain.input, { move: 1, ...input }); const r = play(p, 1, 9, () => {}); expect(r.x).toBeGreaterThan(LONG); expect(Math.max(...r.seen.map(s => s.q.pelvis.y))).toBeLessThan(1.15); expect(r.states).toEqual(['up']); } });
  it('jumping up beneath it stops at the underside, and nobody flips there', () => {
    for (const x of [.3, 3, 7.7]) for (const hold of [0, .9]) { const p = world(1, x), b = p.brain, r = play(p, 1, 3, t => { if (Math.abs(t - .3) < DT / 2) b.input.jump = true; b.input.charge = t > .3 && t < .3 + hold; if (t > 2 && t < 2 + DT * 1.5) b.input.flip = true; }); expect(Math.max(...r.seen.map(s => s.q.head.y))).toBeLessThan(TOP - THICK - .03); expect(r.b.flipping).toBe(false); expect(r.states).toEqual(['up']); expect(r.y).toBeLessThan(1.1); }
  });
  it('on top it is ground like any other: jump, roll, flip, dash, and a drop at the end', () => {
    const p = world(), b = p.brain; let max = 0; const on = up({}, .9, { stop: true }).p, c = on.brain; let t = 0; const go = (s: number, f: () => void) => { f(); for (const end = t + s; t < end; t += DT) { on.step(DT); max = Math.max(max, on.pose().pelvis.y); } };
    expect(b.raised).toBe(0); go(1.6, () => { c.input.move = 1; }); go(2, () => { c.input.move = 0; c.input.flip = true; }); expect(max).toBeGreaterThan(TOP + 1.3); expect(c.raised).toBeCloseTo(TOP); go(1.5, () => { c.input.forth = true; }); expect(c.raised).toBeCloseTo(TOP); expect(on.pose().pelvis.y).toBeGreaterThan(TOP + .8);
    go(6, () => { c.input.move = 1; }); expect(c.x).toBeGreaterThan(LONG); expect(c.raised).toBe(0); expect(on.pose().pelvis.y).toBeLessThan(1.1); expect(on.state).toBe('up');
  });
  it('knocked down on top it lies on the top and gets up there; hit while hanging it falls to the ground', () => {
    const p = up({}, .9, { seconds: 4.6 }).p, b = p.brain; expect(b.raised).toBeCloseTo(TOP); b.input.move = 0; p.punch(3, { x: 230, y: 0 }, p.centre(3)); let low = 9, down = false; for (let t = 0; t < 7; t += DT) { p.step(DT); low = Math.min(low, p.pose().pelvis.y); down ||= p.state === 'down'; } expect(down).toBe(true); expect(low).toBeGreaterThan(TOP); expect(p.state).toBe('up'); expect(p.pose().pelvis.y).toBeGreaterThan(TOP + .8);
    let n = 0; const q = world(), c = q.brain; c.input.move = 1; const r = play(q, 1, 9, () => { if (c.x > -.9 && !n) { n = 1; c.input.jump = true; } if (c.climbing && ++n === 90) { q.punch(3, { x: -260, y: 0 }, q.centre(3)); c.input.move = 0; } }); expect(r.states).toContain('down'); expect(q.state).toBe('up'); expect(r.y).toBeLessThan(1.1);
  });
  for (const seed of [3, 17, 42]) it(`mashed around it, it never breaks or gets stuck in it, seed ${seed}`, { timeout: 30000 }, () => {
    let s = seed, was = 0; const R = () => (s = s * 16807 % 2147483647) / 2147483647, [{ from, to, y }] = SLABS, p = new Puppet(() => 6.5, from - 3, [], SLABS), b = p.brain; b.agility = 1.6; b.control = R(); let got = 0;
    for (let k = 0; k < 60 / DT; k++) {
      if (k % 60 === 0) { b.input.move = b.x < from - 4 ? 1 : b.x > to + 4 ? -1 : R() < .75 ? (R() < .5 ? 1 : -1) : 0; b.input.run = +(R() < .5); b.input.sprint = +(R() < .2); b.input.crouch = R() < .1; }
      if (R() < (Math.min(Math.abs(b.x - from), Math.abs(b.x - to)) < 1.5 ? .08 : .02)) b.input.jump = true; b.input.charge = R() < .5; if (R() < .004) b.input.flip = true; if (R() < .004) b.input.forth = true; if (R() < .003) b.input.back = true; if (R() < .0006) p.punch(3, { x: (R() - .5) * 500, y: 0 }, p.centre(3));
      p.step(DT); const q = p.pose(), v = q.pelvis; expect(Number.isFinite(v.x + v.y + q.head.y)).toBe(true); if (b.raised) got++; const deep = Math.min(v.x - from, to - v.x, y - v.y, v.y - y + .2); was = deep > .04 ? was + 1 : 0; expect(was).toBeLessThan(40); expect(v.y).toBeGreaterThan(6.4);
    }
    expect(got).toBeGreaterThan(100);
  });
});
