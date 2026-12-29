import { Gun } from '../domain/body/gun';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import type { Shots } from '../domain/shots';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

/** The pistol: a slide that runs back, a barrel and a grip; in the hand, or in the holster on the thigh. */
export function gunView(S: Shapes) {
  const slide = S.box(COLOR.gun, .42), grip = S.box(COLOR.ink, .44), flash = [S.triangle(COLOR.info, .4), S.triangle(COLOR.white, .38)], dots = Array.from({ length: 16 }, () => S.circle(COLOR.ink, 1.6, .03)), shell = S.box(COLOR.info, .36);
  let from: Vec | null = null, v: Vec = { x: 0, y: 0 }, spin = 0, last = 9;
  return {
    /** `limp`: it hangs from a hand without strength; `to`: he is taking aim at this distance. */
    draw(p: Pose, gun: Gun, one: number, limp: boolean, to: number | null, on: boolean, dt: number) {
      const f = p.facing, hand = p.hands[one], fore = p.elbows[one], { muzzle: MUZZLE } = gun.kind, held = gun.drawn && gun.out > .2, a = held ? limp ? Math.atan2(hand.y - fore.y, (hand.x - fore.x) * f) : gun.tilt : Math.atan2(p.knees[0].y - p.hips[0].y, (p.knees[0].x - p.hips[0].x) * f), at = held ? hand : Gun.holster(p), c = Math.cos(a), s = Math.sin(a), q = (x: number, y: number): Vec => ({ x: at.x + (x * c - y * s) * f, y: at.y + x * s + y * c });
      slide.setEnabled(on); grip.setEnabled(on); const back = held ? .05 * Math.max(0, 1 - gun.since / .09) : 0;
      span(slide, q(-.045 - back, MUZZLE.up), q(MUZZLE.out - back, MUZZLE.up), .05); span(grip, q(-.012, .04), q(-.045, -.065), .045);
      const shot = on && held && gun.since < .045; flash.forEach((m, i) => { m.setEnabled(shot); if (shot) { const l = i ? .1 : .19; put(m, q(MUZZLE.out + l / 2.2, MUZZLE.up), f > 0 ? a : Math.PI - a); m.scaling.set(l, i ? .05 : .1, 1); } });
      if (gun.since < last && on) { from = q(.03, .08); v = { x: -f * 1.6, y: 2.6 }; spin = 0; } last = gun.since;
      if (from) { v.y -= 10 * dt; from = { x: from.x + v.x * dt, y: from.y + v.y * dt }; spin += dt * 25; put(shell, from, spin); shell.scaling.set(.035, .016, 1); if (gun.since > .55) from = null; } shell.setEnabled(!!from);
      const m = q(MUZZLE.out, MUZZLE.up); dots.forEach((d, i) => { const u = .5 + i * .55, show = on && held && to !== null && gun.out >= 1 && u < to; d.setEnabled(show); if (show) put(d, { x: m.x + c * f * u, y: m.y + s * u }); });
    },
  };
}
/** The bullets, each with a streak behind it, and a puff where they end. */
export function shotsView(S: Shapes) {
  const streaks = Array.from({ length: 12 }, () => S.box(COLOR.info, .3)), hits = Array.from({ length: 10 }, () => S.circle(COLOR.white, .3, 1)), rims = hits.map(() => S.circle(COLOR.white, .32, 1));
  return {
    draw(shots: Shots) {
      streaks.forEach((m, i) => { const b = shots.list[i]; m.setEnabled(!!b); if (b) { const l = Math.min(.9, b.gone); span(m, { x: b.at.x - b.dir.x * l, y: b.at.y - b.dir.y * l }, b.at, .03); } });
      hits.forEach((m, i) => { const h = shots.marks[i]; m.setEnabled(!!h); rims[i].setEnabled(!!h); if (!h) return; const k = h.age / .25, r = (h.flesh ? .05 : .035) + .11 * k; S.tint(rims[i], h.flesh ? COLOR.accent : COLOR.dustDark); put(rims[i], h.at); rims[i].scaling.set(r, r, 1); put(m, h.at); m.scaling.set(r * k, r * k, 1); });
    },
  };
}
