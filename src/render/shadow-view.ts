import type { Pose } from '../domain/pose';
import { characterView } from './character-view';
import { COLOR } from './palette';
import type { Shapes } from './shapes';

/** Seconds between two shadows of a dash, and of a body turning over, which covers less ground; and until one is gone. */
const EVERY = .032, TURNING = .06, LIFE = .42, MOST = 9;
/** The same for just a few, which start out paler. */
const SPARSE = .1, FAINT = .14;

/** What a very fast move leaves behind: still figures of the body where it just was, growing paler until they are gone. */
export function shadowView(S: Shapes) {
  const figures = Array.from({ length: MOST }, (_, i) => ({ view: characterView(S, { hex: COLOR.shadows[0], z: 4 + i * .05 }), age: LIFE }));
  let next = 0, wait = 0;
  figures.forEach(g => g.view.show(false));
  return {
    draw(pose: Pose, fast: boolean, turning: boolean, dt: number, /** Only a hint of speed. */ few = false) {
      for (const g of figures) {
        if (g.age >= LIFE) continue;
        g.age += dt; g.view.show(g.age < LIFE);
        g.view.tint(COLOR.shadows[Math.min(COLOR.shadows.length - 1, Math.floor(g.age / LIFE * COLOR.shadows.length))]);
      }
      wait -= dt;
      if (!fast || wait > 0) return;
      const g = figures[next = (next + 1) % MOST]; g.age = few ? FAINT : 0; g.view.tint(COLOR.shadows[Math.floor(g.age / LIFE * COLOR.shadows.length)]); g.view.draw(pose); g.view.show(true); wait = few ? SPARSE : turning ? TURNING : EVERY;
    },
  };
}
