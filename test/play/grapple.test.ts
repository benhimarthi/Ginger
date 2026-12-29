import { describe, expect, it } from 'vitest';
import { IDLE } from '../../src/domain/pose';
import { course, HOOK_PITS, POOLS, RINGS, SLABS } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120; type B = Puppet['brain']; type Want = Partial<typeof IDLE>;
const angle = (b: B) => { const h = b.hook.rope, p = b.pose.hands[0]; return h ? Math.atan2(p.x - h.spec.x, h.spec.y - p.y) : 0; };
/** Play from x, watching speed, the feet and the physical body. */
function play(x: number, seconds: number, each: (b: B, t: number, p: Puppet) => Want, control = .5, rings = RINGS) {
  const p = new Puppet(course, x, [], SLABS, [], [], [], [], POOLS, rings), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, 1, .95);
  const r = { p, b, catches: 0, gap: 0, jerk: 0, low: 99, off: 0, rings: [] as number[], states: new Set<string>() }; let was: unknown = null, last = b.pose.pelvis, v = 0;
  for (let k = 0; k * DT < seconds; k++) {
    Object.assign(b.input, IDLE, each(b, k * DT, p)); p.step(DT); r.states.add(p.state); const q = b.pose, now = Math.hypot(q.pelvis.x - last.x, q.pelvis.y - last.y) / DT; last = { ...q.pelvis };
    if (b.hanging) { r.jerk = Math.max(r.jerk, Math.abs(now - v)); r.gap = Math.max(r.gap, Math.hypot(p.pose().pelvis.x - q.pelvis.x, p.pose().pelvis.y - q.pelvis.y)); r.low = Math.min(r.low, ...q.ankles.map(a => a.y - course(a.x))); } v = now;
    if (b.hook.rope && b.hook.rope !== was) { r.catches++; r.rings.push(b.hook.rope.spec.x); } was = b.hook.rope;
  }
  return r;
}
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2;

describe('grappling hook', () => {
  it('from standing: catches the ring, lifts the feet clear, and he hangs on', () => {
    const r = play(HOOK_PITS[0].from - 1.5, 12, (_, t) => ({ hook: at(t, 1) })); expect(r.rings).toEqual([RINGS[0].x]); expect(r.b.hanging).toBe(true); expect([...r.states]).toEqual(['up']);
    expect(r.gap).toBeLessThan(.08); expect(r.jerk).toBeLessThan(2); expect(r.low).toBeGreaterThan(0);
  });
  for (const run of [0, 1]) for (const control of [.2, .5, 1]) it(`over the pit and on, run ${run}, mastery ${control}`, () => {
    const r = play(HOOK_PITS[0].from - 6, 9, b => ({ move: b.x < HOOK_PITS[0].to + 2 ? 1 : 0, run, hook: b.x > HOOK_PITS[0].from - 2 && b.x < HOOK_PITS[0].from - 1.5 && b.hook.state === 'in', jump: b.hook.state === 'held' && angle(b) > .5 }), control);
    expect(r.catches).toBe(1); expect(r.b.x).toBeGreaterThan(HOOK_PITS[0].to); expect(r.b.pose.pelvis.y).toBeGreaterThan(7); expect(r.p.health).toBe(100);
  });
  it('goes from ring to ring over the wide pit without coming down', () => {
    const r = play(HOOK_PITS[1].from - 7, 14, b => ({ move: b.x < HOOK_PITS[1].to + 2 ? 1 : 0, run: 1, hook: b.hook.state === 'in' && b.grounded && b.x > HOOK_PITS[1].from - 2 && b.x < HOOK_PITS[1].from || b.hook.state === 'held' && !!b.hook.aim && angle(b) > .25, jump: b.hook.state === 'held' && !b.hook.aim && b.x > RINGS[3].x && angle(b) > .5 }));
    expect(r.rings).toEqual(RINGS.slice(1, 4).map(q => q.x)); expect(r.b.x).toBeGreaterThan(HOOK_PITS[1].to); expect([...r.states]).toEqual(['up']); expect(r.jerk).toBeLessThan(6);
  });
  it('up winds the line in, crouch lets it out, and a jump reaches the high platform', () => {
    const r = play(306.8, 9, (b, t) => ({ hook: at(t, 1), up: t > 2 && t < 5, move: b.hanging ? Math.sign(b.vx) || 1 : 0, jump: t > 5 && b.hanging && angle(b) > .45 })); expect(r.b.pose.pelvis.y).toBeGreaterThan(12.7); expect(r.b.grounded).toBe(true);
    const s: number[] = []; play(309, 9, (b, t) => { if (at(t, 3) || at(t, 6) || at(t, 8.9)) s.push(b.pose.pelvis.y); return { hook: at(t, 1), up: t > 3 && t < 6, crouch: t > 6 }; }); expect(s[1]).toBeGreaterThan(s[0] + 1.5); expect(s[2]).toBeLessThan(s[1] - 1.5);
  });
  it('a tap on crouch drops him on his feet', () => { const r = play(259.8, 6, (_, t) => ({ hook: at(t, 1), crouch: at(t, 3) })); expect(r.catches).toBe(1); expect(r.b.hanging).toBe(false); expect(r.b.hook.state).toBe('in'); expect([...r.states]).toEqual(['up']); });
  it('with no ring in reach it comes back, and never catches through a platform', () => {
    const r = play(245, 4, (_, t) => ({ hook: at(t, 1) })); expect(r.catches).toBe(0); expect(r.b.hook.state).toBe('in'); expect(Math.abs(r.b.x - 245)).toBeLessThan(.1);
    const under = [{ x: 316, y: 14.6 }]; expect(play(316, 4, (_, t) => ({ hook: at(t, 1) }), .5, under).catches).toBe(0); expect(play(310.5, 4, (_, t) => ({ hook: at(t, 1) }), .5, [{ x: 311.5, y: 14.6 }]).catches).toBe(1);
  });
  it('swinging beside a platform, neither he nor the line goes through it', () => {
    const slab = SLABS[SLABS.length - 1], r = play(306.8, 20, (b, t) => {
      const l = b.hook.rope, h = b.pose.hands[0]; if (l) for (let u = 0; u <= 1; u += .02) { const x = l.spec.x + (h.x - l.spec.x) * u, y = l.spec.y + (h.y - l.spec.y) * u; expect(x > slab.from + .12 && y < slab.y - .05 && y > slab.y - slab.thick + .05).toBe(false); }
      return { hook: at(t, 1), move: b.hanging ? Math.sign(b.vx) || 1 : 0 };
    }); expect(r.b.hanging).toBe(true); expect([...r.states]).toEqual(['up']);
  });
  it('knocked off by a blast, the hook is put away', () => { const r = play(259.8, 6, (b, t, p) => { if (at(t, 3)) p.blast({ x: b.x + .6, y: b.pose.pelvis.y }, 1); return { hook: at(t, 1) }; }); expect(r.b.hook.rope).toBeNull(); expect(r.b.hanging).toBe(false); });
  it('any buttons at any time: the numbers stay sane and he never ends up in the ground', { timeout: 30000 }, () => {
    for (let seed = 1; seed <= 6; seed++) {
      let a = seed * 7919; const R = () => ((a = (a * 48271) % 2147483647) / 2147483647); let w: Want = {}; const from = 252 + seed * 9;
      play(from, 25, (b, t, p) => { if (R() < .03) w = { move: Math.floor(R() * 3) - 1, run: +(R() < .5), up: R() < .3, crouch: R() < .15, charge: R() < .2 }; for (const q of [...p.pose().hands, p.pose().pelvis]) { expect(Number.isFinite(q.x + q.y)).toBe(true); } expect(p.pose().pelvis.y).toBeGreaterThan(course(p.pose().pelvis.x) - .1); if (!b.dashing) expect(Math.abs(b.vx), `${b.hanging} ${b.flipping} ${b.recovering} ${t}`).toBeLessThan(b.recovering ? 16 : 11); return { ...w, hook: R() < .02, jump: R() < .01, flip: R() < .003, back: R() < .002, forth: R() < .002 }; }, R());
    }
  });
});
