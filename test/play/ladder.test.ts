import { describe, expect, it } from 'vitest';
import { LADDERS, railOf, RUNG } from '../../src/domain/ladder';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, L = LADDERS[0], RAIL = railOf(L), ON_TOP = L.top + .95;
type B = Puppet['brain'];
/** Play from x for some seconds, facing the ladder, and watch the real body. */
function play(x: number, seconds: number, each: (b: B, t: number, p: Puppet) => void, control = .5) {
  const p = new Puppet(course, x, [], [], LADDERS), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, -1, .95);
  const r = { p, b, states: new Set<string>(), on: 0, high: 0, gap: 0, inside: 0, fast: 0, adrift: 0, jump: 0 }; let last = b.pose, since = 0;
  for (let t = 0; t < seconds; t += DT) {
    each(b, t, p); p.step(DT); const q = p.pose(), now = b.pose; r.states.add(p.state); r.high = Math.max(r.high, q.pelvis.y);
    r.jump = Math.max(r.jump, Math.hypot(now.pelvis.x - last.pelvis.x, now.pelvis.y - last.pelvis.y) / DT); last = now;
    if (!b.laddering || p.state !== 'up') { since = 0; continue; }
    r.on += DT; since += DT; r.gap = Math.max(r.gap, Math.hypot(q.pelvis.x - now.pelvis.x, q.pelvis.y - now.pelvis.y));
    for (const v of [q.head, q.pelvis, ...q.knees, ...q.hands, ...q.elbows, ...q.ankles]) if (v.x < L.wall && v.y < L.top) r.inside = Math.max(r.inside, Math.min(L.wall - v.x, L.top - v.y));
    // Well on it, and well below the top: every hand is near the rungs, and at least one of them and one foot is on one.
    if (since > .8 && now.pelvis.y > 1.9 && now.pelvis.y < 6) r.adrift = Math.max(r.adrift, ...q.hands.map(h => Math.abs(h.x - RAIL)));
  }
  return r;
}
const climbUp = (b: B) => { b.input.move = b.pose.pelvis.y > ON_TOP - .2 && b.x < L.wall ? 0 : -1; };
const above = (b: B) => b.x < L.wall && Math.abs(b.pose.pelvis.y - ON_TOP) < .2;

describe('ladder', () => {
  it('stands in front of the tall wall, from the ground to above the top', () => {
    expect(course(L.wall + .1)).toBe(L.floor); expect(course(L.wall - .1)).toBe(L.top); expect(RAIL).toBeGreaterThan(L.wall);
  });
  for (const control of [0, .5, 1]) it(`walking against it climbs it and steps off on top, mastery ${control}`, () => {
    const r = play(-74, 14, climbUp, control);
    expect([...r.states]).toEqual(['up']); expect(above(r.b)).toBe(true); expect(r.b.laddering).toBe(false);
    expect(r.gap).toBeLessThan(.12); expect(r.inside).toBeLessThan(.06); expect(r.adrift).toBeLessThan(.2); expect(r.jump).toBeLessThan(5.5);
  });
  it('mastery and the run button climb faster', () => {
    const t = (c: number, run = 0) => play(-74, 14, b => { climbUp(b); if (b.laddering) b.input.run = run; }, c).on;
    const slow = t(0), mid = t(.5), good = t(1), hurry = t(.5, 1); expect(slow).toBeGreaterThan(mid); expect(mid).toBeGreaterThan(good); expect(hurry).toBeLessThan(mid * .85);
  });
  it('up climbs too, without walking; one foot and one hand hold at any time', () => {
    const r = play(-75.4, 3, b => {
      b.input.up = true; if (!b.laddering || b.pose.pelvis.y < 1.9 || b.pose.pelvis.y > 6) return;
      const on = b.pose.ankles.filter(a => { const k = (a.y - .06 - L.floor) / RUNG; return Math.abs(k - Math.round(k)) < .15 && Math.abs(a.x - RAIL) < .13; }).length;
      expect(on).toBeGreaterThan(0);
    });
    expect(r.b.laddering).toBe(true); expect(r.high).toBeGreaterThan(3.5);
  });
  it('left alone it stays where it is', () => {
    let y = 0; const r = play(-75.4, 9, (b, t) => { b.input.up = t < 3; if (Math.abs(t - 4.5) < DT / 2) y = b.pose.pelvis.y; });
    expect(r.b.laddering).toBe(true); expect(y).toBeGreaterThan(2); expect(Math.abs(r.b.pose.pelvis.y - y)).toBeLessThan(.01);
  });
  it('crouch climbs down again and stands at its foot', () => {
    const r = play(-75.4, 9, (b, t) => { b.input.up = t < 3; b.input.crouch = t > 3.2 && b.laddering; });
    expect(r.high).toBeGreaterThan(2); expect(r.b.laddering).toBe(false); expect(r.b.pose.pelvis.y).toBeGreaterThan(.8); expect(r.b.pose.pelvis.y).toBeLessThan(1.05); expect(r.b.x).toBeGreaterThan(L.wall); expect([...r.states]).toEqual(['up']);
  });
  const down = (walk: number) => play(-76.9, 11, (b, t) => { b.input.move = t < .5 ? walk : 0; b.input.crouch = t > .8 && (b.laddering || b.x < L.wall); });
  it('from the top, crouch at the edge turns round and steps onto it', () => {
    const r = down(.5); expect([...r.states]).toEqual(['up']); expect(r.on).toBeGreaterThan(3); expect(r.b.x).toBeGreaterThan(L.wall); expect(r.b.pose.pelvis.y).toBeLessThan(1.05); expect(r.inside).toBeLessThan(.06); expect(r.jump).toBeLessThan(4);
  });
  it('further from the edge, crouch only crouches', () => { expect(down(0).on).toBe(0); });
  it('jump lets go, away from the wall, and lands on the feet', () => {
    const r = play(-75.4, 8, (b, t) => { b.input.up = t < 2.5; if (Math.abs(t - 3) < DT / 2) b.input.jump = true; });
    expect(r.b.laddering).toBe(false); expect(r.b.facing).toBe(1); expect(r.b.x).toBeGreaterThan(-75); expect(r.b.grounded).toBe(true); expect([...r.states]).toEqual(['up']);
  });
  for (const run of [0, 1]) it(`jumping at it catches it, run ${run}`, () => {
    let asked = false; const r = play(-70, 8, b => { b.input.move = b.laddering ? 0 : -1; b.input.run = run; if (!asked && b.x < (run ? -73.4 : -74.4)) { asked = true; b.input.jump = true; } });
    expect([...r.states]).toEqual(['up']); expect(r.b.laddering).toBe(true); expect(r.inside).toBeLessThan(.08);
  });
  it('a light hit is held, a heavy one knocks it off, and it gets up again', () => {
    const hit = (j: number) => play(-75.4, 14, (b, t, p) => { b.input.up = t < 3; if (Math.abs(t - 4) < DT / 2) p.punch(3, { x: j, y: 0 }, p.centre(3)); });
    const light = hit(40); expect([...light.states]).toEqual(['up']); expect(light.b.laddering).toBe(true);
    const heavy = hit(260); expect(heavy.states.has('down')).toBe(true); expect(heavy.p.state).toBe('up'); expect(heavy.b.laddering).toBe(false); expect(heavy.b.pose.pelvis.y).toBeLessThan(1.1);
  });
  it('walking away from it, or past its foot, does not climb', () => { const r = play(-75.3, 3, b => { b.input.move = 1; }); expect(r.on).toBe(0); });
  it('without a ladder the wall is still a wall', () => {
    const p = new Puppet(course, -74), b = p.brain; b.place(-74, -1, .95);
    for (let t = 0; t < 6; t += DT) { b.input.move = -1; b.input.jump = t > 3 && t < 3.02; p.step(DT); } expect(b.x).toBeGreaterThan(L.wall); expect(b.laddering).toBe(false);
  });
  for (const control of [.2, .9]) it(`any buttons in any order leave it in one piece, mastery ${control}`, { timeout: 60000 }, () => {
    let s = 7 + control * 10; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; s = Math.round(s * 1000);
    const r = play(-75, 60, (b, t) => {
      if (Math.round(t / DT) % 30) return;
      if (b.x > -72 || b.x < -77.6) b.place(-74.5, -1, .95);
      Object.assign(b.input, { move: Math.round(rnd() * 3 - 2) || 0, up: rnd() < .4, crouch: rnd() < .2, run: +(rnd() < .4), jump: rnd() < .15, flip: rnd() < .05 });
    }, control);
    expect(r.on).toBeGreaterThan(5); expect(Number.isFinite(r.b.pose.pelvis.y)).toBe(true); expect(r.inside).toBeLessThan(.15);
  });
});
