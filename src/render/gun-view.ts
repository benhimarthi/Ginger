import { AK47, KNOB, PISTOL, PUMPS, type Firearm, type Gun } from '../domain/body/gun';
import { PIECES, type Heavy, type Piece } from '../domain/body/heavy';
import { BRINGS, DROPS, SEATS } from '../domain/litter';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import type { Shots } from '../domain/shots';
import { COLOR } from './palette';
import { put, span, type Shapes, type Flat } from './shapes';

type Part = { hex: string; z: number; a: Vec; b: Vec; w: number; /** Runs back with the shot. */ runs?: boolean; /** Slides with the pump. */ pumps?: boolean; /** Comes out while he loads. */ magazine?: boolean };
const v = (x: number, y: number): Vec => ({ x, y });
/** What each looks like, from the hand: along the barrel and above it. */
const LOOKS: Record<string, Part[]> = {
  Pistol: [{ hex: COLOR.gun, z: .42, a: v(-.045, .055), b: v(.2, .055), w: .05, runs: true }, { hex: COLOR.ink, z: .44, a: v(-.012, .04), b: v(-.045, -.065), w: .045 }, { hex: COLOR.gun, z: .45, a: v(-.031, -.01), b: v(-.055, -.09), w: .034, magazine: true }, { hex: COLOR.ink, z: .43, a: v(.09, .02), b: v(.155, .02), w: .022 }],
  Carbine: [
    { hex: COLOR.ink, z: .43, a: v(-.03, .112), b: v(.16, .112), w: .024 }, { hex: COLOR.ink, z: .42, a: v(.13, .112), b: v(.185, .112), w: .04 }, { hex: COLOR.ink, z: .42, a: v(-.055, .112), b: v(-.015, .112), w: .034 }, { hex: COLOR.near, z: .41, a: v(.181, .112), b: v(.187, .112), w: .032 }, { hex: COLOR.gun, z: .44, a: v(.02, .06), b: v(.02, .105), w: .014 }, { hex: COLOR.gun, z: .44, a: v(.11, .06), b: v(.11, .105), w: .014 }, // the scope
    { hex: COLOR.wood, z: .45, a: v(-.26, -.04), b: v(-.11, -.002), w: .078 }, { hex: COLOR.wood, z: .45, a: v(-.14, -.004), b: v(.03, .022), w: .046 }, { hex: COLOR.ink, z: .44, a: v(-.262, .004), b: v(-.25, -.082), w: .014 }, // the butt, the neck, the plate
    { hex: COLOR.wood, z: .45, a: v(-.02, .022), b: v(.38, .03), w: .056 }, { hex: COLOR.wood, z: .45, a: v(.36, .036), b: v(.56, .04), w: .042 }, { hex: COLOR.ink, z: .43, a: v(.55, .042), b: v(.58, .043), w: .05 }, // the long stock and its band
    { hex: COLOR.gun, z: .44, a: v(-.05, .05), b: v(.16, .05), w: .034 }, { hex: COLOR.ink, z: .46, a: v(.14, .05), b: v(.7, .05), w: .02 }, { hex: COLOR.ink, z: .44, a: v(.19, .066), b: v(.255, .072), w: .014 }, { hex: COLOR.ink, z: .46, a: v(.57, .03), b: v(.63, .03), w: .009 },
    { hex: COLOR.gun, z: .43, a: v(-.1, .052), b: v(0, .052), w: .022, runs: true }, // the bolt
    ...([[.045, .0, .035, -.03], [.035, -.03, .0, -.032], [.0, -.032, -.012, -.002]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })), // round the trigger
  ],
  Shotgun: [
    { hex: COLOR.ink, z: .45, a: v(-.27, -.03), b: v(-.1, .008), w: .07 }, { hex: COLOR.ink, z: .45, a: v(-.12, .004), b: v(-.02, .028), w: .044 }, { hex: COLOR.accent, z: .44, a: v(-.272, .008), b: v(-.262, -.068), w: .016 }, // the stock and its pad
    { hex: COLOR.gun, z: .43, a: v(-.05, .035), b: v(.17, .035), w: .07 }, { hex: COLOR.ink, z: .42, a: v(.03, .045), b: v(.1, .045), w: .02, runs: true },
    { hex: COLOR.gun, z: .45, a: v(.15, .055), b: v(.52, .055), w: .03 }, { hex: COLOR.ink, z: .46, a: v(.15, .024), b: v(.47, .024), w: .026 }, { hex: COLOR.ink, z: .42, a: v(.22, .024), b: v(.38, .024), w: .05, pumps: true }, { hex: COLOR.info, z: .43, a: v(.51, .076), b: v(.518, .076), w: .012 },
    ...([[.045, .0, .035, -.03], [.035, -.03, .0, -.032], [.0, -.032, -.012, -.002]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })),
  ],
  'AK-47': [
    { hex: COLOR.ink, z: .42, a: v(.25, -.006), b: v(.33, -.004), w: .024 }, // the laser
    { hex: COLOR.woodLight, z: .45, a: v(-.27, -.035), b: v(-.08, .014), w: .062 }, { hex: COLOR.ink, z: .44, a: v(-.274, .0), b: v(-.262, -.068), w: .012 }, // the stock
    { hex: COLOR.ink, z: .43, a: v(-.09, .03), b: v(.17, .03), w: .064 }, { hex: COLOR.gun, z: .44, a: v(-.08, .064), b: v(.15, .064), w: .016 }, { hex: COLOR.gun, z: .41, a: v(.05, .048), b: v(.075, .048), w: .022, runs: true }, // the receiver, its lid, the handle
    { hex: COLOR.woodLight, z: .43, a: v(.17, .026), b: v(.33, .03), w: .046 }, { hex: COLOR.woodLight, z: .43, a: v(.19, .068), b: v(.33, .068), w: .024 }, { hex: COLOR.ink, z: .45, a: v(.17, .044), b: v(.56, .044), w: .018 }, { hex: COLOR.ink, z: .45, a: v(.33, .068), b: v(.4, .062), w: .016 },
    { hex: COLOR.ink, z: .44, a: v(.5, .045), b: v(.5, .092), w: .014 }, { hex: COLOR.ink, z: .44, a: v(.155, .06), b: v(.19, .088), w: .014 }, { hex: COLOR.woodLight, z: .45, a: v(-.018, .01), b: v(-.052, -.08), w: .034 }, // sights, grip
    { hex: COLOR.gun, z: .46, a: v(.095, .01), b: v(.11, -.055), w: .05, magazine: true }, { hex: COLOR.gun, z: .46, a: v(.108, -.045), b: v(.14, -.105), w: .05, magazine: true }, { hex: COLOR.gun, z: .46, a: v(.135, -.095), b: v(.185, -.142), w: .05, magazine: true }, // curved
    ...([[.045, .0, .035, -.026], [.035, -.026, .0, -.028], [.0, -.028, -.012, -.002]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })),
  ],
  RPG: [
    { hex: COLOR.steel, z: .45, a: v(-.5, .075), b: v(.36, .075), w: .05 }, { hex: COLOR.woodLight, z: .44, a: v(-.3, .075), b: v(.06, .075), w: .074 }, { hex: COLOR.wood, z: .43, a: v(-.3, .05), b: v(.06, .05), w: .018 }, // the tube, and the wood round it
    { hex: COLOR.ink, z: .44, a: v(.335, .075), b: v(.36, .075), w: .062 }, { hex: COLOR.ink, z: .44, a: v(.08, .108), b: v(.1, .108), w: .05 }, { hex: COLOR.ink, z: .44, a: v(-.02, .13), b: v(.105, .135), w: .034 }, { hex: COLOR.ink, z: .44, a: v(0, .09), b: v(0, .13), w: .02 }, { hex: COLOR.ink, z: .44, a: v(.28, .1), b: v(.28, .15), w: .012 }, // its mouth, the sight
    { hex: COLOR.woodLight, z: .42, a: v(-.004, .04), b: v(-.028, -.055), w: .034 }, { hex: COLOR.ink, z: .43, a: v(-.03, .035), b: v(.07, .035), w: .02 }, { hex: COLOR.ink, z: .42, a: v(.155, .045), b: v(.145, -.03), w: .03 }, // both grips
    ...([[.045, .03, .035, -.01], [.035, -.01, .0, -.012]] as const).map(([a, b, c, d]) => ({ hex: COLOR.ink, z: .41, a: v(a, b), b: v(c, d), w: .008 })),
  ],
};
/** What sticks out of the launcher, from its mouth on; `flies`: with the tail and its fins. */
const warhead = (S: Shapes, flies: boolean, z = .43) => S.piece([
  { hex: COLOR.steel, z: z + .02, a: v(-.03, 0), b: v(.05, 0), w: .034 }, { hex: COLOR.info, z: z - .01, a: v(.145, 0), b: v(.158, 0), w: .098 },
  ...(flies ? [{ hex: COLOR.steel, z: z + .02, a: v(-.3, 0), b: v(-.03, 0), w: .024 }, { hex: COLOR.ink, z: z + .01, a: v(-.33, .07), b: v(-.24, .005), w: .016 }, { hex: COLOR.ink, z: z + .01, a: v(-.33, -.07), b: v(-.24, -.005), w: .016 }] : []),
], [], [{ z, hex: COLOR.olive, pts: [v(.04, .02), v(.13, .052), v(.19, .05), v(.33, .014), v(.33, -.014), v(.19, -.05), v(.13, -.052), v(.04, -.02)] }, { z: z - .01, hex: COLOR.ink, pts: [v(.325, .015), v(.37, .008), v(.37, -.008), v(.325, -.015)] }]);
/** The magazine of one by itself, round its middle. */
export const magazineOf = (S: Shapes, name: string) => { const parts = LOOKS[name].filter(o => o.magazine), m = [PISTOL, AK47].find(k => k.name === name)?.magazine; return m ? S.piece(parts.map(o => ({ ...o, a: v(o.a.x - m.x, o.a.y - m.y), b: v(o.b.x - m.x, o.b.y - m.y) }))) : null; };
/** What he sees through the scope: a ring and a cross. */
const reticle = (S: Shapes) => { const R = .13, N = 28, on = (i: number, r = R) => v(r * Math.cos(i * 2 * Math.PI / N), r * Math.sin(i * 2 * Math.PI / N)); return S.piece([...Array.from({ length: N }, (_, i) => ({ hex: COLOR.ink, z: 1.6, a: on(i - .1), b: on(i + 1.1), w: .014 })), ...[0, 7, 14, 21].map(i => ({ hex: COLOR.ink, z: 1.6, a: on(i, R * 1.35), b: on(i, R * .35), w: .009 }))], [{ at: v(0, 0), r: .014, z: 1.59, hex: COLOR.accent }]); };
/** One firearm: in his hands, or where he wears it. */
export function gunView(S: Shapes, kind: Firearm) {
  const all = LOOKS[kind.name], { muzzle: M } = kind, moves = (o: Part) => o.runs || o.pumps, curved = all.filter(o => o.magazine), magazine = curved.length ? S.piece(curved) : null, body = S.piece(all.filter(o => !moves(o) && !o.magazine), kind.action === 'bolt' ? [{ at: v(M.out - .025, M.up + .032), r: .021, z: .44, hex: COLOR.ink }, { at: v(M.out - .025, M.up + .032), r: .012, z: .43, hex: COLOR.white }] : []), parts = all.filter(moves).map(q => ({ ...q, m: S.box(q.hex, q.z) })), // all but what slides is one piece
     dots = Array.from({ length: 16 }, () => S.circle(COLOR.ink, 1.6, .03)), beam = kind.laser ? S.box(COLOR.accent, 1.6) : null, spot = kind.laser ? S.circle(COLOR.accent, 1.58, .026) : null, sees = kind.scope ? reticle(S) : null, fresh = magazineOf(S, kind.name), bolt = kind.action === 'bolt' ? { knob: S.circle(COLOR.ink, .4, .017), arm: S.box(COLOR.ink, .4) } : null;
  const loaded = kind.rocket ? warhead(S, false) : null;
  return {
    /** `limp`: it hangs from a hand without strength; `to`: he is taking aim at this distance. */
    draw(p: Pose, gun: Gun, one: number, limp: boolean, to: number | null, on: boolean, dt: number) {
      const f = p.facing, hand = p.hands[one], fore = p.elbows[one], { muzzle: MUZZLE } = kind, held = gun.drawn && gun.out > .2, worn = gun.stowed(p), a = held ? limp ? Math.atan2(hand.y - fore.y, (hand.x - fore.x) * f) : gun.tilt : worn.tilt, by = limp ? hand : p.hands[gun.steady.hand], off = limp ? { x: 0, y: 0 } : gun.steady.off, at = held ? { x: by.x - off.x, y: by.y - off.y } : worn.at, c = Math.cos(a), s = Math.sin(a), q = (x: number, y: number): Vec => ({ x: at.x + (x * c - y * s) * f, y: at.y + x * s + y * c });
      const { lift, back } = held && kind.action ? gun.bolt : { lift: 0, back: 0 }, runs = kind.action === 'bolt' ? back * KNOB.back : kind.action ? back * .06 : held ? .05 * Math.max(0, 1 - gun.since / .09) : 0, dz = held || kind.worn === 'thigh' ? 0 : 2.6; // on his back, behind him
      body.setEnabled(on); if (on) { put(body, at, a * f); body.scaling.x = f; body.position.z = dz; }
      if (magazine) { const l = gun.loading ?? 0, there = on && !(l >= DROPS && l < SEATS); magazine.setEnabled(there); if (there) { put(magazine, at, a * f); magazine.scaling.x = f; magazine.position.z = dz; } }
      if (fresh) { const l = gun.loading ?? 0, there = on && held && !limp && l >= BRINGS && l < SEATS; fresh.setEnabled(there); if (there) { put(fresh, p.hands[1 - one], a * f); fresh.scaling.x = f; } } // the next one, in his other hand
      if (loaded) { // in the tube, or in the hand that fetched it
        const l = gun.loading ?? (gun.rounds ? 1 : 0), hands = l > .4 && l < .74 && held && !limp, there = on && (l >= .74 || hands); loaded.setEnabled(there); if (there) { put(loaded, hands ? p.hands[1 - one] : q(M.out, M.up), a * f); loaded.scaling.x = f; loaded.position.z = dz; }
      }
      for (const o of parts) { o.m.setEnabled(on); if (!on) continue; const r = o.runs ? runs : o.pumps ? back * PUMPS : 0; span(o.m, q(o.a.x - r, o.a.y), q(o.b.x - r, o.b.y), o.w); o.m.position.z = o.z + dz; }
      if (bolt) { const { knob, arm } = bolt, k = q(KNOB.x - runs, KNOB.y + KNOB.up * lift); knob.setEnabled(on); arm.setEnabled(on); put(knob, k); span(arm, q(KNOB.x - runs, .052), k, .012); knob.position.z = arm.position.z = .4 + dz; }
      const m = q(MUZZLE.out, MUZZLE.up), aims = on && held && to !== null && gun.out >= 1, end = v(m.x + c * f * (to ?? 0), m.y + s * (to ?? 0));
      if (beam && spot) { const lit = aims && gun.loading === null; beam.setEnabled(lit); spot.setEnabled(lit); if (lit) { span(beam, q(MUZZLE.out - .1, MUZZLE.up - .035), end, .009); put(spot, end); } }
      if (sees) { sees.setEnabled(aims); if (aims) { put(sees, end); const k = 1 + to! / 12; sees.scaling.set(k, k, 1); } } // the picture is wider then
      dots.forEach((d, i) => { const u = .5 + i * .55, show = aims && !beam && !sees && u < to!; d.setEnabled(show); if (show) put(d, { x: m.x + c * f * u, y: m.y + s * u }); });
    },
  };
}
/** The strap across his trunk that holds what he wears on his back. */
export function strapView(S: Shapes) {
  const strap = S.box(COLOR.ink, 1.985), buckle = S.box(COLOR.gun, 1.98);
  return { draw(p: Pose, on: boolean) { strap.setEnabled(on); buckle.setEnabled(on); if (!on) return; const f = p.facing, [a, , , b] = p.spine, l = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = v((b.x - a.x) / l, (b.y - a.y) / l), q = (up: number, out: number) => v(a.x + u.x * up + u.y * out * f, a.y + u.y * up - u.x * out * f); span(strap, q(.13, -.095), q(.43, .1), .032); span(buckle, q(.235, -.027), q(.275, -.001), .044); } };
}
/** Rockets on their way, the smoke behind them, and what leaves the launcher at the back. */
export function rocketView(S: Shapes) {
  const MOST = 3, bodies = Array.from({ length: MOST }, () => ({ m: warhead(S, true, .3), fire: S.triangle(COLOR.info, .34), core: S.triangle(COLOR.white, .33) })), dark = S.puffs(COLOR.mark, .5, 90), light = S.puffs(COLOR.earth, .49, 90), glow = S.puffs(COLOR.info, .47, 24);
  let puffs: { at: Vec; go: Vec; t: number; lasts: number; r: number; hot: boolean }[] = [], left = new Map<object, number>(), last = 9;
  return {
    draw(list: Shots['list'], gun: Gun, f: 1 | -1, up: boolean, dt: number) {
      const R = Math.random, flying = list.filter(q => q.rocket), next = new Map<object, number>();
      if (up && gun.kind.rocket && gun.since < last) { const d = gun.dir(f), m = gun.muzzle(f), b = { x: m.x - d.x * .88, y: m.y - d.y * .88 }; for (let i = 0; i < 26; i++) { const v = 1.5 + 9 * R(), w = (R() - .5) * .28 * v; puffs.push({ at: { ...b }, go: { x: -d.x * v - d.y * w, y: -d.y * v + d.x * w }, t: 0, lasts: .5 + .7 * R(), r: .1 + .14 * R(), hot: i < 9 }); } } last = gun.kind.rocket ? gun.since : 9;
      for (const q of flying) { let u = left.get(q) ?? 0; for (; u < q.gone; u += .24) { const s = q.gone - u; puffs.push({ at: { x: q.at.x - q.dir.x * (s + .4), y: q.at.y - q.dir.y * (s + .4) }, go: { x: (R() - .5) * .3, y: .15 + .25 * R() }, t: 0, lasts: .7 + .6 * R(), r: .07 + .06 * R(), hot: false }); } next.set(q, u); } left = next;
      for (const p of puffs) { p.t += dt; const slow = Math.exp(-5 * dt); p.go.x *= slow; p.go.y = p.go.y * slow + .2 * (1 - slow); p.at.x += p.go.x * dt; p.at.y += p.go.y * dt; } puffs = puffs.filter(p => p.t < p.lasts).slice(-170);
      const size = (p: typeof puffs[0]) => { const u = p.t / p.lasts; return p.r * (.5 + 1.1 * Math.min(1, u * 3)) * (1 - u ** 3); }, smoke = puffs.filter(p => !p.hot || p.t > .12), show = (l: typeof puffs, by: number) => l.map(p => ({ at: p.at, r: size(p) * by }));
      dark.set(show(smoke, 1).slice(-90)); light.set(show(smoke, .82).slice(-90)); glow.set(show(puffs.filter(p => p.hot && p.t <= .12), 1.3));
      bodies.forEach(({ m, fire, core }, i) => { const q = flying[i]; for (const o of [m, fire, core]) o.setEnabled(!!q); if (!q) return; const a = Math.atan2(q.dir.y, q.dir.x), at = (x: number) => ({ x: q.at.x + q.dir.x * x, y: q.at.y + q.dir.y * x }), l = .16 + .08 * R(); put(m, at(-.35), a); put(fire, at(-.68 - l / 2), a + Math.PI); fire.scaling.set(l, .07, 1); put(core, at(-.68 - l / 4), a + Math.PI); core.scaling.set(l / 2, .035, 1); });
    },
  };
}
/** The heavy machine gun on its tripod: along the barrel from the point it turns on. */
export function heavyView(S: Shapes) {
  const holes = [0, 1, 2].flatMap(r => Array.from({ length: r === 1 ? 13 : 12 }, (_, i) => ({ at: v(.25 + i * .052 + (r === 1 ? 0 : .026), (r - 1) * .026), r: .011, z: 1.87, hex: COLOR.white })));
  const box = S.piece([
    { hex: COLOR.steel, z: 1.9, a: v(-.36, .005), b: v(.2, .005), w: .135 }, { hex: COLOR.ink, z: 1.88, a: v(-.34, .078), b: v(.14, .078), w: .022 }, { hex: COLOR.ink, z: 1.89, a: v(-.3, -.02), b: v(-.02, -.02), w: .012 }, // the housing and its lid
    { hex: COLOR.ink, z: 1.92, a: v(-.43, .06), b: v(-.415, -.09), w: .038 }, { hex: COLOR.steel, z: 1.91, a: v(-.43, .06), b: v(-.35, .05), w: .018 }, { hex: COLOR.steel, z: 1.91, a: v(-.418, -.075), b: v(-.35, -.04), w: .018 }, // the two handles
    { hex: COLOR.ink, z: 1.88, a: v(-.27, .09), b: v(-.21, .09), w: .03 }, { hex: COLOR.ink, z: 1.88, a: v(-.24, .09), b: v(-.24, .145), w: .02 }, // sights
    { hex: COLOR.ink, z: 1.95, a: v(0, -.02), b: v(0, -.12), w: .09 },
  ]), tube = S.piece([
    { hex: COLOR.steel, z: 1.89, a: v(.2, 0), b: v(.93, 0), w: .088 }, { hex: COLOR.ink, z: 1.88, a: v(.92, 0), b: v(.95, 0), w: .094 }, { hex: COLOR.ink, z: 1.88, a: v(.9, .045), b: v(.9, .085), w: .014 }, // the jacket
  ]), through = S.piece([], holes); // one sees the barrel in them
  const brake = S.box(COLOR.ink, 1.93), bolt = S.box(COLOR.ink, 1.86), links = S.bars(COLOR.ink, 1.8, 34), brass = S.bars(COLOR.brass, 1.79, 34), tips = S.bars(COLOR.copper, 1.78, 34), legs = S.bars(COLOR.steel, 2, 5), feet = S.bars(COLOR.ink, 1.99, 3), hub = S.circle(COLOR.ink, 1.97, .05), steam = Array.from({ length: 5 }, () => S.circle(COLOR.mark, 1.6, 1)), dots = Array.from({ length: 16 }, () => S.circle(COLOR.ink, 1.6, .03));
  const all = [box, tube, through, brake, bolt, hub]; let glow = -1, time = 0, drawn = false;
  const smoke = (at: Vec, on: boolean, big: number) => steam.forEach((m, i) => { const u = (time * .7 + i / 5) % 1; m.setEnabled(on); if (on) { put(m, { x: at.x + (i - 2) * .1 / big + Math.sin(time * 3 + i) * .03, y: at.y + u * .5 * big }); const r = (.02 + .05 * Math.sin(Math.PI * u)) * big; m.scaling.set(r, r, 1); } });
  return {
    /** `to`: he is taking aim at this distance; `ground` for its feet. */
    draw(g: Heavy, ground: (x: number) => number, to: number | null, dt: number, near = true) {
      if (g.still && near && drawn) return; // as it was
      all.forEach(m => m.setEnabled(near)); for (const m of [links, brass, tips, legs, feet]) m.show(near); drawn = near && g.still; if (!near) { for (const m of [...steam, ...dots]) m.setEnabled(false); return; }
      time += dt; const c = g.pivot, t = g.turn, wide = Math.abs(t) < .15 ? .15 * (Math.sign(t) || g.way) : t, a = g.tilt, C = Math.cos(a), N = Math.sin(a), q = (x: number, y: number): Vec => ({ x: c.x + (x * C - y * N) * wide, y: c.y + x * N + y * C }), back = .06 * Math.max(0, 1 - g.since / .08);
      put(box, c, a * Math.sign(wide)); put(tube, c, a * Math.sign(wide)); put(through, c, a * Math.sign(wide)); box.scaling.x = tube.scaling.x = through.scaling.x = wide; for (const m of [box, tube, through]) m.scaling.y = 1; span(brake, q(.94 - back * .5, 0), q(1.1 - back * .5, 0), .046); span(bolt, q(-.14 - back, .035), q(-.06 - back, .035), .03);
      const hot = Math.round(g.heat * 8); if (hot !== glow) { glow = hot; const k = Math.max(0, hot / 8 - .25) / .75, hex = '#' + [[0x15, 0xe0], [0x17, 0x40], [0x1c, 0x1f]].map(([p, r]) => Math.round(p + (r - p) * k).toString(16).padStart(2, '0')).join(''); S.tint(through, hex); S.tint(brake, hex); }
      const rounds = Array.from({ length: g.links * 2 }, (_, i) => { const n = i >> 1, A = g.belt[n], B = g.belt[n + 1], u = i % 2 ? .75 : .25, l = Math.hypot(B.x - A.x, B.y - A.y) || 1, s = Math.sign(wide), x = -(B.y - A.y) / l, y = (B.x - A.x) / l, o = { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u }; return (d: number, e: number, w: number) => ({ a: { x: o.x + x * d * s, y: o.y + y * d * s }, b: { x: o.x + x * e * s, y: o.y + y * e * s }, w }); });
      brass.set(rounds.map(r => r(-.055, .025, .026))); links.set(rounds.map(r => r(-.028, .002, .036))); tips.set(rounds.map(r => r(.025, .052, .014)));
      const down = { x: c.x, y: c.y - .1 }, k = g.lift, ends = [-.56, .1, .44].map((x, i) => { const X = c.x + x - (g.lift ? 0 : g.shakes[0].x), stands = { x: X, y: Math.max(c.y - 1.5, ground(X)) }, folded = q(-.5 + i * .05, -.14 - i * .02); return { x: stands.x + (folded.x - stands.x) * k, y: stands.y + (folded.y - stands.y) * k }; }), half = (e: Vec) => ({ x: (down.x + e.x) / 2, y: (down.y + e.y) / 2 });
      if (g.broken) { // each piece by itself; the belt lies where it fell
        const [house, jacket, ...sticks] = g.wreck, lay = (m: Flat, { ends: [A, B] }: Piece, from: number) => { const r = Math.atan2(B.y - A.y, B.x - A.x), x = Math.cos(r), y = Math.sin(r); put(m, { x: A.x - x * from, y: A.y - y * from }, r); m.scaling.x = 1; m.scaling.y = g.way; };
        lay(box, house, PIECES.house[0]); for (const m of [tube, through]) lay(m, jacket, PIECES.jacket[0]); for (const m of [brake, bolt, hub, ...dots]) m.setEnabled(false);
        legs.set(sticks.map(({ ends: [A, B] }) => ({ a: A, b: B, w: .034 }))); feet.set([]); smoke({ x: (house.ends[0].x + house.ends[1].x) / 2, y: (house.ends[0].y + house.ends[1].y) / 2 }, true, 1.8); return;
      }
      hub.position.set(c.x, c.y - .1, 1.97); legs.set([...ends.map((e, i) => ({ a: down, b: e, w: i === 1 ? .028 : .036 })), { a: half(ends[0]), b: half(ends[2]), w: .02 }]); feet.set(k < .5 ? ends.map(e => ({ a: { x: e.x - .075, y: e.y + .013 }, b: { x: e.x + .075, y: e.y + .013 }, w: .026 })) : []);
      smoke(q(.7, .03), g.overheated || g.heat > .8 || g.health < 50, g.health < 50 ? 1.4 : 1);
      const m = g.muzzle(); dots.forEach((d, i) => { const u = .5 + i * .55, on = to !== null && g.out >= 1 && g.round && u < to; d.setEnabled(on); if (on) put(d, { x: m.x + C * g.way * u, y: m.y + N * u }); });
    },
  };
}
/** The bullets, each with a streak behind it, and a puff where they end. */
export function shotsView(S: Shapes) {
  const streaks = Array.from({ length: 24 }, () => S.box(COLOR.info, .3)), hits = Array.from({ length: 16 }, () => S.circle(COLOR.white, .3, 1)), rims = hits.map(() => S.circle(COLOR.white, .32, 1));
  return {
    draw(shots: Shots) {
      streaks.forEach((m, i) => { const b = shots.list[i], on = !!b && !b.rocket; m.setEnabled(on); if (on) { const l = Math.min(.9, b.gone); span(m, { x: b.at.x - b.dir.x * l, y: b.at.y - b.dir.y * l }, b.at, .03); } });
      hits.forEach((m, i) => { const h = shots.marks[i]; m.setEnabled(!!h); rims[i].setEnabled(!!h); if (!h) return; const k = h.age / .25, r = (h.flesh ? .05 : .035) + .11 * k; S.tint(rims[i], h.flesh ? COLOR.accent : COLOR.dustDark); put(rims[i], h.at); rims[i].scaling.set(r, r, 1); put(m, h.at); m.scaling.set(r * k, r * k, 1); });
    },
  };
}
