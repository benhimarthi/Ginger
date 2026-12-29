import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/domain/math';
import { IDLE } from '../../src/domain/pose';
import { course, GAPS, HOOK_PITS, POOLS, RINGS, SLABS, TOWER } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120; type B = Puppet['brain']; type Want = Partial<typeof IDLE>;
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2;
function play(x: number, facing: 1 | -1, seconds: number, each: (b: B, t: number, p: Puppet) => Want, control = .5) {
  const p = new Puppet(course, x, [], SLABS, [], GAPS, [], [], POOLS, RINGS), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, facing, .95);
  const r = { p, b, states: new Set<string>(), gap: 0, high: 0, held: 0, deep: 0 };
  for (let k = 0; k * DT < seconds; k++) {
    Object.assign(b.input, IDLE, each(b, k * DT, p)); if (b.tension !== null) b.input.hook = true; /* off at once */ p.step(DT); r.states.add(p.state); r.high = Math.max(r.high, b.pose.pelvis.y); if (b.strength) r.held += DT;
    if (b.clinging) { r.gap = Math.max(r.gap, Math.hypot(p.pose().pelvis.x - b.pose.pelvis.x, p.pose().pelvis.y - b.pose.pelvis.y)); for (const v of [b.pose.head, b.pose.pelvis, ...b.pose.knees, ...b.pose.ankles]) r.deep = Math.max(r.deep, course(v.x) - v.y); }
  }
  return r;
}
/** Holds the button from half a second to one second, pointing that way, then lets go. */
const aimed = (aim: Vec | null, more: (b: B, t: number) => Want = () => ({})) => (b: B, t: number): Want => ({ aiming: t > .5 && t < 1, aim, hook: at(t, 1), ...more(b, t) });

describe('aiming the hook', () => {
  it('held, it shows what can be caught and where he points, and throws nothing; let go, it flies there', () => {
    let marks = 0, thrown = false; const r = play(255, 1, 4, (b, t) => { if (at(t, .9)) { marks = b.hook.marks.length; thrown = b.hook.state !== 'in'; expect(b.hook.sight).toEqual(b.hook.aim); expect(b.hook.aim).toMatchObject(RINGS[0]); } return aimed({ x: 1, y: .9 })(b, t); });
    expect(marks).toBeGreaterThan(0); expect(thrown).toBe(false); expect(r.b.hook.rope!.spec.x).toBe(RINGS[0].x); expect(r.b.hook.marks).toHaveLength(0);
  });
  it('goes for the one he points at, not the nearest', () => {
    const near = play(286, 1, 3, aimed(null)), far = play(286, 1, 3, aimed({ x: RINGS[1].x - 286, y: RINGS[1].y - 6 })); expect(near.b.hook.rope!.spec.x).toBe(RINGS[2].x); expect(far.b.hook.rope?.spec.x).not.toBe(RINGS[2].x);
  });
  it('a tap does not care where he points', () => { const r = play(255, 1, 3, (_, t) => ({ aiming: t > .95 && t < 1, aim: { x: -1, y: .2 }, hook: at(t, 1) })); expect(r.b.hook.rope?.spec.x).toBe(RINGS[0].x); });
  it('pointing at nothing, it comes back and he stays where he is', () => { for (const aim of [{ x: 1, y: 1 }, { x: .1, y: -1 }, { x: 0, y: -1 }]) { const r = play(245, 1, 4, aimed(aim)); expect(r.b.hook.state).toBe('in'); expect(Math.abs(r.b.x - 245)).toBeLessThan(.1); } });
  it('knocked down while he aims, nothing stays lit', () => { const r = play(255, 1, 1.5, (b, t, p) => { if (at(t, .9)) p.blast({ x: b.x + .5, y: b.pose.pelvis.y }, 1); return { aiming: t > .5, aim: { x: 1, y: 1 } }; }); expect(r.states.has('down')).toBe(true); expect(r.b.hook.marks).toHaveLength(0); expect(r.b.hook.sight).toBeNull(); });
});
describe('pulled by the hook', () => {
  for (const [name, x, facing, slab, side] of [['from the left', 83.5, 1, 0, 1], ['from the right', 106.5, -1, 2, -1]] as const) for (const control of [0, 1]) it(`up onto a platform ${name}, mastery ${control}`, () => {
    const s = SLABS[slab], r = play(x, facing, 7, aimed(side > 0 ? null : { x: -.1, y: 1 }), control); expect(r.b.raised).toBeCloseTo(s.y - 6.5); expect(r.b.grounded).toBe(true); expect([...r.states]).toEqual(['up']); expect(r.gap).toBeLessThan(.12); expect(r.p.health).toBe(100);
  });
  it('onto a ceiling: he holds on by hands and feet, longer the better he is, then drops on his feet', () => {
    const r = [0, 1].map(control => play(106, 1, 9, aimed({ x: .5, y: 1 }), control)), under = SLABS[3].y - SLABS[3].thick;
    for (const q of r) { expect(q.high).toBeGreaterThan(under - 1.2); expect(q.b.clinging).toBe(false); expect(q.b.grounded).toBe(true); expect(q.gap).toBeLessThan(.12); } expect(r[1].p.state).toBe('up'); expect(r[0].p.last.result).toBe('landed too hard'); // five metres down is too much for a beginner
     expect(r[0].held).toBeLessThan(2.5); expect(r[1].held).toBeGreaterThan(4);
  });
  it('onto a wall: he holds, slides down it, and stands at its foot', () => {
    const r = play(147, 1, 9, aimed({ x: 1, y: .9 })); expect(r.held).toBeGreaterThan(2); expect(r.high).toBeGreaterThan(9.5); expect(r.b.grounded).toBe(true); expect(r.b.x).toBeLessThan(TOWER.from); expect(r.b.pose.pelvis.y).toBeGreaterThan(7.2); expect([...r.states]).toEqual(['up']); expect(r.deep).toBeLessThan(.06); expect(r.p.health).toBe(100);
  });
  it('off a wall jump leaps away from it, and crouch lets go; crouch lets go of a ceiling too', () => {
    const leap = play(147, 1, 6, aimed({ x: 1, y: .9 }, (_, t) => ({ jump: at(t, 2.5) }))); expect(leap.b.x).toBeLessThan(147.5); expect(leap.p.state).toBe('up');
    expect(play(147, 1, 6, aimed({ x: 1, y: .9 }, (_, t) => ({ crouch: t > 2.5 && t < 2.6 })), 1).held).toBeLessThan(1); expect(play(106, 1, 6, aimed({ x: .5, y: 1 }, (_, t) => ({ crouch: t > 2.6 && t < 2.7 })), 1).held).toBeLessThan(1.2);
  });
  it('up the whole tower, throw after throw from the wall', () => {
    let on = 0, wait = 0; const r = play(147, 1, 16, b => { on = b.strength || b.grounded && b.x < TOWER.from ? on + DT : 0; const aiming = on > .4 && on < .9, hook = on >= .9 && on < .9 + DT; wait += hook ? 1 : 0; return { aiming, hook, aim: { x: b.grounded ? .75 : .055, y: 1 } }; }, 1);
    expect(r.b.pose.pelvis.y).toBeGreaterThan(TOWER.y + .8); expect(r.p.health).toBe(100); expect(wait).toBeLessThan(6);
  });
  it('aiming everywhere at any time: the numbers stay sane and he never ends up in the ground', { timeout: 60000 }, () => {
    for (let seed = 1; seed <= 8; seed++) {
      let a = seed * 7919; const R = () => ((a = (a * 48271) % 2147483647) / 2147483647); let w: Want = {}, hold = 0; const from = [84, 95, 104, 118, 146, 158, 42, HOOK_PITS[0].from][seed - 1];
      const r = play(from, 1, 25, (b, t, p) => {
        if (R() < .03) w = { move: Math.floor(R() * 3) - 1, run: +(R() < .5), up: R() < .2, crouch: R() < .1 }; if (hold <= 0 && R() < .02) { hold = .2 + R() * .5; w.aim = { x: R() * 2 - 1, y: R() * 1.2 }; } const was = hold > 0; hold -= DT; const q = p.pose(); if (p.dead) p.mend();
        for (const v of [q.pelvis, q.head, ...q.hands]) expect(Number.isFinite(v.x + v.y)).toBe(true); expect(q.pelvis.y, `seed ${seed} at ${t.toFixed(2)}`).toBeGreaterThan(course(q.pelvis.x) - .15);
        return { ...w, aiming: hold > 0, hook: was && hold <= 0, jump: R() < .008 };
      }); expect(r.gap).toBeLessThan(.6);
    }
  });
});
