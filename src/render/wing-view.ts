import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { COLOR } from './palette';
import type { Shapes } from './shapes';

const mid = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** The cloth of the wingsuit: from each arm to the side of the body and the thigh, and between the legs. The edges flutter. */
export function wingView(S: Shapes) {
  const near = S.patch(COLOR.wing, .8, 6), far = S.patch(COLOR.wingFar, 2.9, 6), tail = S.patch(COLOR.wingFar, 2.75, 4);
  let t = 0;
  return {
    draw(p: Pose, /** 0 folded, 1 spread. */ open: number, speed: number, dt: number) {
      t += dt; for (const m of [near, far, tail]) m.show(open > .02); if (open <= .02) return;
      const flutter = (n: number) => Math.sin(t * 31 + n * 2.1) * .018 * Math.min(1.5, speed / 12);
      [near, far].forEach((m, i) => {
        const s = p.shoulders[i], hip = mid(p.hips[i], p.knees[i], .55), body = mid(s, p.pelvis, .5), tip = mid(body, p.hands[i], open), inner = mid(mid(tip, hip, .5), body, .22), w = flutter(i);
        m.set([body, s, mid(body, p.elbows[i], open), tip, { x: inner.x + w, y: inner.y - w }, hip]);
      });
      const [a, b] = p.ankles, e = mid(mid(a, b, .5), p.pelvis, .18), w = flutter(4); tail.set([p.pelvis, mid(p.pelvis, a, .35 + .65 * open), { x: e.x + w, y: e.y + w }, mid(p.pelvis, b, .35 + .65 * open)]);
    },
  };
}
/** Something to see the speed by where there is nothing else: small marks that hang still in the air. */
export function skyView(S: Shapes) {
  const ACROSS = 14, UP = 9, STEP = 3.2, marks = Array.from({ length: ACROSS * UP }, () => S.box(COLOR.joint, 6.5));
  return {
    draw(at: Vec, on: boolean, floor: (x: number) => number) {
      const cx = Math.round(at.x / STEP), cy = Math.round(at.y / STEP);
      marks.forEach((m, n) => {
        const i = cx + n % ACROSS - ACROSS / 2, j = cy + Math.floor(n / ACROSS) - (UP - 1) / 2, h = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1, x = (i + h * .8) * STEP, y = (j + (h * 7 % 1) * .8) * STEP;
        const show = on && y > floor(x) + 1.5; m.setEnabled(show); if (show) { m.position.x = x; m.position.y = y; m.scaling.set(.16 + h * .3, .035, 1); }
      });
    },
  };
}
