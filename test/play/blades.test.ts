import { describe, expect, it } from 'vitest';
import { BLADES, KNIFE, SPEAR, SWORD, type Blade } from '../../src/domain/combat/blades';
import { Sparring } from '../../src/domain/combat/sparring';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, SLABS, SPAR } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, at = (t: number, ...w: number[]) => w.some(q => Math.abs(t - q) < DT / 2);
function duel(o: { gap: number; blade: Blade | null; control?: number; his?: Blade | null; mind?: Sparring; act?: (t: number) => Partial<Commands> }) {
  const p = new Puppet(course, SPAR.from, [], SLABS), b = p.brain, x = SPAR.from - o.gap, q = new Puppet(course, x, [], SLABS); b.control = o.control ?? .5; b.place(SPAR.from, -1, .95); q.brain.control = .5; q.brain.place(x, 1, .95); b.take(o.blade); q.brain.take(o.his ?? null);
  const d = new Decks(course, SLABS, GAPS), fight = new Fight(v => d.inside(v), [p, q], [{ x, way: 1 }], [o.mind ?? null]), hits: { t: number; by: number; damage: number; blocked: boolean; clash?: boolean; steel?: string }[] = []; let t = 0;
  const run = (secs: number, act: (t: number) => Partial<Commands>, his: (t: number) => Partial<Commands> = () => ({}), each?: () => void) => { for (let k = 0; k < Math.round(secs / DT); k++, t += DT) { Object.assign(b.input, IDLE, act(t)); if (!o.mind) Object.assign(q.brain.input, IDLE, his(t)); fight.look(); p.step(DT); fight.step(DT); for (const h of fight.blows) if (!h.age) hits.push({ t, by: h.by, damage: h.damage, blocked: h.blocked, clash: h.clash, steel: h.steel }); each?.(); } };
  return { p, b, q, fight, run, hits };
}
const first = (blade: Blade | null, gap: number, control = .5) => { const r = duel({ gap, blade, control }); r.run(1.4, t => ({ strike: at(t, .6) })); return r.hits[0]; };

describe('blades', () => {
  it.each(BLADES.flatMap(b => [0, .5, 1].flatMap(c => [.7, 1].map(g => [b.name, c, g, b] as const))))('%s, mastery %s: the first stroke lands from %s m and draws a mark', (_, c, g, b) => { const h = first(b, g, c); expect(h).toBeDefined(); expect(h.damage).toBeGreaterThan(0); });
  it('the spear reaches furthest, then the sword, then the knife; and the knife is quickest', () => {
    expect(first(SPEAR, 2.2)).toBeDefined(); expect(first(SWORD, 2.2)).toBeUndefined(); expect(first(SWORD, 1.6)).toBeDefined(); expect(first(KNIFE, 1.6)).toBeUndefined();
    expect(first(KNIFE, 1).t).toBeLessThan(first(SWORD, 1).t);
  });
  const plays = (keys: string, from: number) => { const list = keys.split(''); let i = 0, was = ''; return (t: number, b: Puppet['brain']): Partial<Commands> => { const { doing } = b.fists, now = i < list.length && t >= from && (!i || doing === 'recover' && was !== 'recover'); was = doing; return now ? { [list[i++] === 'P' ? 'strike' : 'kick']: true } : {}; }; };
  it.each(BLADES.flatMap(b => b.style.combos.map(c => [b.name, c.name, b, c] as const)))('%s: %s gets through, nearly all of it, and he is still alive', (_, __, blade, c) => { const r = duel({ gap: 1, blade }), go = plays(c.keys, .6); r.run(4, t => go(t, r.b)); expect(r.hits.length).toBeGreaterThanOrEqual(c.moves.length - 2); expect(100 - r.q.health).toBeGreaterThan(25); expect(100 - r.q.health).toBeLessThan(70); expect(r.q.state).toBe('up'); });
  it.each(BLADES.map(b => [b.name, b] as const))('%s: fully charged, the whole series lands and he stumbles; the second one in a row sends him down', (_, blade) => {
    const r = duel({ gap: 1.1, blade }); let down = false; const full = (from: number) => (t: number) => ({ move: t > from - 1.6 && t < from && r.q.centre(0).x < r.p.centre(0).x - 1.1 ? -1 : 0, strike: at(t, from), punching: t >= from && t < from + 1.4 }), look = () => { down ||= r.q.state === 'down'; };
    r.run(4, full(.6), undefined, look); expect(r.hits.length).toBeGreaterThanOrEqual(blade.style.series!.punch.length - 1); expect(down).toBe(false); r.run(4, full(4.6), undefined, look); expect(down).toBe(true);
  });
  it.each(BLADES.map(b => [b.name, b] as const))('%s: one combination leaves him on his feet, and only the last stroke of the next puts him down, alive', (_, blade) => {
    const r = duel({ gap: 1.1, blade }), { keys } = blade.style.combos[1], one = plays(keys, .6), two = plays(keys, 4); let fell = 0; r.run(8, t => ({ ...one(t, r.b), ...(t > 3.4 ? two(t, r.b) : {}), move: t > 3.2 && t < 4 && r.q.centre(0).x < r.p.centre(0).x - 1.1 ? -1 : 0 }), undefined, () => { r.b.fists.spirit.empty(); if (!fell && r.q.state === 'down') fell = r.hits.length; }); expect(fell).toBeGreaterThan(keys.length + 2); expect(r.q.dead).toBe(false);
  });
  it.each(BLADES.map(b => [b.name, b] as const))('%s: the point never goes into the ground, and the second hand stays on the grip', (_, blade) => {
    const r = duel({ gap: 1.1, blade }); let lowest = 9, off = 0; r.run(3, t => ({ strike: at(t, .6, 1, 1.4, 1.8), crouch: t > .55 && t < 1.05 }), undefined, () => { const w = r.b.fists.wield, p = r.b.pose, h = p.hands[w.one]; if (!w.held) return; const tip = w.along(h, blade.long + w.slid, r.b.facing); lowest = Math.min(lowest, tip.y - course(tip.x));
      if (blade.second && r.b.fists.up > .99) { const o = p.hands[1 - w.one], dx = o.x - h.x, dy = o.y - h.y, f = r.b.facing; off = Math.max(off, Math.abs(-f * Math.sin(w.turn) * dx + Math.cos(w.turn) * dy)); } }); expect(lowest).toBeGreaterThan(-.02); expect(off).toBeLessThan(.12);
  });
  it('one after the other with the button, and then bare hands', () => { const r = duel({ gap: 2.5, blade: null }), seen: (string | undefined)[] = []; r.run(4.5, t => ({ blade: at(t, .5, 1.5, 2.5, 3.5) }), undefined, () => { const n = r.b.fists.tool?.name; if (n !== seen[seen.length - 1]) seen.push(n); }); expect(seen.filter(Boolean)).toEqual(['Sword', 'Spear', 'Knife']); expect(r.b.fists.style.name).toBe('Fists'); });
  it('worn while he rolls, and in his hand again after it', () => { const r = duel({ gap: 9, blade: SWORD }); let rolls = false, held = false; r.run(1, () => ({ move: 1, run: 1 })); expect(r.b.fists.tool).toBe(SWORD); r.run(3, t => ({ move: 1, run: 1, crouch: t > 1.05 && t < 1.12 }), undefined, () => { if (!r.b.upright) { rolls = true; held ||= r.b.fists.wield.out > .9 && r.b.fists.tool === null; } }); expect(rolls).toBe(true); expect(held).toBe(false); expect(r.b.fists.tool).toBe(SWORD); });
  it('a drawn gun puts it away', () => { const r = duel({ gap: 9, blade: SWORD }); r.run(1, () => ({})); r.run(1.5, t => ({ stow: at(t, 1.1) })); expect(r.b.armed).toBe(true); expect(r.b.fists.tool).toBeNull(); expect(r.b.blade).toBeNull(); });
  it('bare arms let more of a cut through than a blade does', () => { const cost = (his: Blade | null) => { const r = duel({ gap: 1.1, blade: SWORD, his }); r.run(1.4, t => ({ strike: at(t, .8) }), () => ({ guard: true })); expect(r.hits[0]?.blocked).toBe(true); return [100 - r.q.health, r.hits[0].steel] as const; }, bare = cost(null), steel = cost(SWORD); expect(bare[0]).toBeGreaterThan(steel[0] * 1.6); expect(steel[1]).toBe('rings'); expect(bare[1]).toBe('cuts'); });
  it('the partner takes what the other one has, and nobody falls through the world', () => { for (const [seed, blade] of BLADES.entries()) { const mind = new Sparring(0, seed + 4), me = Object.assign(new Sparring(1, seed + 30), { matches: false }), r = duel({ gap: 1.8, blade, mind }); for (let i = 0; i < 9 / DT; i++) { Object.assign(r.b.input, IDLE); if (r.b.rival) me.step(DT, r.b, r.q.brain.fists.due, r.p.health); r.fight.look(); r.p.step(DT); r.fight.step(DT); for (const h of r.fight.blows) if (!h.age) r.hits.push({ t: 0, by: h.by, damage: 0, blocked: false }); } expect(r.q.brain.blade).toBe(blade); expect(r.hits.length).toBeGreaterThan(1); for (const q of [r.p, r.q]) expect(q.centre(0).y).toBeGreaterThan(course(q.centre(0).x)); } });
});
