import { left, LIES, type Bit, type Litter } from '../domain/litter';
import { COLOR } from './palette';
import { magazineOf } from './gun-view';
import { put, type Flat, type Shapes } from './shapes';

/** Along the edge of a hole. */
const EDGE = 6;
/** Empty cases, dropped magazines and bullet holes. */
export function litterView(S: Shapes) {
  const brass = S.bars(COLOR.brass, .37, LIES.cases), red = S.bars(COLOR.accent, .36, LIES.cases), pits = S.ribbons(COLOR.ink, 4.62, LIES.holes, EDGE);
  const kinds: Record<string, Flat[]> = {}; for (const name of ['Pistol', 'AK-47']) kinds[name] = Array.from({ length: LIES.magazines }, () => { const m = magazineOf(S, name)!; m.setEnabled(false); return m; });
  const bar = (b: Bit, from: number, to: number) => { const { long, thick } = b.case!, k = left(b), c = Math.cos(b.a) * b.way * long * k, s = Math.sin(b.a) * b.way * long * k, at = (u: number) => ({ x: b.at.x + c * u, y: b.at.y + s * u }); return { a: at(from), b: at(to), w: thick * k }; };
  let holes = -1, last: unknown = null;
  return {
    draw(l: Litter) {
      const shells = l.cases.filter(b => b.case!.shell); brass.show(l.cases.length > 0); if (l.cases.length) brass.set(l.cases.map(b => bar(b, -.5, b.case!.shell ? -.15 : .5))); red.show(shells.length > 0); if (shells.length) red.set(shells.map(b => bar(b, -.15, .5)));
      for (const [name, pool] of Object.entries(kinds)) { const mine = l.magazines.filter(b => b.magazine === name); pool.forEach((m, i) => { const b = mine[i]; m.setEnabled(!!b); if (b) { const k = left(b); put(m, b.at, b.a); m.scaling.set(b.way * k, k, 1); } }); }
      if (l.holes.length === holes && l.holes.at(-1) === last) return; holes = l.holes.length; last = l.holes.at(-1);
      pits.set(l.holes.map(({ at, out, r }) => Array.from({ length: EDGE * 2 }, (_, i) => { const w = (i >> 1) / (EDGE - 1) * Math.PI, along = Math.cos(w) * r, deep = i % 2 ? Math.sin(w) * r * 1.15 : -.006; return { x: at.x - out.y * along - out.x * deep, y: at.y + out.x * along - out.y * deep }; })));
    },
  };
}
