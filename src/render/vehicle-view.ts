/** The bicycle, the motorcycle and the car, out of bars, circles and a few flat pieces. The wheels turn and go up and down on their springs by themselves. */
import type { Vec } from '../domain/math';
import type { Vehicle, VehicleName } from '../domain/vehicle/vehicle';
import { COLOR } from './palette';
import { put, span, type Shapes, type Flat } from './shapes';

const v = (x: number, y: number): Vec => ({ x, y });
type Bar = { a: Vec; b: Vec; w: number; z: number; hex: string }; type Disc = { at: Vec; r: number; z: number; hex: string }; type Plate = { pts: readonly Vec[]; z: number; hex: string };
const bar = (hex: string, z: number, w: number, ax: number, ay: number, bx: number, by: number): Bar => ({ a: v(ax, ay), b: v(bx, by), w, z, hex });
/** What holds a wheel: from this place on it to the axle. */
interface Arm { wheel: 0 | 1; from: Vec; w: number; hex: string; z: number }
interface Look { bars: Bar[]; discs: Disc[]; plates: Plate[]; arms: Arm[]; tyre: number; hub: number; spokes: number; z: number; rim: string }
const { ink, steel, gun, accent, flame, info, water, waterEdge, cream } = COLOR;

/** His near leg is drawn at 1.4, his trunk at 2, his far leg at 2.6: what he sits astride lies between them. */
const LOOKS: Record<VehicleName, Look> = {
  Bicycle: { tyre: .035, hub: .035, spokes: 9, z: 2.4, rim: gun,
    bars: [bar(water, 2.3, .036, -.08, -.05, -.2, .44), bar(water, 2.3, .042, -.08, -.05, .35, .34), bar(water, 2.3, .036, -.19, .4, .33, .44), bar(water, 2.3, .046, .37, .3, .32, .48), bar(steel, 2.31, .026, -.2, .44, -.235, .56), bar(steel, 2.29, .026, .32, .48, .31, .57), bar(steel, 2.29, .026, .31, .57, .37, .62), bar(ink, .55, .036, .34, .61, .41, .625), bar(ink, 2.28, .045, -.34, .575, -.16, .565)],
    discs: [{ at: v(-.08, -.05), r: .075, z: 2.25, hex: steel }, { at: v(-.08, -.05), r: .05, z: 2.24, hex: COLOR.white }], plates: [{ hex: ink, z: 2.27, pts: [v(-.36, .6), v(-.27, .605), v(-.12, .57), v(-.3, .545)] }],
    arms: [{ wheel: 0, from: v(-.08, -.05), w: .026, hex: waterEdge, z: 2.32 }, { wheel: 0, from: v(-.19, .4), w: .022, hex: waterEdge, z: 2.32 }, { wheel: 1, from: v(.375, .3), w: .03, hex: steel, z: 2.32 }] },
  Motorcycle: { tyre: .075, hub: .06, spokes: 10, z: 2.45, rim: gun,
    bars: [bar(steel, 2.4, .05, -.2, -.06, .28, .02), bar(steel, 2.4, .05, .28, .02, .4, .52), bar(steel, 2.4, .045, -.2, -.06, -.3, .42), bar(gun, 2.2, .055, .08, .1, .2, -.05), bar(gun, 2.2, .055, .2, -.05, -.25, .02), bar(gun, 1.7, .1, -.42, .16, -.74, .36), bar(steel, 1.69, .06, -.72, .35, -.79, .395), bar(steel, 2.28, .035, .36, .62, .32, .72), bar(steel, .58, .03, .31, .72, .37, .74), bar(ink, .55, .045, .32, .73, .42, .75), bar(steel, 1.45, .035, -.14, .005, 0, .005)],
    discs: [{ at: v(-.02, .06), r: .15, z: 2.35, hex: gun }, { at: v(-.02, .06), r: .1, z: 2.34, hex: steel }, { at: v(.06, .24), r: .1, z: 2.36, hex: steel }, { at: v(.49, .55), r: .055, z: 2.3, hex: cream }],
    plates: [{ hex: accent, z: 2.3, pts: [v(-.12, .4), v(-.05, .58), v(.12, .66), v(.32, .62), v(.36, .5), v(.16, .34)] }, { hex: ink, z: 2.29, pts: [v(-.7, .56), v(-.62, .6), v(-.1, .56), v(-.06, .5), v(-.5, .47)] }, { hex: accent, z: 2.31, pts: [v(-.88, .6), v(-.62, .585), v(-.3, .47), v(-.34, .38), v(-.5, .44)] }, { hex: accent, z: 2.31, pts: [v(.42, .42), v(.52, .47), v(1.02, .36), v(.98, .33), v(.7, .4)] }, { hex: accent, z: 2.32, pts: [v(.36, .44), v(.5, .45), v(.5, .66), v(.4, .72)] }],
    arms: [{ wheel: 0, from: v(-.2, -.02), w: .06, hex: steel, z: 2.38 }, { wheel: 1, from: v(.46, .4), w: .045, hex: gun, z: 2.38 }, { wheel: 1, from: v(.39, .62), w: .03, hex: steel, z: 2.39 }] },
  Car: { tyre: .13, hub: .13, spokes: 5, z: .32, rim: COLOR.brass,
    bars: [ // the far side first, then the floor, then the near side, thin enough to see him behind it
      bar(steel, 3.4, .05, -.88, .4, -.6, 1.22), bar(steel, 3.4, .05, -.6, 1.22, .22, 1.22), bar(steel, 3.4, .05, .22, 1.22, .62, .42), bar(gun, 3.3, .05, .36, .36, .13, .56), bar(ink, 1.75, .04, .07, .47, .19, .65),
      bar(ink, 3.1, .13, -.48, .1, -.56, .72), bar(ink, 3.1, .12, -.46, .09, .1, .06),
      bar(flame, .4, .055, -.95, .4, -.66, 1.28), bar(flame, .4, .055, -.66, 1.28, .24, 1.28), bar(flame, .4, .055, .24, 1.28, .68, .42), bar(flame, .41, .035, -.66, 1.28, -1.36, .4), bar(flame, .41, .045, -1.42, .4, -.82, .4)],
    discs: [{ at: v(1.46, .2), r: .075, z: .36, hex: cream }, { at: v(-1.1, .5), r: .13, z: 3.2, hex: gun }, { at: v(-1.3, .47), r: .1, z: 3.21, hex: steel }],
    plates: [{ hex: flame, z: .42, pts: [v(-1.5, -.06), v(-1.5, .3), v(-1.42, .42), v(-.8, .42), v(-.72, .06), v(-.72, -.06)] }, { hex: flame, z: .42, pts: [v(-.74, -.07), v(-.74, .09), v(.62, .09), v(.62, -.07)] }, { hex: flame, z: .42, pts: [v(.6, -.06), v(.6, .43), v(.78, .42), v(1.53, .22), v(1.5, -.06)] }, { hex: ink, z: .39, pts: [v(1.42, -.08), v(1.42, .06), v(1.58, .06), v(1.56, -.08)] }, { hex: ink, z: .39, pts: [v(-1.55, -.08), v(-1.55, .08), v(-1.44, .08), v(-1.44, -.08)] }, { hex: accent, z: .39, pts: [v(-1.52, .2), v(-1.52, .32), v(-1.45, .32), v(-1.45, .2)] }],
    arms: [{ wheel: 0, from: v(-.62, .02), w: .05, hex: steel, z: .37 }, { wheel: 1, from: v(.62, .02), w: .05, hex: steel, z: .37 }] },
};

/** A wheel round its own middle: tyre, rim, spokes. */
function wheel(S: Shapes, k: Look, r: number): Flat {
  const N = 28, on = (i: number, at: number) => { const a = i * 2 * Math.PI / N; return v(at * Math.cos(a), at * Math.sin(a)); }, bars: Bar[] = [], { tyre, z } = k, inner = r - tyre;
  for (let i = 0; i < N; i++) { bars.push({ hex: ink, z, w: tyre, a: on(i - .08, r - tyre / 2), b: on(i + 1.08, r - tyre / 2) }, { hex: k.rim, z: z - .002, w: .024, a: on(i - .08, inner - .008), b: on(i + 1.08, inner - .008) }); }
  for (let i = 0; i < k.spokes; i++) { const a = i * 2 * Math.PI / k.spokes, u = v(Math.cos(a), Math.sin(a)); bars.push({ hex: k.rim, z: z + .004, w: tyre > .1 ? .05 : .01, a: v(0, 0), b: v(u.x * inner, u.y * inner) }); }
  return S.piece(bars, [{ at: v(0, 0), r: k.hub, z: z - .004, hex: k.rim }, { at: v(0, 0), r: k.hub * .5, z: z - .006, hex: ink }]);
}

export function vehicleView(S: Shapes, name: VehicleName, r: number) {
  const k = LOOKS[name], body = S.piece(k.bars, k.discs, k.plates), wheels = [wheel(S, k, r), wheel(S, k, r)], arms = k.arms.map(a => ({ ...a, m: S.box(a.hex, a.z) }));
  const cranks = name === 'Bicycle' ? [1.5, 2.55].map(z => ({ arm: S.box(steel, z), pedal: S.box(ink, z - .01) })) : [], chain = name === 'Bicycle' ? [S.box(gun, 2.26), S.box(gun, 2.26)] : [], lamp = name === 'Bicycle' ? null : S.circle(accent, .35, .03), all = [body, ...wheels, ...arms.map(a => a.m), ...cranks.flatMap(c => [c.arm, c.pedal]), ...chain, ...(lamp ? [lamp] : [])];
  let shown = true;
  return {
    draw(q: Vehicle, on: boolean) {
      if (!on && !shown) return; if (on !== shown) all.forEach(m => m.setEnabled(on)); shown = on; if (!on) return;
      const wide = Math.abs(q.facing) < .06 ? .06 * (Math.sign(q.facing) || 1) : q.facing; put(body, q.at, q.angle); body.scaling.x = wide;
      wheels.forEach((m, i) => { put(m, q.wheels[i].at, q.turns ? 0 : q.wheels[i].turn); m.scaling.x = Math.abs(wide); if (q.turns) { const c = Math.cos(q.angle); m.position.x = q.at.x + (q.wheels[i].at.x - q.at.x) * Math.abs(wide) * c; } });
      const axle = (i: 0 | 1) => { const p = q.wheels[q.way > 0 ? i : 1 - i].at; return q.turns ? q.spot(v((i ? 1 : -1) * q.spec.half, 0)) : p; }; // the rear one is the left one as long as it points to the right
      for (const a of arms) span(a.m, q.spot(a.from), axle(a.wheel), a.w);
      cranks.forEach((c, i) => { const p = q.pedal(i); span(c.arm, q.spot(q.spec.crank!.at), q.spot(p), .024); span(c.pedal, q.spot(v(p.x - .05, p.y)), q.spot(v(p.x + .05, p.y)), .024); });
      chain.forEach((m, i) => { const o = q.spec.crank!.at, e = axle(0), s = i ? 1 : -1; span(m, q.spot(v(o.x, o.y + s * .07)), v(e.x, e.y + s * .03), .01); });
      if (lamp) { const lit = q.braking && q.driver !== null; lamp.setEnabled(lit); if (lit) { put(lamp, q.spot(name === 'Car' ? v(-1.52, .26) : v(-.87, .585))); lamp.scaling.set(name === 'Car' ? .1 : .055, name === 'Car' ? .1 : .055, 1); } }
    },
  };
}
