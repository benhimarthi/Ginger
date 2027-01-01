import { BLADES, type Blade } from '../../src/domain/combat/blades';
import { FISTS } from '../../src/domain/combat/style';
import { Beating, Tally } from '../../src/domain/combat/tally';
import { describe, expect, it } from 'vitest';
import { Spirit } from '../../src/domain/combat/spirit';
import { Sparring } from '../../src/domain/combat/sparring';
import type { Feet } from '../../src/domain/body/feet';
import { Impact } from '../../src/app/play/impact'; import { SIZE } from '../../src/domain/anatomy'; import { Smear } from '../../src/app/play/smear';
import { IDLE, type Commands } from '../../src/domain/pose';
import { course, Decks, GAPS, SLABS, SPAR } from '../../src/domain/terrain';
import { Fight } from '../../src/physics/fight';
import { isLeg } from '../../src/physics/parts';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, once = (t: number, ...w: number[]) => w.some(q => Math.abs(t - q) < DT / 2);
function ring(o: { control?: number; gap?: number; mind?: Sparring; way?: 1 | -1; adapts?: boolean } = {}) {
  const p = new Puppet(course, SPAR.from, [], SLABS), b = p.brain, gap = o.gap ?? .9; b.control = o.control ?? .5; b.place(SPAR.from, o.way ?? -1, .95); const x = SPAR.from - gap, q = new Puppet(course, x, [], SLABS); q.brain.control = .5; q.brain.place(x, 1, .95);
  for (const { fists: { spirit } } of [b, q.brain]) { spirit.keeps = 0; spirit.empty(); } // what there is, is earned here
  b.adapts = !!o.adapts; // the moves as they are written down, unless asked otherwise
  const d = new Decks(course, SLABS, GAPS), fight = new Fight(v => d.inside(v), [p, q], [{ x, way: 1 }], [o.mind ?? null]), hits: { t: number; by: number; part: number; damage: number; blocked: boolean; push: number }[] = []; let t = 0;
  const run = (secs: number, act: (t: number) => Partial<Commands>, each?: (t: number) => void) => { for (let k = 0; k < Math.round(secs / DT); k++, t += DT) { Object.assign(b.input, IDLE, act(t)); fight.look(); p.step(DT); fight.step(DT); for (const h of fight.blows) if (!h.age) hits.push({ t, by: h.by, part: h.by ? -1 : fight.last?.part ?? -1, damage: h.damage, blocked: h.blocked, push: h.push }); each?.(t); } };
  return { p, b, q, fight, run, hits };
}
it.each([0, .5, 1])('a jab lands on the head from arm\'s length, whatever his mastery (%s)', control => { const r = ring({ control }); r.run(1, t => ({ strike: once(t, .3) })); expect(r.hits).toHaveLength(1); expect(r.hits[0].part).toBe(4); expect(r.hits[0].t).toBeLessThan(.6); expect(r.q.state).toBe('up'); });
it('the more mastery, the sooner and the harder', () => { const [a, b] = [0, 1].map(control => { const r = ring({ control }); r.run(1, t => ({ kick: once(t, .3) })); return r.hits[0]; }); expect(b.t).toBeLessThan(a.t); expect(b.push).toBeGreaterThan(a.push * 1.3); });
/** Presses the buttons of a combination one after the other, each as soon as the last move is on its way home; from `at` on, s. */
const plays = (keys: string, at = .3) => { const list = keys.match(/[>v]?[PK]/g)!; let i = 0, was = ''; return (t: number, b: Puppet['brain']): Partial<Commands> => { const { doing } = b.fists, now = i < list.length && t >= at && (!i || doing === 'recover' && was !== 'recover'); was = doing; if (!now) return {}; const k = list[i++]; return { [k.endsWith('P') ? 'strike' : 'kick']: true, crouch: k[0] === 'v' }; }; };
/** One whole combination has got through to him already. */
const softened = (r: ReturnType<typeof ring>) => { const b = r.fight.beating(r.q); for (let k = 0; k < 4; k++) b.add(); b.step(1.2); return r; };

it('without energy for more: a whole combination drives him back on his feet; only the second one in a row puts him down, with its last blow, and he gets up again', () => { for (const keys of ['PPPPKKK', 'PKKPPP']) { const r = ring(), x = r.q.centre(0).x, one = plays(keys), two = plays(keys, 3.3); let down = -1; r.run(3.2, t => one(t, r.b)); expect(r.hits.length).toBeGreaterThan(4); expect(r.q.state).toBe('up'); expect(x - r.q.centre(0).x).toBeGreaterThan(.4); const first = r.hits.length; r.run(3, t => ({ ...two(t, r.b), move: t > 2.7 && t < 3.3 && Math.abs(r.b.x - r.q.brain.x) > .95 ? -1 : 0 }), t => { r.b.fists.spirit.empty(); if (down < 0 && r.q.state === 'down') down = t; }); expect(down).toBeGreaterThan(0); expect(r.hits.length - first).toBeGreaterThan(3); expect(r.q.dead).toBe(false); r.run(5, () => ({})); expect(r.q.state).toBe('up'); } });
it.each([.5, 1])('every combination there is gets through, nearly all of it, and he is still alive (mastery %s)', control => { for (const { keys, name, moves } of FISTS.combos.filter(c => !c.keys.startsWith('>'))) { const r = ring({ control }), go = plays(keys); r.run(3.8, t => go(t, r.b)); expect(r.hits.length, name).toBeGreaterThanOrEqual(moves.length - 1); expect(100 - r.q.health, name).toBeGreaterThan(25); expect(100 - r.q.health, name).toBeLessThan(70); expect(r.p.state).toBe('up'); expect(r.q.state, name).toBe('up'); } });
it('the kick keeps the other foot where it is, and he stays on his feet', () => { const r = ring(), far: number[] = []; let high = 0; r.run(.35, () => ({})); const at = r.b.pose.ankles.map(a => a.x); r.run(.9, t => ({ kick: once(t, .4) }), () => { const p = r.b.pose, y = p.ankles.map(a => a.y), low = y[0] < y[1] ? 0 : 1; high = Math.max(high, y[1 - low] - y[low]); far.push(Math.abs(p.ankles[low].x - at[low])); }); expect(high).toBeGreaterThan(.55); expect(Math.max(...far)).toBeLessThan(.65); expect(r.p.state).toBe('up'); });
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
it('he keeps his guard up: most blows end on his arms and push him back', () => { let hits = 0, blocked = 0, falls = 0; for (const seed of Array.from({ length: 29 }, (_, i) => 1 + i * 14) /* with a few it is all chance */) { const r = ring({ mind: new Sparring(.5, seed) }); let was = 'up'; r.run(8, t => ({ strike: Math.round(t / DT) % 60 === 30, move: r.b.x - r.q.brain.x > 1 ? -1 : 0 }), () => { if (r.q.state === 'down' && was !== 'down') falls++; was = r.q.state; }); hits += r.hits.filter(h => !h.by).length; blocked += r.hits.filter(h => !h.by && h.blocked).length; } expect(hits).toBeGreaterThan(10); expect(blocked / hits).toBeGreaterThan(.4); expect(falls).toBeLessThan(18); });
it('a kick lands sooner than a fifth of a second and sends him further than a jab', () => { const far = (what: 'kick' | 'strike') => { const r = ring(), x = r.q.centre(0).x; r.run(1.6, t => ({ [what]: once(t, .3) })); return { t: r.hits[0].t - .3, d: x - r.q.centre(0).x }; }; const a = far('kick'), b = far('strike'); expect(a.t).toBeLessThan(.2); expect(a.d).toBeGreaterThan(2 * b.d); expect(b.d).toBeGreaterThan(.05); });
it('two who fight keep an arm\'s length, also while one gets up', () => { for (const seed of [3, 9, 44]) { const r = ring({ gap: 1.5, mind: new Sparring(.5, seed) }); let near = 0, all = 0, least = 9; r.run(12, t => ({ strike: Math.round(t / DT) % 50 === 0, move: r.b.x - r.q.brain.x > 1 ? -1 : 0 }), () => { if (r.p.state !== 'up' || r.q.state !== 'up' || r.q.brain.fists.passing || r.q.brain.fists.move === 'knee' /* for that he comes close */) return; const g = Math.abs(r.p.centre(0).x - r.q.centre(0).x) /* he may have thrown him over */; all++; if (g < .65) near++; least = Math.min(least, g); }); expect(least).toBeGreaterThan(.2); expect(near / all).toBeLessThan(.06); } });
it('who keeps walking into him pushes him away with both hands; it costs nothing', () => { let pushed = 0; for (const seed of [3, 5, 44]) { const r = ring({ mind: new Sparring(0, seed) }); let did = false; r.run(4, () => ({ move: -1 }), () => { did ||= r.b.fists.move === 'shove'; }); pushed += +did; } expect(pushed).toBeGreaterThan(1); const s = ring(), x = s.q.centre(0).x; s.run(1.6, t => ({ shove: once(t, .3) })); expect(s.q.health).toBe(100); expect(s.q.state).toBe('up'); expect(x - s.q.centre(0).x).toBeGreaterThan(.35); });
it('to duck in the middle of a combination is no roll', () => { const r = ring({ gap: 1.4 }); let rolled = false; r.run(2, t => ({ strike: once(t, .5), crouch: t > .56, kick: once(t, .8) }), () => { rolled ||= !r.b.upright; }); expect(rolled).toBe(false); });
it.each([.7, .9, 1.1, 1.3])('through a whole combination they never slide into each other (from %s m)', gap => { const r = ring({ gap }); let least = 9; r.run(2, t => ({ strike: once(t, .5, .8, 1.1) }), () => { if (r.q.state === 'up') least = Math.min(least, r.p.centre(0).x - r.q.centre(0).x); }); expect(least).toBeGreaterThan(.42); expect(r.hits.length).toBeGreaterThan(1); });
it.each([[.6, 0], [1, .5], [1, 1]])('in a fight he goes backwards with his eyes on the other one, however far the stick is pushed (move %s, run %s)', (move, run) => { const r = ring({ gap: 1, mind: new Sparring(0, 5) }), x = r.b.x; let turned = 0; r.run(1.3, () => ({ move, run }), () => { if (r.b.facing !== -1) turned++; }); expect(turned).toBe(0); expect(r.b.x - x).toBeGreaterThan(.4); expect(r.p.state).toBe('up'); });
it('not at a sprint either, nor while the other one lies there; far enough away he turns and goes', () => {
  const r = ring({ gap: 1, mind: new Sparring(0, 5) }); let turned = 0; r.run(1, () => ({ move: 1, run: 1, sprint: 1 }), () => { if (r.b.facing !== -1) turned++; }); expect(turned).toBe(0);
  const s = ring({ gap: 1, mind: new Sparring(0, 5) }); s.q.drop(); s.run(.8, () => ({ move: 1, run: 1 }), () => { if (s.b.facing !== -1) turned++; }); expect(turned).toBe(0); s.run(3, () => ({ move: 1, run: 1, sprint: 1 })); expect(s.b.facing).toBe(1);
});
it('nobody left to fight: he turns as he likes', () => { const r = ring({ gap: 1, mind: new Sparring(0, 5) }); r.q.health = 0; r.q.drop(); r.run(1, () => ({ move: 1 })); expect(r.b.facing).toBe(1); });
it('with his back to him he turns round first, and then backs away', () => { const r = ring({ gap: 1.6, way: 1, mind: new Sparring(0, 5) }), x = r.b.x; r.run(1.5, () => ({ move: 1, run: 1 })); expect(r.b.facing).toBe(-1); expect(r.b.x).toBeGreaterThan(x + .3); });
it.each([.85, 1, 1.1])('hook and knee: the stick towards him, close up (%s m)', gap => { for (const [what, move, trunk] of [['strike', 'hook', [3, 4]], ['kick', 'knee', [0, 1, 2]]] as const) { const r = ring({ gap }); let seen = ''; r.run(1, t => ({ move: t > .25 && t < .45 ? -.6 : 0, [what]: once(t, .3) }), () => { seen = r.b.fists.move ?? seen; }); expect(seen).toBe(move); expect(r.hits).toHaveLength(1); expect(trunk).toContain(r.hits[0].part); } });
it('the storm: left, right, left, right, an uppercut, one in the belly, then right low, right in the middle and left high; he faces the other one from beginning to end', () => {
  for (const control of [.5, 1]) { const r = ring({ control }), go = plays('PPPPPPKKK'), sides: number[] = [], moves: string[] = []; let back = 0, row = 0; r.run(4, t => go(t, r.b), () => { const { fists } = r.b; if (r.b.facing !== -1) back++; if (fists.doing === 'strike' && fists.row !== row) { row = fists.row; moves.push(fists.move!); sides.push(fists.side); } });
    expect(back).toBe(0); expect(moves).toEqual(['jab', 'cross', 'again', 'shovel', 'uppercut', 'body', 'low', 'mid', 'chin']); for (const k of [1, 2, 3, 4, 5]) expect(sides[k], moves[k]).not.toBe(sides[k - 1]); expect(sides[7]).toBe(sides[6]); expect(sides[8]).not.toBe(sides[7]); expect(r.hits.at(-1)!.part).toBe(4); expect(r.hits.at(-1)!.push).toBeGreaterThan(Math.max(...r.hits.slice(0, -1).map(h => h.push))); expect(r.q.state).toBe('up'); }
});
it('a throw takes him over to the other side, and he gets up again', () => { const r = ring(); let high = 0, y = 0; r.run(.2, () => ({}), () => { r.q.brain.input.guard = false; y = r.q.centre(0).y; }); r.run(2, t => ({ strike: once(t, .3), kick: once(t, .34) }), () => { r.q.brain.input.guard = false; high = Math.max(high, r.q.centre(0).y - y); }); expect(high).toBeGreaterThan(.4); expect(r.q.centre(0).x).toBeGreaterThan(r.b.x + .8); expect(r.b.facing).toBe(1); expect(100 - r.q.health).toBeGreaterThan(5); expect(100 - r.q.health).toBeLessThan(40); r.run(6, () => ({})); expect(r.q.state).toBe('up'); expect(r.p.state).toBe('up'); });
it('a guard keeps a throw off, but that costs it a quarter', () => { const r = ring(); let high = 0, y = 0, least = 1; r.run(.2, () => ({}), () => { r.q.brain.input.guard = true; y = r.q.centre(0).y; }); r.run(1.5, t => ({ strike: once(t, .3), kick: once(t, .34) }), () => { r.q.brain.input.guard = true; high = Math.max(high, r.q.centre(0).y - y); least = Math.min(least, r.q.brain.fists.shield); }); expect(r.hits).toHaveLength(1); expect(r.hits[0].blocked).toBe(true); expect(high).toBeLessThan(.15); expect(r.q.health).toBe(100); expect(least).toBeCloseTo(.75, 2); expect(r.q.state).toBe('up'); });
it('the blow that breaks his guard makes him stumble, and the next one gets through', () => { const r = ring(), x = r.q.centre(0).x; let off = 0, far = 0; r.run(2.4, t => ({ strike: once(t, .3, .62) }), t => { if (t < .3) r.q.brain.fists.shield = .05; r.q.brain.input.guard = true; off += DT * +(r.q.brain.fists.unsteady > 0); far = Math.max(far, x - r.q.centre(0).x, r.q.centre(0).x - x); }); expect(off).toBeGreaterThan(.5); expect(far).toBeGreaterThan(.1); expect(r.q.state).toBe('up'); expect(r.hits.map(h => h.blocked)).toEqual([true, false]); });
it('his guard is whole again at once when he gets away with a step back, and when he goes down', () => {
  for (const broken of [0, 1]) { const r = ring(); r.b.fists.shield = .1 * (1 - broken); r.b.fists.broken = broken; r.run(.35, t => ({ back: once(t, .2) })); expect(r.b.fists.shield).toBe(1); expect(r.b.fists.broken).toBe(0);
    const q = ring(); q.b.fists.shield = .1 * (1 - broken); q.b.fists.broken = broken; q.p.fling({ x: 3, y: 3 }, 1); expect(q.p.state).toBe('down'); expect(q.b.fists.shield).toBe(1); expect(q.b.fists.broken).toBe(0); }
});
it('a dodge at the right moment: the punch goes past, and his answer is harder', () => {
  const jab = (dodge: boolean) => { const r = ring({ gap: .95 }); r.b.fists.since = 0; r.run(.6, t => ({ flip: dodge && once(t, .36), move: dodge && t > .3 ? .5 : 0 }), t => { if (once(t, .3)) r.q.brain.input.strike = true; r.q.brain.rival = { x: r.b.x, head: r.p.centre(4), chest: r.p.centre(3), belly: r.p.centre(2), shin: r.p.centre(6), hostile: true, down: false, guarded: false }; }); return r; };
  const a = jab(false), b = jab(true); expect(a.hits.filter(h => h.by)).toHaveLength(1); expect(b.hits.filter(h => h.by)).toHaveLength(0); expect(b.p.health).toBe(100); expect(b.b.x).toBeGreaterThan(a.b.x);
});
it('Flip is only a dodge when there is somebody to fight', () => { const r = ring({ gap: 1.2, mind: new Sparring(0, 5) }); r.run(.3, () => ({})); expect(r.b.fighting).toBe(true); const far = ring({ gap: 6 }); far.run(.3, () => ({})); expect(far.b.fighting).toBe(false); let flips = false; far.run(1, t => ({ flip: once(t, .4) }), () => { flips ||= far.b.flipping; }); expect(flips).toBe(true); });
it('the partner uses the new moves too', () => { const seen = new Set<string>(); for (const seed of [3, 44, 505, 9, 77, 8, 21, 60, 16, 7, 18]) { const r = ring({ gap: 1.2, mind: new Sparring(.8, seed) }); r.run(12, t => ({ strike: Math.round(t / DT) % 130 === 0, guard: t % 3 > 1.5 }), () => { seen.add(r.q.brain.fists.move ?? ''); if (r.q.brain.fists.doing === 'dodge') seen.add('dodge'); }); } for (const m of ['hook', 'knee', 'crown', 'throw', 'dodge']) expect([...seen]).toContain(m); });
it('kicks from the sheets: low after two punches, a sweep that takes his legs, a flying one, a leaping uppercut', () => {
  const chain = ring(); chain.run(1.6, t => ({ strike: once(t, .3, .5), kick: once(t, .8) })); expect(chain.hits).toHaveLength(3); expect(chain.hits[2].part).toBeGreaterThan(4); expect(chain.p.state).toBe('up');
  const sweep = ring({ gap: 1 }); let low = 9; sweep.run(.6, () => ({ crouch: true })); const tall = sweep.q.centre(0).y; sweep.run(1.4, t => ({ crouch: true, kick: once(t, .7) }), () => { low = Math.min(low, sweep.q.centre(0).y); }); expect(sweep.hits).toHaveLength(1); expect(sweep.hits[0].part).toBeGreaterThan(4); expect(tall - low).toBeGreaterThan(.12); expect(sweep.q.state).toBe('up');
  for (const gap of [.8, 1, 1.2]) { const r = ring({ gap }); let up = 0; const y = r.p.centre(0).y; r.run(1.6, t => ({ up: t > .2 && t < .5, strike: once(t, .3) }), () => { up = Math.max(up, r.p.centre(0).y - y); }); expect(r.hits, `gap ${gap}`).toHaveLength(1); expect(up).toBeGreaterThan(.25); expect(r.p.state).toBe('up'); }
});
it.each([1.6, 2, 2.4])('a flying kick from %s m', gap => { const r = ring({ gap }); let seen = ''; r.run(2, t => ({ move: t < 1 ? -1 : 0, jump: once(t, .1), kick: once(t, .45) }), () => { seen ||= r.b.fists.move ?? ''; }); expect(seen).toBe('fly'); expect(r.hits).toHaveLength(1); expect(r.p.state).toBe('up'); });
it.each([-1, 1])('in a fight he shuffles (%s): no run, his feet never pass each other, and he keeps facing him', way => {
  const r = ring({ gap: way < 0 ? 3 : 1.2 }); r.q.brain.fists.since = 0; let least = 9, fast = 0, steps = 0, up = [false, false]; const x = r.b.x;
  r.run(1.1, t => ({ move: way, run: 1, guard: t < .2 }), t => { r.b.rival!.hostile = true; if (t < .35) return; const [a, b] = r.b.pose.ankles, list = r.b.feet; least = Math.min(least, Math.abs(a.x - b.x)); fast = Math.max(fast, Math.abs(r.b.vx)); list.forEach((q, i) => { if (q.mode === 'swing' && !up[i]) steps++; up[i] = q.mode === 'swing'; }); expect(r.b.facing).toBe(-1); });
  expect((r.b.x - x) * way).toBeGreaterThan(.8); expect(least).toBeGreaterThan(.2); expect(fast).toBeLessThan(2.6); expect(steps).toBeGreaterThan(2);
});
describe('he covers himself without being told', () => {
  const jabs = (r: ReturnType<typeof ring>, t: number, what: 'strike' | 'kick', ...at: number[]) => { r.q.brain.fists.since = 0; r.q.brain.input[what] = once(t, ...at); };
  const face = (r: ReturnType<typeof ring>) => { r.q.brain.rival = { x: r.b.x, head: r.p.centre(4), chest: r.p.centre(3), belly: r.p.centre(2), shin: r.p.centre(6), hostile: true, down: false, guarded: false }; };
  const alive = () => ring({ gap: .95, mind: { cares: () => false, step() {} } as unknown as Sparring });
  it.each([0, 1])('standing still or stepping back (%s) he blocks; pressing on he does not', move => {
    const r = alive(); r.run(1, () => ({ move: move * .4 }), t => { face(r); jabs(r, t, 'strike', .4); }); expect(r.b.fists.close).toBeGreaterThan(.5); r.hits.forEach(h => expect(h.blocked).toBe(true)); if (!move) expect(r.hits).toHaveLength(1);
    const s = alive(); s.run(.4, () => ({ move: -.4 })); expect(s.b.fists.guards).toBe(false);
  });
  it('punch after punch: at last his guard breaks, the next one lands, and later he blocks again', () => {
    const r = alive(); let broke = 0; r.run(15, () => ({}), t => { face(r); r.q.brain.input.move = r.b.x - r.q.brain.x > .95 ? .5 : 0; jabs(r, t, 'strike', ...(t < 11 ? Array.from({ length: 30 }, (_, i) => .4 + i * .35) : [])); if (!broke && r.b.fists.broken > 0) broke = t; });
    expect(broke).toBeGreaterThan(1); expect(r.hits.some(h => h.t > broke && !h.blocked && h.damage > 5)).toBe(true); if (r.p.state === 'up') expect(r.b.fists.shield).toBeGreaterThan(.5);
  });
  it('nobody after him: his hands stay down', () => { const r = ring(); r.run(1, () => ({})); expect(r.b.fists.doing).toBe('rest'); });
});
describe('kicks from the videos', () => {
  it.each([.8, 1, 1.25])('front kick with the front leg, straight at the belly (from %s m)', gap => { const r = ring({ gap }); let foot = -1, long = 0; r.run(.35, () => ({})); const front = r.b.pose.ankles[0].x < r.b.pose.ankles[1].x ? 0 : 1; r.run(.8, t => ({ kick: once(t, .4) }), () => { if (r.b.fists.busy) { foot = r.b.fists.side; const p = r.b.pose; long = Math.max(long, Math.hypot(p.ankles[foot].x - p.hips[foot].x, p.ankles[foot].y - p.hips[foot].y)); } }); expect(foot).toBe(front); expect(r.hits).toHaveLength(1); expect(r.hits[0].part).toBeLessThan(4); expect(long).toBeGreaterThan(.8); });
  it('the jumping kick: both feet leave the ground, the other leg kicks, and he lands on his feet', () => { const r = ring({ gap: 1 }); let air = 0; const sides = new Set<number>(); const go = plays('KKKKKK'); let leaps = false; r.run(3.6, t => go(t, r.b), () => { if (r.b.fists.busy) sides.add(r.b.fists.side); if (!r.b.grounded) air++; leaps ||= r.b.fists.move === 'leap'; }); expect(leaps).toBe(true); expect(air).toBeGreaterThan(15); expect(sides.size).toBe(2); expect(r.hits.length).toBeGreaterThan(4); expect(r.p.state).toBe('up'); });
  it('knee after knee with both hands behind his head', () => { const r = ring({ gap: .9 }); let held = 9; r.run(1.6, t => ({ move: t > .25 && t < .45 ? -.6 : 0, kick: once(t, .3, .7, 1.1) }), () => { if (r.b.fists.doing === 'strike') held = Math.min(held, Math.hypot(r.b.pose.hands[0].x - r.q.centre(4).x, r.b.pose.hands[0].y - r.q.centre(4).y)); }); expect(r.hits.length).toBeGreaterThan(2); r.hits.forEach(h => expect(h.part).toBeLessThan(3)); expect(held).toBeLessThan(.2); });
  it.each([.8, 1, 1.25, 1.5])('stick up and kick: a backflip whose leg catches him (from %s m); the held stick is no jump afterwards', gap => { const r = ring({ gap }); let turned = 0, last = r.b.pose.tilt, air = 0; r.run(3, t => ({ up: t > .2 && t < .6, jump: once(t, .21), charge: t > .2 && t < .6, kick: once(t, .35) }), t => { turned += Math.atan2(Math.sin(r.b.pose.tilt - last), Math.cos(r.b.pose.tilt - last)); last = r.b.pose.tilt; if (t > 1.7 && !r.b.grounded) air++; }); expect(Math.abs(turned)).toBeGreaterThan(5.5); expect(r.hits).toHaveLength(1); expect(r.hits[0].damage).toBeGreaterThan(12); expect(r.hits[0].part).toBeLessThan(5); expect(air).toBe(0); expect(r.p.state).toBe('up'); });
});
describe('nobody fights on the spot', () => {
  it('kick after kick in the empty air: the other leg every time, it comes down in front, and he gets ahead', () => {
    const r = ring({ gap: 9 }), x = r.b.x, legs: number[] = [], front: boolean[] = []; let busy = false;
    r.run(3.9, t => ({ kick: once(t, .3, 1.3, 2.3) }), () => { const { fists, pose: p } = r.b; if (fists.busy && !busy) legs.push(fists.side); if (!fists.busy && busy) front.push((p.ankles[fists.side].x - p.ankles[1 - fists.side].x) * r.b.facing > .2); busy = fists.busy; });
    expect(legs).toHaveLength(3); expect(legs[1]).not.toBe(legs[0]); expect(legs[2]).not.toBe(legs[1]); expect(front).toEqual([true, true, true]); expect(x - r.b.x).toBeGreaterThan(.6); expect(r.p.state).toBe('up');
  });
  it('three punches take him forward too, but never into the other one', () => {
    const r = ring({ gap: 9 }), x = r.b.x; r.run(1.8, t => ({ strike: once(t, .3, .6, .9) })); expect(x - r.b.x).toBeGreaterThan(.4); expect(x - r.b.x).toBeLessThan(1.2);
    const s = ring({ gap: 1 }); let least = 9; s.run(3, t => ({ strike: once(t, .3, .6), kick: once(t, 1.2, 1.9) }), () => { if (s.q.state === 'up') least = Math.min(least, s.p.centre(0).x - s.q.centre(0).x); }); expect(least).toBeGreaterThan(.4); expect(s.hits.length).toBeGreaterThan(2);
  });
});
describe('he stays up while he fights his way along', () => {
  for (const [what, every] of [['kick', .5], ['kick', .8], ['strike', .3], ['strike', .7]] as ['kick' | 'strike', number][]) it(`${what} every ${every} s, on the flat, up the stairs and down the slope: his hips never sink`, () => {
    const p = new Puppet(course, 0, [], SLABS), b = p.brain; b.control = .5; b.place(0, 1, .95); let least = 9;
    for (let k = 0; k < 120 * 14; k++) { Object.assign(b.input, IDLE, { [what]: k > 60 && (k - 60) % Math.round(every * 120) === 0 }); b.fists.winded = 0; /* this is about his legs, not his breath */ p.step(DT); const down = (b as unknown as { footwork: Feet }).footwork.planted; if (b.grounded && down.length) least = Math.min(least, b.pose.pelvis.y - Math.min(...down.map(q => course(q.x)))); }
    expect(p.state).toBe('up'); expect(b.x).toBeGreaterThan(3.5); expect(least).toBeGreaterThan(.52 /* a punch to the body goes down into the knees */);
  });
});
describe('the arms in a kick', () => {
  it('the one on that side swings down and back past his hip, the other hand stays up before him, and neither jumps', () => {
    const r = ring({ gap: 9 }), low: Record<string, number> = {}, back: Record<string, number> = {}, guard: Record<string, number> = {}; let jump = 0, last = r.b.pose;
    r.run(3.6, t => ({ kick: once(t, .3, .85, 1.7) }), t => {
      const { fists, pose: q, facing: f } = r.b, i = fists.side, m = fists.move!; if (t > .5) for (const k of [0, 1]) jump = Math.max(jump, Math.hypot(q.hands[k].x - q.shoulders[k].x - last.hands[k].x + last.shoulders[k].x, q.hands[k].y - q.shoulders[k].y - last.hands[k].y + last.shoulders[k].y) / DT); last = q;
      if (fists.doing === 'hold') { low[m] = q.shoulders[i].y - q.hands[i].y; back[m] = (q.shoulders[i].x - q.hands[i].x) * f; guard[m] = Math.min(guard[m] ?? 9, q.hands[1 - i].y - q.shoulders[1 - i].y); }
    });
    expect(Object.keys(low)).toEqual(['kick', 'low', 'mid']); for (const m of Object.keys(low)) { expect(low[m]).toBeGreaterThan(.3); expect(back[m]).toBeGreaterThan(.07); expect(guard[m]).toBeGreaterThan(0); } expect(jump).toBeLessThan(14);
  });
});
describe('as long as his guard holds it stops everything', () => {
  it.each([0, .5, 1])('whoever holds Block takes every blow on it, high or low, until the bar is empty (mastery %s)', control => {
    let low = 0, all = 0; for (const seed of [3, 9, 21, 44, 60, 77]) { const r = ring({ gap: 1.1, mind: new Sparring(.5, seed), control }); let whole = true;
      r.run(14, () => ({ guard: true }), () => { const { fists } = r.b; if (fists.broken > 0 || fists.caught || r.p.state !== 'up') whole = false; else if (fists.shield > .3 && fists.guards) whole = true; for (const h of r.fight.blows) if (!h.age && h.by && !h.grabs && whole) { all++; expect(h.blocked, `${seed} ${r.q.brain.fists.move}`).toBe(true); if (r.q.brain.fists.blow?.aim === 'shin') { low++; expect(r.b.fists.checks).toBeGreaterThan(.5); } } }); }
    expect(all).toBeGreaterThan(20); expect(low).toBeGreaterThan(2);
  }, 30000);
  it('against a low kick his front shin comes up, against a high one both feet stay down', () => {
    const still = new Sparring(.5, 1); still.step = () => {}; const r = ring({ gap: .95, mind: still }), up = [0, 0]; let low = 0; r.run(2, t => ({ kick: once(t, .5, .95) }), () => { r.q.brain.input.guard = true; const a = r.q.brain.pose.ankles, { fists } = r.b, i = fists.chain.length - 1; if (fists.busy && fists.doing !== 'recover' && i >= 0 && i < 2) up[i] = Math.max(up[i], Math.abs(a[0].y - a[1].y)); if (fists.move === 'low') low++; });
    expect(low).toBeGreaterThan(0); expect(r.hits.filter(h => !h.by).length).toBe(2); expect(r.hits.every(h => h.blocked)).toBe(true); expect(up[0]).toBeLessThan(.12); expect(up[1]).toBeGreaterThan(.25);
  });
});
describe('a blow on his guard pushes him back, the harder the further', () => {
  const pushed = (push: number) => {
    const r = ring({ gap: 2.2 }), { q } = r, b = q.brain; let up = 9, slid = 0; r.run(.6, () => ({}), () => { b.input.guard = true; }); const x = b.x, face = b.facing;
    q.struckBy(3, q.centre(3), { x: -1, y: 0 }, push, 8, true);
    r.run(1.4, () => ({}), () => { b.input.guard = true; expect(b.facing).toBe(face); if (b.skidding) { slid++; up = Math.min(up, b.fists.up); const a = b.pose.ankles; expect(Math.max(a[0].y - course(a[0].x), a[1].y - course(a[1].x))).toBeLessThan(.25); } });
    return { back: x - b.x, slid: slid * DT, up, state: q.state };
  };
  it('jab, cross, front kick, heavy high kick', () => {
    const all = [28, 52, 120, 147].map(p => pushed(p)); for (let k = 1; k < 4; k++) expect(all[k].back).toBeGreaterThan(all[k - 1].back + .04);
    expect(all[0].back).toBeLessThan(.3); expect(all[0].slid).toBe(0); expect(all[2].back).toBeGreaterThan(.7); expect(all[3].back).toBeGreaterThan(1.1); expect(all[3].back).toBeLessThan(1.8);
    for (const a of all) expect(a.state).toBe('up'); for (const a of all.slice(2)) { expect(a.slid).toBeGreaterThan(.4); expect(a.up).toBeGreaterThan(.8); }
  });
  it('a kick on the guard sends him sliding, a punch does not', () => {
    for (const what of ['kick', 'strike'] as const) { const r = ring({ gap: .95 }), b = r.q.brain; let slid = false; r.run(2, t => { b.input.guard = true; return { [what]: once(t, .5) }; }, () => { slid ||= b.skidding; }); expect(r.hits[0].blocked).toBe(true); expect(slid).toBe(what === 'kick'); expect(b.skidding).toBe(false); }
  });
});
describe('the lines of a blow, after the drawings', () => {
  const film = (keys: number[], what: 'kick' | 'strike', guard = false) => {
    const r = ring({ gap: .95 }), i = new Impact(), seen = { before: 0, after: 0, his: 0, far: 0, late: 0, chips: 0, most: 0, all: 0 }; let met = -1;
    r.run(3, t => { r.q.brain.input.guard = guard; return { [what]: once(t, ...keys) }; }, t => {
      i.step(DT, r.fight, course); const { strokes: s } = i; seen.most = Math.max(seen.most, s.length); seen.chips = Math.max(seen.chips, i.chips.length); if (r.fight.blows.some(b => !b.age)) met = t;
      for (const l of s) for (const p of l.path) if (!Number.isFinite(p.x + p.y) || Math.hypot(p.x - r.b.x, p.y - r.b.pose.pelvis.y) > 4) throw new Error('a line went astray');
      if (r.b.fists.doing === 'strike' && t > keys.at(-1)! && t - met > .3) seen.before = Math.max(seen.before, i.dashes.length); seen.all = Math.max(seen.all, i.dashes.length); if (met >= 0 && t - met > .02 && t - met < .06) { const { x } = r.q.pose().pelvis; seen.far = Math.max(seen.far, i.dashes.filter(d => d.b.x < x - .08).length); } seen.his = Math.max(seen.his, i.squeeze(r.q).head + i.squeeze(r.q).trunk); if (met >= 0 && t - met > .7) seen.late = Math.max(seen.late, s.length + i.marks.length + i.chips.length + i.dashes.length);
    }); return { ...seen, hits: r.hits.length };
  };
  it('the edge of the limb that strikes is torn, also the second time', () => { for (const w of ['kick', 'strike'] as const) for (const k of [[.4], [.4, 1.5]]) expect(film(k, w).before).toBeGreaterThan(9); });
  it('a blow squeezes him flat for a moment and drives fine even lines out behind him; none of it through a guard', () => { for (const w of ['strike', 'kick'] as const) { const a = film([.4], w); expect(a.his).toBeGreaterThan(.3); expect(a.far).toBeGreaterThan(20); } const g = film([.4], 'strike', true); expect(g.his).toBe(0); expect(g.far).toBe(0); });
  it('the dashes hang behind: the side it goes to is only frayed', () => { const m = new Smear(), p = ring().b.pose, at = (x: number) => ({ ...p, head: { x: p.head.x + x, y: p.head.y } }); for (let k = 0; k < 30; k++) m.step(DT, at(k * DT * 8)); const d = m.dashes(w => w === 'trunk'), x = p.head.x + 29 * DT * 8; expect(d.length).toBeGreaterThan(8); for (const q of d) { if (q.b.x > q.a.x) expect(q.b.x - q.a.x).toBeLessThan(.06); expect(q.b.x).toBeLessThan(x + SIZE.head + .05); } const back = d.filter(q => q.b.x < q.a.x); expect(Math.max(...back.map(q => q.a.x - q.b.x))).toBeGreaterThan(.1); });
  it('a kick throws more chips than a jab, and soon all of it is gone', () => { const k = film([.4], 'kick'), j = film([.4], 'strike'); expect(k.chips).toBeGreaterThan(j.chips + 1); expect(k.late).toBe(0); expect(j.late).toBe(0); expect(k.most).toBeLessThan(110); expect(k.all).toBeLessThan(900); });
});
describe('a throw is heavy', () => {
  const r = ring(), b = r.b, seen: { t: number; part: number; hips: number; feet: number; head: number; back: number; mine: number; lean: number; doing: string }[] = [];
  const i = new Impact(); let slam = 0, torn = 0, way = 0, sprays = 0; let lines = 0; const x0 = b.x, f = -1;
  r.run(3.2, t => ({ strike: once(t, .3), kick: once(t, .34) }), t => {
    i.step(DT, r.fight, course); const p = r.q.pose(), m = r.p.pose(), g = course(x0); if (b.fists.doing === 'hold') way = b.fists.part; else if (b.fists.doing !== 'recover') way = 0; slam = Math.max(slam, r.q.state === 'down' ? r.q.landed.hit : 0); sprays = Math.max(sprays, i.slams.length); if (way > .7) lines = Math.max(lines, i.strokes.length); if (way > .7) torn = Math.max(torn, i.dashes.length);
    seen.push({ t, part: way, hips: p.pelvis.y - g, feet: Math.min(p.ankles[0].y, p.ankles[1].y) - g, head: p.head.y - g, back: (p.pelvis.x - m.pelvis.x) * f, mine: m.pelvis.y - g, lean: (m.spine[3].x - m.pelvis.x) * f, doing: b.fists.doing });
  });
  const during = (a: number, c: number) => seen.filter(s => s.doing === 'hold' && s.part >= a && s.part < c);
  it('he goes down for him, then up slowly, then over all at once', () => {
    expect(Math.min(...during(.15, .4).map(s => s.mine))).toBeLessThan(seen[10].mine - .25); expect(Math.min(...during(.75, .9).map(s => s.lean))).toBeLessThan(-.2);
    const rise = (l: typeof seen) => Math.max(...l.map(s => s.hips)) - l[0].hips; expect(rise(during(.2, .4))).toBeLessThan(.12); expect(rise(during(.5, .8))).toBeGreaterThan(.35);
  });
  it('the one he lifts is folded over his shoulder: head lower than the hips, legs hanging', () => { const l = during(.6, .68); expect(l.length).toBeGreaterThan(5); for (const s of l) { expect(s.head).toBeLessThan(s.hips); expect(s.feet).toBeLessThan(s.hips - .25); expect(s.head).toBeGreaterThan(.45); } });
  it('he comes down hard behind him, with torn edges', () => { expect(slam).toBeGreaterThan(3); expect(sprays).toBeGreaterThan(0); expect(torn).toBeGreaterThan(25); expect(lines).toBeGreaterThan(5); expect(seen.at(-1)!.back).toBeLessThan(-.5); });
});
describe('whoever is hit turns pale for a moment', () => {
  const pale = (what: 'strike' | 'kick', guard = false) => { const r = ring(), i = new Impact(); let most = 0, long = 0, mine = 0, last = 1; if (guard) r.run(.2, () => ({}), () => { r.q.brain.input.guard = true; }); const t0 = guard ? .2 : 0; r.run(1.6, t => ({ [what]: once(t, t0 + .3) }), () => { i.step(DT, r.fight, course); last = i.pale(r.q); if (last) long += DT; most = Math.max(most, last); mine = Math.max(mine, i.pale(r.p)); }); return { most, long, mine, last }; };
  it('more for a kick than for a punch, briefly, and never the one who strikes', () => { const p = pale('strike'), k = pale('kick'); expect(p.most).toBeGreaterThan(.2); expect(k.most).toBeGreaterThan(p.most); expect(k.most).toBeLessThanOrEqual(.55); for (const q of [p, k]) { expect(q.long).toBeLessThan(.12); expect(q.mine).toBe(0); expect(q.last).toBe(0); } });
  it('not behind his guard', () => { expect(pale('strike', true).most).toBe(0); });
});
describe('the hardest blows', () => {
  const seen = (keys: number[], what: 'strike' | 'kick') => { const r = ring(), i = new Impact(); let great = 0, blows = 0, light = false; r.run(3.5, t => keys.some(k => once(t, k)) ? { [what]: true } : {}, () => { i.step(DT, r.fight, course); for (const m of i.marks) if (!m.age) { blows++; if (m.great) { great++; light ||= m.weight < .9 || m.blocked; } } }); return { great, blows, light }; };
  it('shove rings of air; a punch does not', () => { const k = seen([.3, .7, 1.1, 1.5, 2, 2.6], 'kick'), p = seen([.3], 'strike'); expect(k.great).toBeGreaterThan(0); expect(k.great).toBeLessThan(k.blows); expect(k.light).toBe(false); expect(p.blows).toBeGreaterThan(0); expect(p.great).toBe(0); });
});

describe('the big blow at the end, and after him', () => {
  /** Presses the buttons, and once somebody is sent flying the second list, counted from there. */
  const go = (act: (t: number) => Partial<Commands>, then: (u: number) => Partial<Commands> = () => ({}), guard = false) => {
    const r = softened(ring()), i = (live = r.b, new Impact()), s = { r, hurled: 99, hits: 0, most: 0, damage: 0, high: 0, again: 0, dashed: false, great: 0, fell: false, twice: 0 }; const x = r.q.centre(0).x, y = r.q.centre(0).y; let far = 0;
    r.run(5, t => ({ ...act(t), ...(s.hurled < 99 ? then(t - s.hurled) : {}) }), t => { r.b.fists.spirit.empty(); /* or he would keep him up for the next one */ r.q.brain.input.guard = guard; i.step(DT, r.fight, course); for (const b of r.fight.blows) if (!b.age) { if (b.hurls) { s.twice++; if (s.hurled > 98) s.hurled = t; } else if (s.hurled < 99) s.again++; } const c = r.fight.tally(r.p); s.most = Math.max(s.most, c.hits); s.damage = Math.max(s.damage, c.damage); s.high = Math.max(s.high, r.q.centre(0).y - y); far = Math.max(far, x - r.q.centre(0).x); s.dashed ||= r.b.chasing; s.great = Math.max(s.great, i.marks.filter(m => m.great).length); s.fell ||= r.p.state !== 'up'; });
    return { ...s, far };
  };
  const three = (t: number) => t < DT ? (now = plays('PPPPKKK'), {}) : now(t, live!); let now = plays('PPPPKKK'), live: Puppet['brain'] | null = null;
  it('after a combination already, the last one of the next sends him metres away; on a guard it does not', () => { const a = go(three), b = go(three, undefined, true); expect(a.hurled).toBeLessThan(3.5); expect(a.far).toBeGreaterThan(5); expect(a.great).toBeGreaterThan(0); expect(a.most).toBeGreaterThan(5); expect(a.damage).toBe(100 - a.r.q.health); expect(b.hurled).toBe(99); expect(b.far).toBeLessThan(a.far * .7); expect(b.most).toBeLessThan(4); });
  it('he comes to rest and gets up again', () => { const { r } = go(three); r.run(5, () => ({})); expect(r.q.state).toBe('up'); expect(r.q.flung).toBe(null); });
  it.each([.1, .25, .45])('the forward dash catches up with him, costs nothing, and he is hit again before he is down (%s s later)', wait => { for (const what of ['strike', 'kick'] as const) { const a = go(three, u => ({ forth: once(u, wait), [what]: once(u, wait + .25, wait + .6) })); expect(a.dashed).toBe(true); /* with no energy at all */ expect(a.again).toBeGreaterThan(0); expect(a.most).toBeGreaterThan(3); expect(a.fell).toBe(false); } });
  it('without somebody in the air it is the same dash as ever', () => { const r = ring({ gap: 3.5 }); r.b.fists.spirit.level = .3; r.run(.5, t => ({ forth: once(t, .1) })); expect(r.b.chasing).toBe(false); expect(r.b.fists.spirit.level).toBeCloseTo(.15, 2); });
  it('low kick, then straight up at the end of a combination: he goes high into the air', () => { const next = plays('PKPPKK'), a = go(t => next(t, live!)); for (const q of [a]) { expect(q.r.b.fists.style.moves.soar).toBeTruthy(); expect(q.hurled).toBeLessThan(3.5); expect(q.high).toBeGreaterThan(1); expect(q.far).toBeLessThan(5); } });
  it('the row ends when he is hit himself, or after a while', () => { const r = ring(); r.run(1.2, t => ({ strike: once(t, .3, .6) })); const t = r.fight.tally(r.p); expect(t.hits).toBe(2); r.run(2.2, () => ({})); expect(t.hits).toBe(0); t.add(5); t.add(6); expect([t.hits, t.damage]).toEqual([2, 11]); t.end(); expect(t.hits).toBe(0); });
});

describe('evading', () => {
  /** The other one strikes at `at`; `flips`: when he presses, with the stick that way (1 = towards him). */
  const evade = (what: 'strike' | 'kick', at: number[], flips: number[], way = 0, then: Partial<Commands> = {}, when = 9, secs = 2.6) => {
    const r = ring(), f = r.b.facing, x = r.b.x; let past = false; r.b.fists.since = 0;
    r.run(secs, t => ({ flip: once(t, ...flips), move: flips.some(w => t >= w - DT && t < w + .1) ? way * f : 0, ...(once(t, when) ? then : {}) }), t => { Object.assign(r.q.brain.input, IDLE); if (once(t + DT, ...at)) r.q.brain.input[what] = true; past ||= r.b.fists.passing; r.b.fists.since = Math.min(r.b.fists.since, 1); });
    return { r, past, moved: r.b.x - x, got: r.hits.filter(h => h.by === 1), gave: r.hits.filter(h => !h.by) };
  };
  it('in time, on the spot: a whole combination goes past him, blow by blow, and he hardly moves', () => { const { r, got, moved } = evade('strike', [.3, .65, 1, 1.35], [.3, .65, 1, 1.38]); expect(got).toHaveLength(0); expect(r.p.health).toBe(100); expect(Math.abs(moved)).toBeLessThan(1); expect(r.p.state).toBe('up'); });
  it('kicks too', () => { const { r, got } = evade('kick', [.3, .75], [.34, .82], 0, {}, 9, 1.3); expect(got).toHaveLength(0); expect(r.p.state).toBe('up'); });
  it.each([[.2, 0, .45], [0, 1.4, .25], [.9, 0, 1]])('a dodge in time gives him a quarter of his guard back (%s, broken %s s): once, and only then', (had, broken, has) => { for (const flips of [[.3], [], [.05]]) { const r = ring(); r.b.fists.since = 0; let best = 0, mended = false; r.run(.62, t => ({ flip: once(t, ...flips) }), t => { const f = r.b.fists; f.since = Math.min(f.since, 1); Object.assign(r.q.brain.input, IDLE); if (flips.length && flips[0] > .1 && once(t + DT, .3)) r.q.brain.input.strike = true; if (t < .28) { f.shield = had; f.broken = broken; } best = Math.max(best, f.shield); mended = f.broken <= 0; });
    if (flips[0] === .3) { expect(r.hits).toHaveLength(0); expect(best).toBeGreaterThan(has - .01); expect(best).toBeLessThan(has + .13); expect(mended).toBe(true); } else { expect(best).toBeLessThan(had + .11); expect(mended).toBe(!broken); } } });
  it('too early it does not help, and he cannot try again at once', () => { const { got } = evade('kick', [.6], [.2, .5], 0, {}, 9, 1.3); expect(got).toHaveLength(1); });
  it.each(['strike', 'kick'] as const)('with the stick towards him he slips past, to behind him, and his %s makes the other one stumble', what => { const { r, past, got, gave } = evade('strike', [.3], [.3], 1, { [what]: true }, .95); expect(got).toHaveLength(0); expect(past).toBe(true); expect(r.b.facing).toBe(1); expect(gave).toHaveLength(1); expect(gave[0].blocked).toBe(false); expect(r.q.state).toBe('up'); });
  it('nothing comes: he slips past nobody', () => { const { past, moved } = evade('strike', [], [.3], 1); expect(past).toBe(false); expect(Math.abs(moved)).toBeLessThan(.6); });
  it('the partner evades blow after blow, and now and then slips past', () => { let most = 0, past = 0; for (const seed of [3, 9, 21, 44, 60]) { const r = ring({ mind: new Sparring(1, seed) }); let had = false, went = false; r.run(10, t => ({ strike: Math.round(t / DT) % 42 === 0 }), () => { const { fists } = r.q.brain; if (fists.evaded && !had) most++; had = fists.evaded; if (fists.passing && !went) past++; went = fists.passing; }); } expect(most).toBeGreaterThan(4); expect(past).toBeGreaterThan(0); });
});
describe('a parry', () => {
  /** The other one strikes at `at`, he parries at `when` and then answers at `then`. */
  const parry = (what: Partial<Commands>, at: number[], when: number[], then: number[] = [], secs = 2.6) => {
    const r = ring(), x = r.b.x; r.b.fists.since = 0; let open = 0;
    r.run(secs, t => ({ parry: once(t, ...when), strike: once(t, ...then) }), t => { Object.assign(r.q.brain.input, IDLE); if (once(t + DT, ...at)) Object.assign(r.q.brain.input, what); if (r.q.brain.fists.doing === 'hurt') open += DT; r.b.fists.since = Math.min(r.b.fists.since, 1); });
    return { r, open, moved: r.b.x - x, got: r.hits.filter(h => h.by === 1 && h.damage > 0), gave: r.hits.filter(h => !h.by) };
  };
  it.each([['punch', { strike: true }, .3], ['kick', { kick: true }, .34]] as const)('in time he stands his ground, the %s is knocked aside, and whoever struck is open', (_, what, when) => { const { r, open, moved, got } = parry(what, [.3], [when]); expect(got).toHaveLength(0); expect(r.p.health).toBe(100); expect(Math.abs(moved)).toBeLessThan(.4); expect(open).toBeGreaterThan(.9); expect(open).toBeLessThan(1.8); expect(r.p.state).toBe('up'); expect(r.q.state).toBe('up'); expect(r.b.hook.free).toBe(true); });
  it('long enough for three punches that all get through', () => { const { gave } = parry({ strike: true }, [.3], [.3], [.6, .9, 1.2]); expect(gave).toHaveLength(3); expect(gave.every(h => !h.blocked)).toBe(true); });
  it('too early it stops nothing, and he cannot try again at once', () => { const { r, open } = parry({ strike: true }, [.6], [.3, .6]); expect(open).toBe(0); expect(r.hits.filter(h => h.by === 1)).toHaveLength(1); });
  it('not against a low kick', () => { const { open, got } = parry({ kick: true, crouch: true }, [.3], [.3]); expect(open).toBe(0); expect(got.length).toBeGreaterThan(0); });
  it('the hook keeps its own button, also with somebody right in front of him', () => { const r = ring(); r.b.fists.since = 0; let out = false, seen = false; r.run(1, t => ({ aiming: t > .1 && t < .4, aim: { x: 0, y: 1 }, hook: once(t, .4) }), () => { out ||= !r.b.hook.free; seen ||= r.b.fists.doing === 'parry'; }); expect(out).toBe(true); expect(seen).toBe(false); });
  it('the partner does it too', () => { let n = 0; for (const seed of [3, 9, 21, 44, 60, 77]) { const r = ring({ mind: new Sparring(1, seed) }); let was = false; r.run(10, t => ({ strike: Math.round(t / DT) % 42 === 0 }), () => { const now = r.q.brain.fists.doing === 'parry' && r.q.brain.fists.evaded; if (now && !was) n++; was = now; }); } expect(n).toBeGreaterThan(0); });
});
describe('hit by a fist or a foot', () => {
  /** Hit once at .3 s; from then on he does `mine` as soon as he can. */
  const after = (his: Partial<Commands>, mine: (t: number) => Partial<Commands>) => { const r = ring(); let hit = -1, struck = -1; const seen = new Set<string>(); r.b.fists.since = 0;
    r.run(2, t => hit >= 0 ? mine(t - hit) : { move: 0 }, t => { r.b.fists.since = Math.min(1, r.b.fists.since); r.q.brain.fists.since = 0; if (hit < 0 && r.b.fists.dizzy) hit = t; Object.assign(r.q.brain.input, IDLE, once(t + DT, .3) ? his : {}); r.b.fists.shield = 0; r.b.fists.broken = hit < 0 ? 1 : 0; const { doing } = r.b.fists; if (hit >= 0) { seen.add(doing); if (struck < 0 && (doing === 'wind' || doing === 'strike')) struck = t - hit; } }); return { r, hit, struck, seen }; };
  it.each([['a punch', { strike: true }], ['a kick', { kick: true }]] as const)('%s: half a second before he can strike back, and no longer', (_, his) => { for (const press of [{ strike: true }, { kick: true }]) { const { hit, struck } = after(his, () => press); expect(hit).toBeGreaterThan(0); expect(struck).toBeGreaterThan(.45); expect(struck).toBeLessThan(.6); } });
  it('but he can dodge before that is over, once it is clear that nothing follows', () => { const { seen, struck } = after({ strike: true }, t => ({ flip: Math.abs(t - .42) < DT })); expect(seen.has('dodge')).toBe(true); expect(struck).toBe(-1); });
  it('caught on his arms it does not make him dizzy', () => { const r = ring(); let dizzy = 0; r.run(1.2, t => ({ kick: once(t, .5) }), () => { r.q.brain.input.guard = true; dizzy = Math.max(dizzy, r.q.brain.fists.dizzy); }); expect(r.hits[0].blocked).toBe(true); expect(dizzy).toBe(0); });
});
describe('what every fighting game has', () => {
  it('hit in the middle of his own blow it hurts more, and he is dizzy for longer', () => {
    const one = (his: Partial<Commands>) => { const r = ring(); let dizzy = 0; r.run(1.1, t => ({ strike: once(t, .3) }), t => { Object.assign(r.q.brain.input, IDLE, t > .3 ? his : {}); r.q.brain.fists.since = 0; if (Math.abs(t - .35) < DT && his.kicking) r.q.brain.fists.press('kick'); dizzy = Math.max(dizzy, r.q.brain.fists.dizzy); }); const h = r.hits.find(h => !h.by)!; return { ...h, dizzy, counter: r.fight.last?.counter }; };
    const plain = one({}), into = one({ kicking: true }); expect(plain.counter).toBe(false); expect(into.counter).toBe(true); expect(into.damage).toBeGreaterThan(plain.damage); expect(into.dizzy).toBeGreaterThan(plain.dizzy + .2);
  });
  it('a blow into thin air: it takes longer until he can do anything again, and until then he is open', () => {
    const busy = (gap: number) => { const r = ring({ gap }); let n = 0, open = 0; r.run(1.5, t => ({ kick: once(t, .3) }), () => { const f = r.b.fists; if (f.doing === 'recover') { n++; if (f.open) open++; } }); return { secs: n * DT, open }; };
    const hit = busy(.8), miss = busy(3); expect(miss.secs).toBeGreaterThan(hit.secs * 1.35); expect(hit.open).toBe(0); expect(miss.open).toBeGreaterThan(5);
  });
  it('the longer it goes on the less each blow is worth, a charged series less so', () => { const t = new Tally(), plain: number[] = [], series: number[] = []; for (let k = 0; k < 9; k++) { plain.push(t.worth()); series.push(t.worth(true)); t.add(5); } expect(plain[0]).toBe(1); expect(plain).toEqual([...plain].sort((a, b) => b - a)); expect(plain.at(-1)).toBe(.2); expect(t.worth(false, true)).toBeGreaterThan(.2); expect(Math.min(...series)).toBe(.9); t.end(); expect(t.worth()).toBe(1); });
  it('nobody is beaten down again while he gets up, unless he strikes himself', () => {
    const r = ring(); r.q.grabbed(0); const x = () => r.q.centre(0).x; let up = -1, hurt = 0, fell = 0, was = 'down', health = 100; r.run(9, t => ({ move: r.b.x - x() > .85 ? -.6 : 0, crouch: true, kick: r.q.state !== 'down' && (up < 0 || t - up < .3) && Math.round(t / DT) % 60 === 0 }), t => { const { state } = r.q; if (up < 0 && state === 'up') up = t; if (up < 0 || t - up < .45) { if (was === 'rising' && state === 'down') fell++; if (was !== 'down') hurt += health - r.q.health; } health = r.q.health; was = state; });
    expect(up).toBeGreaterThan(0); expect(r.hits.length).toBeGreaterThan(0); expect(fell).toBe(0); expect(hurt).toBe(0); expect(r.q.risen).toBe(false);
  });
});
describe('a punch or a kick with the button held', () => {
  type What = 'strike' | 'kick'; const held = (w: What) => w === 'kick' ? 'kicking' : 'punching';
  /** Pressed at .3 s and held for `long`. */
  const hold = (w: What, long: number, o: { gap?: number; control?: number; guard?: boolean; each?: (r: ReturnType<typeof ring>, t: number) => void } = {}) => {
    const r = ring(o), moves: string[] = []; let was = '', most = 0; r.run(4.2, t => ({ [w]: once(t, .3), [held(w)]: t >= .3 && t < .3 + long }), t => { const f = r.b.fists, m = f.busy && f.doing !== 'charge' ? `${f.move}${f.chain.length}` : ''; if (m && m !== was) moves.push(f.move!); if (m) was = m; most = Math.max(most, f.load); Object.assign(r.q.brain.input, IDLE, { guard: !!o.guard }); o.each?.(r, t); }); return { r, moves, most };
  };
  it('a tap is the quick blow it always was', () => { for (const w of ['strike', 'kick'] as const) { const { r, moves } = hold(w, .06); expect(moves).toEqual([w === 'kick' ? 'kick' : 'jab']); expect(r.hits[0].t).toBeLessThan(.52); } });
  it.each([['strike', 'haymaker', 'jab'], ['kick', 'smash', 'kick']] as const)('let go half way it is one blow, much harder than a quick one (%s)', (w, big, quick) => {
    for (const gap of [.7, .9, 1.2, 1.6]) { const a = hold(w, .75, { gap }), b = hold(w, .05); expect(a.most).toBeGreaterThan(.3); expect(a.most).toBeLessThan(1); expect(a.moves).toEqual([quick, big]); expect(a.r.hits).toHaveLength(1); expect(a.r.hits[0].damage).toBeGreaterThan(1.4 * b.r.hits[0].damage); }
  });
  it('the more strength he has gathered, the harder', () => { const a = hold('kick', .55), b = hold('kick', .95); expect(b.most).toBeLessThan(1); expect(b.r.hits[0].damage).toBeGreaterThan(a.r.hits[0].damage + 4); });
  it.each([['strike', ['jab', 'haymaker', 'left', 'right', 'left', 'right', 'upper']], ['kick', ['kick', 'smash', 'scythe', 'gut', 'somersault']]] as const)('with all of it: the whole series by itself (%s)', (w, all) => {
    let whole = 0, tries = 0; for (const control of [.5, 1]) for (const gap of [.7, .9, 1.2, 1.6]) { const { r, moves } = hold(w, 1.35, { gap, control }); expect(moves).toEqual(all); tries++; if (r.hits.length === all.length - 2) whole++; expect(100 - r.q.health).toBeGreaterThan(20); expect(r.p.state).toBe('up'); } expect(whole).toBeGreaterThanOrEqual(tries - 1);
  });
  it('the series is over fast, and its last blow sends him flying if one combination got through before', () => { for (const w of ['strike', 'kick'] as const) { let up = 0, y = 0; const { r } = hold(w, 1.35, { each: (r, t) => { if (t < DT) softened(r); if (t < .1) y = r.q.centre(0).y; up = Math.max(up, r.q.centre(0).y - y); } }); expect(r.hits.at(-1)!.t - r.hits[0].t).toBeLessThan(.95); expect(up).toBeGreaterThan(.7); } });
  it('one leg does the low kick and the one in the gut: whichever is ready', () => { const legs = new Set<number>(); for (const before of [0, 1]) { const r = ring(), used: number[] = []; r.run(4.5, t => ({ kick: once(t, 1.6, ...(before ? [.3] : [])), kicking: t >= 1.6 && t < 2.95 }), () => { const f = r.b.fists; if (f.doing === 'strike' && (f.move === 'scythe' || f.move === 'gut')) used.push(f.side); }); expect(new Set(used).size).toBe(1); legs.add(used[0]); } expect(legs.size).toBe(2); });
  it.each([['strike', .6], ['kick', .7]] as const)('half charged it takes a good chunk off a guard, whatever the mastery, and a second one breaks it (%s)', (w, least) => {
    for (const control of [0, .5, 1]) {
      const long = [.95, .8, .65][control * 2]; let low = 1, broken = false; const { r, most } = hold(w, long, { guard: true, control, each: r => { const f = r.q.brain.fists; low = Math.min(low, f.shield); broken ||= f.broken > 0; } });
      expect(most).toBeGreaterThan(.44); expect(most).toBeLessThan(.6); expect(r.hits[0].blocked).toBe(true); expect(1 - low).toBeGreaterThan(least - .05); expect(1 - low).toBeLessThan(.9); expect(broken).toBe(false);
      let twice = false; const s = ring({ guard: true, control } as Parameters<typeof ring>[0]); s.run(5, t => ({ move: t > 1.6 && t < 2 ? -1 : 0, [w]: once(t, .3, 2), [held(w)]: t >= .3 && t < .3 + long || t >= 2 && t < 2 + long }), () => { Object.assign(s.q.brain.input, IDLE, { guard: true }); twice ||= s.q.brain.fists.broken > 0; }); expect(twice).toBe(true);
    }
  });
  it('no guard holds all of it', () => { for (const w of ['strike', 'kick'] as const) { let broken = false; const { r } = hold(w, 1.35, { guard: true, each: r => { broken ||= r.q.brain.fists.broken > 0; } }); expect(100 - r.q.health).toBeGreaterThan(20); if (w === 'strike') expect(broken).toBe(true); } });
  it.each(['strike', 'kick'] as const)('a hard blow, or a whole series of punches, only makes him stumble backwards (%s)', w => {
    for (const long of w === 'kick' ? [.75] : [.75, 1.35]) for (const control of [0, .5, 1]) { let down = false, x = 0, reels = 0; const { r } = hold(w, long, { control, each: (r, t) => { if (t < .1) x = r.q.centre(0).x; down ||= r.q.state !== 'up'; reels = Math.max(reels, r.q.brain.fists.unsteady); } }); expect(down).toBe(false); expect(reels).toBeGreaterThan(0); expect(x - r.q.centre(0).x).toBeGreaterThan(.4); expect(r.p.state).toBe('up'); }
  });
  it('the backflip kick finds his head, by itself and at the end of a series, and throws him down; behind his guard he stays up', () => {
    for (const control of [.5, .75, 1]) for (const gap of [.7, .9, 1.1, 1.3]) for (const kind of ['alone', 'series', 'guarded']) {
      const r = ring({ gap, control }); let down = false; r.run(4, t => kind === 'series' ? { kick: once(t, .3), kicking: t >= .3 && t < 2.1 } : { up: t > .2 && t < .5, kick: once(t, .3) }, () => { Object.assign(r.q.brain.input, IDLE, { guard: kind === 'guarded' }); down ||= r.q.state !== 'up'; });
      expect(r.hits.at(-1)!.part, `${kind} ${control} ${gap}`).toBe(4); expect(down).toBe(kind !== 'guarded'); expect(r.p.state).toBe('up');
    }
  });
  it('covering himself in between, he starts afresh; and so he does after a while', () => { const b = new Beating(), combo = () => { for (let k = 0; k < 6; k++) { b.add(false, k === 5); b.step(.3); } b.step(.3); }; combo(); expect(b.spent).toBe(false); combo(); expect(b.spent).toBe(true); b.over(); expect(b.spent).toBe(false); combo(); b.step(8); combo(); expect(b.spent).toBe(false); for (let k = 0; k < 9; k++) { b.add(); b.step(1.1); } expect(b.combos).toBe(1); });
  it('for ever he cannot keep it: it goes by itself', () => { const { moves } = hold('strike', 9); expect(moves.at(-1)).toBe('upper'); });
  it.each([['strike', .2, true], ['kick', .2, true], ['strike', .55, false], ['kick', .55, false], ['kick', .9, false]] as const)('a blow stops him before half of it is in there, not after (%s, %s)', (w, at, stops) => {
    let hit = -1; const { r, moves } = hold(w, 1.6, { each: (r, t) => { r.q.brain.fists.since = 0; const f = r.b.fists; if (hit < 0 && f.gathers && f.load >= at) { hit = t; r.p.struckBy(3, r.p.centre(3), { x: 1, y: 0 }, 60, 9, false); } } });
    expect(hit).toBeGreaterThan(0); expect(r.p.health).toBe(91); expect(moves.includes(w === 'kick' ? 'somersault' : 'upper')).toBe(!stops);
  });
  it('nor does running into him, or a hook, once half of it is in there', () => { const f = ring().b.fists; f.held.kick = true; f.press('kick'); for (let k = 0; k < 240 && f.load < .6; k++) f.step(DT); expect(f.steady).toBe(true); f.unbalance(2); expect(f.gathers).toBe(true); });
  it('a charged punch goes through a kick that is not', () => { const { r } = hold('strike', .95, { each: (r, t) => { r.q.brain.fists.since = 0; if (once(t, 1.18)) r.q.brain.input.kick = true; } }); expect(r.hits.some(h => !h.by && h.damage > 15)).toBe(true); });
  it('no room behind him: a high kick instead of the backflip', () => { const f = ring().b.fists; f.held.kick = true; f.press('kick'); f.roomy = false; for (let k = 0; k < 500; k++) { if (k > 260) f.held.kick = false; f.step(DT); } expect(f.chain.concat(f.move ?? '')).toContain('crown'); });
  it('the partner does it too, and tries to stop yours', () => { const seen = new Set<string>(); for (const seed of [3, 9, 44, 77, 505, 12, 31, 58]) { const r = ring({ gap: 2, mind: new Sparring(.5, seed) }); r.run(26 /* the first of them is not allowed to come soon */, t => ({ move: r.b.x - r.q.brain.x > 2 ? -.6 : .1 }), () => { if (r.q.brain.fists.gathers) seen.add('gathers'); }); const s = ring({ gap: 1, mind: new Sparring(.5, seed) }); s.run(1.6, t => ({ kick: once(t, .3), kicking: t > .3 }), () => { if (s.b.fists.gathers && s.fight.all[1].brain.fists.busy) seen.add('stops'); }); } expect([...seen].sort()).toEqual(['gathers', 'stops']); });
});
describe('two blows at the same moment', () => {
  /** He strikes at .3 s, the other one `later` s after him. */
  const both = (mine: Partial<Commands>, his: Partial<Commands>, later = 0, gap = .9) => {
    const r = ring({ gap }), a = r.b.x, b = r.q.brain.x; let clashes = 0; r.b.fists.since = 0;
    r.run(1.2, t => (once(t, .3) ? mine : mine.crouch ? { crouch: true } : {}), t => { r.b.fists.since = Math.min(r.b.fists.since, 1); r.q.brain.fists.since = 0; Object.assign(r.q.brain.input, IDLE, his.crouch ? { crouch: true } : {}, once(t + DT, .3 + later) ? his : {}); clashes += r.fight.blows.filter(h => h.clash && !h.age).length; });
    return { r, clashes, hurt: r.hits.filter(h => h.damage).length, apart: r.b.x - a + (b - r.q.brain.x) };
  };
  const PUNCH = { strike: true }, KICK = { kick: true }, LOW = { kick: true, crouch: true };
  it.each([['punch and punch', PUNCH, PUNCH, 0], ['punch, and his a moment later', PUNCH, PUNCH, .05], ['kick and kick', KICK, KICK, 0], ['kick, and his a moment later', KICK, KICK, .05], ['low kick and low kick', LOW, LOW, 0]] as const)('%s: they cancel each other out, and both are knocked back', (_, mine, his, later) => { const { r, clashes, hurt, apart } = both(mine, his, later); expect(clashes).toBe(1); expect(hurt).toBe(0); expect(r.p.health + r.q.health).toBe(200); expect(apart).toBeGreaterThan(.2); expect(r.p.state + r.q.state).toBe('upup'); });
  it('two kicks throw them apart: both slide away on their feet, much further than after two punches', () => { const kicks = both(KICK, KICK), fists = both(PUNCH, PUNCH); for (const x of [kicks.r.b.x - SPAR.from, SPAR.from - .9 - kicks.r.q.brain.x]) { expect(x).toBeGreaterThan(.6); expect(x).toBeLessThan(2.5); } expect(kicks.apart).toBeGreaterThan(1.8 * fists.apart); expect(kicks.r.p.state + kicks.r.q.state).toBe('upup'); });
  it.each([['punches', PUNCH], ['kicks', KICK]] as const)('%s a quarter of a second apart do not: the first one lands', (_, what) => { const { clashes, hurt } = both(what, what, .25); expect(clashes).toBe(0); expect(hurt).toBe(1); });
  it.each([['kick', KICK, 0], ['kick', KICK, .03], ['kick', KICK, .07], ['kick', KICK, .12], ['low kick', LOW, 0], ['low kick', LOW, .05]] as const)('a %s wins against a punch: only the kick hurts (%#)', (what, mine, later) => {
    const a = both(mine, PUNCH, later), b = both(PUNCH, mine, -later); for (const [x, by] of what === 'low kick' /* his would not reach */ ? [[a, 0]] as const : [[a, 0], [b, 1]] as const) { expect(x.clashes).toBe(0); const hurts = x.r.hits.filter(h => h.damage); expect(hurts).toHaveLength(1); expect(hurts[0].by).toBe(by); expect(hurts[0].blocked).toBe(false); }
  });
  it('a punch that is clearly sooner still stops the kick', () => { const { r } = both(PUNCH, KICK, .1); expect(r.hits.filter(h => h.damage).map(h => h.by)).toEqual([0]); });
  it.each([1, 1.2, 1.4, 1.6, 1.8, 2, 2.1])('at the end of their reach, from %s m, feet meet feet', gap => { const { clashes, hurt } = both(KICK, KICK, 0, gap); expect(clashes).toBe(1); expect(hurt).toBe(0); });
  it.each([1, 1.1, 1.2])('and fists meet fists, from %s m', gap => { const { clashes, hurt } = both(PUNCH, PUNCH, 0, gap); expect(clashes).toBe(1); expect(hurt).toBe(0); });
  it('too far away from each other nothing meets', () => expect(both(PUNCH, PUNCH, 0, 3).clashes).toBe(0));
  it('it happens in a real fight, now and then', () => { let n = 0, all = 0; for (const seed of [3, 9, 21, 44]) { const r = ring({ mind: new Sparring(.5, seed) }); r.run(12, t => ({ strike: Math.round(t / DT) % 50 === 0, move: r.b.x - r.q.brain.x > 1.1 ? -1 : 0 }), () => { for (const h of r.fight.blows) if (!h.age) { all++; n += +!!h.clash; } }); } expect(n).toBeGreaterThan(0); expect(n / all).toBeLessThan(.35); });
});
describe('the hook in a fight', () => {
  /** He throws it at .1 s from `gap` m, strikes three times from 1.2 s on; the other one does `does` at `when`. */
  const snare = (gap: number, does: Partial<Commands> = {}, when = 9, o: { again?: number; secs?: number } = {}) => {
    const r = ring({ gap }), at = r.b.x, from = r.q.brain.x; r.b.fists.since = 0; let mine = 0, his = 0, thrown = 0, was = 'in', near = 9, open = 0, came = 0;
    r.run(o.secs ?? 2.4, t => ({ move: (o.again ?? 0) > 5 && t > 4 && t < 5.5 ? .5 : 0, hook: once(t, .1, o.again ?? 99), strike: once(t, 1.2, 1.5, 1.8) }), t => { r.b.fists.since = Math.min(r.b.fists.since, 1); r.q.brain.fists.since = 0; Object.assign(r.q.brain.input, IDLE, { move: t < 2.4 ? .2 : 0 }, once(t + DT, when) ? does : {}); mine += +!!r.b.tug; his += +!!r.q.brain.tug; const { state } = r.b.hook; if (state === 'throw' && was !== 'throw') thrown++; was = state; near = Math.min(near, Math.abs(r.b.x - r.q.brain.x)); came = Math.max(came, Math.abs(r.q.brain.x - from)); if (r.q.brain.fists.unsteady > .4) open += DT; });
    return { r, mine, his, thrown, near, open, came, went: Math.abs(r.b.x - at), got: r.hits.filter(h => !h.by && h.damage) };
  };
  it.each([2.5, 4, 5.5])('from %s m he is caught, dragged in on his feet, and open to a combination', gap => { const { r, mine, his, near, open, came, went, got } = snare(gap); expect(mine).toBeGreaterThan(10); expect(his).toBe(0); expect(near).toBeLessThan(1); expect(came).toBeGreaterThan(gap - 1.6); expect(went).toBeLessThan(1.4); expect(open).toBeGreaterThan(1); expect(got.length).toBeGreaterThan(1); expect(r.hits.every(h => !h.blocked)).toBe(true); expect(r.b.hook.state).toBe('in'); expect(r.q.state).toBe('up'); });
  it.each([.3, .4, .46])('parried in the last moment (at %s s) it is the other way round', when => { const { mine, his, near, came, went, got, r } = snare(4, { parry: true }, when); expect(mine).toBe(0); expect(his).toBeGreaterThan(10); expect(went).toBeGreaterThan(2.4); expect(came).toBeLessThan(.6); expect(near).toBeLessThan(1); expect(got).toHaveLength(0); expect(r.b.hook.state).toBe('in'); });
  it('too early that does not help him', () => { const { mine, his } = snare(4, { parry: true }, .15); expect(mine).toBeGreaterThan(10); expect(his).toBe(0); });
  it('off his guard it bounces, and nobody is dragged; with his guard broken it catches him', () => {
    for (const broken of [false, true]) { const r = ring({ gap: 4 }), from = r.q.brain.x; let pulled = 0; r.b.fists.since = 0; r.run(1.5, t => ({ hook: once(t, .2) }), () => { Object.assign(r.q.brain.input, IDLE, { guard: true }); if (broken) r.q.brain.fists.broken = 1; pulled += +!!r.b.tug + +!!r.q.brain.tug; r.b.fists.since = Math.min(r.b.fists.since, 1); }); expect(pulled > 0).toBe(broken); expect(Math.abs(r.q.brain.x - from) > 1).toBe(broken); expect(r.b.hook.state).toBe('in'); }
  });
  it.each([2, 3, 4, 5.5])('from %s m: standing still he blocks it by himself; moving, forwards or backwards, he is caught, unless he holds his guard on purpose', gap => {
    for (const move of [0, -.5, .5]) for (const guard of [false, true]) { const r = ring({ gap, mind: new Sparring(0, 5) }), { q } = r, mind = { cares: () => true, step: (_: number, b: typeof r.b) => { Object.assign(b.input, IDLE); if (++n === 60) b.input.hook = true; } }; let n = 0, pulled = 0, flew = false; (r.fight as unknown as { minds: unknown[] }).minds[0] = mind; r.run(1.6, () => ({ move, guard }), () => { pulled += +!!q.brain.tug; flew ||= q.brain.hook.state === 'out'; }); expect(flew).toBe(true); expect(pulled > 0, `move ${move} guard ${guard}`).toBe(!!move && (!guard || move > 0 && gap > 3.6 /* so far away he turns his back and walks off */)); }
  });
  it('dodged, it catches nobody', () => { const { mine, his, came, r } = snare(4, { flip: true }, .4, { secs: 1.1 }); expect(mine + his).toBe(0); expect(r.q.state).toBe('up'); expect(came).toBeLessThan(.5); });
  it('not again and again: for eight seconds it stays where it is', () => { const soon = snare(5.5, {}, 9, { again: 3, secs: 4 }); expect(soon.thrown).toBe(1); expect(soon.r.b.waits.hook).toBeGreaterThan(3); const later = snare(4, {}, 9, { again: 8.5, secs: 9 }); expect(later.thrown).toBe(2); });
  it('with nobody to fight it never has to wait', () => { const r = ring({ gap: 1 }); r.fight.all.length = 1; r.run(.5, t => ({ hook: once(t, .1) })); expect(r.b.waits.hook).toBe(0); });
  it('the partner throws it, and turns one round', () => { let threw = 0, turned = 0; for (const seed of [3, 9, 21, 44, 60, 77]) { const r = ring({ gap: 4, mind: new Sparring(1, seed) }); let was = 'in', had = false; r.run(12, t => ({ hook: once(t, .1, 9), move: t > 2 && t < 8 ? 1 : 0 }), () => { const { state } = r.q.brain.hook; if (state === 'throw' && was !== 'throw') threw++; was = state; const now = !!r.q.brain.tug && r.b.hook.holds; if (now && !had) turned++; had = now; }); } expect(threw).toBeGreaterThan(1); expect(turned).toBeGreaterThan(0); });
});
describe('caught in a combination', () => {
  /** He hits at .3, .65, 1 and 1.35 s; what does the other one press meanwhile? */
  const beaten = (does: Partial<Commands>, from = 0, o: { dash?: number; upTo?: number } = {}) => {
    const r = ring(); r.q.brain.control = .5; r.q.brain.waits.back = o.dash ?? 0; let caught = 0, blows = 0, first = 0, was = false, x = 0, out = 0;
    r.run(o.upTo ?? 3.5, t => ({ strike: once(t, .3, .65, 1, 1.35) }), t => { const { q } = r, { fists } = q.brain; if (fists.caught) { if (!caught) x = q.centre(0).x; caught += DT; if (fists.busy || fists.guards) blows++; } if (was && !fists.caught) out ||= t; was = fists.caught; Object.assign(q.brain.input, IDLE, t > from && r.hits.length > 1 ? does : {}); if (!fists.caught && out && fists.busy) first ||= t; });
    return { r, caught, blows, first, out, x };
  };
  it('from the second blow on neither fists nor guard nor legs help him, until it is over', () => {
    for (const does of [{ strike: true }, { kick: true }, { guard: true }, { move: -1 }, { flip: true }, { jump: true }, { shove: true }, { forth: true }, { crouch: true }] as Partial<Commands>[]) { const { r, caught, blows } = beaten(does, 0, { upTo: 1.7 }), mine = r.hits.filter(h => !h.by); expect(mine, JSON.stringify(does)).toHaveLength(4); expect(mine.every(h => !h.blocked)).toBe(true); expect(caught).toBeGreaterThan(.5); expect(blows).toBe(0); }
  });
  it('the quick step back takes him out of it; without one he stays', () => {
    const a = beaten({ back: true }); expect(a.r.hits.filter(h => !h.by).length).toBeLessThan(4); expect(a.r.q.state).toBe('up'); expect(a.r.p.centre(0).x - a.r.q.centre(0).x).toBeGreaterThan(1.5); expect(a.r.q.brain.stepsBack).toBeLessThan(4);
    const b = beaten({ back: true }, 0, { dash: 9, upTo: 1.7 }); expect(b.r.hits).toHaveLength(4);
  });
  it('one blow alone catches nobody, and after two he is soon free to hit back', () => {
    const one = ring(); let c = 0; one.run(1.5, t => ({ strike: once(t, .3) }), () => { c += DT * +one.q.brain.fists.caught; }); expect(c).toBeLessThan(.5);
    const two = ring(); let last = 0, hits = 0; two.run(3, t => ({ strike: once(t, .3, .65) }), t => { if (two.q.brain.fists.caught) last = t; two.q.brain.input.strike = t > .8 && !hits; hits += +two.q.brain.fists.busy; }); expect(last).toBeGreaterThan(.7); expect(last).toBeLessThan(1.7); expect(hits).toBeGreaterThan(0);
  });
  it('the partner gets away now and then too', () => { let away = 0; for (const seed of [3, 9, 21, 44]) { const r = ring({ mind: new Sparring(0, seed) }); r.q.brain.fists.unbalance(.8); let was = 4; r.run(2, t => ({ strike: once(t, .1, .4, .75, 1.1) }), () => { if (r.q.brain.stepsBack < was) away++; was = r.q.brain.stepsBack; }); } expect(away).toBeGreaterThan(0); });
});
describe('blows to the body', () => {
  /** How far his back is bent forward, rad, and where his head and his hands are. */
  const back = (q: Puppet) => { const p = q.pose(), a = p.spine[0], b = p.spine[3]; return Math.atan2((b.x - a.x) * p.facing, b.y - a.y); };
  const hit = (press: Partial<Commands>, then: Partial<Commands> = {}, at = 9, guard = false) => { const r = ring(); let most = -1, low = 9, hands = 9, tall = 0, late = 0; r.run(1, t => t > .3 && t < .3 + DT * 1.5 ? press : t > at && t < at + DT * 1.5 ? then : {}, t => { r.q.brain.input.guard = guard; const p = r.q.pose(), h = p.head.y - course(p.pelvis.x); if (t < .3) tall = h; if (t > .3 && t < .9) { if (back(r.q) > most) { most = back(r.q); hands = Math.max(...p.hands.map(v => Math.hypot(v.x - p.spine[1].x, v.y - p.spine[1].y))); } low = Math.min(low, h); } late = back(r.q); }); return { r, most, low: tall - low, hands, late }; };
  it.each([['a punch', { crouch: true, strike: true }], ['a kick', { kick: true }]] as const)('%s in the belly folds him over it, both hands there, and he stays on his feet', (_, press) => { const { r, most, low, hands } = hit(press); expect(r.hits[0].blocked).toBe(false); expect(most).toBeGreaterThan(.6); expect(low).toBeGreaterThan(.2); expect(hands).toBeLessThan(.5); expect(r.q.state).toBe('up'); });
  it('one to the head does not, and neither does one on his arms', () => { expect(hit({ strike: true }).most).toBeLessThan(.45); expect(hit({ kick: true }, {}, 9, true).most).toBeLessThan(.5); });
  it('he comes up again by himself', () => { const r = ring(); r.run(2.4, t => ({ kick: once(t, .3) })); expect(back(r.q)).toBeLessThan(.45); });
  it('nearly every combination goes to the body with a fist', () => { const digs = FISTS.combos.filter(c => c.moves.some(m => FISTS.moves[m].digs)); expect(digs.length).toBeGreaterThanOrEqual(13); });
});
describe('the dash into somebody', () => {
  /** `guard`: he has his arms up from the start; otherwise he tries as soon as he has been run into. */
  const ram = (gap: number, guard: boolean, what: 'strike' | 'kick' | null = null, when: number[] = []) => {
    const r = ring({ gap }); let open = 0, mine = 0, least = 9, back = 0, met = 0; r.b.fists.spirit.level = .15;
    r.run(4, t => ({ forth: once(t, .3), ...(what ? { [what]: once(t, ...when) } : {}) }), () => { const g = r.p.centre(0).x - r.q.centre(0).x; r.q.brain.input.guard = guard || r.hits.length > 0; if (r.hits.length === 1 && !met) met = r.p.centre(0).x; if (met) back = Math.max(back, r.p.centre(0).x - met); if (r.q.brain.fists.unsteady > 0 && !r.q.brain.fists.guards) open += DT; if (r.b.fists.unsteady > 0) mine += DT; if (r.p.state === 'up' && r.q.state === 'up') least = Math.min(least, g); });
    return { r, open, mine, least, back };
  };
  it.each([1, 1.5, 2.2, 3, 3.7])('from %s m he runs into him, once, stops there, and the other one stands open for a few seconds', gap => { const { r, open, mine, least } = ram(gap, false); expect(r.hits).toHaveLength(1); expect(r.hits[0].damage).toBe(0); expect(open).toBeGreaterThan(2.2); expect(mine).toBe(0); expect(least).toBeGreaterThan(.45); expect(r.p.state).toBe('up'); expect(r.q.state).toBe('up'); expect(r.q.brain.fists.guards).toBe(true); });
  it('until then he cannot take his guard up, also not after the first blow', () => { for (const gap of [1.5, 3]) { const { r } = ram(gap, false, 'strike', [.6, 1.1, 1.5]), own = r.hits.filter(h => h.damage); expect(own.length).toBeGreaterThan(2); expect(own.every(h => !h.blocked)).toBe(true); } });
  it.each([1, 2.2, 3.7])('from %s m into a guard he bounces off and slides back a little way, keeps his balance, and what he presses meanwhile comes right after', gap => { const { r, open, mine, back } = ram(gap, true); expect(r.hits).toHaveLength(1); expect(r.hits[0].blocked).toBe(true); expect(open).toBe(0); expect(mine).toBe(0); expect(back).toBeGreaterThan(.6); expect(back).toBeLessThan(1.25); expect(r.p.state).toBe('up');
    const s = ring({ gap }); s.b.fists.spirit.level = .15; let met = 9, struck = 9; s.run(2, t => ({ forth: once(t, .3), strike: t > met && t < met + DT * 2 }), t => { s.q.brain.input.guard = true; if (s.hits.length && met > 8) met = t; if (s.b.fists.doing === 'wind') struck = Math.min(struck, t); }); expect(struck - met).toBeLessThan(.45); });
  it('a blow that meets his dash ends it', () => { const r = ring({ gap: 1.9 }); r.b.fists.spirit.level = .15; let after = 0, least = 9; r.run(1.5, t => ({ forth: once(t, .3) }), t => { if (once(t, .12)) r.q.brain.input.kick = true; if (r.hits.some(h => h.by === 1)) { after += +r.b.ramming; if (r.p.state === 'up') least = Math.min(least, r.p.centre(0).x - r.q.centre(0).x); } }); expect(r.hits[0].by).toBe(1); expect(r.hits).toHaveLength(1); expect(after).toBe(0); expect(least).toBeGreaterThan(.4); });
  it.each([1, .5, .08])('it takes a tenth of his guard, and breaks it when there is no more left (%s)', had => { for (const gap of [1, 2.2, 3.7]) {
    const r = ring({ gap }); r.b.fists.spirit.level = .4; let least = 1, off = 0, met = 9, landed = 0; r.run(2.2, t => ({ forth: once(t, .3), strike: t > met + .1 && t < met + .1 + DT * 2 }), t => { const g = r.q.brain.fists; r.q.brain.input.guard = true; if (met > 8) { g.shield = Math.min(g.shield, had); if (r.hits.length) met = t; } if (met < 9 && t < met + .1) least = Math.min(least, g.shield); off += DT * +(g.unsteady > 0); landed = r.hits.filter(h => h.damage && !h.blocked).length; });
    expect(r.q.state).toBe('up'); expect(r.hits[0].blocked).toBe(true); if (had > .1) { expect(least).toBeCloseTo(had - .1, 2); expect(off).toBe(0); expect(landed).toBe(0); } else { expect(least).toBe(0); expect(off).toBeGreaterThan(.3); expect(landed).toBeGreaterThan(0); } } });
  it('however worn out he is, a dash leaves him on his feet, guard or not, standing or walking', () => { for (const guard of [false, true]) for (const move of [-.7, 0, .7]) for (const gap of [1.2, 2.5]) { const r = ring({ gap }); let down = false, met = 0; r.run(4, t => ({ forth: once(t, .3, 2) }), () => { (r.q as unknown as { shaken: number }).shaken = 60; r.b.fists.spirit.level = .9; Object.assign(r.q.brain.input, IDLE, { guard, move }); if (r.q.brain.fists.broken > 0) r.q.brain.fists.mend(); down ||= r.q.state !== 'up'; met = r.hits.length; }); expect(met).toBeGreaterThan(0); expect(down).toBe(false); } });
  it('only when his guard has just been broken and he still stumbles does a dash put him down, and he gets up again', () => { const fell = (late: number) => { const r = ring({ gap: 1.2 }); r.b.fists.spirit.level = .9; let lost = 0, down = false; r.run(6, t => ({ forth: once(t, .3) || lost > 0 && t >= lost + late && t < lost + late + DT }), t => { const g = r.q.brain.fists; r.b.fists.spirit.level = .9; r.q.brain.input.guard = !lost; if (!lost && !r.hits.length) g.shield = .05; if (g.broken > 0 && !lost) lost = t; down ||= r.q.state === 'down'; }); expect(lost).toBeGreaterThan(0); expect(r.q.state).toBe('up'); return down; }; expect(fell(.3)).toBe(true); expect(fell(2.2)).toBe(false); });
  it('worn out, quick punches never put him down, a powerful kick does', () => { for (const [keys, falls] of [['strike', false], ['kick', true]] as const) { const r = ring(); let down = false, n = 0; r.run(6, t => ({ [keys]: once(t, .3, 1.9, 3.5), move: t > 1.2 && t < 1.8 && r.b.x - r.q.brain.x > .9 || t > 2.8 && t < 3.4 && r.b.x - r.q.brain.x > .9 ? -.6 : 0 }), () => { (r.q as unknown as { shaken: number }).shaken = 60; const beat = r.fight.beating(r.q); beat.next(); beat.next(); if (!beat.spent) for (let k = 0; k < 9; k++) beat.add(false, k % 4 === 3); r.b.fists.spirit.empty(); down ||= r.q.state !== 'up'; n = r.hits.length; }); expect(n).toBeGreaterThan(0); expect(down).toBe(falls); } });
  it('a dash into nobody opens nobody', () => { const { r, open } = ram(5.5, false); expect(r.hits).toHaveLength(0); expect(open).toBe(0); });
});

it.each([.25, .5, 1])('the backflip kick at the end of a charged series finds the head from almost anywhere, once the kicks before it have (mastery %s)', control => {
  let n = 0, missed = 0; for (const him of [{}, { move: 1 }, { move: -1 }]) for (const gap of [.74, .8, .87, .95, 1.03, 1.1, 1.2, 1.3]) { const r = ring({ gap, control }); let begun = false, down = false; r.run(3.2, t => ({ kick: once(t, .3), kicking: t >= .3 && t < 1.7 }), () => { Object.assign(r.q.brain.input, IDLE, him); begun ||= r.b.fists.move === 'somersault'; down ||= r.q.state !== 'up'; }); if (begun && r.hits.filter(h => !h.by).length > 1) { n++; missed += +!down; } } // walking out of reach before it starts he is not hit at all
  expect(n).toBeGreaterThan(15); expect(missed).toBeLessThan(2);
});
describe('the backflip kick has priority', () => {
  const does: Record<string, (t: number) => Partial<Commands>> = { punch: t => ({ strike: once(t, 0) }), kick: t => ({ kick: once(t, 0) }), throw: t => ({ strike: once(t, 0), kick: once(t, 0) }), combination: t => ({ strike: once(t, 0, .3, .6) }), 'charged kick': t => ({ kick: once(t, -.9), kicking: t > -.9 && t < .4 }) };
  it.each(Object.keys(does))('against a %s, started before, with or after it', name => {
    for (const control of [.5, 1]) for (const off of [-.1, 0, .1, .2, .3]) {
      const mind = { matches: false, cares: () => true, step: (_: number, b: Puppet['brain']) => { Object.assign(b.input, IDLE, does[name](now - 1.2 - off)); } } as unknown as Sparring; let now = 0, down = false;
      const r = ring({ control, mind }); r.run(2.3, t => ({ up: t > 1.15 && t < 1.4, kick: once(t, 1.2) }), t => { now = t; down ||= r.q.state !== 'up'; }); expect(down, `${control} ${off}`).toBe(true); expect(r.p.state).toBe('up'); expect(r.hits.find(h => !h.by)!.part).toBe(4);
    }
  });
});
describe('warnings and energy', () => {
  /** The other one gathers for a big one and lets go after 1.3 s; `delay` after the red mark he answers it. */
  const big = (what: 'strike' | 'kick', answer: Partial<Commands>, delay = .25) => {
    let on = 0, at = -1, n = 0; const marks: number[] = [], mind = { matches: false, cares: () => true, step: (dt: number, b: Puppet['brain']) => { on += dt; Object.assign(b.input, IDLE, { [what]: on < dt * 1.5, [what === 'kick' ? 'kicking' : 'punching']: on < 1.3 }); b.fists.announces = 1.3 - on; } } as unknown as Sparring;
    const r = ring({ gap: 1, mind }); r.run(3, t => at >= 0 && t >= at + delay && n++ === 0 ? answer : {}, t => { const { alarm } = r.q.brain.fists; if (alarm && alarm !== marks.at(-1)) marks.push(alarm); if (alarm === 3 && at < 0) at = t; }); return { r, marks, at, hits: r.hits.filter(h => h.by && h.damage) };
  };
  it('first he can be stopped, then not any more, then here it comes, long enough before it lands to do something', () => { for (const what of ['strike', 'kick'] as const) { const { marks, at, hits } = big(what, {}); expect(marks).toEqual([1, 2, 3]); expect(hits[0].t - at).toBeGreaterThan(.33); expect(hits.length).toBeGreaterThan(2); } });
  it.each([.17, .25, .33])('a dodge %s s after the red mark breaks the whole series, a parry too if it is fists', delay => { expect(big('strike', { flip: true }, delay).hits).toHaveLength(0); expect(big('kick', { flip: true }, delay).hits).toHaveLength(0); expect(big('strike', { parry: true }, delay).hits).toHaveLength(0); });
  it('energy fills with blows that get through, on the guard and with a parry, and is gone with the super move', () => {
    const r = ring(); r.q.brain.fists.stop(); r.run(1.9, t => ({ strike: once(t, .3, .6, .9) })); expect(r.b.fists.spirit.level).toBeGreaterThan(.05); expect(r.b.fists.spirit.level).toBeLessThan(.5); expect(r.b.fists.unleash()).toBe(false);
    const { r: s } = big('strike', { parry: true }); expect(s.b.fists.spirit.level).toBeGreaterThan(.1); r.b.fists.spirit.level = 1; r.run(.1, t => ({ burst: r.b.fists.spirit.full })); expect(r.b.fists.unleashed).toBe(true); expect(r.b.fists.spirit.level).toBe(0);
  });
  const all = (o: Parameters<typeof ring>[0], him: Partial<Commands> = {}) => { const r = ring(o); r.b.fists.spirit.level = 1; let down = false; r.run(3.6, t => ({ burst: once(t, .3) }), () => { Object.assign(r.q.brain.input, IDLE, him); down ||= r.q.state !== 'up'; }); return { r, down, mine: r.hits.filter(h => !h.by) }; };
  it.each([.8, 1.4, 2, 2.8, 3.3])('the super move: from %s m he rushes in, no guard holds it, and it ends with the other one on the ground', gap => { for (const him of [{}, { guard: true }]) { const { r, down, mine } = all({ gap }, him); expect(down).toBe(true); expect(mine.length).toBeGreaterThan(4); expect(100 - r.q.health).toBeGreaterThan(35); expect(r.q.dead).toBe(false); expect(r.p.state).toBe('up'); expect(r.b.fists.unleashed).toBe(false); } });
  it('from too far away he keeps his energy', () => { const { r, mine } = all({ gap: 5 }); expect(mine).toHaveLength(0); expect(r.b.fists.spirit.full).toBe(true); });
  it('blows do not stop it', () => { const { r, down } = all({ gap: 1.5 }, { strike: true }); expect(down).toBe(true); expect(r.p.state).toBe('up'); });
  it('the partner uses his only when he is losing, not early in the fight, and warns before', () => {
    const go = (seed: number, health: number) => { const r = ring({ gap: 1.4, mind: new Sparring(.5, seed) }), at: number[] = []; let was = false, red = false; r.run(30, () => ({}), t => { r.p.health = 100; r.q.health = health; const { fists } = r.q.brain; fists.spirit.level = 1; if (fists.unleashed && !was) at.push(t); was = fists.unleashed; red ||= was && fists.alarm === 3; }); return { at, red }; };
    for (const seed of [3, 44]) { expect(go(seed, 90).at).toEqual([]); const { at, red } = go(seed, 50); expect(at).toHaveLength(1); expect(at[0]).toBeGreaterThan(11.9); expect(red).toBe(true); }
  }, 30000);
  it('nobody does it again for 20 seconds, however full the bar', () => { const s = new Spirit(); s.level = 1; expect(s.spend()).toBe(true); s.level = 1; s.step(19.9); expect(s.full).toBe(false); expect(s.spend()).toBe(false); s.step(.2); expect(s.spend()).toBe(true); });
  it('the partner keeps his charged ones and his throws far apart', () => { for (const seed of [3, 44]) { const r = ring({ gap: 1.4, mind: new Sparring(.5, seed) }), big: number[] = [], over: number[] = []; let was = '', threw = false; r.run(60, t => ({ guard: t % 4 > 2, move: t % 6 > 5 ? 1 : 0 }), t => { r.p.health = r.q.health = 100; const { fists } = r.q.brain, { doing } = fists, throws = !!fists.blow?.grabs; if (doing === 'charge' && was !== 'charge' && !(t - big.at(-1)! < 3) /* the same one, knocked out of it and on */) big.push(t); if (throws && !threw && !(t - over.at(-1)! < 3)) over.push(t); was = doing; threw = throws; }); for (const list of [big, over]) for (let i = 1; i < list.length; i++) expect(list[i] - list[i - 1]).toBeGreaterThan(20); } }, 30000);
});
describe('a dash from one combination into the next', () => {
  /** Plays `keys` over and over, with a dash after `upTo` of them, as often as he can; the other one tries everything as soon as he is hit. */
  const chained = (o: { level: number; keys?: string; upTo?: number; blade?: Blade | null; away?: boolean; dashes?: number; secs?: number }) => {
    const { keys = 'PPPPPPKKK', upTo = 7 } = o, r = ring(); r.b.take(o.blade ?? null); r.b.fists.spirit.level = o.level; r.q.brain.waits.back = o.away ? 0 : 99; let n = 0, was = '', links = 0, free = 0, begun = false, down = false, over = false;
    r.run(o.secs ?? 9, t => { const f = r.b.fists, out: Partial<Commands> = {}; if (t > .4 && !over && (!begun && !n || f.doing === 'recover' && was !== 'recover' || n === 0 && links > 0 && !f.busy)) { begun = true; if (n === upTo && f.links && links < (o.dashes ?? 99)) { out.forth = true; n = 0; links++; } else if (n < keys.length) out[keys[n++] === 'P' ? 'strike' : 'kick'] = true; else over = true; } was = f.doing; return out; },
      t => { const e = r.q.brain, hit = r.hits.some(h => h.damage); Object.assign(e.input, IDLE); if (!hit) { e.fists.since = 0; e.fists.broken = .2; } else if (!over && !down) { Object.assign(e.input, { guard: true, move: .6, strike: Math.round(t / DT) % 20 === 0, flip: Math.round(t / DT) % 33 === 0, back: !!o.away && links > 0 }); if (r.q.state === 'up' && !e.fists.caught) free += DT; } down ||= r.q.state !== 'up'; });
    return { r, links, free, down, mine: r.hits.filter(h => !h.by && h.damage).length, his: r.hits.filter(h => h.by).length };
  };
  it('with a full bar he goes from one into the next at least three times, and the other one never gets a blow in', () => { const c = chained({ level: 1, dashes: 3, secs: 11 }); expect(c.links).toBe(3); expect(c.mine).toBeGreaterThan(24); expect(c.his).toBe(0); expect(c.free).toBeLessThan(.1); expect(c.r.q.dead || !c.down).toBe(true); });
  it.each(BLADES.map(b => [b.name, b] as const))('also with the %s', (_, blade) => { const c = chained({ level: .6, keys: 'PPPPPP', upTo: 4, blade, dashes: 2, secs: 6 }); expect(c.links).toBe(2); expect(c.his).toBe(0); expect(c.mine).toBeGreaterThan(9); });
  it('each costs a third of the bar, and no waiting', () => { const r = ring(); r.q.brain.waits.back = 99; r.b.fists.spirit.level = .5; let before = 0, after = 1; r.run(1.4, t => ({ strike: once(t, .3, .55), forth: once(t, .8) }), () => { r.q.brain.fists.since = 0; const { level } = r.b.fists.spirit; if (r.b.fists.linked > 0 && after === 1) after = level; else if (after === 1) before = level; }); expect(before - after).toBeCloseTo(1 / 3, 1); });
  it('without the energy there is none', () => { expect(ring().b.fists.links).toBe(false); });
  it.each(FISTS.combos.map(c => [c.name, c] as const))('%s, whole, over and over: he stays on his feet and never gets loose, until he is dead', (_, c) => {
    const r = ring(), keys = c.keys.match(/[>v^]?[PK]/g)!; r.b.fists.spirit.level = 1; r.q.brain.waits.back = 99; let n = 0, was = '', free = 0, links = 0, fell = false, asked = false, dead = false;
    r.run(17, t => { const f = r.b.fists, out: Partial<Commands> = {}, home = f.doing === 'recover' && was !== 'recover'; was = f.doing; if (t < .4 || dead) return out; if (n < keys.length) { if (n ? home : !r.b.dashing && !f.busy && f.winded <= 0) { const k = keys[n++]; out[k.endsWith('P') ? 'strike' : 'kick'] = true; out.crouch = k[0] === 'v'; if (k[0] === '>') out.move = -.5; asked = false; } } else if (f.links && !asked && (home || !f.busy)) { out.forth = asked = true; n = 0; links++; } return out; },
      t => { const e = r.q.brain, hit = r.hits.length > 0; Object.assign(e.input, IDLE, hit ? { guard: true, move: .6, strike: Math.round(t / DT) % 20 === 0, flip: Math.round(t / DT) % 33 === 0 } : {}); if (!hit) { e.fists.since = 0; e.fists.broken = .2; } else if (!(dead ||= r.q.dead) /* later another one takes his place */) { if (r.q.state !== 'up') fell = true; else if (!e.fists.caught) free += DT; } });
    expect(fell).toBe(false); expect(free).toBeLessThan(.1); expect(links).toBeGreaterThan(2); expect(dead).toBe(true);
  });
  it('whoever still has his quick step back gets away from it', () => { const c = chained({ level: 1, away: true, dashes: 1, secs: 3 }); expect(c.r.q.brain.stepsBack).toBeLessThan(4); expect(c.free).toBeGreaterThan(.2); });
  it('the partner does it too', () => { let n = 0; for (const seed of [3, 9, 21, 44, 60, 77, 12, 31, 58, 8]) { const r = ring({ mind: new Sparring(.5, seed) }); let was = 0; r.run(15, () => ({}), () => { r.b.fists.since = 0; r.b.fists.broken = .2; r.b.waits.back = 99; r.q.brain.fists.spirit.level = Math.max(.5, Math.min(.9, r.q.brain.fists.spirit.level)); const { linked } = r.q.brain.fists; n += +(linked > 0 && !was); was = linked; }); } expect(n).toBeGreaterThan(1); });
});
describe('the quick step back', () => {
  const steps = (press: number[], secs: number, gap = 1.5) => { const r = ring({ gap }), from = r.b.x; let went = 0, was = 4; const left: number[] = []; r.run(secs, t => ({ back: once(t, ...press) }), () => { r.b.fists.since = 0; const { stepsBack: n } = r.b; if (n < was) went++; was = n; if (n !== left.at(-1)) left.push(n); }); return { r, went, left, far: Math.abs(r.b.x - from) }; };
  it('four times in a row, each one counts, and the fifth has to wait', () => { const s = steps([.3, 1.1, 1.9, 2.7, 3.5], 4); expect(s.left).toEqual([4, 3, 2, 1, 0]); expect(s.r.b.waits.back).toBeGreaterThan(3); expect(s.far).toBeGreaterThan(5); });
  it('he can walk backwards in between, and never turns round, however far away he gets', () => { const r = ring({ gap: 3.4, mind: new Sparring(0, 5) }); r.b.fists.since = 0; let turned = 0; r.run(4.2, t => ({ back: once(t, .4, 1.2, 2, 2.8), move: t % .8 > .1 && t % .8 < .25 ? 1 : 0 }), () => { Object.assign(r.q.brain.input, IDLE); turned += +(r.b.facing !== -1); }); expect(turned).toBe(0); expect(r.b.waits.back).toBeGreaterThan(3); });
  /** When the number of bars changes, s. */
  const bars = (press: number[], secs: number) => { const r = ring({ gap: 1.5 }), at: [number, number][] = []; let n = 4; r.run(secs, t => ({ back: once(t, ...press) }), t => { r.b.fists.since = 0; if (r.b.stepsBack !== n) at.push([n = r.b.stepsBack, +t.toFixed(1)]); }); return at; };
  it('a bar he has used stays empty for as long as he has others', () => { expect(bars([.3], 15)).toEqual([[3, .3]]); expect(bars([.3, 1.1, 1.9], 20)).toEqual([[3, .3], [2, 1.1], [1, 1.9]]); });
  it('with the last one gone nothing comes back for 20 seconds, then one by one, 5 seconds each', () => {
    expect(bars([.3, 1.1, 1.9, 2.7, 10, 24], 45)).toEqual([[3, .3], [2, 1.1], [1, 1.9], [0, 2.7], [1, 27.7], [2, 32.7], [3, 37.7], [4, 42.7]]);
  });
  it('using one before all of them are back starts the 20 seconds again; with all of them back it does not', () => {
    expect(bars([.3, 1.1, 1.9, 2.7, 36], 72).slice(4)).toEqual([[1, 27.7], [2, 32.7], [1, 36], [2, 61], [3, 66], [4, 71]]); expect(bars([.3, 1.1, 1.9, 2.7, 29], 55).slice(4)).toEqual([[1, 27.7], [0, 29], [1, 54]]); expect(bars([.3, 1.1, 1.9, 2.7, 44], 72).slice(7)).toEqual([[4, 42.7], [3, 44]]);
  });
  it('pressed twice it goes further, and that is still one', () => { const s = steps([.3, .5], 2); expect(s.r.b.stepsBack).toBe(3); });
  it('out of a combination he gets away four times', () => { const r = ring(); r.b.waits.back = 99; let out = 0, caught = false; r.run(20, t => { const d = r.b.x - r.q.brain.x; return { move: d > 1 ? -1 : 0, strike: d < 1.15 && Math.round(t / DT) % 34 === 0 }; }, () => { const e = r.q.brain; Object.assign(e.input, IDLE); if (!e.waits.back) { e.fists.since = 0; e.fists.broken = .2; } if (e.fists.caught && !e.waits.back) { e.input.back = true; caught = true; } else if (caught && !e.fists.caught) { out++; caught = false; } if (e.waits.back) e.waits.back = 99; }); expect(out).toBe(4); });
});
it('twice up is a real backflip in a fight, away from the other one, and none in the middle of his own punch', () => {
  const r = ring({ gap: 1, mind: new Sparring(0, 5) }); r.run(.3, () => ({})); expect(r.b.fighting).toBe(true); const gap = Math.abs(r.b.x - r.q.brain.x); let flips = false, dodged = false; r.run(1.6, t => ({ over: once(t, .4) }), () => { flips ||= r.b.flipping; dodged ||= r.b.fists.doing === 'dodge'; }); expect(flips).toBe(true); expect(dodged).toBe(false); expect(r.p.state).toBe('up'); expect(Math.abs(r.b.x - r.q.brain.x)).toBeGreaterThan(gap + .8);
  const s = ring({ gap: 1 }); let any = false; s.run(1, t => ({ strike: once(t, .3), over: once(t, .35) }), () => { any ||= s.b.flipping; }); expect(any).toBe(false); expect(s.hits).toHaveLength(1);
});
describe('one button, again and again', () => {
  const mash = (what: 'strike' | 'kick', gap: number, control: number, every = .2) => { const r = ring({ gap, control, adapts: true }); let name = ''; r.run(4.6, t => (t > .3 && !name && Math.floor(t / every) !== Math.floor((t - DT) / every) ? { [what]: true } : {}), () => { if (r.b.fists.ends) name = r.b.fists.ends.name; }); return { r, name }; };
  it.each([.6, .9, 1.1, 1.3, 1.6])('from %s m a whole combination gets through, blow by blow, with Punch and with Kick', gap => { for (const control of [.5, 1]) for (const [what, n] of [['strike', 9], ['kick', 6]] as const) for (const every of [.15, .3]) { const { r, name } = mash(what, gap, control, every), says = `${what} ${control} ${every}`; expect(name, says).not.toBe(''); expect(r.hits.length, says).toBeGreaterThanOrEqual(n - 1); expect(r.p.state, says).toBe('up'); expect(r.q.state, says).toBe('up'); expect(100 - r.q.health, says).toBeLessThan(85); } });
});
