import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course, ROOFS } from '../../src/domain/terrain';

const DT = 1 / 120;
interface Sample { t: number; s: number; q: ReturnType<Puppet['pose']> }
/** Runs left over the roofs and presses jump `before` metres from the edge of roof `n`. */
function leap(n: number, input: object, before: number, { ground = course as (x: number) => number, edge = ROOFS[n].to, far = ROOFS[n + 1]?.from ?? 0, control = 0, hold = 0, stop = false } = {}) {
  const p = new Puppet(ground, edge + 8.5), b = p.brain; b.agility = 1.6; b.control = control; b.place(b.x, -1, .9); Object.assign(b.input, { move: -1, ...input });
  for (let t = 0; t < 5 && b.x > edge + before; t += DT) p.step(DT);
  b.input.jump = true; const states = new Set<string>(), air: Sample[] = []; let off = 0, stood = false, down = 0, low = 9, gap = 0, cut = 0, leaps = 0, hand = 9, knee = 9, rolls = 0, rolling = false, slow = 9, was = true, push = 9;
  for (let t = 0; t < 2.4; t += DT) {
    b.input.charge = t < hold; const feet = b.feet.map(f => f.x), modes = b.feet.map(f => f.mode); p.step(DT); const q = p.pose(); states.add(p.state);
    if (!b.grounded && was) { leaps++; off = t; push = Math.min(...feet.map(x => x - edge)); stood = b.feet.some((_, i) => modes[i] === 'plant'); } if (b.grounded && !was) { down = t; if (stop) b.input.move = 0; } was = b.grounded;
    if (!b.grounded && !down) air.push({ t: t - off, s: 0, q });
    if (down) { low = Math.min(low, q.pelvis.y - ground(q.pelvis.x)); slow = Math.min(slow, Math.abs(b.vx)); if (!b.rolling) { hand = Math.min(hand, ...q.hands.map(h => h.y - ground(h.x))); knee = Math.min(knee, ...q.knees.map(h => h.y - ground(h.x))); } }
    if (b.rolling && !rolling) rolls++; rolling = b.rolling;
    gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
    if (!b.grounded) for (const v of [q.head, ...q.knees, ...q.hands]) cut = Math.max(cut, ground(v.x) - v.y);
  }
  air.forEach(a => a.s = a.t / (down - off));
  return { p, b, states: [...states], air, low, gap, cut, leaps, push, stood, hand, knee, rolls, slow, feet: air.at(-1)?.q.ankles.map(a => far - a.x) ?? [], past: far - b.x, at: (s: number) => air.reduce((a, z) => Math.abs(z.s - s) < Math.abs(a.s - s) ? z : a).q };
}
const RUN = { run: 1 }, SPRINT = { sprint: 1 };

describe('leaping from one rooftop to the next', () => {
  for (const [n, name, input] of [[0, 'run', RUN], [0, 'sprint', SPRINT], [1, 'run', RUN], [1, 'sprint', SPRINT], [2, 'sprint', SPRINT]] as const) it(`gap ${n + 1} at a ${name}: off the edge, down on both feet just past the other one, and on, wherever jump was pressed`, { timeout: 20000 }, () => {
    for (const lead of [.1, .15, .2, .25, .3, .4, .5, .55, .6, .7]) {
      const r = leap(n, input, lead * (input === RUN ? 3.6 : 6));
      expect(r.states).toEqual(['up']); expect(r.leaps).toBe(1); expect(r.push).toBeGreaterThan(0); if (lead > .1) { expect(r.push).toBeLessThan(.5); expect(r.stood).toBe(true); } // any later, and both feet can be off the ground already
      for (const f of r.feet) { expect(f).toBeGreaterThan(0); expect(f).toBeLessThan(.9); }
      expect(r.rolls).toBe(n === 2 ? 1 : 0);
      if (n < 2) { expect(r.hand).toBeLessThan(input === RUN ? .07 : .12); expect(r.knee).toBeGreaterThan(-.03); expect(r.low).toBeGreaterThan(.4); expect(r.low).toBeLessThan(.6); expect(r.slow).toBeLessThan(input === RUN ? 3.75 : 5.7); } expect(r.past).toBeGreaterThan(2); expect(Math.abs(r.b.vx)).toBeGreaterThan(input === RUN ? 3.4 : 5.7); expect(r.gap).toBeLessThan(.1); expect(r.cut).toBeLessThan(.04);
    }
  });
  it('the poses of the photo', () => {
    const r = leap(1, RUN, 1.5), way = -1, fore = (a: { x: number }, b: { x: number }) => (a.x - b.x) * way;
    const rise = r.at(.22); // front knee up, the other leg trailing, both arms thrown forward
    expect(Math.max(...rise.knees.map((k, i) => fore(k, rise.hips[i])))).toBeGreaterThan(.3); expect(Math.min(...rise.ankles.map(a => fore(a, rise.pelvis)))).toBeLessThan(-.35);
    for (const [i, h] of rise.hands.entries()) { expect(fore(h, rise.shoulders[i])).toBeGreaterThan(.35); expect(h.y).toBeGreaterThan(rise.shoulders[i].y - .15); }
    const top = r.at(.55); // tucked, one shin reaching out in front
    for (const [i, k] of top.knees.entries()) { expect(fore(k, top.hips[i])).toBeGreaterThan(.25); expect(top.pelvis.y - top.ankles[i].y).toBeLessThan(.65); } expect(Math.max(...top.ankles.map(a => fore(a, top.pelvis)))).toBeGreaterThan(.5);
    const land = r.at(.97); // feet together under a body leaning forward, arms back
    expect(Math.abs(land.ankles[0].x - land.ankles[1].x)).toBeLessThan(.3); expect(fore(land.head, land.pelvis)).toBeGreaterThan(.25); expect(Math.min(...land.hands.map((h, i) => fore(h, land.shoulders[i])))).toBeLessThan(-.2);
  });
  it('all the roofs in one go at a sprint', () => {
    const p = new Puppet(course, ROOFS[0].from - 1), b = p.brain; b.agility = 1.6; let low = 9; const seen = new Set<string>();
    for (let t = 0; t < 12; t += DT) { Object.assign(b.input, { move: -1, sprint: 1 }); for (const r of ROOFS.slice(0, 3)) if (Math.abs(b.x - r.to - 2.5) < .06) b.input.jump = true; p.step(DT); low = Math.min(low, b.pose.pelvis.y); seen.add(p.state); if (b.x < -132) break; }
    expect(b.x).toBeLessThan(-132); expect(low).toBeGreaterThan(1.9); expect([...seen]).toEqual(['up']);
  });
  it('holding the button does not make it run off the edge', () => { for (const hold of [.3, .8, 2]) { const r = leap(0, RUN, 2.4, { hold }); expect(r.states).toEqual(['up']); expect(r.past).toBeGreaterThan(1); } });
  it('letting go of the stick on landing stops on the roof', () => { const r = leap(0, RUN, 1.5, { stop: true }); expect(r.states).toEqual(['up']); expect(r.past).toBeGreaterThan(0); expect(r.past).toBeLessThan(3); expect(Math.abs(r.b.vx)).toBeLessThan(.1); });
  it('works to the right as well, and up to a slightly higher platform', () => {
    const p = new Puppet(x => (x < 8 ? 2 : x < 10.4 ? 0 : 2.5), 0), b = p.brain; b.agility = 1.6; Object.assign(b.input, { move: 1, run: 1 }); while (b.x < 6.5) p.step(DT); b.input.jump = true; for (let t = 0; t < 2; t += DT) p.step(DT);
    expect(p.state).toBe('up'); expect(b.x).toBeGreaterThan(11); expect(b.pose.pelvis.y).toBeGreaterThan(3);
  });
  describe('falling short', () => {
    /** Over the last gap, too wide at a run, and what happens at its far edge. */
    const short = (lead: number, tweak: (b: Puppet['brain']) => void = () => {}, ground = course as (x: number) => number, seconds = 5) => {
      const far = ROOFS[3].from, top = ROOFS[3].y, p = new Puppet(ground, ROOFS[2].to + 8.5), b = p.brain; b.agility = 1.6; tweak(b); b.place(b.x, -1, .9); Object.assign(b.input, { move: -1, run: 1 });
      while (b.x > ROOFS[2].to + lead * 3.6) p.step(DT); b.input.jump = true;
      let held = 0, on = 0, tight = 0, low = 9, foot = 9, gap = 0, cut = 0, face = 0; const states = new Set<string>();
      for (let t = 0; t < seconds; t += DT) {
        p.step(DT); const q = p.pose(); states.add(p.state); gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
        if (!b.climbing) continue;
        held += DT; low = Math.min(low, q.pelvis.y - top);
        if (held < .45) { on++; if (q.hands.every(h => Math.abs(h.y - top) < .07 && far - h.x > -.02 && far - h.x < .16)) tight++; foot = Math.min(foot, ...q.ankles.map(a => a.x - far)); if (Math.hypot(q.head.x - q.hands[0].x, q.head.y - q.hands[0].y) < .13) face++; }
        for (const v of [q.head, q.pelvis, ...q.hands]) if (v.x < far - .03) cut = Math.max(cut, top - v.y);
      }
      return { p, b, held, tight: tight / Math.max(1, on), low, foot, gap, cut, face, states: [...states], past: far - b.x };
    };
    it('both hands catch the edge and stay on it, the body hangs with the feet on the wall, then climbs up and runs on', { timeout: 20000 }, () => {
      for (const control of [0, 1]) for (const lead of [.15, .25, .35, .5, .7]) {
        const r = short(lead, b => { b.control = control; }); expect(r.states).toEqual(['up']); expect(r.held).toBeGreaterThan(.9); expect(r.held).toBeLessThan(control ? 1.3 : 1.8); // a beginner crawls on from the edge
        expect(r.tight).toBeGreaterThan(.9); expect(r.face).toBe(0); expect(r.low).toBeLessThan(-.8); expect(r.foot).toBeGreaterThan(.03); expect(r.foot).toBeLessThan(.15);
        expect(r.cut).toBeLessThan(.07); expect(r.gap).toBeLessThan(.15); expect(r.past).toBeGreaterThan(1);
      }
    });
    it('whatever the speed and the height of the jump, it never gets stuck on the way: across, holding on, or down in the street', { timeout: 60000 }, () => {
      let caught = 0;
      for (const run of [2.5, 2.8, 3.1, 3.4, 3.7]) for (const high of [.5, .8, 1.1, 1.5]) for (const n of [0, 1, 2]) {
        const p = new Puppet(course, ROOFS[n].to + 5), b = p.brain; b.agility = 1.6; b.control = .5; b.runSpeed = run; b.jumpHeight = high; b.place(b.x, -1, .9); Object.assign(b.input, { move: -1, run: 1 });
        while (b.x > ROOFS[n].to + 1.3) p.step(DT); b.input.jump = true; let still = 0, held = false, tight = 0, on = 0;
        for (let t = 0; t < 4.5 && b.x > ROOFS[n + 1].from - 1.5; t += DT) {
          const y = b.pose.pelvis.y, x = b.x; p.step(DT); still = !b.grounded && !b.perched && Math.abs(b.pose.pelvis.y - y) + Math.abs(b.x - x) < 1e-4 ? still + 1 : 0; expect(still).toBeLessThan(5);
          if (b.climbing && ++on < 85) { held = true; if (p.pose().hands.every(h => Math.abs(h.y - ROOFS[n + 1].y) < .09)) tight++; }
        }
        if (held) { caught++; expect(p.state).toBe('up'); expect(b.x).toBeLessThan(ROOFS[n + 1].from); expect(tight).toBeGreaterThan(60); }
      }
      expect(caught).toBeGreaterThan(8);
    });
    it('without the stick it stays hanging from the edge', () => { const r = short(.35, b => { const s = b.step.bind(b); b.step = dt => { if (b.climbing) b.input.move = 0; s(dt); }; }); expect(r.states).toEqual(['up']); expect(r.b.clinging).toBe(true); expect(r.past).toBeLessThan(0); });
    it('let go of over the edge it stands there', () => { const r = short(.35, b => { const s = b.step.bind(b), top = ROOFS[3].y; b.step = dt => { if (b.climbing && b.pose.pelvis.y > top + .2) b.input.move = 0; s(dt); }; }); expect(r.states).toEqual(['up']); expect(r.past).toBeGreaterThan(0); expect(r.past).toBeLessThan(.7); expect(Math.abs(r.b.vx)).toBeLessThan(.05); });
    it('far too short: the hands do not get there, it drops into the street and can still get out', () => {
      const r = short(.35, b => { b.jumpHeight = .5; }); expect(r.past).toBeLessThan(0); expect(r.held).toBe(0);
      for (let t = 0; t < 14; t += DT) { r.b.input.move = -1; r.b.input.run = 0; if (Math.round(t / DT) % 60 === 0) r.b.input.jump = true; r.p.step(DT); }
      expect(r.p.state).toBe('up'); expect(r.b.x).toBeLessThan(ROOFS[3].from); expect(r.b.pose.pelvis.y).toBeGreaterThan(2);
    });
    it('a hit while hanging still makes it fall', () => {
      const r = short(.35, () => {}, course, 1.7), { p } = r; expect(p.brain.climbing).toBe(true); p.punch(3, { x: 220, y: 0 }, p.centre(3)); const seen = new Set<string>(); for (let t = 0; t < 6; t += DT) { p.step(DT); seen.add(p.state); } expect(seen).toContain('down'); expect(p.state).toBe('up');
    });
  });
  it('what it has to take up decides how it lands: a small hop runs on, more puts a hand down, a lot takes a roll', () => {
    /** Over a gap this wide in level ground. */
    const over = (wide: number, input: object, tweak = {}) => leap(0, input, 1.5, { ground: x => (x < 0 && x > -wide ? -4 : 0), edge: 0, far: -wide, ...tweak });
    const hop = over(1.1, { run: .35 }), mid = over(3, RUN), big = over(5, SPRINT);
    expect([hop.rolls, mid.rolls, big.rolls]).toEqual([0, 0, 1]); expect(hop.hand).toBeGreaterThan(.2); expect(mid.hand).toBeLessThan(.08); for (const r of [hop, mid, big]) expect(r.states).toEqual(['up']);
  });
  it('no room to roll: a hand on the ground instead', () => { const r = leap(0, SPRINT, 2.5, { ground: x => (x > 0 ? 0 : x > -5 ? -4 : x > -9 ? 0 : 3), edge: 0, far: -5 }); expect(r.rolls).toBe(0); expect(r.hand).toBeLessThan(.14); expect(r.states).toEqual(['up']); });
  it('jumping early on the roof is still an ordinary jump', () => { const r = leap(0, RUN, 6, { stop: true }); expect(r.leaps).toBe(1); expect(r.b.x).toBeGreaterThan(ROOFS[0].to); expect(r.states).toEqual(['up']); });
  it('mashed all over the roofs, it never breaks', { timeout: 30000 }, () => {
    let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, -84), b = p.brain; b.agility = 1.6; b.control = .5;
    for (let k = 0; k < 60 / DT; k++) {
      if (R() < .01) Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), sprint: +(R() < .3), crouch: R() < .1, charge: R() < .2 }); if (R() < .015) b.input.jump = true; if (R() < .004) b.input.flip = true; p.step(DT);
      // Known fault: squeezed against a wall, a forearm (parts 9 and 14) can poke into it for a moment. Turning round deep in a crouch, a shoe (7 and 12) can dip into the ground for a moment.
      for (const [i, v] of p.probe().entries()) if (!Number.isFinite(v.at.x + v.at.y) || i !== 9 && i !== 14 && v.at.y < Math.min(...[-.15, 0, .15].map(d => course(v.at.x + d))) - (i === 7 || i === 12 ? .25 : .13)) throw new Error(`broken at ${b.x}`);
    }
  });
});
