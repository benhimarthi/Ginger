import { describe, expect, it } from 'vitest';
import { Debris } from '../../src/app/play/debris';
import { MOST_SHARDS } from '../../src/domain/shards';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
function play(x: number, seconds: number, each: (p: Puppet, t: number) => void, control = 0) {
  const p = new Puppet(course, x), b = p.brain, d = new Debris(course), r = { p, strikes: [] as number[], streaks: 0, spikes: 0, tall: 0, wide: 0, reach: 0, dust: 0, end: 0, inWall: 0 }; b.agility = 1.6; b.control = control; b.place(x, -1, .95);
  for (let t = 0; t < seconds; t += DT) {
    each(p, t); p.step(DT); d.step(DT, p); if (p.struck) r.strikes.push(Math.abs(p.struck.v));
    const l = d.shards.list, k = l.filter(s => s.kind === 'streak'); expect(l.length).toBeLessThanOrEqual(MOST_SHARDS);
    r.streaks = Math.max(r.streaks, k.length); r.spikes = Math.max(r.spikes, l.length - k.length); r.dust = Math.max(r.dust, d.dust.puffs.length); r.tall = Math.max(r.tall, ...l.map(s => s.kind === 'spike' ? s.length : 0)); r.reach = Math.max(r.reach, ...k.map(s => s.length));
    for (const s of k) if (s.age > .05) { const tip = { x: s.at.x + Math.cos(s.angle) * s.length, y: s.at.y + Math.sin(s.angle) * s.length }; r.inWall = Math.max(r.inWall, course(tip.x) - tip.y); }
    r.end = l.length;
  }
  return r;
}
/** Run and jump at the tall wall. */
const leapAt = (fast: 'run' | 'sprint') => (p: Puppet) => { const b = p.brain; b.input.move = p.state === 'up' && !b.perched ? -1 : 0; b.input[fast] = 1; if (b.x < -73.3 && b.grounded && !b.perched && p.state === 'up' && b.vx < -2.5) b.input.jump = true; };

describe('sparks off a wall', () => {
  it('flying into it throws them off, once, away from the wall', () => {
    const r = play(-69, 5, leapAt('sprint')); expect(r.strikes.length).toBeGreaterThan(0); expect(r.streaks).toBeGreaterThan(5); expect(r.spikes).toBeGreaterThan(1); expect(r.end).toBe(0); expect(r.inWall).toBeLessThan(.05);
  });
  it('landing on it with skill gives smaller ones', () => {
    const hard = play(-69, 5, leapAt('sprint')), soft = play(-69, 3, leapAt('sprint'), 1); expect(soft.p.state).toBe('up'); expect(soft.strikes.length).toBeGreaterThan(0); expect(soft.reach).toBeLessThan(hard.reach); expect(soft.streaks).toBeGreaterThan(0);
  });
  it('walking or running up to it gives none', () => { for (const run of [0, 1]) expect(play(-72, 3, p => { p.brain.input.move = -1; p.brain.input.run = run; }).strikes).toHaveLength(0); });
});
describe('spikes under a grenade', () => {
  const nade = (size: number, up = .1) => play(45, 3, (p, t) => { if (Math.abs(t - .3) < DT / 2) p.blast({ x: 49, y: 6.5 + up }, size); });
  it('shoot up with a cloud, and are gone soon after', () => { const r = nade(1); expect(r.spikes).toBe(9); expect(r.tall).toBeGreaterThan(1); expect(r.dust).toBeGreaterThanOrEqual(28); expect(r.end).toBe(0); expect(r.streaks).toBe(0); });
  it('are taller for a bigger one, smaller for one in the air, and missing high up', () => {
    const one = nade(1); expect(nade(1.8).tall).toBeGreaterThan(one.tall * 1.15); expect(nade(1, 1).tall).toBeLessThan(one.tall * .75); expect(nade(1, 2.4).spikes).toBe(0);
  });
  it('a real one, thrown and rolling, raises them once', () => { const r = play(45, 4, (p, t) => { if (Math.abs(t - .3) < DT / 2) p.throwGrenade({ x: 49, y: 8 }, { x: 0, y: 0 }); }); expect(r.spikes).toBe(9); expect(r.end).toBe(0); });
  it('beside a wall none stands in it or over an edge', () => {
    const d = new Debris(course); d.shards.burst({ x: -75.9, y: .1 }, 1.5); for (const s of d.shards.list) expect(s.at.y).toBeLessThan(.01); expect(d.shards.list.length).toBeGreaterThan(3); expect(d.shards.list.length).toBeLessThan(9);
  });
});
