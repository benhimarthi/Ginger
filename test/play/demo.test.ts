import { expect, it } from 'vitest';
import { Demo } from '../../src/app/play/demo';
import { BLADES } from '../../src/domain/combat/blades';
import { FISTS } from '../../src/domain/combat/style';
it.each([null, ...BLADES].flatMap(b => (b?.style ?? FISTS).combos.map(c => [c.name, c, b] as const)))('the film of %s shows all of it', (_, c, blade) => {
  const d = new Demo(c, blade); for (let i = 0; i < 2000 && !d.done; i++) d.work(20);
  expect(d.done).toBe(true); expect(d.chain).toEqual(c.moves); expect(d.landed).toBeGreaterThanOrEqual(c.moves.length - 2); expect(d.stills.at(-1)!.nth).toBe(c.moves.length); expect(d.stills.length).toBeLessThan(270);
});
it.each([null, ...BLADES].flatMap(b => (b?.style ?? FISTS).one!.map(c => [b?.name ?? 'bare hands', c.name, c, b] as const)))('the film of %s, %s: the same button all the way, and every move is the one it says', (_, __, c, blade) => { const d = new Demo(c, blade); for (let i = 0; i < 2000 && !d.done; i++) d.work(20); expect(new Set(c.keys).size).toBe(1); expect(d.moves).toEqual(c.moves); expect(d.landed).toBeGreaterThanOrEqual(c.moves.length - 1); });
