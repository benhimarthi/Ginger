import { MOST_SHARDS, type Shard } from '../domain/shards';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** How deep the foot of a spike stands in the ground, as a share of its length: the ground hides the slanted edge. */
const DEEP = .12;

/** Spikes are triangles standing just behind the ground, streaks thin bars in front of it. */
export function shardView(S: Shapes) {
  const make = <T>(f: () => T) => Array.from({ length: MOST_SHARDS }, f), spikes = make(() => S.triangle(COLOR.dust, 5.18)), streaks = make(() => S.box(COLOR.info, 4.4));
  return {
    draw(list: readonly Shard[]) {
      const [a, b] = (['spike', 'streak'] as const).map(k => list.filter(s => s.kind === k && s.length > .004));
      spikes.forEach((m, i) => {
        const s = a[i]; m.setEnabled(!!s); if (!s) return;
        S.tint(m, s.dark ? COLOR.dustDark : COLOR.dust); const long = s.length * (1 + DEEP), mid = long / 3 - s.length * DEEP;
        m.position.z = s.dark ? 5.22 : 5.18; put(m, { x: s.at.x + Math.cos(s.angle) * mid, y: s.at.y + Math.sin(s.angle) * mid }, s.angle); m.scaling.set(long / 1.5, s.width / Math.sqrt(3), 1);
      });
      streaks.forEach((m, i) => {
        const s = b[i]; m.setEnabled(!!s); if (!s) return;
        S.tint(m, s.dark ? COLOR.accent : COLOR.info); put(m, { x: s.at.x + Math.cos(s.angle) * s.length / 2, y: s.at.y + Math.sin(s.angle) * s.length / 2 }, s.angle); m.scaling.set(s.length, s.width, 1);
      });
    },
  };
}
