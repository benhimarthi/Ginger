import type { Firearm, Gun } from '../domain/body/gun';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import type { Shots } from '../domain/shots';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

type Part = { hex: string; z: number; a: Vec; b: Vec; w: number; /** Runs back with the shot. */ runs?: number; magazine?: boolean };
const v = (x: number, y: number): Vec => ({ x, y });
/** What each looks like, from the hand: along the barrel and above it. */
const LOOKS: Record<string, Part[]> = {
  Pistol: [{ hex: COLOR.gun, z: .42, a: v(-.045, .055), b: v(.2, .055), w: .05, runs: .05 }, { hex: COLOR.ink, z: .44, a: v(-.012, .04), b: v(-.045, -.065), w: .045 }],
  Carbine: [
    { hex: COLOR.ink, z: .44, a: v(-.24, .012), b: v(-.07, .034), w: .036 }, { hex: COLOR.ink, z: .43, a: v(-.245, .055), b: v(-.245, -.055), w: .03 }, // the stock
    { hex: COLOR.gun, z: .42, a: v(-.08, .036), b: v(.16, .036), w: .068 }, { hex: COLOR.ink, z: .4, a: v(.03, .048), b: v(.09, .048), w: .016, runs: .05 }, // the receiver and its bolt
    { hex: COLOR.ink, z: .43, a: v(.16, .038), b: v(.37, .038), w: .05 }, { hex: COLOR.gun, z: .44, a: v(.36, .04), b: v(.5, .04), w: .02 }, { hex: COLOR.gun, z: .43, a: v(.35, .04), b: v(.35, .085), w: .014 },
    { hex: COLOR.ink, z: .44, a: v(-.012, .02), b: v(-.045, -.08), w: .038 }, { hex: COLOR.ink, z: .45, a: v(.085, .01), b: v(.115, -.13), w: .045, magazine: true },
  ],
};
/** One firearm: in his hands, or where he wears it. */
export function gunView(S: Shapes, kind: Firearm) {
  const parts = LOOKS[kind.name].map(q => ({ ...q, m: S.box(q.hex, q.z) })), flash = [S.triangle(COLOR.info, .4), S.triangle(COLOR.white, .38)], dots = Array.from({ length: 16 }, () => S.circle(COLOR.ink, 1.6, .03)), shell = S.box(COLOR.info, .36), big = Math.sqrt(kind.power);
  let from: Vec | null = null, v: Vec = { x: 0, y: 0 }, spin = 0, last = 9;
  return {
    /** `limp`: it hangs from a hand without strength; `to`: he is taking aim at this distance. */
    draw(p: Pose, gun: Gun, one: number, limp: boolean, to: number | null, on: boolean, dt: number) {
      const f = p.facing, hand = p.hands[one], fore = p.elbows[one], { muzzle: MUZZLE } = kind, held = gun.drawn && gun.out > .2, worn = gun.stowed(p), a = held ? limp ? Math.atan2(hand.y - fore.y, (hand.x - fore.x) * f) : gun.tilt : worn.tilt, at = held ? hand : worn.at, c = Math.cos(a), s = Math.sin(a), q = (x: number, y: number): Vec => ({ x: at.x + (x * c - y * s) * f, y: at.y + x * s + y * c });
      const back = held ? Math.max(0, 1 - gun.since / .09) : 0, l = gun.loading ?? 0;
      for (const o of parts) { const show = on && !(o.magazine && l > .1 && l < .73); o.m.setEnabled(show); if (!show) continue; const r = (o.runs ?? 0) * back; span(o.m, q(o.a.x - r, o.a.y), q(o.b.x - r, o.b.y), o.w); o.m.position.z = o.z + (held || kind.worn === 'thigh' ? 0 : 2.6); } // on his back, behind him
      const shot = on && held && gun.since < .045; flash.forEach((m, i) => { m.setEnabled(shot); if (shot) { const l = (i ? .1 : .19) * big; put(m, q(MUZZLE.out + l / 2.2, MUZZLE.up), f > 0 ? a : Math.PI - a); m.scaling.set(l, (i ? .05 : .1) * big, 1); } });
      if (gun.since < last && on) { from = q(.03, .08); v = { x: -f * 1.6, y: 2.6 }; spin = 0; } last = gun.since;
      if (from) { v.y -= 10 * dt; from = { x: from.x + v.x * dt, y: from.y + v.y * dt }; spin += dt * 25; put(shell, from, spin); shell.scaling.set(.035 * big, .016, 1); if (gun.since > .55) from = null; } shell.setEnabled(!!from);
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
