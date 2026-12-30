import { expect, it } from 'vitest';
import { ATTACHMENTS, BIG, BRAKE, CHOKE, fitted, FOREGRIP, LASER, SCOPE, SILENCER } from '../../src/domain/body/attachments';
import { AK47, CARBINE, Gun, PISTOL, RPG, SHOTGUN } from '../../src/domain/body/gun';
import { Litter } from '../../src/domain/litter';

const GUNS = [PISTOL, CARBINE, SHOTGUN, AK47, RPG];
it('every one fits some gun, changes it, and leaves the bare one as it was', () => {
  for (const a of ATTACHMENTS) { const fits = GUNS.filter(k => a.fits.includes(k.name)); expect(fits.length, a.name).toBe(a.fits.length); for (const k of fits) { const was = JSON.stringify(k); expect(JSON.stringify(a.on(k))).not.toBe(was); expect(JSON.stringify(k)).toBe(was); } }
});
it('one thing in a slot at a time; the same again takes it off; what does not fit stays off', () => {
  const g = new Gun(AK47, [LASER]); g.attach(SILENCER); expect(g.on).toEqual([LASER, SILENCER]); expect(g.kind.quiet).toBe(true); expect(g.kind.power).toBeLessThan(AK47.power);
  g.attach(BRAKE); expect(g.on).toEqual([LASER, BRAKE]); expect(g.kind.quiet).toBeUndefined(); expect(g.kind.kick).toBeLessThan(AK47.kick); g.attach(BRAKE); g.attach(LASER); expect(g.kind).toEqual(AK47); g.attach(CHOKE); expect(g.on).toEqual([]);
});
it('they add up, in whatever order they are put on', () => { const all = [SILENCER, SCOPE, LASER, FOREGRIP, BIG], a = fitted(AK47, all), b = fitted(AK47, [...all].reverse()); expect(a).toEqual(b); expect(a).toMatchObject({ quiet: true, laser: true, scope: 24, rounds: 45 }); expect(a.spread).toBeLessThan(AK47.spread); });
it('a big magazine holds more, and taking it off leaves no more than fit', () => { const g = new Gun(PISTOL); g.attach(BIG); expect(g.rounds).toBe(18); g.rounds = 15; g.attach(BIG); expect(g.rounds).toBe(12); g.rounds = 4; g.attach(BIG); expect(g.rounds).toBe(4); });
it('the big magazine is the one that drops', () => { const l = new Litter(() => 0), g = new Gun(AK47, [BIG]); g.loading = .05; l.watch(g, 1); g.loading = .2; l.watch(g, 1); expect(l.magazines[0].magazine).toBe('AK-47+'); });
