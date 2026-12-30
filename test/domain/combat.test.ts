import { expect, it } from 'vitest';
import { decide, type Tree } from '../../src/domain/combat/decisions';
import { Fighter } from '../../src/domain/combat/fighter';
import { FISTS, follow, type Style } from '../../src/domain/combat/style';
import { MIND } from '../../src/domain/combat/sparring';

const DT = 1 / 120, play = (f: Fighter, secs: number, press: Record<string, 'punch' | 'kick'> = {}) => { const seen: string[] = [f.doing]; for (let k = 0; k < Math.round(secs / DT); k++) { const p = Object.entries(press).find(([t]) => Math.abs(+t - k * DT) < DT / 2); if (p) f.press(p[1]); f.step(DT); if (seen.at(-1) !== f.doing) seen.push(f.doing); } return seen; };
it('one blow goes through its states in order, and then he comes to rest', () => { const f = new Fighter(); expect(play(f, 5, { '0.1': 'punch' })).toEqual(['rest', 'wind', 'strike', 'hold', 'recover', 'ready', 'rest']); });
it('pressed on it is a combination; after a pause it starts afresh', () => {
  const f = new Fighter(); play(f, 1.2, { '0.1': 'punch', '0.3': 'punch', '0.6': 'punch' }); expect(f.chain).toEqual(['jab', 'cross', 'uppercut']); play(f, 1.5); expect(f.chain).toEqual([]); play(f, .1, { '0': 'punch' }); expect(f.chain).toEqual(['jab']);
  const g = new Fighter(); play(g, .6, { '0.1': 'punch', '0.3': 'kick' }); expect(g.chain).toEqual(['jab', 'low']);
});
it('every link of the graph leads to a move there is, and all moves can be reached', () => {
  const found = new Set<string>(), go = (after: string | null) => { for (const press of ['punch', 'kick', 'shove'] as const) for (const low of [false, true]) { const m = follow(FISTS, after, press, low); expect(FISTS.moves[m], m).toBeDefined(); if (!found.has(m)) { found.add(m); go(m); } } }; go(null); expect([...found].sort()).toEqual(Object.keys(FISTS.moves).sort());
});
it('a hit throws him out of whatever he was doing', () => { const f = new Fighter(); play(f, .2, { '0.1': 'punch', '0.15': 'punch' }); expect(f.busy).toBe(true); f.hurt(.3); expect(f.doing).toBe('hurt'); expect(f.blow).toBeNull(); f.press('punch'); play(f, .2); expect(f.doing).toBe('hurt'); expect(play(f, .5)).toContain('ready'); });
it('guard up as long as asked, but a punch goes first', () => { const f = new Fighter(); f.guard = true; play(f, .1); expect(f.doing).toBe('guard'); expect(play(f, 2, { '0.1': 'punch' })).toEqual(['guard', 'wind', 'strike', 'hold', 'recover', 'guard']); });
it('another weapon is only another set of moves', () => { const sword: Style = { name: 'Sword', moves: { cut: FISTS.moves.jab, thrust: FISTS.moves.cross }, start: { punch: 'cut' }, links: { cut: { punch: 'thrust' } } }, f = new Fighter(sword); play(f, .5, { '0.1': 'punch', '0.3': 'punch' }); expect(f.chain).toEqual(['cut', 'thrust']); });
it('the tree: questions first, then chance by its weights', () => {
  const t: Tree<number, string> = { name: 'big?', asks: c => c > 5, yes: { does: 'a' }, no: { picks: [[1, { does: 'b' }], [3, { does: 'c' }]] } }; expect(decide(t, 9, () => .5)).toBe('a'); expect(decide(t, 1, () => .1)).toBe('b'); expect(decide(t, 1, () => .9)).toBe('c');
  const sees = { far: .9, coming: null, down: false, health: 100, tired: 0, quick: false, crowded: 0 }; expect(decide(MIND, { ...sees, far: 4 }, () => .5).name).toBe('walk up'); expect(decide(MIND, { ...sees, coming: .1, quick: true }, () => .1).name).toBe('cover up'); expect(decide(MIND, { ...sees, down: true }, () => .5).name).toBe('step back'); expect(decide(MIND, { ...sees, far: .8, crowded: .6 }, () => .2).name).toBe('push him off'); expect(decide(MIND, sees, () => .3).presses).toHaveLength(2);
});
