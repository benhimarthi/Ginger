import { expect, it } from 'vitest';
import { Sparring } from '../../src/domain/combat/sparring';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, SLABS, SPAR } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { isLeg } from '../../src/physics/parts';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, ...w: number[]) => w.some(q => Math.abs(t - q) < DT / 2);
function ring(o: { control?: number; gap?: number; mind?: Sparring; way?: 1 | -1 } = {}) {
  const p = new Puppet(course, SPAR.from, [], SLABS), b = p.brain, gap = o.gap ?? .9; b.control = o.control ?? .5; b.place(SPAR.from, o.way ?? -1, .95); const x = SPAR.from - gap, q = new Puppet(course, x, [], SLABS); q.brain.control = .5; q.brain.place(x, 1, .95);
  const d = new Decks(course, SLABS, GAPS), fight = new Fight(v => d.inside(v), [p, q], [{ x, way: 1 }], [o.mind ?? null]), hits: { t: number; by: number; part: number; damage: number; blocked: boolean; push: number }[] = []; let t = 0;
  const run = (secs: number, act: (t: number) => Partial<Commands>, each?: (t: number) => void) => { for (let k = 0; k < Math.round(secs / DT); k++, t += DT) { Object.assign(b.input, IDLE, act(t)); fight.look(); p.step(DT); fight.step(DT); for (const h of fight.blows) if (!h.age) hits.push({ t, by: h.by, part: h.by ? -1 : fight.last?.part ?? -1, damage: h.damage, blocked: h.blocked, push: h.push }); each?.(t); } };
  return { p, b, q, fight, run, hits };
}
it.each([0, .5, 1])('a jab lands on the head from arm\'s length, whatever his mastery (%s)', control => { const r = ring({ control }); r.run(1, t => ({ strike: once(t, .3) })); expect(r.hits).toHaveLength(1); expect(r.hits[0].part).toBe(4); expect(r.hits[0].t).toBeLessThan(.6); expect(r.q.state).toBe('up'); });
it('the more mastery, the sooner and the harder', () => { const [a, b] = [0, 1].map(control => { const r = ring({ control }); r.run(1, t => ({ kick: once(t, .3) })); return r.hits[0]; }); expect(b.t).toBeLessThan(a.t); expect(b.push).toBeGreaterThan(a.push * 1.3); });
it('jab, cross and uppercut put him on the ground, and he gets up again', () => { const r = ring(); let down = false; r.run(2, t => ({ strike: once(t, .3, .6, .9) }), () => { down ||= r.q.state === 'down'; }); expect(r.hits).toHaveLength(3); expect(down).toBe(true); expect(r.q.dead).toBe(false); r.run(5, () => ({})); expect(r.q.state).toBe('up'); });
it('the kick keeps the other foot where it is, and he stays on his feet', () => { const r = ring(), far: number[] = []; let high = 0; r.run(.35, () => ({})); const at = r.b.pose.ankles.map(a => a.x); r.run(.9, t => ({ kick: once(t, .4) }), () => { const p = r.b.pose, y = p.ankles.map(a => a.y), low = y[0] < y[1] ? 0 : 1; high = Math.max(high, y[1 - low] - y[low]); far.push(Math.abs(p.ankles[low].x - at[low])); }); expect(high).toBeGreaterThan(.55); expect(Math.max(...far)).toBeLessThan(.45); expect(r.p.state).toBe('up'); });
it('crouched he goes for the body and the legs', () => { const a = ring(), b = ring(); a.run(1.6, t => ({ crouch: true, strike: once(t, 1) })); expect(a.hits[0].part).not.toBe(4); b.run(1.6, t => ({ crouch: true, kick: once(t, 1) })); expect(isLeg(b.hits[0].part)).toBe(true); });
it('out of reach nothing happens; a step away he steps into it', () => { const a = ring({ gap: 2.6 }), b = ring({ gap: 1.2 }); a.run(1.5, t => ({ strike: once(t, .3) })); expect(a.hits).toHaveLength(0); expect(a.q.health).toBe(100); b.run(1.5, t => ({ strike: once(t, .3, .6) })); expect(b.hits.length).toBeGreaterThan(0); });
it('somebody behind him: he turns round first', () => { const r = ring({ way: 1 }); r.run(1.2, t => ({ strike: once(t, .3) })); expect(r.b.facing).toBe(-1); expect(r.hits).toHaveLength(1); });
it('a guard takes most of it, from the front', () => {
  const [open, shut] = [false, true].map(guard => { const r = ring(); r.run(1.2, t => ({ strike: once(t, .5, .8) }), () => { r.q.brain.input.guard = guard; }); return r; });
  expect(shut.hits.every(h => h.blocked)).toBe(true); expect(100 - shut.q.health).toBeLessThan((100 - open.q.health) * .4); expect(shut.q.state).toBe('up');
});
it('nobody walks through anybody; at a run he knocks him back', () => {
  const r = ring({ gap: 2 }); let least = 9; r.run(3, () => ({ move: -1 }), () => { if (r.q.state === 'up' && r.p.state === 'up') least = Math.min(least, r.b.x - r.q.brain.x); }); expect(least).toBeGreaterThan(.3);
  const s = ring({ gap: 5 }), x = s.q.brain.x; let far = 0; s.run(3, () => ({ move: -1, run: 1, sprint: 1 }), () => { far = Math.max(far, x - s.q.centre(0).x); }); expect(far).toBeGreaterThan(.4); expect(s.q.health).toBeLessThan(100);
});
it('beside the other one he steps back with his eyes on him and his guard up', () => { const r = ring({ mind: new Sparring(0, 5) }); const x = r.b.x; r.run(.7, () => ({ move: 1 })); expect(r.b.x).toBeGreaterThan(x + .2); expect(r.b.facing).toBe(-1); expect(r.b.fists.close).toBeGreaterThan(.5); });
it('the partner comes, fights, and leaves him alone while he lies there', () => {
  let hits = 0, most = 0, moves = new Set<string>(); for (const seed of [3, 44, 505]) { const r = ring({ gap: 4, mind: new Sparring(.5, seed) }); r.run(14, () => ({}), () => { moves.add(r.q.brain.fists.move ?? ''); }); hits += r.hits.filter(h => h.by).length; most = Math.max(most, 100 - r.p.health); expect(r.p.dead && r.p.broken.size > 0).toBe(false); } expect(hits).toBeGreaterThan(6); expect(moves.size).toBeGreaterThan(4);
});
it('he sees blows coming, more often the more wits he has', () => { const count = (wits: number) => { let n = 0; for (const seed of [3, 44, 505]) { const r = ring({ mind: new Sparring(wits, seed) }); r.run(6, t => ({ strike: Math.round(t / DT) % 100 === 30 })); n += r.hits.filter(h => !h.by && h.blocked).length; } return n; }; expect(count(0)).toBeLessThan(count(1)); });
it.each([.7, .9, 1.1, 1.3])('through a whole combination they never slide into each other (from %s m)', gap => { const r = ring({ gap }); let least = 9; r.run(2, t => ({ strike: once(t, .5, .8, 1.1) }), () => { if (r.q.state === 'up') least = Math.min(least, r.p.centre(0).x - r.q.centre(0).x); }); expect(least).toBeGreaterThan(.42); expect(r.hits.length).toBeGreaterThan(1); });
