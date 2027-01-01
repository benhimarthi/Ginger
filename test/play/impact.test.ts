import { describe, expect, it } from 'vitest';
import { Impact, weight } from '../../src/app/play/impact';
import { IDLE } from '../../src/domain/pose';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';
import { LINES, SEEN, sign, ticks, type Outcome } from '../../src/render/ticks';

/** How long the game stands still after a blow, and how far the picture jolts, for a screen of 60 pictures a second. */
function felt(push: number, blocked = false) { const i = new Impact(), dt = 1 / 60; i.feel(push, 1, blocked); let lost = 0, far = 0; for (let k = 0; k < 60; k++) { lost += dt - i.pass(dt); far = Math.max(far, Math.hypot(i.jolt.x, i.jolt.y)); } return { lost, far, rest: Math.hypot(i.jolt.x, i.jolt.y) }; }

describe('a blow is felt by its weight', () => {
  it('the harder, the longer time stands still and the more the picture jolts', () => {
    const all = [28, 52, 81, 120, 147].map(p => felt(p)); for (let k = 1; k < all.length; k++) { expect(all[k].lost).toBeGreaterThan(all[k - 1].lost); expect(all[k].far).toBeGreaterThan(all[k - 1].far); }
    expect(all[0].lost).toBeLessThan(.04); expect(all[0].far).toBeLessThan(.003); expect(all[4].lost).toBeGreaterThan(.11); expect(all[4].lost).toBeLessThan(.16); expect(all[4].far).toBeLessThan(.11);
    for (const a of all) expect(a.rest).toBeLessThan(.002);
  });
  it('less on a guard, and not at all for a touch', () => { expect(felt(120, true).lost).toBeLessThan(felt(120).lost); expect(felt(10).lost).toBe(0); expect(weight(400)).toBe(1); });
  it('no time is lost without a blow', () => { const i = new Impact(); expect(i.pass(.016)).toBe(.016); expect(i.jolt).toEqual({ x: 0, y: 0 }); });
});

describe('the simple version', () => {
  it('time does not stop and the picture stays still, however hard the blow', () => { const i = new Impact(); i.choose(true); i.feel(147, 1); expect(i.pass(.016)).toBe(.016); expect(i.jolt).toEqual({ x: 0, y: 0 }); i.choose(false); i.feel(147, 1); expect(i.pass(.016)).toBeLessThan(.002); });
  it('a fight leaves marks where the blows land and nothing else; changing over leaves nothing of the other behind', () => {
    const go = (simple: boolean) => {
      const p = new Puppet(() => 0, 0), q = new Puppet(() => 0, .95), f = new Fight(() => false, [p, q], [{ x: .95, way: -1 }], [null]), i = new Impact(); p.brain.place(0, 1, .95); q.brain.place(.95, -1, .95); i.choose(simple); let marks = 0, rest = 0, pale = 0, stirs = 0;
      for (let k = 0; k < 480; k++) { Object.assign(q.brain.input, IDLE); q.brain.fists.since = 0; p.brain.input.kick = k % 90 === 60; f.look(); p.step(1 / 120); q.step(1 / 120); f.step(1 / 120); i.step(1 / 120, f, () => 0, () => { stirs++; }); marks = Math.max(marks, i.marks.length + i.signs.length); rest += i.chips.length + i.dashes.length + i.strokes.length + i.slams.length; pale = Math.max(pale, i.pale(q), i.squeeze(q).trunk, i.squeeze(q).head); }
      return { i, marks, rest, pale, stirs };
    }; const full = go(false), plain = go(true); expect(full.marks).toBeGreaterThan(0); expect(full.rest).toBeGreaterThan(0); expect(full.pale).toBeGreaterThan(0);
    expect(plain.marks).toBeGreaterThan(0); expect([plain.rest, plain.pale, plain.stirs]).toEqual([0, 0, 0]); full.i.choose(true); expect([full.i.marks, full.i.signs, full.i.chips, full.i.dashes, full.i.strokes, full.i.slams].flat()).toEqual([]);
  });
  it('the short lines spring outwards, get shorter, and are gone after .16 s', () => { const far = (age: number) => ticks({ x: 2, y: 1 }, age).map(t => [Math.hypot(t.a.x - 2, t.a.y - 1), Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y)]), a = far(0), b = far(.1); expect(a).toHaveLength(7); a.forEach(([r, l], i) => { expect(b[i][0]).toBeGreaterThan(r); expect(b[i][1]).toBeLessThan(l); }); expect(far(.16)).toEqual([]); });
  const ends = (gap: number, act: (b: Puppet['brain']['input'], k: number, q: Puppet) => void, his: (b: Puppet['brain']['input'], k: number, p: Puppet) => void = () => {}) => {
    const p = new Puppet(() => 0, 0), q = new Puppet(() => 0, gap), f = new Fight(() => false, [p, q], [{ x: gap, way: -1 }], [null]), i = new Impact(), seen: Outcome[] = []; p.brain.place(0, 1, .95); q.brain.place(gap, -1, .95); i.choose(true);
    for (let k = 0; k < 260; k++) { Object.assign(p.brain.input, IDLE); Object.assign(q.brain.input, IDLE); act(p.brain.input, k, q); his(q.brain.input, k, p); f.look(); p.step(1 / 120); q.step(1 / 120); f.step(1 / 120); i.step(1 / 120, f); for (const s of i.signs) if (!s.age) seen.push(s.what); } return seen;
  }, jab = (b: { strike: boolean }, k: number) => { b.strike = k === 90; };
  it('one that gets through, one on his guard, and one that falls short each have their own sign', () => {
    { const seen: Outcome[] = ends(.95, (b, k, q) => { jab(b, k); q.brain.fists.since = 0; }); expect(seen).toEqual(['hit']); } expect(ends(.95, jab, b => { b.guard = true; })).toEqual(['block']); expect(ends(2.4, jab)).toEqual(['miss']); expect(ends(9, jab)).toEqual([]);
  });
  it('whoever slips away in time leaves his own sign, and the blow counts as a miss; knocked aside it is a parry', () => {
    const late = (does: (f: Puppet['brain']['fists']) => void) => { let done = false; return ends(.95, (b, k, q) => { jab(b, k); const { fists } = q.brain; fists.since = 1; if (k === 100 && !done) { done = true; does(fists); } }); };
    expect(late(f => f.dodge('back'))).toEqual(['dodge', 'miss']); expect(late(f => f.parry(true))).toEqual(['parry']);
  });
  it('no two signs look the same, none has too many lines, and each is gone after its time', () => {
    const all = Object.keys(SEEN) as Outcome[], look = all.map(w => sign(w, { x: 0, y: 0 }, .05, 1, .5)); expect(new Set(look.map(l => JSON.stringify(l))).size).toBe(all.length); for (const [i, w] of all.entries()) { expect(look[i].length).toBeGreaterThan(0); expect(look[i].length).toBeLessThanOrEqual(LINES); expect(sign(w, { x: 0, y: 0 }, SEEN[w], 1, .5)).toEqual([]); }
  });
});
