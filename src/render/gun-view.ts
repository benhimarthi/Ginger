import { LEVER, type Firearm, type Gun } from '../domain/body/gun';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import type { Shots } from '../domain/shots';
import { COLOR } from './palette';
import { put, span, type Shapes } from './shapes';

type Part = { hex: string; z: number; a: Vec; b: Vec; w: number; /** Runs back with the shot. */ runs?: number; /** Swings down with the lever. */ lever?: boolean };
const v = (x: number, y: number): Vec => ({ x, y });
/** What each looks like, from the hand: along the barrel and above it. */
const LOOKS: Record<string, Part[]> = {
  Pistol: [{ hex: COLOR.gun, z: .42, a: v(-.045, .055), b: v(.2, .055), w: .05, runs: .05 }, { hex: COLOR.ink, z: .44, a: v(-.012, .04), b: v(-.045, -.065), w: .045 }],
  Carbine: [
    { hex: COLOR.wood, z: .44, a: v(-.25, -.012), b: v(-.06, .03), w: .056 }, { hex: COLOR.ink, z: .43, a: v(-.25, .025), b: v(-.25, -.05), w: .016 }, { hex: COLOR.wood, z: .44, a: v(-.1, .024), b: v(-.0, .02), w: .04 }, // the stock and its neck
    { hex: COLOR.gun, z: .42, a: v(-.035, .04), b: v(.15, .04), w: .07 }, { hex: COLOR.ink, z: .4, a: v(.03, .062), b: v(.1, .062), w: .016, runs: .06 }, // the receiver and its bolt
    { hex: COLOR.wood, z: .43, a: v(.15, .03), b: v(.35, .03), w: .048 }, { hex: COLOR.gun, z: .42, a: v(.15, .052), b: v(.5, .052), w: .022 }, { hex: COLOR.ink, z: .44, a: v(.35, .028), b: v(.45, .028), w: .018 }, { hex: COLOR.ink, z: .43, a: v(.485, .055), b: v(.485, .08), w: .012 },
    ...([[.1, .008, .055, -.035], [.055, -.035, -.04, -.052], [-.04, -.052, -.062, -.018], [-.062, -.018, .03, .004]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .012, lever: true })), // the loop his fingers are in
  ],
};
/** One firearm: in his hands, or where he wears it. */
export function gunView(S: Shapes, kind: Firearm) {
  const parts = LOOKS[kind.name].map(q => ({ ...q, m: S.box(q.hex, q.z) })), flash = [S.triangle(COLOR.info, .4), S.triangle(COLOR.white, .38)], dots = Array.from({ length: 16 }, () => S.circle(COLOR.ink, 1.6, .03)), shell = S.box(COLOR.info, .36), big = Math.sqrt(kind.power);
  let from: Vec | null = null, v: Vec = { x: 0, y: 0 }, spin = 0, last = 9, flown = 9;
  return {
    /** `limp`: it hangs from a hand without strength; `to`: he is taking aim at this distance. */
    draw(p: Pose, gun: Gun, one: number, limp: boolean, to: number | null, on: boolean, dt: number) {
      const f = p.facing, hand = p.hands[one], fore = p.elbows[one], { muzzle: MUZZLE } = kind, held = gun.drawn && gun.out > .2, worn = gun.stowed(p), a = held ? limp ? Math.atan2(hand.y - fore.y, (hand.x - fore.x) * f) : gun.tilt : worn.tilt, off = held && !limp ? gun.swung(f) : { x: 0, y: 0 }, at = held ? { x: hand.x - off.x, y: hand.y - off.y } : worn.at, c = Math.cos(a), s = Math.sin(a), q = (x: number, y: number): Vec => ({ x: at.x + (x * c - y * s) * f, y: at.y + x * s + y * c });
      const back = !held ? 0 : kind.lever ? gun.open : Math.max(0, 1 - gun.since / .09), t = LEVER.turn * (held ? gun.open : 0), swing = (p: Vec): Vec => { const x = p.x - LEVER.x, y = p.y - LEVER.y; return { x: LEVER.x + x * Math.cos(t) - y * Math.sin(t), y: LEVER.y + x * Math.sin(t) + y * Math.cos(t) }; };
      for (const o of parts) { o.m.setEnabled(on); if (!on) continue; const r = (o.runs ?? 0) * back, [a, b] = o.lever ? [swing(o.a), swing(o.b)] : [o.a, o.b]; span(o.m, q(a.x - r, a.y), q(b.x - r, b.y), o.w); o.m.position.z = o.z + (held || kind.worn === 'thigh' ? 0 : 2.6); } // on his back, behind him
      const shot = on && held && gun.since < .045; flash.forEach((m, i) => { m.setEnabled(shot); if (shot) { const l = (i ? .1 : .19) * big; put(m, q(MUZZLE.out + l / 2.2, MUZZLE.up), f > 0 ? a : Math.PI - a); m.scaling.set(l, (i ? .05 : .1) * big, 1); } });
      const out = kind.lever ? gun.working !== null && gun.working > .4 ? 0 : 1 : gun.since; flown += dt; // the empty case: thrown out by the shot, or by the lever
      if (out < last && on) { flown = 0; from = q(.03, .08); v = { x: -f * 1.6, y: 2.6 }; spin = 0; } last = out;
      if (from) { v.y -= 10 * dt; from = { x: from.x + v.x * dt, y: from.y + v.y * dt }; spin += dt * 25; put(shell, from, spin); shell.scaling.set(.035 * big, .016, 1); if (flown > .55) from = null; } shell.setEnabled(!!from);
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
