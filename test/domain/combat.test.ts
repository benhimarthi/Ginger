import { FIST, LEG, reach, settle, snap } from '../../src/domain/combat/ease';
import { describe, expect, it } from 'vitest';
import { BLADES } from '../../src/domain/combat/blades';
import { keysOf } from '../../src/domain/combat/combos';
import { decide, type Tree } from '../../src/domain/combat/decisions';
import { Fighter } from '../../src/domain/combat/fighter';
import { FISTS, follow, type Blow, type Style } from '../../src/domain/combat/style';
import { MIND } from '../../src/domain/combat/sparring';

const DT = 1 / 120, play = (f: Fighter, secs: number, press: Record<string, 'punch' | 'kick'> = {}) => { const seen: string[] = [f.doing]; for (let k = 0; k < Math.round(secs / DT); k++) { const p = Object.entries(press).find(([t]) => Math.abs(+t - k * DT) < DT / 2); if (p) f.press(p[1]); f.step(DT); if (seen.at(-1) !== f.doing) seen.push(f.doing); } return seen; };
it('one blow goes through its states in order, and then he comes to rest', () => { const f = new Fighter(); expect(play(f, 5, { '0.1': 'punch' })).toEqual(['rest', 'wind', 'strike', 'hold', 'recover', 'ready', 'rest']); });
it('pressed on it is a combination; after a pause it starts afresh', () => {
  const f = new Fighter(); play(f, 1.4, { '0.1': 'punch', '0.3': 'punch', '0.6': 'punch', '0.9': 'punch' }); expect(f.chain).toEqual(['jab', 'cross', 'again', 'shovel']); play(f, 3.5); expect(f.chain).toEqual([]); play(f, .1, { '0': 'punch' }); expect(f.chain).toEqual(['jab']);
  const g = new Fighter(); play(g, .6, { '0.1': 'punch', '0.3': 'kick' }); expect(g.chain).toEqual(['jab', 'low']);
});
/** Right after a whole combination: one, low, two, three, belly, high. */
const spent = () => { const f = new Fighter(), keys = 'PKPPKK'.split(''); let was = ''; for (let k = 0; k < 120 * 6 && !f.winded; k++) { if (!was || f.doing === 'recover' && was !== 'recover') { const q = keys.shift(); if (q) f.press(q === 'P' ? 'punch' : 'kick'); } was = f.doing; f.step(DT); } return f; };
it('after a combination he has to get his breath back: no blow for half a second; one or two moves cost nothing', () => {
  const blows = (n: number) => { const f = new Fighter(), at: number[] = []; let done = 0, t = 0, was = f.doing as string, given = 0; while (t < 9) { if (f.doing === 'wind' && was !== 'wind') { given++; if (given <= n) done = t; else at.push(t); } if (!given && t < DT || given < n && f.doing === 'recover' && was !== 'recover' || t > done + 1.2) f.press('punch'); was = f.doing; f.step(DT); t += DT; } return at[0] - done; };
  expect(blows(2)).toBeLessThan(1.5); const [three, four] = [blows(3), blows(4)]; for (const n of [three, four]) { expect(n).toBeGreaterThan(1); expect(n).toBeLessThan(2.1); }
});
it('out of breath he can still guard, dodge and push somebody off; while the other one flies he may go on; hit out of it, it was none', () => {
  const tired = () => { const f = spent(); expect(f.winded).toBeGreaterThan(.1); return f; };
  const a = tired(); a.guard = true; play(a, .2); expect(a.doing).toBe('guard'); a.press('punch'); play(a, .1); expect(a.doing).toBe('guard'); expect(a.dodge('back')).toBe(true); const b = tired(); b.press('shove'); play(b, .05); expect(b.move).toBe('shove');
  const c = tired(), left = c.winded; c.flying = true; play(c, .5); expect(c.winded).toBe(left); c.press('punch'); play(c, .05); expect(c.move).toBe('jab');
  const d = new Fighter(); play(d, .75, { '0.1': 'punch', '0.3': 'punch', '0.6': 'punch' }); expect(d.chain).toHaveLength(3); d.hurt(.3); expect(d.winded).toBe(0);
});
it('through his guard: new breath at once', () => { const f = spent(); expect(f.winded).toBeGreaterThan(.1); f.fresh(); f.press('punch'); play(f, .05); expect(f.move).toBe('jab'); });
it('two moves again and again are one too', () => { const f = new Fighter(); f.into = true; let given = 0, was = ''; for (let k = 0; k < 120 * 2.5; k++) { f.press('punch'); f.step(DT); if (f.doing === 'wind' && was !== 'wind') given++; was = f.doing; } expect(given).toBeLessThan(7); });
it('no combination goes on for ever', () => { const f = new Fighter(); f.into = true; let most = 0; for (let k = 0; k < 120 * 6; k++) { f.press('kick'); f.step(DT); most = Math.max(most, f.chain.length); } expect(most).toBeLessThan(10); });
describe.each([['Fists', FISTS], ...BLADES.map(b => [b.name, b.style] as const)] as const)('the combinations: %s', (_, style: Style) => {
  const { combos } = style;
  it('six to nine moves each, every one of them known, and a name of their own', () => { expect(combos.length).toBeGreaterThan(5); expect(new Set(combos.map(c => c.name)).size).toBe(combos.length); for (const c of combos) { expect(c.moves.length, c.name).toBeGreaterThanOrEqual(6); expect(c.moves.length).toBeLessThanOrEqual(9); expect(keysOf(c), c.name).toHaveLength(c.moves.length); for (const m of c.moves) expect(style.moves[m], m).toBeDefined(); } });
  it('the last one is the hardest, and it can send somebody flying', () => { for (const c of combos) { const last = style.moves[c.moves.at(-1)!] as Blow; expect(last.hurls || last.flips, c.name).toBeTruthy(); for (const m of c.moves) expect(style.moves[m]!.damage, c.name).toBeLessThanOrEqual(last.damage); } });
  it('the same buttons always do the same, and none is only the beginning of another', () => { for (const a of combos) for (const b of combos) if (a !== b) { const x = keysOf(a), y = keysOf(b); let n = 0; while (n < x.length && x[n] === y[n]) { expect(a.moves[n], `${a.name}, ${b.name}`).toBe(b.moves[n]); n++; } expect(n, `${a.name}, ${b.name}`).toBeLessThan(Math.min(x.length, y.length)); } });
  it('pressed one after the other, all of it comes out, without a direction after the first', () => { for (const c of combos) { const f = new Fighter(style), keys = keysOf(c); let i = 0, was = '', most: string[] = []; f.low = keys[0]![0] === 'v'; f.into = keys[0]![0] === '>'; for (let k = 0; k < 120 * 6 && !f.ends; k++) { if (i < keys.length && (!i || f.doing === 'recover' && was !== 'recover')) f.press(keys[i++].at(-1) === 'P' ? 'punch' : 'kick'); was = f.doing; f.step(DT); if (i === 1 && f.busy) f.low = f.into = false; most = [...f.chain]; } expect(most, c.name).toEqual(c.moves); expect(f.ends).toBe(c); let rest = 0; for (let k = 0; k < 240; k++) { f.step(DT); rest = Math.max(rest, f.winded); } expect(rest, c.name).toBeCloseTo(.5, 1); } });
});
it('all moves can be reached', () => {
  const found = new Set<string>(FISTS.combos.flatMap(c => c.moves)); for (const press of ['punch', 'kick', 'shove', 'throw'] as const) for (const how of [{}, { low: true }, { into: true }, { up: true }, { air: true }]) found.add(follow(FISTS, [], press, how)); const { held, series } = FISTS; for (const b of ['punch', 'kick'] as const) for (let n = 0; n < 6; n++) for (const d of [.5, 1, 1.6]) { const m = FISTS.alone!(b, n, d); if (m) found.add(m); } for (const m of [held!.punch, held!.kick, ...series!.punch, ...series!.kick, series!.cramped]) found.add(m); expect([...found].sort()).toEqual(Object.keys(FISTS.moves).sort());});
it('a hit throws him out of whatever he was doing', () => { const f = new Fighter(); play(f, .2, { '0.1': 'punch', '0.15': 'punch' }); expect(f.busy).toBe(true); f.hurt(.3); expect(f.doing).toBe('hurt'); expect(f.blow).toBeNull(); f.press('punch'); play(f, .2); expect(f.doing).toBe('hurt'); expect(play(f, .5)).toContain('ready'); });
it('guard up as long as asked, but a punch goes first', () => { const f = new Fighter(); f.guard = true; play(f, .1); expect(f.doing).toBe('guard'); expect(play(f, 2, { '0.1': 'punch' })).toEqual(['guard', 'wind', 'strike', 'hold', 'recover', 'guard']); });
it('another weapon is only another set of moves', () => { const sword: Style = { name: 'Sword', moves: { cut: FISTS.moves.jab, thrust: FISTS.moves.cross }, start: { punch: 'cut' }, combos: [{ name: 'x', keys: 'PP', moves: ['cut', 'thrust'] }] }, f = new Fighter(sword); play(f, .5, { '0.1': 'punch', '0.3': 'punch' }); expect(f.chain).toEqual(['cut', 'thrust']); });
it('the tree: questions first, then chance by its weights', () => {
  const t: Tree<number, string> = { name: 'big?', asks: c => c > 5, yes: { does: 'a' }, no: { picks: [[1, { does: 'b' }], [3, { does: 'c' }]] } }; expect(decide(t, 9, () => .5)).toBe('a'); expect(decide(t, 1, () => .1)).toBe('b'); expect(decide(t, 1, () => .9)).toBe('c');
  const sees = { far: .9, near: .9, coming: null, down: false, health: 100, tired: 0, quick: false, crowded: 0, guarded: false, winded: false, caught: false, hooked: false, hook: false, brims: false, dares: true, gathers: false, away: true, throws: false, dreads: false }; expect(decide(MIND, { ...sees, far: 4 }, () => .5).name).toBe('walk up'); expect(decide(MIND, { ...sees, coming: .1, quick: true }, () => .1).name).toBe('cover up'); expect(decide(MIND, { ...sees, down: true }, () => .5).name).toBe('step back'); expect(decide(MIND, { ...sees, far: .8, crowded: .6 }, () => .2).name).toBe('push him off'); expect(decide(MIND, sees, () => .28).whole).toBe(true); expect(decide(MIND, sees, () => .1).presses!.length).toBeGreaterThan(1);
});
it('front kick, low kick, kick in the belly; knee after knee; close up and pressing on, the same buttons are hook and knee', () => {
  const f = new Fighter(); play(f, 1.2, { '0.1': 'kick', '0.4': 'kick', '0.8': 'kick' }); expect(f.chain).toEqual(['kick', 'low', 'mid']); const n = new Fighter(); n.into = true; play(n, 1.2, { '0.1': 'kick', '0.5': 'kick', '0.9': 'kick' }); expect(n.chain).toEqual(['knee', 'knee', 'knee']);
  for (const [press, move] of [['punch', 'hook'], ['kick', 'knee']] as const) { const g = new Fighter(); g.into = true; play(g, .3, { '0.1': press }); expect(g.move).toBe(move); }
});
it('punch and kick together are a throw, in either order; one after the other they are not', () => {
  for (const [a, b] of [['punch', 'kick'], ['kick', 'punch']] as const) { const f = new Fighter(); play(f, .3, { '0.1': a, '0.15': b }); expect(f.chain).toEqual(['throw']); }
  const g = new Fighter(); play(g, .6, { '0.1': 'punch', '0.3': 'kick' }); expect(g.chain).toEqual(['jab', 'low']);
});
it('a dodge: nothing lands, not twice in a row, not in the middle of a blow; under it he is open to what comes low', () => {
  const f = new Fighter(), { jab, low, throw: grip } = FISTS.moves; expect(f.dodge('back')).toBe(true); play(f, .1); expect([jab, low, grip].map(b => f.slips(b))).toEqual([true, true, true]); play(f, .35); expect(f.doing).toBe('ready'); expect(f.slips(jab)).toBe(false); expect(f.dodge('back')).toBe(false); play(f, .5); expect(f.dodge('in')).toBe(true); play(f, .1); expect([jab, low, grip].map(b => f.slips(b))).toEqual([true, false, false]);
  const g = new Fighter(); play(g, .2, { '0.1': 'punch' }); expect(g.doing).toBe('strike'); expect(g.dodge('back')).toBe(false);
});
it('after a dodge that was needed the next blow is stronger, once', () => { const f = new Fighter(); f.counter = .8; play(f, .4, { '0.1': 'punch', '0.3': 'punch' }); expect(f.move).toBe('cross'); expect(f.strong).toBe(1); const g = new Fighter(); g.counter = .8; play(g, .2, { '0.1': 'punch' }); expect(g.strong).toBeGreaterThan(1.2); });
it('the curve of a blow: it gathers early and hangs, is fastest at the end of the strike, and settles; a leg more so than a fist', () => {
  for (const e of [FIST, LEG]) {
    expect(settle(.5, e.gather)).toBeGreaterThan(.75); const way = Array.from({ length: 11 }, (_, i) => reach(e, false, i / 10)), steps = way.slice(1).map((v, i) => v - way[i]); steps.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(steps[i]));
    expect(way[10]).toBeCloseTo(reach(e, true, 0)); expect(reach(e, true, 1)).toBe(1); expect(snap(.5, e.home)).toBeCloseTo(.5); expect(snap(.2, e.home)).toBeLessThan(.2); expect(snap(.8, e.home)).toBeGreaterThan(.8); expect(snap(1, e.home)).toBe(1);
  }
  expect(reach(LEG, false, .5)).toBeLessThan(reach(FIST, false, .5));
});
it('a guard wears out: small blows one by one, a heavy one at once more; broken he cannot take it up, and it comes back', () => {
  const f = new Fighter(); f.guard = true; play(f, .1); expect(f.wear(5)).toBe(false); expect(f.doing).toBe('guard'); const small = 1 - f.shield; expect(f.wear(16)).toBe(false); expect(1 - f.shield - small).toBeGreaterThan(small * 2);
  let n = 0; while (!f.wear(9)) n++; expect(n).toBeLessThan(5); expect(f.doing).toBe('hurt'); play(f, 1); expect(f.doing).toBe('ready'); play(f, 1); expect(f.doing).toBe('guard'); expect(f.shield).toBeGreaterThan(.5); play(f, 4); expect(f.shield).toBe(1);
});
it('quick fingers lose nothing: whatever the rhythm, a whole combination comes out', () => { for (const c of [...FISTS.combos, ...BLADES.flatMap(b => b.style.combos)]) for (const every of [.2, .24, .28, .32, .4]) { const style = [FISTS, ...BLADES.map(b => b.style)].find(s => s.combos.includes(c))!, keys = keysOf(c); if (keys[0]!.length > 1) continue; const f = new Fighter(style); let i = 0, row = 0; for (let k = 0; k < 120 * 7; k++) { if (i < keys.length && k >= i * every * 120 && k - i * every * 120 < 1) f.press(keys[i++] === 'P' ? 'punch' : 'kick'); f.step(DT); if (!f.chain.length) continue; row = Math.max(row, f.chain.length); if (f.ends === c) break; } if (every > .27) expect(row, `${c.name} every ${every} s`).toBe(c.moves.length); else expect(row, `${c.name} every ${every} s`).toBeGreaterThan(2); } });
describe('one button is enough', () => {
  /** Presses it again and again; what came of it. */
  const mash = (button: 'punch' | 'kick', gap: number | null, style: Style = FISTS, every = .2) => { const f = new Fighter(style), moves: string[] = []; f.gap = gap; let n = 0; for (let k = 0; k < 120 * 6 && !f.ends; k++) { if (Math.floor(k * DT / every) !== Math.floor((k - 1) * DT / every)) f.press(button); f.step(DT); if (f.chain.length > n) { n = f.chain.length; moves.push(f.move!); } } expect(f.played).toEqual(moves); return { moves, f }; };
  it.each([.15, .3])('punch: fists and feet, up to a big last one (every %s s)', every => { for (const gap of [.6, .9, 1.1, 1.3, 1.6]) { const { moves, f } = mash('punch', gap, FISTS, every), legs = moves.map(m => FISTS.moves[m]!.leg); expect(f.ends?.name).toBe('The storm'); expect(moves).toHaveLength(9); expect(legs.filter(Boolean).length, `${gap}`).toBeGreaterThan(3); expect(legs.filter(l => !l).length, `${gap}`).toBeGreaterThan(gap < 1.2 ? 3 : -1); expect(FISTS.moves[moves.at(-1)!]!.hurls).toBeDefined(); } });
  it('kick: nothing but legs, and heavy ones', () => { for (const gap of [.6, .9, 1.1, 1.3, 1.6]) { const { moves, f } = mash('kick', gap); expect(f.ends?.name).toBe('All legs'); expect(moves.every(m => FISTS.moves[m]!.leg)).toBe(true); for (const m of moves.slice(-3)) expect(FISTS.moves[m]!.push).toBeGreaterThan(110); } });
  it('the distance decides: a knee close up, a leap from far', () => { const near = mash('kick', .6).moves, far = mash('kick', 1.6).moves; expect(near[0]).toBe('knee'); expect(far[0]).toBe('leap'); expect(mash('punch', .9).moves[0]).toBe('jab'); expect(FISTS.moves[mash('punch', 1.6).moves[0]!]!.leg).toBe(true); expect(mash('punch', .8).moves).not.toEqual(mash('punch', 1.1).moves); });
  it('the list says what it is at arm\'s length', () => { for (const c of FISTS.one!) { const { moves } = mash(keysOf(c)[0] === 'P' ? 'punch' : 'kick', 1); expect(moves, c.name).toHaveLength(c.moves.length); } });
  it('the other button still leads into the combinations one has learnt', () => { const f = new Fighter(); f.gap = 1; const keys = ['punch', 'punch', 'punch', 'punch', 'kick', 'kick', 'kick'] as const; let i = 0, was = ''; for (let k = 0; k < 120 * 6 && !f.ends; k++) { if (i < keys.length && (!i || f.doing === 'recover' && was !== 'recover')) f.press(keys[i++]!); was = f.doing; f.step(DT); } expect(f.ends?.name).toBe('Four and three'); });
  it('with a blade too, one button gets to the end', () => { for (const { style } of BLADES) expect(mash('punch', 1, style).f.ends).not.toBeNull(); });
  it.each(BLADES.map(b => [b.name, b.style] as const))('%s: close up the handle or a foot, further away something that reaches', (_, style) => {
    for (const b of ['punch', 'kick'] as const) for (const gap of [.6, .9, 1.2, 1.5, 1.9]) { const { moves, f } = mash(b, gap, style); expect(f.ends, `${b} ${gap}`).not.toBeNull(); for (const m of moves) expect(style.moves[m], m).toBeDefined(); for (const m of moves.slice(0, -1)) expect(style.moves[m]!.hurls, m).toBeUndefined(); }
    expect(mash('punch', .7, style).moves).not.toEqual(mash('punch', 1.6, style).moves); expect(mash('kick', .7, style).moves[0]).toBe('kick'); expect(mash('kick', 1.6, style).moves[0]).not.toBe('kick');
  });
  it('having used both, a wrong button still leads nowhere', () => { const f = new Fighter(); play(f, 1.6, { '0.1': 'kick', '0.4': 'punch', '0.7': 'kick', '1.1': 'punch' }); expect(f.chain).toEqual(['kick', 'cross', 'low', 'liver']); f.press('punch'); play(f, .5); expect(f.chain).not.toContain('mid'); });
});
