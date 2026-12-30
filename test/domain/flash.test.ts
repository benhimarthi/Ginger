import { expect, it } from 'vitest';
import { AK47, CARBINE, PISTOL, RPG, SHOTGUN } from '../../src/domain/body/gun';
import { HEAVY } from '../../src/domain/body/heavy';
import { CORNERS, FLASHES, Flashes, outline } from '../../src/domain/flash';

const GUNS = [PISTOL, CARBINE, SHOTGUN, AK47, RPG, HEAVY], DT = 1 / 120, seeded = () => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; };
it.each(GUNS.map(g => g.name))('%s: fire, sparks and smoke leave the muzzle forwards, the fire goes first and everything is gone soon', name => {
  for (const way of [1, -1]) {
    const f = new Flashes(seeded()); f.add(name, { x: 3, y: 1.4 }, { x: way, y: 0 }); expect(f.flames.length).toBeGreaterThan(0); expect(f.sparks.length).toBeGreaterThan(0); expect(f.clouds.length).toBeGreaterThan(0);
    f.step(DT * 2); const main = outline(f.flames.at(-1)!); expect(main).toHaveLength(CORNERS * 2); for (const p of main) { expect((p.x - 3) * way).toBeGreaterThan(-.01); expect(Math.abs(p.y - 1.4)).toBeLessThan(FLASHES[name].wide * 1.6); }
    let fire = 0, all = 0; for (let t = 0; t < 3; t += DT) { f.step(DT); if (f.flames.length) fire = t; if (f.clouds.length + f.sparks.length) all = t; } expect(fire).toBeLessThan(.13); expect(all).toBeGreaterThan(fire); expect(all).toBeLessThan(2);
  }
});
it('the bigger the gun the bigger the fire, and only the automatic ones have flames at the sides', () => { expect(FLASHES.Pistol.long).toBeLessThan(FLASHES['AK-47'].long); expect(FLASHES['AK-47'].long).toBeLessThan(FLASHES['Machine gun'].long); expect(Math.max(...Object.values(FLASHES).filter(q => q !== FLASHES.RPG).map(q => q.wide))).toBe(FLASHES.Shotgun.wide); expect(Object.keys(FLASHES).filter(n => FLASHES[n].sides)).toEqual(['AK-47', 'Machine gun']); });
it('it goes along with a running shooter, and holding the trigger never piles up', () => {
  const f = new Flashes(seeded()); f.add('Pistol', { x: 0, y: 1 }, { x: 1, y: 0 }, { x: 6, y: 0 }); f.step(.03); expect(f.flames[0].at.x).toBeCloseTo(.18, 2);
  let most = 0; for (let k = 0; k < 1200; k++) { if (k % 12 === 0) f.add('AK-47', { x: 0, y: 1 }, { x: 1, y: 0 }); f.step(DT); most = Math.max(most, f.flames.length + f.sparks.length + f.clouds.length); } expect(most).toBeLessThan(60);
});
it('it lights up what is around it, for a moment, and stays on a muzzle that kicks up', () => {
  const f = new Flashes(seeded()), at = { x: 0, y: 1 }; f.add('Shotgun', at, { x: 1, y: 0 }, undefined, () => at); expect(f.lights).toHaveLength(1); const [l] = f.lights; expect(l.power).toBe(1); expect(l.reach).toBeGreaterThan(1.4);
  at.y = 1.1; f.step(DT); expect(f.flames.at(-1)!.at.y).toBe(1.1); let was = 1; for (let t = 0; t < .25; t += DT) { f.step(DT); const now = f.lights[0]?.power ?? 0; expect(now).toBeLessThanOrEqual(was); was = now; } expect(was).toBe(0);
  for (let k = 0; k < 40; k++) f.add('AK-47', at, { x: 1, y: 0 }); expect(f.lights.length).toBeLessThan(5);
});
