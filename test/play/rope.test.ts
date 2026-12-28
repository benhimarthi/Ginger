import { describe, expect, it } from 'vitest';
import { PIT, course, ROPES } from '../../src/domain/terrain';
import { Rope } from '../../src/domain/rope';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, FLOOR = 6.5;
type B = Puppet['brain'];
/** Play from x for some seconds and watch the real body. */
function play(x: number, seconds: number, each: (b: B, t: number, p: Puppet) => void, tweak: (b: B) => void = () => {}) {
  const p = new Puppet(course, x, ROPES), b = p.brain; b.agility = 1.6; b.control = .5; b.place(x, 1, .95); tweak(b);
  const r = { p, b, states: new Set<string>(), gap: 0, off: 0, low: 9, held: 0, caught: 0, left: 0, jerk: 0 }; let was = false, last = b.pose;
  for (let t = 0; t < seconds; t += DT) {
    each(b, t, p); p.step(DT); const q = p.pose(); r.states.add(p.state);
    r.jerk = Math.max(r.jerk, Math.hypot(b.pose.pelvis.x - last.pelvis.x, b.pose.pelvis.y - last.pelvis.y) / DT); last = b.pose;
    if (b.hanging && !was) r.caught++; if (!b.hanging && was) r.left++; was = b.hanging;
    if (!b.hanging) { r.held = 0; continue; }
    r.held += DT; r.gap = Math.max(r.gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
    if (r.held > 1) { // settled: hands on the rope, feet clear of the ground
      const rope = p.ropes.find(k => k.held)!;
      for (const h of q.hands) r.off = Math.max(r.off, Math.min(...Array.from({ length: 80 }, (_, i) => rope.at(i / 79 * rope.spec.length)).map(k => Math.hypot(k.x - h.x, k.y - h.y))));
      r.low = Math.min(r.low, ...q.ankles.map(a => a.y - FLOOR));
    }
  }
  return r;
}
/** Widest angle reached over the last swings, in degrees. */
const wide = (r: { angles: number[] }, n: number) => Math.max(...r.angles.slice(-Math.round(n / DT)).map(Math.abs));
const angle = (p: Puppet, i = 0) => { const { points: q, spec } = p.ropes[i], k = p.ropes[i].held?.at ?? q[q.length - 1]; return Math.atan2(k.x - spec.x, spec.y - k.y) * 180 / Math.PI; };
const jumpUp = (b: B, t: number) => { if (Math.abs(t - .5) < DT / 2) b.input.jump = true; };

describe('rope', () => {
  it('hangs straight, keeps its length, and swings out when it was pulled aside', () => {
    const r = new Rope({ x: 0, y: 5, length: 4 }), long = () => r.points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - r.points[i].x, p.y - r.points[i].y), 0);
    for (let i = 0; i < 240; i++) r.step(DT); expect(Math.abs(r.at(4).x)).toBeLessThan(.001); expect(long()).toBeCloseTo(4, 1);
    r.held = { s: 3, at: { x: 1.8, y: 2.6 } }; for (let i = 0; i < 60; i++) r.step(DT); expect(r.at(3).x).toBeCloseTo(1.8, 2); expect(long()).toBeCloseTo(4, 1);
    r.held = null; let left = 0; for (let i = 0; i < 600; i++) { r.step(DT); left = Math.min(left, r.at(4).x); expect(long()).toBeLessThan(4.25); } expect(left).toBeLessThan(-.5);
    for (let i = 0; i < 6000; i++) r.step(DT); expect(Math.abs(r.at(4).x)).toBeLessThan(.05);
  });
  for (const from of [-.25, 0, .15]) it(`jumping up at it from ${from} m: hangs on, pulls the feet clear, and stays`, () => {
    const r = play(ROPES[0].x + from, 6, jumpUp); expect(r.b.hanging).toBe(true); expect([...r.states]).toEqual(['up']); expect(r.caught).toBe(1);
    expect(r.off).toBeLessThan(.08); expect(r.low).toBeGreaterThan(.4); expect(r.gap).toBeLessThan(.06); expect(Math.abs(angle(r.p))).toBeLessThan(6);
  });
  it('without a jump it walks past', () => { const r = play(56, 5, b => { b.input.move = 1; }); expect(r.caught).toBe(0); expect(r.b.x).toBeGreaterThan(61); });
  for (const first of [1, -1]) it(`hanging still, left and right get it swinging again (${first})`, () => {
    const angles: number[] = [], r = play(ROPES[0].x - .2, 12, (b, t, p) => { jumpUp(b, t); if (b.hanging && t > 3) b.input.move = Math.abs(b.vx) < .1 && Math.abs(angle(p)) < 3 ? first : Math.sign(b.vx); angles.push(angle(p)); });
    expect(Math.max(...angles.slice(200, 340).map(Math.abs))).toBeLessThan(6); expect(wide({ angles }, 4)).toBeGreaterThan(50); expect(wide({ angles }, 4)).toBeLessThan(75);
    expect([...r.states]).toEqual(['up']); expect(r.off).toBeLessThan(.08); expect(r.low).toBeGreaterThan(.4); expect(r.gap).toBeLessThan(.12);
  });
  it('holding one side only is enough, but slower; left alone it dies down, and can be started again', () => {
    const angles: number[] = [], at: number[] = []; play(ROPES[0].x - .2, 60, (b, t, p) => { jumpUp(b, t); b.input.move = t > 3 && t < 13 || t > 53 ? 1 : 0; angles.push(angle(p)); if ([13, 50].some(k => Math.abs(t - k) < DT / 2)) at.push(wide({ angles }, 4)); });
    at.push(wide({ angles }, 4)); expect(at[0]).toBeGreaterThan(20); expect(at[1]).toBeLessThan(at[0] * .4); expect(at[2]).toBeGreaterThan(at[1] + 5);
  }, 20000);
  for (const [name, input] of [['run', { run: 1 }], ['sprint', { sprint: 1 }]] as const) it(`over the pit at a ${name}: catches it in flight, keeps its speed, lets go and lands on the other side`, () => {
    let into = 0, out = 0; const r = play(62.5, 7, (b, _, p) => {
      Object.assign(b.input, { move: 1 }, input); if (b.x > PIT.from - .8 && b.x < PIT.from && b.grounded) b.input.jump = true;
      if (b.hanging && !into) into = b.vx; if (b.hanging && angle(p, 1) > 30) b.input.jump = true; if (!b.hanging && into && !out) out = b.vx;
    });
    expect(r.caught).toBe(1); expect(into).toBeGreaterThan(3); expect(out).toBeGreaterThan(3); expect([...r.states]).toEqual(['up']); expect(r.b.x).toBeGreaterThan(PIT.to + 1); expect(r.b.pose.pelvis.y).toBeGreaterThan(FLOOR + .6); expect(r.jerk).toBeLessThan(12);
  });
  for (const [name, want] of [['on the way forward', 1], ['on the way back', -1], ['hanging still', 0]] as const) it(`jump leaves with one backflip and lands on the feet: ${name}`, () => {
    let flips = 0, was = false, turned = 0, tilt: number | null = null, cut = 0, knee = 9, out = 0, asked = false, jerk = 0, last: { x: number; y: number } | null = null;
    const r = play(ROPES[0].x - .2, 16, (b, t, p) => {
      jumpUp(b, t); if (b.hanging && t > 3 && want) b.input.move = Math.abs(b.vx) < .1 && Math.abs(angle(p)) < 3 ? 1 : Math.sign(b.vx); if (!b.hanging) b.input.move = 0;
      if (!asked && b.hanging && (want ? t > 7 && angle(p) * want > 25 && b.vx * want > 2 : t > 3)) { asked = b.input.jump = true; out = b.vx; }
      if (!asked) return; const q = b.pose; if (tilt !== null) turned += Math.atan2(Math.sin(q.tilt - tilt), Math.cos(q.tilt - tilt)); tilt = q.tilt;
      if (last) jerk = Math.max(jerk, Math.hypot(q.com.x - last.x, q.com.y - last.y) / DT); last = { ...q.com };
      if (b.flipping && !was) flips++; was = b.flipping; const real = p.pose(); for (const v of [real.head, ...real.hands, ...real.ankles]) if (b.flipping) cut = Math.max(cut, FLOOR - v.y); if (!b.flipping && flips) knee = Math.min(knee, ...real.knees.map(k => k.y - FLOOR));
    });
    expect(asked).toBe(true); expect(flips).toBe(1); expect(r.left).toBe(1); expect([...r.states]).toEqual(['up']); expect(r.b.grounded).toBe(true); expect(r.b.facing).toBe(1);
    expect(turned).toBeLessThan(-4); expect(turned).toBeGreaterThan(-8); expect(cut).toBeLessThan(.05); expect(knee).toBeGreaterThan(.02); expect(jerk).toBeLessThan(11); expect(Math.abs(r.b.vx)).toBeLessThan(.1);
    if (want) expect((r.b.x - ROPES[0].x) * Math.sign(out)).toBeGreaterThan(4); else expect(Math.abs(r.b.x - ROPES[0].x)).toBeLessThan(1);
  });
  it('the backflip takes mastery, and more of it lands a faster one on the feet', () => {
    const go = (control: number, x: number, input: object) => { let flips = 0, rolls = 0, asked = false, a = false, c = false; const r = play(x, 9, (b, t, p) => {
      if (x > 62) { Object.assign(b.input, { move: 1 }, input); if (b.x > PIT.from - .8 && b.x < PIT.from && b.grounded) b.input.jump = true; if (b.hanging && angle(p, 1) > 30) asked = b.input.jump = true; }
      else { jumpUp(b, t); if (b.hanging && t > 3 && !asked) asked = b.input.jump = true; }
      if (b.flipping && !a) flips++; if (b.rolling && !c && asked) rolls++; a = b.flipping; c = b.rolling;
    }, b => { b.control = control; }); expect(asked).toBe(true); expect([...r.states]).toEqual(['up']); return { flips, rolls, x: r.b.x }; };
    for (const [control, flips] of [[0, 0], [.35, 0], [.4, 1], [1, 1]]) { expect(go(control, ROPES[0].x - .2, {}).flips).toBe(flips); const run = go(control, 62.5, { run: 1 }); expect(run.flips).toBe(flips); expect(run.x).toBeGreaterThan(PIT.to + 1); }
    expect(go(.4, 62.5, { sprint: 1 }).rolls).toBe(1); expect(go(1, 62.5, { sprint: 1 }).rolls).toBe(0);
  });
  it('with a wall in the way of it he leaps off without the flip', () => {
    const ground = (x: number) => (x > 4.6 ? 6 : 0), p = new Puppet(ground, -.2, [{ x: 0, y: 6, length: 4.7 }]), b = p.brain; b.agility = 1.6; b.place(-.2, 1, .95); let flipped = false, asked = false;
    for (let t = 0; t < 14; t += DT) { jumpUp(b, t); if (b.hanging && t > 3) b.input.move = Math.sign(b.vx) || 1; else b.input.move = 0; if (!asked && t > 5 && b.hanging && b.vx > 2.5 && angle(p) > 20) asked = b.input.jump = true; p.step(DT); if (b.flipping) flipped = true; }
    expect(asked).toBe(true); expect(flipped).toBe(false); expect(b.hanging).toBe(false);
  });
  it('crouch lets go and drops straight down onto the feet', () => { const r = play(ROPES[0].x - .2, 5, (b, t) => { jumpUp(b, t); b.input.crouch = t > 3 && t < 3.1; }); expect(r.left).toBe(1); expect(r.b.hanging).toBe(false); expect(r.b.grounded).toBe(true); expect([...r.states]).toEqual(['up']); expect(r.p.ropes[0].held).toBeNull(); });
  it('a light hit makes it swing, a heavy one knocks it off', () => {
    const hit = (j: number) => { let most = 0; const r = play(ROPES[0].x - .2, 6, (b, t, p) => { jumpUp(b, t); if (Math.abs(t - 3) < DT / 2) p.punch(3, { x: j, y: 0 }, p.centre(3)); if (t > 3 && b.hanging) most = Math.max(most, Math.abs(angle(p))); }); return { ...r, most }; };
    const light = hit(40); expect([...light.states]).toEqual(['up']); expect(light.b.hanging).toBe(true); expect(light.most).toBeGreaterThan(4);
    const heavy = hit(260); expect(heavy.states.has('down')).toBe(true); expect(heavy.p.ropes[0].held).toBeNull();
  });
  it('works at every weight, and facing left', () => { for (const heavy of [.6, 1.8]) { const r = play(ROPES[0].x + .2, 9, (b, t) => { if (t < .4) b.input.move = t < .06 ? -1 : 0; jumpUp(b, t); if (t > 2) b.input.move = Math.sign(b.vx) || 1; }, b => { b.heavy = heavy; }); expect(r.b.hanging).toBe(true); expect(r.b.facing).toBe(-1); expect(r.off).toBeLessThan(.1); } });
  for (const seed of [3, 11, 42]) it(`mashed around the ropes it never breaks, seed ${seed}`, { timeout: 30000 }, () => {
    let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647; let caught = 0;
    const r = play(58, 60, (b, _, p) => {
      if (R() < .012) Object.assign(b.input, { move: b.x > 80 ? -1 : b.x < 55 ? 1 : Math.floor(R() * 3) - 1, run: +(R() < .5), sprint: +(R() < .3), crouch: R() < .08, charge: R() < .2 }); if (R() < .015) b.input.jump = true; if (R() < .002) b.input.flip = true; if (R() < .0008) p.punch(3, { x: (R() - .5) * 400, y: 0 }, p.centre(3));
      for (const v of p.probe()) { if (!Number.isFinite(v.at.x + v.at.y)) throw new Error('broken'); expect(v.split).toBeLessThan(.3); }
      if (p.state !== 'up') expect(b.hanging).toBe(false);
    });
    caught += r.caught; expect(caught).toBeGreaterThan(0);
  });
});
