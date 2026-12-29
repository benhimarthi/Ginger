import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/domain/math';
import { IDLE } from '../../src/domain/pose';
import { CLIFF, course, GAPS, LAST_PIT, PANELS, POOLS, RAMP, RINGS, ROPES, SILLS, SLABS } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120; type B = Puppet['brain']; type Want = Partial<typeof IDLE>;
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2;
/** Off the high tower, wings out half a second later; `then` says what he does from there, u seconds after stepping off. */
function fly(then: (u: number, b: B) => Want = () => ({}), { control = .6, heavy = 1, seconds = 16, open = true, luck = 0, ground = course as (x: number) => number } = {}) {
  const p = new Puppet(ground, CLIFF.to - 2, [], ground === course ? SLABS : []), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = heavy; b.luck = 1e8 + luck * 2.4e8; b.place(CLIFF.to - 2, 1, .95); let off = 0;
  const r = { p, b, states: new Set<string>(), air: 0, land: 0, top: 0, fast: 0, lag: 0, deep: 0, swaps: 0, path: [] as { u: number; x: number; y: number; v: Vec; reel: boolean; loop: boolean }[] }; let was = false;
  for (let k = 0; k * DT < seconds; k++) {
    const t = k * DT; if (!off && b.x > CLIFF.to) off = t; const u = off ? t - off : -1; Object.assign(b.input, IDLE, { move: off ? 0 : 1, run: 1 }, off ? { jump: open && at(u, .5), ...(u > .5 ? then(u, b) : {}) } : {}); p.step(DT); r.states.add(p.state);
    if (b.gliding !== was) { r.swaps++; if (was && !r.land) r.land = b.x; was = b.gliding; }
    if (b.gliding) { const q = b.pose; r.air += DT; r.top = Math.max(r.top, q.pelvis.y); r.fast = Math.max(r.fast, Math.abs(b.vx)); r.lag = Math.max(r.lag, Math.hypot(p.pose().pelvis.x - q.pelvis.x, p.pose().pelvis.y - q.pelvis.y)); for (const v of [q.pelvis, q.head, ...q.knees, ...q.ankles, ...q.hands]) r.deep = Math.max(r.deep, ground(v.x) - v.y); r.path.push({ u, x: b.x, y: q.pelvis.y, v: { x: b.vx, y: 0 }, reel: b.hook.state === 'held', loop: b.looping }); }
  }
  return r;
}
const FROM = CLIFF.to;
describe('the wingsuit', () => {
  it('carries him far from the tower and sets him down on his feet; without it the fall kills or breaks him', () => {
    const r = fly(); expect(r.land - FROM).toBeGreaterThan(70); expect([...r.states]).toEqual(['up']); expect(r.p.health).toBe(100); expect(r.swaps).toBe(2); expect(r.lag).toBeLessThan(.2); expect(r.deep).toBeLessThan(.05); expect(r.b.grounded).toBe(true);
    const no = fly(undefined, { open: false }); expect(no.b.x - FROM).toBeLessThan(25); expect(no.p.health).toBeLessThan(50);
  });
  it('the better he is the further he gets, and a beginner comes in too fast for his legs', () => { const [a, b, c] = [0, .5, 1].map(control => fly(undefined, { control })); expect(b.land).toBeGreaterThan(a.land + 8); expect(c.land).toBeGreaterThan(b.land + 8); expect(a.states.has('down')).toBe(true); expect(a.p.scraped!.damage).toBeGreaterThan(2); expect(a.p.dead).toBe(false); });
  it('forward dives faster, and pulling back turns that into height', () => {
    const r = fly(u => ({ move: u < 2 ? 1 : u < 3.4 ? -1 : 0 })), low = Math.min(...r.path.filter(q => q.u < 3.4).map(q => q.y)), late = Math.max(...r.path.filter(q => q.u > 2.8 && q.u < 5).map(q => q.y)); expect(r.fast).toBeGreaterThan(fly().fast + 1); expect(late).toBeGreaterThan(low + .8);
  });
  it('any weight, and holding the stick either way all the time: he never dies of it with some skill', () => { for (const heavy of [.6, 1.8]) for (const move of [-1, 0]) { const r = fly(() => ({ move }), { heavy, control: .8 }); expect(r.p.dead).toBe(false); expect(r.deep).toBeLessThan(.08); } });
  it('jump folds it and he falls', () => { const r = fly(u => ({ jump: at(u, 2) })); expect(r.path[r.path.length - 1].u).toBeLessThan(2.1); expect(r.p.health).toBeLessThan(100); });
  it('not from an ordinary jump: that press is for the next one', () => { const p = new Puppet(() => 0, 0, []), b = p.brain; b.control = 1; b.place(0, 1, .95); let open = 0; for (let k = 0; k < 600; k++) { const t = k * DT; Object.assign(b.input, IDLE, { move: 1, run: 1, jump: at(t, 1) || at(t, 1.3) || at(t, 1.5) }); p.step(DT); if (b.gliding) open++; } expect(open).toBe(0); });
  it('not with one arm', () => { const p = new Puppet(course, CLIFF.to - 1, []), b = p.brain; b.place(CLIFF.to - 1, 1, .95); b.missing[2] = true; let open = 0, off = 0; for (let k = 0; k < 400; k++) { const t = k * DT; if (b.x > CLIFF.to) off ||= t; Object.assign(b.input, IDLE, { move: 1, jump: off > 0 && at(t, off + .5) }); p.step(DT); if (b.gliding) open++; } expect(open).toBe(0); });
  it('into a wall: folded in time, and what happens then is an ordinary crash or landing on it', () => { const wall = (x: number) => (x > -270 ? 60 : course(x)), r = fly(undefined, { ground: wall, control: 1 }); expect(r.b.x).toBeLessThan(-270); expect(r.deep).toBeLessThan(.1); expect(r.b.gliding).toBe(false); });
});
describe('wingsuit and hook together', () => {
  it('slings him on with the wings out: faster, and with the stick back higher than without', () => {
    const plain = fly(), r = fly((u, b) => ({ hook: at(u, 2.6), move: u > 3.4 && u < 4.8 && b.hook.state !== 'held' ? -1 : 0 })); expect(r.path.some(q => q.reel)).toBe(true); expect(r.fast).toBeGreaterThan(plain.fast + 6); expect(r.land).toBeGreaterThan(plain.land + 12); expect(r.swaps).toBe(2); expect(r.b.line.left).toBeLessThan(1); expect(r.lag).toBeLessThan(.4);
    const y = (q: typeof r, u: number) => q.path.find(o => o.u >= u)!.y; expect(y(r, 5)).toBeGreaterThan(y(plain, 5) + 3);
  });
  it('again and again it keeps him up', () => { const r = fly((u, b) => ({ hook: Math.abs(u % 2.4 - .6) < DT / 2 && u > 2, move: b.hook.state === 'held' || Math.abs(b.vx) < 13 ? 0 : -.8 }), { control: .9, seconds: 11 }); expect(r.air).toBeGreaterThan(8.5); });
  it('pointed at a spot it goes there; at nothing it comes back', () => { let head: Vec | null = null; const r = fly((u, b) => { if (b.hook.state === 'held') head ??= { ...b.hook.head }; return { aiming: u > 2 && u < 2.6, hook: at(u, 2.6), aim: { x: 1, y: -.9 } }; }); expect(head).not.toBeNull(); expect(course(head!.x)).toBeCloseTo(head!.y, 0); expect(r.states.has('down')).toBe(false); const no = fly(u => ({ aiming: u > 2 && u < 2.6, hook: at(u, 2.6), aim: { x: 1, y: 1 } })); expect(no.path.some(q => q.reel)).toBe(false); expect(no.land).toBeGreaterThan(FROM + 70); });
  it('a rope that snaps in flight leaves him flying', () => { const r = fly((u, b) => { if (at(u, 2.5)) b.line.left = .02; return { hook: at(u, 2.6) }; }); expect(r.b.line.broken).toBe(true); expect(r.swaps).toBe(2); expect(r.land).toBeGreaterThan(FROM + 60); });
  it('up the ramp with all the tension he is flung off its end, much further than with none, and flies on', () => {
    const go = (hold: number, wings = true, aim: Vec | null = null) => { const p = new Puppet(course, RAMP.from - 4, []), b = p.brain; b.agility = 1.6; b.control = .9; b.place(RAMP.from - 4, 1, .95); let c = 0, a = 0, high = 0, far = 0; const states = new Set<string>();
      for (let k = 0; k * DT < 12; k++) { const t = k * DT; if (b.tension !== null) c ||= t; if (c && !b.grounded) a ||= t; Object.assign(b.input, IDLE, c ? { aiming: t > c + .1 && t < c + .1 + hold, hook: at(t, c + .1 + hold), jump: wings && a > 0 && at(t, a + .4) } : { aiming: t > .5 && t < 1, hook: at(t, 1), aim }); p.step(DT); states.add(p.state); high = Math.max(high, b.pose.pelvis.y); if (a && b.grounded && !far) far = b.x; } return { high, far, states, a }; };
    const hard = go(1.1), soft = go(0), bare = go(1.1, false); expect(hard.a).toBeGreaterThan(0); expect(hard.high).toBeGreaterThan(10); expect(hard.high).toBeGreaterThan(soft.high + 2); expect(hard.far).toBeGreaterThan(RAMP.to + 35); expect(hard.far).toBeGreaterThan(bare.far + 12); expect([...hard.states]).toEqual(['up']);
    const low = go(1.1, true, { x: 5.5, y: -1.1 }); expect(low.high).toBeGreaterThan(9.5); expect(low.far).toBeGreaterThan(RAMP.to + 30); // the hook at the foot of it
  });
});
describe('looping the loop', () => {
  const back = (from: number, to: number, hook = false) => (u: number): Want => ({ hook: hook && at(u, 2.5), move: !hook && u < 1.6 ? 1 : u > from && u < to ? -1 : 0 });
  /** What he did while in a loop: how often, how high it went, and how far he flew backwards. */
  const loops = (r: ReturnType<typeof fly>) => { let n = 0, was = false, low = 0, high = 0, first = 0; for (const q of r.path) { if (q.loop && !was) { n++; low ||= q.y; first ||= q.u; } if (q.loop && n === 1) high = Math.max(high, q.y); was = q.loop; } return { n, up: high - low, first, turned: r.path.some(q => q.loop && q.v.x < -3) }; };
  it('after a dive or a pull of the hook, with the stick kept back: over on his back, round, and on the same way', () => {
    for (const r of [fly(back(1.6, 5)), fly(back(2.7, 6, true))]) { const l = loops(r); expect(l.n).toBe(1); expect(l.up).toBeGreaterThan(6); expect(l.turned).toBe(true); expect(r.swaps).toBe(2); expect([...r.states]).toEqual(['up']); expect(r.p.health).toBe(100); expect(r.lag).toBeLessThan(.4); expect(r.b.facing).toBe(1); expect(r.land).toBeGreaterThan(FROM + 60); const after = r.path.find((q, i) => !q.loop && r.path[i - 1]?.loop)!; expect(after.v.x).toBeGreaterThan(12); }
  });
  it('let go in time he only climbs, and slow or gently he never loops', () => { const r = fly(back(2.7, 4, true)); expect(loops(r).turned).toBe(false); expect(Math.max(...r.path.filter(q => q.u > 3.6).map(q => q.y))).toBeGreaterThan(fly().path.find(q => q.u > 3.6)!.y + 3); expect(loops(fly(u => ({ move: u > 4.5 && u < 8 ? -1 : 0 }), { control: 1 })).n).toBe(0); expect(loops(fly(u => ({ hook: at(u, 2.5), move: u > 2.7 && u < 6 ? -.7 : 0 }))).n).toBe(0); });
  it('a master goes round more than once', () => { expect(loops(fly(back(2.7, 9, true), { control: 1 })).n).toBeGreaterThan(1); });
  it('a beginner mostly loses it upside down, tumbles, and catches himself if he is high enough', () => {
    let lost = 0; for (const luck of [0, 1, 2, 3, 4, 5]) { const r = fly(back(2.7, 4.5, true), { control: .1, luck }), i = r.path.findIndex((q, k) => !q.loop && r.path[k - 1]?.loop); expect(loops(r).n).toBe(1); if (Math.abs(r.path[i].v.x) < 8) lost++; expect(r.p.dead).toBe(false); expect(r.path[r.path.length - 1].u - r.path[i].u).toBeGreaterThan(1.5); } expect(lost).toBeGreaterThan(2);
    for (const luck of [0, 1, 2]) { const i = fly(back(2.7, 4.5, true), { control: .5, luck }); expect(loops(i).turned).toBe(true); expect(i.path[i.path.findIndex((q, k) => !q.loop && i.path[k - 1]?.loop)].v.x).toBeGreaterThan(10); }
  });
  it('jump does not fold the wings while he is upside down', () => { const r = fly((u, b) => ({ ...back(1.6, 5)(u), jump: b.looping && b.vx < -4 })); expect(r.swaps).toBe(2); expect(loops(r).n).toBe(1); expect(r.land).toBeGreaterThan(FROM + 60); });
});
describe('whatever is pressed up there', () => {
  it.each([1, 2, 3, 4])('random buttons from the tower, %i', { timeout: 60000 }, seed => {
    let s = seed * 7919; const any = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, CLIFF.to - 3, ROPES, SLABS, [], GAPS, PANELS, SILLS, POOLS, RINGS), b = p.brain; b.agility = 1.6; b.control = any(); b.line.spares = 3; b.place(CLIFF.to - 3, 1, .95); let move = 1, aiming = false, aim: Vec | null = null, crouch = false, glides = 0; void LAST_PIT;
    for (let k = 0; k < 120 * 40; k++) {
      if (k % 30 === 0) { move = any() < .7 ? 1 : any() * 2 - 1; crouch = any() < .08; const was = aiming; aiming = any() < .3; aim = any() < .5 ? { x: any() * 2 - .5, y: any() * 2 - 1.4 } : null; Object.assign(b.input, IDLE, { move, run: any(), crouch, aiming, aim, hook: was && !aiming || any() < .15, jump: any() < .25, flip: any() < .06 }); }
      p.step(DT); if (b.gliding) glides++; for (const v of [...Object.values(p.pose().pelvis), b.x, b.pose.head.y]) expect(Number.isFinite(v)).toBe(true); expect(p.pose().pelvis.y).toBeGreaterThan(course(p.pose().pelvis.x) - .35);
      if (p.dead && k % 200 === 0) { p.mend(); }
    }
    expect(glides).toBeGreaterThan(0);
  });
});
