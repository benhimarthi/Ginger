/** Somebody who can be seen in two ways: as simple shapes, or as a realistic person over them. Every one of them changes at once. */
import type { characterView } from '../../render/character-view';
import type { skinView } from '../../render/skin-view';
type View = ReturnType<typeof characterView>; type Worn = ReturnType<typeof skinView>;
let real = true; const all: (() => void)[] = [];
export const wear = (on: boolean) => { real = on; for (const f of all) f(); };
/** `make`: his skin, made when it is first needed; null: he has none. */
export function dressed(plain: View, make: (() => Worn) | null): View {
  if (!make) return plain; let skin: Worn | null = null, shown = true;
  const show = (on: boolean) => { shown = on; if (real && on) skin ??= make(); plain.show(on && !real); skin?.show(on && real); }; all.push(() => show(shown));
  return { ...plain, show, draw(p, w) { if (real) skin ??= make(); plain.draw(p, w); skin?.draw(p, w); }, pale(k) { plain.pale(k); skin?.pale(k); }, squeeze(q) { plain.squeeze(q); skin?.squeeze(q); } };
}
