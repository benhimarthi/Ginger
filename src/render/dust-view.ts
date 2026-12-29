import { MOST, type Puff } from '../domain/dust';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Dust, just behind the ground, so that the ground cuts the clouds off level. Darker ones lie behind lighter ones. */
export function dustView(S: Shapes) {
  const set = (hex: string, z: number) => Array.from({ length: MOST }, () => S.circle(hex, z, .01)), light = set(COLOR.dust, 5.1), dark = set(COLOR.dustDark, 5.15);
  return {
    draw(puffs: readonly Puff[]) {
      for (const [list, mine] of [[light, puffs.filter(p => !p.dark)], [dark, puffs.filter(p => p.dark)]] as const) list.forEach((m, i) => {
        const p = mine[i], on = !!p && p.r > .002; m.setEnabled(on); if (on) { put(m, p.at); m.scaling.set(p.r, p.r, 1); }
      });
    },
  };
}
