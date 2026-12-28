import type { Vec } from '../domain/math';
import type { Handle } from '../domain/pose';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

export const HANDLES: Handle[] = ['hand0', 'hand1', 'head', 'chest', 'pelvis', 'foot0', 'foot1'];

/** The red dots you can drag. */
export function handlesView(S: Shapes) {
  const rings = HANDLES.map(h => ({ h, rim: S.circle(COLOR.white, -.1, .036), dot: S.circle(COLOR.accent, -.2, .026) }));
  return {
    draw(show: boolean, where: (h: Handle) => Vec, active: Handle | null) {
      for (const { h, rim, dot } of rings) {
        rim.setEnabled(show); dot.setEnabled(show);
        const q = where(h), big = active === h ? 1.5 : 1;
        put(rim, q); put(dot, q);
        rim.scaling.set(.036 * big, .036 * big, 1); dot.scaling.set(.026 * big, .026 * big, 1);
      }
    },
  };
}
