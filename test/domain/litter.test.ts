import { expect, it } from 'vitest';
import { AK47, CARBINE, Gun, PISTOL, type Shot } from '../../src/domain/body/gun';
import { Flashes } from '../../src/domain/flash';
import { LIES, Litter } from '../../src/domain/litter';
import { Shots } from '../../src/domain/shots';

const DT = 1 / 120, seeded = () => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const held = (kind = PISTOL) => { const g = new Gun(kind); Object.assign(g.grip, { x: 0, y: 1.4 }); return g; };
const slope = (x: number) => x * .2;
it('an empty case flies out backwards, bounces, comes to rest on the ground along its slope, and is gone in the end', () => {
  for (const ground of [() => 0, slope]) for (const f of [1, -1] as const) {
    const l = new Litter(ground, seeded()), g = held(); l.watch(g, f); expect(l.cases).toHaveLength(0); g.since = 0; l.watch(g, f); expect(l.cases).toHaveLength(1); const [c] = l.cases; expect(c.go.x * f).toBeLessThan(0);
    let clinks = 0; for (let t = 0; t < 3; t += DT) { l.watch(g, f); l.step(DT); clinks += l.clinks.length; expect(c.at.y).toBeGreaterThan(ground(c.at.x) - .01); } expect(l.cases).toHaveLength(1); expect(clinks).toBeGreaterThan(0); expect(clinks).toBeLessThan(8); expect(c.still).toBe(true); expect(c.at.y).toBeCloseTo(ground(c.at.x) + c.r, 2); expect(Math.abs(Math.sin(c.a - Math.atan(ground === slope ? .2 : 0)))).toBeLessThan(.01);
    for (let t = 0; t < 19; t += DT) l.step(DT); expect(l.cases).toHaveLength(0);
  }
});
it('the carbine throws it out only once he pulls the bolt, and never twice', () => {
  const l = new Litter(() => 0, seeded()), g = held(CARBINE); l.watch(g, 1); g.since = 0; l.watch(g, 1); expect(l.cases).toHaveLength(0);
  g.since = 1; for (const again of [0, 1]) { for (let w = 0; w <= 1; w += .02) { g.working = w; l.watch(g, 1); } expect(l.cases, `pulled ${again + 1} times`).toHaveLength(1); }
});
it('loading drops the old magazine, once, and it lies flat', () => {
  for (const kind of [PISTOL, AK47]) { const l = new Litter(() => 0, seeded()), g = held(kind); g.rounds = 0; for (let t = 0; t < 2; t += DT) { g.loading = Math.min(.99, t / 2); l.watch(g, 1); l.step(DT); } expect(l.magazines).toHaveLength(1); const [m] = l.magazines; expect(m.still).toBe(true); expect(Math.abs(Math.sin(m.a + m.axis))).toBeLessThan(.01); }
});
it('bullets leave holes exactly on the surface, that face out of it, and sparks fly away from it', () => {
  const wall = 5, shot = (dir: { x: number; y: number }): Shot => ({ from: { x: 0, y: 1.5 }, dir, power: 1, speed: 110, range: 60, behind: 0 });
  for (const [dir, out] of [[{ x: 1, y: 0 }, { x: -1, y: 0 }], [{ x: Math.SQRT1_2, y: -Math.SQRT1_2 }, { x: 0, y: 1 }]]) {
    const shots = new Shots(p => p.y < 0 || p.x > wall), l = new Litter(() => 0, seeded()), f = new Flashes(seeded()); shots.add(shot(dir), 0); for (let k = 0; k < 20; k++) { shots.step(DT, () => null); l.marks(shots); for (const m of shots.marks) if (!m.age) f.strike(m.at, m.out!, m.dir!, m.power!); }
    expect(l.holes).toHaveLength(1); const [h] = l.holes; expect(h.out.x).toBeCloseTo(out.x, 1); expect(h.out.y).toBeCloseTo(out.y, 1); expect(out.x ? h.at.x : h.at.y).toBeCloseTo(out.x ? wall : 0, 1); expect(f.sparks.length).toBeGreaterThan(2); for (const s of f.sparks) expect(s.go.x * out.x + s.go.y * out.y).toBeGreaterThan(-.01);
  }
});
it('never more than there is room for', () => { const l = new Litter(() => 0, seeded()), g = held(AK47); for (let k = 0; k < 200; k++) { g.since = .5; l.watch(g, 1); g.since = 0; l.watch(g, 1); l.step(DT); } expect(l.cases.length).toBe(LIES.cases); });
