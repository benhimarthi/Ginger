import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Body } from '../../src/domain/body/body';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';
import { pace } from '../../src/input/source';
const DT = 1 / 120, flat = () => 0;
const log = (...a: unknown[]) => process.env.LOG && appendFileSync(process.env.LOG, a.join(' ') + '\n');
/** Fastest single part, and how far a planted foot strays from where it stands. */
function go(b: Body, secs: number) {
  let slip = 0, pop = 0, prev = b.pose;
  for (let t = 0; t < secs; t += DT) {
    const f = b.facing; b.step(DT); const p = b.pose;
    b.feet.forEach((q, i) => { if (q.mode === 'plant' && q.since > .1) slip = Math.max(slip, Math.hypot(p.ankles[i].x - q.ankle.x, p.ankles[i].y - q.ankle.y)); });
    pop = Math.max(pop, Math.hypot(p.pelvis.x - prev.pelvis.x, p.pelvis.y - prev.pelvis.y) / DT);
    if (f === b.facing) for (const i of [0, 1]) pop = Math.max(pop, Math.hypot(p.knees[i].x - prev.knees[i].x, p.knees[i].y - prev.knees[i].y) / DT / 2);
    prev = p;
  }
  return { slip, pop };
}
describe('feel', () => {
  for (const tilt of [.2, .3, .45, .6, .7, .8, .9, 1]) it(`stick at ${tilt}: steady steps, no sliding`, () => {
    const b = new Body(flat); Object.assign(b.input, pace(tilt)); const r = go(b, 6);
    log('tilt', tilt, 'v', b.vx.toFixed(2), 'slip', r.slip.toFixed(3), 'pop', r.pop.toFixed(1));
    expect(b.moving).toBe(true); expect(r.slip).toBeLessThan(.03); expect(r.pop).toBeLessThan(9);
  });
  for (const agility of [1, 1.6, 3]) it(`turns round from a run, agility ${agility}`, () => {
    const b = new Body(flat); b.agility = agility; Object.assign(b.input, { move: 1, run: 1 }); go(b, 2);
    b.input.move = -1; let t = 0, slip = 0, pop = 0;
    while (b.vx > -3.4 && t < 3) { const r = go(b, DT); slip = Math.max(slip, r.slip); pop = Math.max(pop, r.pop); t += DT; }
    log('turn', agility, 'time', t.toFixed(2), 'slip', slip.toFixed(3), 'pop', pop.toFixed(1));
    expect(t).toBeLessThan(1.6 / agility); expect(slip).toBeLessThan(.05); expect(pop).toBeLessThan(12);
  });
  const top = (b: Body, hold: number) => { let y = 0; b.input.jump = true; for (let t = 0; t < 2; t += DT) { b.input.shortJump = t > hold; b.step(DT); y = Math.max(y, b.pose.pelvis.y); } return y - .93; };
  it('holding jump goes higher than a tap', () => {
    const tap = top(new Body(flat), .05), full = top(new Body(flat), 9); log('jump tap', tap.toFixed(2), 'full', full.toFixed(2));
    expect(tap).toBeGreaterThan(.1); expect(full).toBeGreaterThan(tap + .15);
  });
  for (const h of [.3, .75, 1.2]) it(`jump height ${h} is what you get`, () => {
    const b = new Body(flat); b.jumpHeight = h; const got = top(b, 9); log('height', h, 'got', got.toFixed(2)); expect(Math.abs(got - h)).toBeLessThan(.05);
  });
  it('a jump pressed just before landing still happens', () => {
    const b = new Body(flat); b.input.jump = true; for (let i = 0; i < 40; i++) b.step(DT);
    expect(b.grounded).toBe(false);
    while (!(b as any).height || (b as any).height.v > -2.9) b.step(DT);
    b.input.jump = true; let landed = false, again = false;
    for (let i = 0; i < 60; i++) { b.step(DT); if (b.grounded) landed = true; else if (landed) again = true; }
    expect(again).toBe(true);
  });
  for (const agility of [1.6, 3]) for (const seed of [5, 11, 23]) it(`stays on its feet through wild stick work, agility ${agility}, seed ${seed}`, () => {
    let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    const p = new Puppet(course), b = p.brain; b.agility = agility; b.jumpSpeed = 4; let falls = 0;
    for (let t = 0; t < 20; t += DT) {
      if (R() < .02) Object.assign(b.input, pace(R() * 2 - 1), { crouch: R() < .15, shortJump: R() < .5 });
      if (R() < .008) b.input.jump = true;
      if (Math.abs(b.x) > 12 && b.x * b.input.move > 0) b.input.move *= -1;
      const was = p.state; p.step(DT); if (was === 'up' && p.state === 'down') falls++;
    }
    log('wild', agility, seed, 'falls', falls); expect(falls).toBe(0);
  });
});
