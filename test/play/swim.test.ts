import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { StayLow } from '../../src/app/play/stay-low';
import { IDLE, type Pose } from '../../src/domain/pose';
import { BEACH, course, POOLS, SLABS } from '../../src/domain/terrain';

const DT = 1 / 120, POOL = POOLS[0], WALL = POOL.to;
type Want = Partial<typeof IDLE> & { low?: boolean };
function start(x: number, way: 1 | -1, control = .5) {
  const p = new Puppet(course, x, [], SLABS, [], [], [], [], POOLS); p.brain.place(x, way, .95); p.brain.control = control; const stay = new StayLow(); let t = 0;
  const step = (w: Want) => { const { low, ...rest } = w, want = { ...IDLE, ...rest, crouch: !!low }; stay.apply(want, !!low, p.brain, p.state === 'up'); Object.assign(p.brain.input, want); p.step(DT); t += DT; };
  return { p, b: p.brain, get t() { return t; }, run(sec: number, want: (t: number) => Want, each?: () => void) { const t0 = t; for (let k = 0; k < sec * 120; k++) { step(want(t - t0)); each?.(); } } };
}
/** In the water, in the middle, afloat. */
const afloat = () => { const s = start(217, 1); s.run(14, () => ({ move: s.b.x < 227 ? 1 : 0 })); expect(s.b.swimming).toBe(true); return s; };
const numbers = (q: Pose) => [q.pelvis, q.head, ...q.knees, ...q.ankles, ...q.hands, ...q.elbows];
const sound = (q: Pose) => numbers(q).every(v => Number.isFinite(v.x) && Number.isFinite(v.y));

describe('swimming', () => {
  it('walks in from the beach, slower the deeper it gets, and swims where it can no longer stand', () => {
    const s = start(BEACH.from - 2, 1); s.run(2.5, () => ({ move: 1 })); const dry = 1.2; let wading = 9;
    s.run(6, () => ({ move: 1 }), () => { if (s.b.wading > .8 && !s.b.swimming) wading = Math.min(wading, Math.abs(s.b.vx)); });
    expect(s.b.swimming).toBe(true); expect(wading).toBeLessThan(dry); expect(s.p.state).toBe('up'); expect(POOL.y - course(s.b.x)).toBeGreaterThan(1);
  });
  it('keeps its head out of the water while it does nothing', () => {
    const s = afloat(); s.run(2, () => ({})); const x = s.b.x; s.run(8, () => ({}), () => expect(s.b.pose.head.y).toBeGreaterThan(s.b.waters[0].top(s.b.x) - .1)); expect(Math.abs(s.b.x - x)).toBeLessThan(.3);
  });
  it('does the crawl quicker than the breaststroke, and both along the surface', () => {
    const far = (run: number) => { const s = afloat(); const x = s.b.x; s.run(3.5, () => ({ move: 1, run }), () => expect(s.b.pose.head.y).toBeGreaterThan(POOL.y - .35)); return s.b.x - x; };
    const slow = far(0), quick = far(1); expect(slow).toBeGreaterThan(2); expect(quick).toBeGreaterThan(slow * 1.35);
  });
  it('dives while crouch is held, swims along under water, and comes up again by itself', () => {
    const s = afloat(); s.run(1.6, () => ({ low: true })); expect(s.b.submerged).toBe(true); expect(s.b.pose.pelvis.y).toBeLessThan(POOL.y - 1.4);
    const x = s.b.x; s.run(1.5, () => ({ move: 1 })); expect(s.b.submerged).toBe(true); expect(s.b.x - x).toBeGreaterThan(.8);
    s.run(6, () => ({})); expect(s.b.submerged).toBe(false); expect(s.b.pose.head.y).toBeGreaterThan(POOL.y - .1);
  });
  it('goes through neither the bottom nor the wall', () => {
    const s = afloat(); let low = 9;
    s.run(9, t => ({ move: 1, run: 1, low: t < 7 }), () => { if (!s.b.swimming) return; const q = s.b.pose; for (const v of [q.pelvis, q.head, ...q.hands, ...q.ankles]) { if (v.x < WALL - .01) low = Math.min(low, v.y - course(v.x)); } expect(q.pelvis.x).toBeLessThan(WALL); });
    expect(low).toBeGreaterThan(-.06);
  });
  it('climbs out at the wall, and walks out at the beach', () => {
    const s = afloat(); s.run(12, () => ({ move: s.b.swimming || s.b.climbing || s.b.x < WALL ? 1 : 0 })); expect(s.b.swimming).toBe(false); expect(s.b.x).toBeGreaterThan(WALL); expect(s.b.pose.pelvis.y).toBeGreaterThan(course(WALL + 1) + .7);
    const o = afloat(); o.run(12, () => ({ move: o.b.x > BEACH.from - 2 ? -1 : 0 })); expect(o.b.swimming).toBe(false); expect(o.b.x).toBeLessThan(BEACH.from); expect(o.p.state).toBe('up');
  });
  it('reaches for the edge, holds on to it for as long as it is left alone, and lets go again', () => {
    const s = start(228, 1); s.p.brain.place(228, 1, .95); s.run(4, () => ({})); s.run(9, () => ({ move: s.b.x < WALL - 1.2 ? 1 : 0 })); s.run(1.2, () => ({ move: s.b.x < WALL - .72 ? 1 : 0 })); s.run(1, () => ({}));
    expect(s.b.swimming).toBe(true); const x = s.b.x, top = course(WALL + .5);
    s.run(5, () => ({}), () => { expect(Math.abs(s.b.x - x)).toBeLessThan(.12); for (const h of s.b.pose.hands) { expect(h.y).toBeGreaterThan(top - .05); expect(h.x).toBeGreaterThan(WALL - .06); } expect(s.b.pose.head.y).toBeGreaterThan(POOL.y); });
    s.run(3, () => ({ move: -1 })); expect(s.b.swimming).toBe(true); expect(s.b.x).toBeLessThan(WALL - 2);
  });
  it('climbs out of a hold with a jump', () => {
    const s = afloat(); s.run(12, () => ({ move: s.b.x < WALL - .72 ? 1 : 0 })); s.run(1, () => ({})); expect(s.b.swimming).toBe(true);
    let t = 0; s.run(4, () => ({ jump: t++ < 1 })); expect(s.b.swimming).toBe(false); expect(s.b.x).toBeGreaterThan(WALL); expect(s.p.state).toBe('up');
  });
  it('takes a jump from high up without harm, and goes in head first from a held jump', () => {
    const s = start(WALL + 5, -1), health = s.p.health; let upside = 0;
    s.run(4, t => ({ move: -1, run: 1, jump: t > .1 && t < .11, charge: s.b.x > WALL + .7 }), () => { const q = s.b.pose; if (q.head.y < q.pelvis.y - .2 && !s.b.swimming) upside++; });
    expect(upside).toBeGreaterThan(5); expect(s.b.swimming).toBe(true); expect(s.p.state).toBe('up'); expect(s.p.health).toBe(health);
  });
  it('turns round smoothly', () => {
    const s = afloat(); let last: Pose | null = null, most = 0;
    s.run(8, t => ({ move: Math.floor(t / 2) % 2 ? -1 : 1, run: t > 4 ? 1 : 0 }), () => { const a = numbers(s.b.pose); if (last) numbers(last).forEach((v, i) => { most = Math.max(most, Math.hypot(a[i].x - v.x, a[i].y - v.y) / DT); }); last = structuredClone(s.b.pose); });
    expect(most).toBeLessThan(14);
  });
  it('comes back to itself after a blast in the water', () => {
    const s = afloat(); s.p.blast({ x: s.b.x + .8, y: POOL.y - .8 }, 1); s.run(6, () => ({})); expect(s.p.state).toBe('up'); expect(s.b.swimming).toBe(true);
  });
  it('is slower without an arm or a leg, but still swims', () => {
    const far = (part: number) => { const s = afloat(); if (part) s.p.sever(part); s.run(1, () => ({})); const x = s.b.x; s.run(4, () => ({ move: 1 })); expect(sound(s.b.pose)).toBe(true); return s.b.x - x; };
    const whole = far(0); for (const part of [6, 11]) { const d = far(part); expect(d).toBeGreaterThan(.5); expect(d).toBeLessThan(whole); }
  });
  it('makes waves and drops, which calm down', () => {
    const s = start(WALL + 1.5, -1); const w = s.b.waters[0]; w.splash(230, 6); expect(w.drops.length).toBeGreaterThan(0); let high = 0;
    for (let k = 0; k < 120; k++) { w.step(DT); high = Math.max(high, ...w.h.map(Math.abs)); } expect(high).toBeGreaterThan(.02); expect(high).toBeLessThan(.8);
    for (let k = 0; k < 120 * 25; k++) w.step(DT); expect(w.drops.length).toBe(0); expect(Math.max(...w.h.map(Math.abs))).toBeLessThan(.01);
  });
  it('runs out of breath under water, then loses health, and gets both back in the air', () => {
    const s = afloat(); expect(s.p.breath).toBe(1); s.run(8, () => ({ low: true })); expect(s.p.breath).toBeGreaterThan(.4); expect(s.p.breath).toBeLessThan(.8); expect(s.p.health).toBe(100);
    s.run(14, () => ({ low: true })); expect(s.p.breath).toBe(0); expect(s.p.health).toBeLessThan(90); expect(s.p.dead).toBe(false);
    s.run(7, () => ({ up: true })); expect(s.p.breath).toBe(1); s.run(8, () => ({})); expect(s.p.health).toBe(100);
  });
  it('drowns in the end, and can be mended', () => {
    const s = afloat(); s.run(34, () => ({ low: true })); expect(s.p.dead).toBe(true); expect(s.p.drowned).toBe(true); expect(s.p.state).toBe('down');
    s.p.mend(); s.run(8, () => ({})); expect(s.p.dead).toBe(false); expect(s.p.drowned).toBe(false); expect(s.p.state).toBe('up'); expect(s.b.pose.head.y).toBeGreaterThan(POOL.y - .15);
  });
  it('holds its breath longer with mastery, and less long in a hurry; along the surface it breathes', () => {
    const left = (control: number, run: number) => { const s = afloat(); s.b.control = control; s.run(6, t => ({ low: true, move: Math.floor(t) % 2 ? 1 : -1, run })); return s.p.breath; };
    expect(left(1, 0)).toBeGreaterThan(left(0, 0) + .08); expect(left(.5, 1)).toBeLessThan(left(.5, 0) - .05);
    const s = afloat(); s.run(14, t => ({ move: Math.floor(t / 3) % 2 ? 1 : -1, run: t > 7 ? 1 : 0 }), () => expect(s.p.breath).toBeGreaterThan(.93));
  });
  it('survives any keys', () => {
    for (let seed = 1; seed <= 10; seed++) {
      let r = seed * 7919; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648, s = start(seed % 2 ? 217 : WALL + 3, seed % 2 ? 1 : -1, seed % 3 / 2); let want: Want = {};
      for (let k = 0; k < 60; k++) {
        want = { move: s.b.x < 216 ? 1 : s.b.x > WALL + 6 ? -1 : Math.floor(rnd() * 3) - 1, run: rnd() < .5 ? 1 : 0, sprint: rnd() < .2 ? 1 : 0, low: rnd() < .25, up: rnd() < .2, charge: rnd() < .2 } as Want; const jump = rnd() < .3, flip = rnd() < .12; let first = true;
        s.run(.4, () => { const w = { ...want, jump: jump && first, flip: flip && first }; first = false; return w as Want; }, () => { expect(sound(s.b.pose) && sound(s.p.pose())).toBe(true); expect(s.b.pose.pelvis.y).toBeGreaterThan(course(s.b.pose.pelvis.x) - .3); });
      }
    }
  }, 60000);
});
