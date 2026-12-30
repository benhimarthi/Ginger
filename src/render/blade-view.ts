import type { Blade, BladeName } from '../domain/combat/blades';
import { BLADES } from '../domain/combat/blades';
import type { Wield } from '../domain/body/wield';
import type { Pose } from '../domain/pose';
import { COLOR } from './palette';
import { v } from './gun-looks';
import { put, type Flat, type Shapes } from './shapes';

/** Drawn along the x axis from the hand in front, the point at +x. */
const LOOK: Record<BladeName, (S: Shapes, b: Blade, z: number) => Flat> = {
  Sword: (S, b, z) => S.piece([
    { hex: COLOR.wood, z, a: v(-b.tail, 0), b: v(.05, 0), w: .032 }, { hex: COLOR.ink, z: z - .01, a: v(.06, -.095), b: v(.06, .095), w: .03 },
  ], [{ at: v(-b.tail, 0), r: .028, z: z - .01, hex: COLOR.ink }], [{ z: z + .01, hex: COLOR.gun, pts: [v(.06, .026), v(b.long - .09, .02), v(b.long, 0), v(b.long - .09, -.02), v(.06, -.026)] }, { z, hex: COLOR.mark, pts: [v(.08, .008), v(b.long - .16, .005), v(b.long - .16, -.005), v(.08, -.008)] }]),
  Spear: (S, b, z) => S.piece([
    { hex: COLOR.wood, z, a: v(-b.tail, 0), b: v(b.long - .2, 0), w: .032 }, { hex: COLOR.accent, z: z - .01, a: v(b.long - .25, 0), b: v(b.long - .19, 0), w: .046 }, { hex: COLOR.ink, z: z - .01, a: v(-b.tail - .02, 0), b: v(-b.tail + .06, 0), w: .04 },
  ], [], [{ z: z - .02, hex: COLOR.gun, pts: [v(b.long - .2, .014), v(b.long - .13, .042), v(b.long, 0), v(b.long - .13, -.042), v(b.long - .2, -.014)] }]),
  Knife: (S, b, z) => S.piece([
    { hex: COLOR.ink, z, a: v(-b.tail, 0), b: v(.045, 0), w: .034 }, { hex: COLOR.ink, z: z - .01, a: v(.05, -.035), b: v(.05, .035), w: .016 },
  ], [], [{ z: z + .01, hex: COLOR.gun, pts: [v(.05, .02), v(b.long - .07, .02), v(b.long, -.012), v(.05, -.02)] }]),
};
/** Whatever one body has to fight with: in his hands, or where he wears it. `deep`: how far back he is drawn. */
export function bladeView(S: Shapes, deep = 0) {
  const z = (n: number) => (deep ? deep + n * .1 : n), looks = BLADES.map(b => ({ b, near: LOOK[b.name](S, b, z(.45)), far: LOOK[b.name](S, b, z(b.worn === 'thigh' ? 2.75 : 2.6)) }));
  return {
    draw(p: Pose, wield: Wield, limp: boolean, on: boolean) {
      const { blade, out, one } = wield, held = out > .5 || limp && out > 0;
      for (const { b, near, far } of looks) {
        const here = on && b === blade; near.setEnabled(here && held); far.setEnabled(here && !held); if (!here) continue;
        const m = held ? near : far, hand = p.hands[one], fore = p.elbows[one], f = p.facing, worn = wield.stowed(p), a = !held ? worn.turn : limp ? Math.atan2(hand.y - fore.y, (hand.x - fore.x) * f) + .6 : wield.turn, at = held ? limp ? hand : wield.along(hand, wield.slid, f) : worn.at;
        put(m, at, a * f); m.scaling.x = f;
      }
    },
  };
}
/** Those on their way, planted in something, or on the ground; the one he could take is ringed. */
export function flightView(S: Shapes) {
  const looks = Array.from({ length: 2 }, (_, i) => BLADES.map(b => ({ b, m: LOOK[b.name](S, b, i ? 1.2 : -.6) }))).flat();
  return { draw(list: readonly { blade: Blade; by: number; at: { x: number; y: number }; turn: number }[]) {
    const free = [...list]; for (const { b, m } of looks) { const i = free.findIndex(q => q.blade === b), q = i < 0 ? null : free.splice(i, 1)[0]; m.setEnabled(!!q); if (!q) continue; const f = Math.cos(q.turn) < 0 ? -1 : 1; put(m, q.at, f > 0 ? q.turn : q.turn - Math.PI); m.scaling.x = f; }
  } };
}
