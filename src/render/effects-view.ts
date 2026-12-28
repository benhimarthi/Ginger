import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** Thrown balls, the punch arrow and the flash where a punch lands. */
export function effectsView(S: Shapes, maxBalls: number) {
  const balls = Array.from({ length: maxBalls }, () => ({ disc: S.circle(COLOR.accent, -.05, 1), mark: S.box(COLOR.white, -.06) }));
  const arrow = S.box(COLOR.accent, -.3), tip = S.triangle(COLOR.accent, -.3), flash = S.circle(COLOR.info, -.35, .1);
  let spark = 0;
  return {
    flash(at: Vec) { put(flash, at); spark = 1; },
    drawBalls(list: { at: Vec; angle: number; r: number }[]) {
      balls.forEach((m, i) => {
        const b = list[i];
        m.disc.setEnabled(!!b); m.mark.setEnabled(!!b);
        if (!b) return;
        put(m.disc, b.at); m.disc.scaling.set(b.r, b.r, 1);
        put(m.mark, b.at, b.angle); m.mark.scaling.set(b.r * 1.3, b.r * .16, 1);
      });
    },
    drawAim(aim: { from: Vec; to: Vec } | null, dt: number) {
      arrow.setEnabled(!!aim); tip.setEnabled(!!aim);
      if (aim) {
        span(arrow, aim.from, aim.to, .025);
        put(tip, aim.to, Math.atan2(aim.to.y - aim.from.y, aim.to.x - aim.from.x)); tip.scaling.set(.05, .05, 1);
      }
      spark = Math.max(0, spark - dt * 6);
      flash.setEnabled(spark > 0); flash.scaling.set(.05 + .12 * spark, .05 + .12 * spark, 1);
    },
  };
}
