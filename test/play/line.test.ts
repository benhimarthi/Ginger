import { describe, expect, it } from 'vitest';
import { IDLE } from '../../src/domain/pose';
import { COIL_AT, course, GAPS, slopeOf, SLABS, surface } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120; type B = Puppet['brain']; type Want = Partial<typeof IDLE>;
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2, flat = () => 0;
function play(seconds: number, more: (t: number, b: B, p: Puppet) => Want, { ground = flat as (x: number) => number, x = 0, control = .8, heavy = 1, left = 1, spares = 1, rings = [] as { x: number; y: number }[], coils = [] as number[] } = {}) {
  const p = new Puppet(ground, x, [], ground === course ? SLABS : [], [], [], [], [], [], rings, coils.map(c => ({ x: c, y: ground(c) }))), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = heavy; b.place(x, 1, .95); b.line.left = left; b.line.spares = spares;
  const r = { p, b, states: new Set<string>(), lag: 0, broke: 0, whole: 0, how: '' };
  for (let k = 0; k * DT < seconds; k++) { const t = k * DT, was = b.line.broken, how = b.hanging ? 'swing' : b.towed ? 'tow' : b.tension !== null ? 'taut' : b.clinging ? 'zip' : ''; Object.assign(b.input, IDLE, more(t, b, p)); p.step(DT); r.states.add(p.state); if (p.state === 'up') r.lag = Math.max(r.lag, Math.hypot(p.pose().pelvis.x - b.pose.pelvis.x, p.pose().pelvis.y - b.pose.pelvis.y)); if (b.line.broken && !was) { r.broke = t; r.how = how; } if (!b.line.broken && was) r.whole = t; }
  return r;
}
/** Aims at a spot on the ground ahead at time t0, throws, and goes `hold` seconds after it caught. */
const pull = (hold = 0, aim = { x: 7, y: -1.4 }) => { let c = 0; return (t: number, b: B): Want => { if (b.tension !== null) c ||= t; const u = c ? t - c : -1; return c ? { aiming: u > .1 && u < .1 + hold, hook: at(u, .1 + hold) } : { aiming: t > .5 && t < 1, hook: at(t, 1), aim }; }; };

describe('the rope wears out', () => {
  it('every pull costs some of it, a hard one or a heavy man more', () => { const cost = (hold: number, heavy = 1) => 1 - play(5, pull(hold), { heavy, control: 1 }).b.line.left, a = cost(0), b = cost(1.1), c = cost(0, 1.8); expect(a).toBeGreaterThan(.03); expect(a).toBeLessThan(.08); expect(b).toBeGreaterThan(a * 2); expect(b).toBeLessThan(.25); expect(c).toBeGreaterThan(a * 1.5); });
  it('doing nothing, running and jumping cost nothing', () => { expect(play(4, t => ({ move: 1, run: 1, jump: t % 1 < .1 })).b.line.left).toBe(1); });
  it('swinging and tearing the hook out wear it too', () => { const s = play(4, t => ({ hook: at(t, .5) }), { rings: [{ x: 1.5, y: 4.4 }] }); expect(s.b.hanging).toBe(true); expect(s.b.line.left).toBeLessThan(.97); expect(play(6, (t, b) => (b.tension !== null ? { aiming: true } : pull()(t, b))).b.line.left).toBeLessThan(.95); });
});
describe('worn through it snaps', () => {
  it('while it drags him: skilled he runs out of it, a beginner falls', () => { const go = (control: number) => play(7, pull(), { control, left: .03 }), good = go(.8), bad = go(.45); for (const r of [good, bad]) { expect(r.how).toBe('tow'); expect(r.b.line.left).toBe(0); expect(r.b.hook.state).toBe('in'); expect(r.b.x).toBeLessThan(9); expect(r.p.state).toBe('up'); } expect([...good.states]).toEqual(['up']); expect(good.lag).toBeLessThan(.3); expect(bad.states.has('down')).toBe(true); });
  it('while he swings: he falls off it', () => { const r = play(5, t => ({ hook: at(t, .5) }), { rings: [{ x: 1.5, y: 4.4 }], left: .03 }); expect(r.how).toBe('swing'); expect(r.b.hanging).toBe(false); expect(r.p.state).toBe('up'); expect(r.b.pose.pelvis.y).toBeLessThan(1.1); });
  it('on the way up to a wall: he falls down again', () => { const wall = (x: number) => (x > 5 ? 9 : 0), r = play(6, pull(0, { x: 5, y: 4 }), { ground: wall, left: .025 }); expect(r.how).toBe('zip'); expect(r.b.clinging).toBe(false); expect(r.b.pose.pelvis.y).toBeLessThan(1.2); expect(r.p.dead).toBe(false); });
  it('while he strains against it: he staggers back or lands on his back', () => { for (const [control, down] of [[.8, false], [.2, true]] as const) { const r = play(7, (t, b) => (b.tension !== null ? { aiming: true } : pull()(t, b)), { control, left: .01 }); expect(r.how).toBe('taut'); expect(r.states.has('down')).toBe(down); expect(r.p.state).toBe('up'); expect(r.b.line.broken).toBe(true); } });
  it('both ends fall to the ground and are gone after a while', () => { let seen = 0, low = 9; const go = pull(), r = play(8, (t, b) => { const e = b.line.ends; if (e) { seen = Math.max(seen, e.t); if (e.t > 2) low = Math.max(...e.points.map(q => q.y)); } return go(t, b); }, { left: .03 }); expect(seen).toBeGreaterThan(2); expect(low).toBeLessThan(.1); expect(r.b.line.ends).toBeNull(); });
});
describe('another rope', () => {
  const broken = { left: 0 };
  it('without one the hook does nothing', () => { const r = play(4, t => ({ aiming: t > .5 && t < 1, hook: at(t, 1), aim: { x: 7, y: -1.4 } }), { ...broken, spares: 0 }); expect(r.b.hook.state).toBe('in'); expect(r.b.x).toBeCloseTo(0, 1); expect(r.b.line.broken).toBe(true); });
  it('a tap ties on the spare one, with both hands before him, quicker the better he is', () => {
    let hands = 9; const go = (control: number) => play(4, (t, b) => { if (b.line.tied > .4) hands = Math.min(hands, Math.hypot(b.pose.hands[0].x - b.pose.hands[1].x, b.pose.hands[0].y - b.pose.hands[1].y)); return { hook: at(t, .5) }; }, { ...broken, control }), a = go(0), b = go(1);
    expect(a.b.line.left).toBe(1); expect(a.b.line.spares).toBe(0); expect(hands).toBeLessThan(.15); expect(b.whole).toBeLessThan(a.whole - .5); expect(a.whole).toBeLessThan(2.5); expect(b.b.hook.state).toBe('in');
  });
  it('running he waits with it until he slows down', () => { const r = play(5, t => ({ move: t < 3 ? 1 : 0, run: 1, hook: at(t, .8) }), broken); expect(r.whole).toBeGreaterThan(3); });
  it('the press that broke it does not tie on the next one', () => { const r = play(5, (t, b) => (b.tension !== null || b.line.broken && t < 3 ? { aiming: true } : pull()(t, b)), { left: .01 }); expect(r.b.line.broken).toBe(true); });
  it('a coil on the way is picked up, three at most, and with a broken one tied on at once', () => {
    const r = play(5, t => ({ move: t < 1.6 ? 1 : 0 }), { ...broken, spares: 0, coils: [1.5] }); expect(r.b.line.left).toBe(1); expect(r.b.line.spares).toBe(0); expect(r.b.line.coils[0].gone).toBeGreaterThan(30);
    expect(play(6, () => ({ move: 1 }), { coils: [1, 2, 3, 4] }).b.line.spares).toBe(3);
  });
  it('mending him mends the rope', () => { const r = play(1, () => ({}), { ...broken, spares: 0 }); r.p.mend(); expect(r.b.line.left).toBe(1); expect(r.b.line.spares).toBe(1); });
  it('every coil on the course lies on level, open ground', () => { for (const x of COIL_AT) { const y = surface(course, SLABS, x, 99); expect(Math.abs(slopeOf(course, x)), `coil ${x}`).toBeLessThan(.3); for (const u of [-.4, .4]) expect(Math.abs(surface(course, SLABS, x + u, 99) - y), `coil ${x}`).toBeLessThan(.2); for (const g of GAPS) expect(x > g.from - .5 && x < g.to + .5, `coil ${x}`).toBe(false); } });
});
