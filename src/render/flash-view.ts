import { CORNERS, MOST, outline, type Flashes } from '../domain/flash';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** Muzzle flashes: every flame in three colours, from orange outside to white inside, sparks as short lines, smoke as round clouds with a darker rim. */
export function flashView(S: Shapes) {
  const LAYERS = [[COLOR.flame, .3, 1, 1], [COLOR.info, .29, .9, .78], [COLOR.cream, .28, .74, .54]] as const, fires = LAYERS.map(([hex, z]) => S.ribbons(hex, z, MOST.flames, CORNERS)), sparks = S.bars(COLOR.flame, .27, MOST.sparks), rim = S.puffs(COLOR.mark, .35, MOST.clouds), inside = S.puffs(COLOR.earth, .34, MOST.clouds);
  const halos = Array.from({ length: MOST.lights }, (_, i) => S.halo(COLOR.glow, 6.8 - i * .01)); // the air around the muzzle: the last shot in front
  return {
    draw({ flames, sparks: flying, clouds, lights }: Flashes) {
      S.light(lights.map(l => ({ ...l, reach: l.reach * 1.45 }))); halos.forEach((m, i) => { const l = lights[i]; m.setEnabled(!!l); if (!l) return; put(m, l.at); m.scaling.set(l.reach, l.reach, 1); m.power = .62 * l.power; });
      fires.forEach((m, i) => m.set(flames.map(f => outline(f, LAYERS[i][2], LAYERS[i][3]))));
      sparks.show(flying.length > 0); if (flying.length) sparks.set(flying.map(({ at, go, t, lasts }) => ({ a: { x: at.x - go.x * Math.min(t, .02), y: at.y - go.y * Math.min(t, .02) }, b: at, w: .014 * (1 - .6 * t / lasts) })));
      const now = clouds.filter(c => c.t > 0).map(({ at, r, t, lasts }) => { const u = t / lasts; return { at, r: r * (.55 + 1.1 * Math.min(1, u * 2.5)) * (1 - u ** 3) }; });
      rim.set(now); inside.set(now.map(c => ({ at: c.at, r: Math.max(0, c.r - .007) * .93 })));
    },
  };
}
