import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { Line, put, type Shapes } from './shapes';

/** Grenades, blinking faster as the fuse runs out, and the ball and ring of an explosion. */
export function blastView(S: Shapes, most: number) {
  const nades = Array.from({ length: most }, () => ({ disc: S.circle(COLOR.ink, -.4, .08), light: S.circle(COLOR.accent, -.41, .035) }));
  const booms = Array.from({ length: most }, () => ({ fire: S.circle(COLOR.info, -.38, 1), core: S.circle(COLOR.accent, -.39, 1), ring: new Line(S, 48, -.37, COLOR.accent) }));
  return {
    draw(grenades: { at: Vec; fuse: number }[], blasts: { at: Vec; age: number; size: number }[]) {
      nades.forEach((m, i) => {
        const g = grenades[i]; m.disc.setEnabled(!!g); m.light.setEnabled(!!g && Math.sin(18 / (g.fuse + .25)) > 0);
        if (g) { put(m.disc, g.at); put(m.light, g.at); }
      });
      booms.forEach((m, i) => {
        const b = blasts[i], on = !!b && b.age < .22; m.fire.setEnabled(on); m.core.setEnabled(on); m.ring.show(!!b);
        if (!b) return;
        const r = .9 * b.size * Math.sin(Math.PI * Math.min(1, b.age / .22)) + .02;
        put(m.fire, b.at); m.fire.scaling.set(r, r, 1); put(m.core, b.at); m.core.scaling.set(r * .6, r * .6, 1);
        m.ring.arc(b.at, .2 + 5 * (1 - Math.exp(-b.age * 7)), 0, 2 * Math.PI);
      });
    },
  };
}
