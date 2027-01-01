/** Somebody who can be seen in two ways: as simple shapes, or with a skin over them. Everybody from one wardrobe changes at once. */
import type { characterView } from '../../render/character-view';
import type { skinView } from '../../render/skin-view';
type View = ReturnType<typeof characterView>; type Worn = ReturnType<typeof skinView>;
export function wardrobe() {
  let real = true; const all: (() => void)[] = [];
  return {
    get worn() { return real; },
    wear(on: boolean) { real = on; for (const f of all) f(); },
    /** `make`: his skin, made when it is first needed; null: he has none. */
    dressed(plain: View, make: (() => Worn) | null): View {
      if (!make) return plain; let skin: Worn | null = null, shown = true;
      const show = (on: boolean) => { shown = on; if (real && on) skin ??= make(); plain.show(on && !real); skin?.show(on && real); }; all.push(() => show(shown));
      return { ...plain, show, draw(p, w) { if (real) skin ??= make(); plain.draw(p, w); if (real) skin?.draw(p, w); }, pale(k) { plain.pale(k); skin?.pale(k); }, squeeze(q) { plain.squeeze(q); skin?.squeeze(q); } };
    },
  };
}
