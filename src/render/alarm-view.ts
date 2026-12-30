import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, type Shapes } from './shapes';

/** How long it stays after the last sign of it, s; and how long it takes to jump up at each step. */
const STAYS = .1, POPS = .12;
/** An exclamation mark over whoever gathers for a big one: a triangle on its point and a dot. Grey: he can still be stopped; orange: not any more; red and big: here it comes. */
export function alarmView(S: Shapes) {
  const marks = [COLOR.steel, COLOR.flame, COLOR.accent].map((hex, i) => ({ rim: [S.triangle(COLOR.white, -2.3 - i * .1), S.circle(COLOR.white, -2.3 - i * .1, 1)], ink: [S.triangle(hex, -2.33 - i * .1), S.circle(hex, -2.33 - i * .1, 1)] }));
  let shown = 0, since = 9, age = 9;
  return {
    draw(level: 0 | 1 | 2 | 3, head: Vec, dt: number, calm = false) {
      since = level ? 0 : since + dt; if (level && level !== shown) { shown = level; age = 0; } if (since > STAYS) shown = 0; age += dt;
      const pop = calm ? 1 : 1 + .7 * Math.max(0, 1 - age / POPS), k = [0, 1.2, 1.5, 2.2][shown] * pop, y = head.y + .84 + .1 * k;
      marks.forEach(({ rim, ink }, i) => { const on = shown === i + 1; for (const m of [...rim, ...ink]) m.setEnabled(on); if (!on) return;
        for (const [set, more] of [[rim, .045], [ink, 0]] as const) { put(set[0], { x: head.x, y: y + .1 * k }, -Math.PI / 2); set[0].scaling.set(.15 * k + more, .085 * k + more, 1); put(set[1], { x: head.x, y: y - .13 * k }); const r = .042 * k + more * .6; set[1].scaling.set(r, r, 1); } });
    },
  };
}
