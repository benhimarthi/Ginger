import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
/** One held jump from a steady pace, sampled every tick from the press until well after landing. */
function jump(input: object) {
  const b = new Body(() => 0, 0); b.agility = 1.6; b.jumpHeight = 2; Object.assign(b.input, input);
  for (let t = 0; t < 1.6; t += DT) b.step(DT);
  b.input.jump = true; const log = [];
  for (let t = 0; t < 1.6; t += DT) {
    b.step(DT); const p = b.pose;
    log.push({ t, air: !b.grounded, y: p.pelvis.y, split: Math.abs(p.ankles[0].x - p.ankles[1].x), down: b.feet.filter(f => f.mode === 'plant').length, feet: b.feet.map(f => f.x), vx: b.vx, hands: Math.max(p.hands[0].y, p.hands[1].y) - p.shoulders[0].y,
      legs: Math.max(...[0, 1].map(i => Math.hypot(p.hips[i].x - p.ankles[i].x, p.hips[i].y - p.ankles[i].y))) });
  }
  const first = log.findIndex(q => q.air), last = log.map(q => q.air).lastIndexOf(true);
  return { b, log, off: log[first], flight: log.slice(first, last + 1), after: log.slice(last + 1) };
}

describe('jump', () => {
  it('standing: dips, stretches, swings the arms up, then absorbs the landing on the same spot', () => {
    const j = jump({});
    expect(j.off.y).toBeLessThan(.84); expect(j.off.t).toBeLessThan(.2);
    expect(Math.max(...j.flight.slice(0, 20).map(q => q.legs))).toBeGreaterThan(.83);
    expect(Math.max(...j.flight.map(q => q.hands))).toBeGreaterThan(.1);
    expect(j.after[0].down).toBe(2); expect(Math.min(...j.after.map(q => q.y))).toBeLessThan(.8);
    const [a, z] = [j.after[0].feet, j.after.at(-1)!.feet]; a.forEach((x, i) => expect(Math.abs(x - z[i])).toBeLessThan(.02));
  });
  for (const [name, input, speed] of [['run', { move: 1, run: 1 }, 3.6], ['sprint', { move: 1, sprint: 1 }, 6]] as const) it(`${name}: leaps from one foot, legs split, and runs on without a stop`, () => {
    const j = jump(input);
    expect(j.off.t).toBeLessThan(.16); expect(Math.max(...j.flight.map(q => q.split))).toBeGreaterThan(.9);
    expect(j.after[0].down).toBe(1); expect(Math.min(...j.after.map(q => q.vx))).toBeGreaterThan(speed - .1); expect(j.b.moving).toBe(true);
    expect(Math.min(...j.after.map(q => q.y))).toBeGreaterThan(.68);
  });
  describe('charge', () => {
    /** Charge for `hold` seconds, let go, and follow the real body until it is running or standing again. */
    const charged = (input: object, hold: number, ground = (_: number) => 0) => {
      const p = new Puppet(ground, 0), b = p.brain; b.agility = 1.6; Object.assign(b.input, input);
      let top = 0, from = 0, far = 0, turned = 0, low = 9, foot = 0, was = 0, hand = 9, rolled = false; const states = new Set<string>();
      for (let t = 0; t < 5.5; t += DT) {
        if (Math.abs(t - 1.5) < DT / 2) b.input.jump = true; b.input.charge = t > 1.49 && t < 1.5 + hold;
        const air = !b.grounded; p.step(DT); states.add(p.state); const q = p.pose();
        if (!air && !b.grounded && !from) from = b.x; if (air && b.grounded && !far) far = b.x - from;
        top = Math.max(top, b.lift); if (b.rolling) { rolled = true; low = Math.min(low, q.head.y); } const tilt = q.tilt; turned += Math.atan2(Math.sin(tilt - was), Math.cos(tilt - was)); was = tilt;
        if (b.grounded && t > 1.6) hand = Math.min(hand, ...q.hands.map(h => h.y));
        // The ankle never turns further than a real one, also after a full turn of the body.
        q.soles.forEach((s, i) => { const shin = Math.atan2((q.ankles[i].x - q.knees[i].x) * q.facing, q.knees[i].y - q.ankles[i].y), a = Math.abs(Math.atan2(Math.sin(s - shin), Math.cos(s - shin))); foot = Math.max(foot, a); });
      }
      return { b, top, far, turned, low, foot, hand, rolled, states: [...states] };
    };
    it('the longer it is held, the higher and further it goes', () => {
      const runs = [.03, .4, .7, 1.1].map(h => charged({ move: 1, run: 1 }, h));
      for (let i = 1; i < 4; i++) { expect(runs[i].top).toBeGreaterThan(runs[i - 1].top + .2); expect(runs[i].far).toBeGreaterThan(runs[i - 1].far + .5); }
      expect(charged({ move: 1, run: 1 }, 1.6).top).toBeCloseTo(runs[3].top, 1);
    });
    for (const [name, input] of [['run', { move: 1, run: 1 }], ['sprint', { move: 1, sprint: 1 }], ['left', { move: -1, run: 1 }]] as const) it(`${name}: a big leap ends in exactly one roll, and it runs on`, () => {
      const r = charged(input, 1.1); expect(r.rolled).toBe(true); expect(Math.abs(r.turned)).toBeGreaterThan(5.8); expect(Math.abs(r.turned)).toBeLessThan(7);
      expect(r.low).toBeLessThan(.25); expect(r.low).toBeGreaterThan(.1); expect(r.foot).toBeLessThan(85 * Math.PI / 180); expect(r.b.moving).toBe(true); expect(r.states).toEqual(['up']);
    });
    it('a tap never rolls; standing, a hard landing puts a hand down instead', () => {
      expect(charged({ move: 1, run: 1 }, .03).rolled).toBe(false);
      const s = charged({}, 1.1); expect(s.rolled).toBe(false); expect(s.hand).toBeLessThan(.2); expect(s.b.pose.pelvis.y).toBeGreaterThan(.9);
    });
    for (const seed of [3, 8, 21]) it(`charging at random over the whole course, seed ${seed}`, { timeout: 30000 }, () => {
      let s = seed, falls = 0, rolls = 0, was = false, held = 0; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, -14 + R() * 30), b = p.brain; b.agility = 1.6; b.input.move = 1;
      for (let k = 0, st = 'up'; k < 40 / DT; k++) {
        if (k % 120 === 0) Object.assign(b.input, { move: R() < .15 ? 0 : R() < .3 ? -Math.sign(b.input.move || 1) : b.input.move || 1, run: +(R() < .7), sprint: +(R() < .4) });
        if (held <= 0 && R() < .01) { held = R() * 1.3; b.input.jump = true; } held -= DT; b.input.charge = held > 0;
        p.step(DT); if (p.state !== st) { st = p.state; if (st === "down" && p.last.result !== "hit a wall" && !(p.last.result === "landed too hard" && p.fell!.speed > 11) && p.last.result !== "came down in the middle of a flip") falls++; /* off the mountain it may be too deep, and at the wall there is no room for a whole flip */ } if (b.rolling && !was) rolls++; was = b.rolling;
        for (const q of p.probe()) { expect(Number.isFinite(q.at.x + q.at.y)).toBe(true); expect(q.split).toBeLessThan(.3); }
      }
      expect(rolls).toBeGreaterThan(1); expect(falls).toBe(0);
    });
  });
  for (const seed of [4, 9]) it(`keeps leaping over stairs and hills without falling, seed ${seed}`, () => {
    let s = seed, falls = 0, jumps = 0, lost = -9; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, -12), b = p.brain;
    b.agility = 1.6; b.jumpHeight = 2; Object.assign(b.input, { move: 1, run: 1 });
    for (let t = 0; t < 14; t += DT) {
      if (R() < .02) { b.input.jump = true; jumps++; } if (R() < .01) { b.input.sprint = +(R() < .5);  }
      if (Math.abs(b.x) > 12) b.input.move = -Math.sign(b.x);
      const was = p.state, g = b.grounded; p.step(DT); if (was === 'up' && p.state === 'down') falls++;
      if (g && b.grounded && !b.rolling) lost = Math.max(lost, course(b.x) + .5 - b.pose.pelvis.y);
    }
    expect(jumps).toBeGreaterThan(15); expect(falls).toBe(0); expect(lost).toBeLessThan(0);
  });
});
