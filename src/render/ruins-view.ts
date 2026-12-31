import { clamp, rotate, type Vec } from '../domain/math';
import { shapeOfGround, type Ground, type LowGap, type Slab, type Span } from '../domain/terrain';
import type { Thing } from '../domain/zone/thing';
import { put, span, type Flat, type Shapes } from './shapes';

const C = { high: '#5f4596', middle: '#9a75ac', low: '#efb6a3', ring: '#ffffff', rock: '#66518c', top: '#927db9', edge: '#b3a0d6', deep: '#4d3b70', pale: '#c9b8e6', cap: '#e5daf6', mote: '#a48fcb', dark: '#3e2f5f', darker: '#2e2249', lit: '#55437c', gold: '#ffd76a', heart: '#fff0b8', warn: '#ff8a3c', isle: '#8a6ba6', isle2: '#a783b3', line: '#fff3d6' };
type Bars = { a: Vec; b: Vec; w: number; z: number; hex: string }[]; type Flats = { pts: readonly Vec[]; z: number; hex: string }[]; type Discs = { at: Vec; r: number; z: number; hex: string }[];
const any = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;

/** The firm islands: broken stone, light on top and pointed below, with what is left of the columns behind. */
export function drawIslands(S: Shapes, ground: Ground, islands: readonly Span[], slabs: readonly Slab[], gaps: readonly LowGap[]) {
  const pts = shapeOfGround(ground) as Vec[], flats: Flats = [], bars: Bars = [];
  islands.forEach(({ from, to }, n) => {
    const line = [{ x: from + .002, y: ground(from + .02) }, ...pts.filter(p => p.x > from + .01 && p.x < to - .01), { x: to - .002, y: ground(to - .02) }], wide = to - from, base = Math.min(...line.map(p => p.y)), deep = clamp(wide * .3, 4, 9);
    const under = Array.from({ length: Math.max(4, Math.round(wide / 2.6)) + 1 }, (_, i) => { const u = i / Math.max(4, Math.round(wide / 2.6)), edge = Math.min(u, 1 - u) * 2; return { x: from + wide * u, y: base - .35 - deep * Math.min(1, edge * 1.5) ** .75 * (.62 + .38 * any(i, n)) }; });
    const low = (x: number) => { const i = clamp(Math.floor((x - from) / wide * (under.length - 1)), 0, under.length - 2), a = under[i], b = under[i + 1]; return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x); };
    for (let i = 1; i < line.length; i++) { // cut at every corner below, so that each piece is a plain one
      const a = line[i - 1], b = line[i]; if (b.x - a.x < 1e-4) continue; const cuts = [a.x, ...under.map(p => p.x).filter(x => x > a.x + 1e-3 && x < b.x - 1e-3), b.x], y = (x: number) => a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
      for (let k = 1; k < cuts.length; k++) { const l = cuts[k - 1], r = cuts[k]; flats.push({ pts: [{ x: l, y: y(l) }, { x: l, y: low(l) }, { x: r, y: low(r) }, { x: r, y: y(r) }], z: 5, hex: C.rock }, { pts: [{ x: l, y: y(l) }, { x: l, y: y(l) - .42 }, { x: r, y: y(r) - .42 }, { x: r, y: y(r) }], z: 4.95, hex: C.top }); }
    }
    for (let i = 1; i < line.length; i++) bars.push({ a: line[i - 1], b: line[i], w: .05, z: 4.9, hex: C.edge });
    for (let i = 1; i < under.length - 1; i += 2) { const p = under[i], q = under[i + 1], t = { x: p.x + (any(i, n + 3) - .5) * 1.6, y: base - .5 - deep * .16 }; flats.push({ pts: [t, p, q], z: 4.97, hex: C.deep }); } // facets
    for (let x = from + 2.5 + any(n, 9) * 2, i = 0; x < to - 2; x += 3.4 + any(i, n) * 5, i++) { const y = Math.min(ground(x - .3), ground(x + .3)) - .02, w = .42 + .16 * any(i, n + 1), h = 1.2 + any(i, n + 2) ** 2 * 4.6, whole = any(i, n + 4) > .45; bars.push({ a: { x, y }, b: { x, y: y + h }, w, z: 6, hex: C.isle2 }, { a: { x: x - w * .18, y }, b: { x: x - w * .18, y: y + h }, w: w * .16, z: 5.98, hex: C.isle }, { a: { x: x - w * .8, y: y + .1 }, b: { x: x + w * .8, y: y + .1 }, w: .2, z: 5.97, hex: C.isle2 }); if (whole) bars.push({ a: { x: x - w * .85, y: y + h }, b: { x: x + w * .85, y: y + h }, w: .2, z: 5.97, hex: C.pale }); else flats.push({ pts: [{ x: x - w / 2, y: y + h }, { x: x + w / 2, y: y + h }, { x: x + w * .1, y: y + h + .35 }], z: 6, hex: C.isle2 }); }
  });
  for (const { from, to, y, thick } of [...slabs, ...gaps.map(g => ({ from: g.from, to: g.to, y: g.top, thick: g.top - g.under }))]) flats.push({ pts: [{ x: from, y }, { x: from, y: y - thick }, { x: to, y: y - thick }, { x: to, y }], z: 4.9, hex: C.pale }, { pts: [{ x: from, y }, { x: from, y: y - .07 }, { x: to, y: y - .07 }, { x: to, y }], z: 4.88, hex: C.cap });
  S.piece(bars, [], flats);
}

const shade = (pts: readonly Vec[], hex: string, light: string, z: number): Flats => { // the upper side catches the light
  const l = pts.reduce((m, p, i) => p.x < pts[m].x ? i : m, 0), r = pts.reduce((m, p, i) => p.x > pts[m].x ? i : m, 0), top: Vec[] = []; for (let i = r; ; i = (i + 1) % pts.length) { top.push(pts[i]); if (i === l) break; } return [{ pts, z, hex }, ...(top.length > 2 ? [{ pts: top, z: z - .01, hex: light }] : [])];
};
function paint(S: Shapes, q: Thing): Flat {
  const { pts, r } = q, o = { x: 0, y: 0 }, dot = (x: number, y: number, r: number, hex: string, z: number) => ({ at: { x, y }, r, z, hex });
  switch (q.kind) {
    case 'drum': { const [a, b, c, d] = pts!; return S.piece([-.2, .08, .3].map(x => ({ a: { x: x * r, y: b.y }, b: { x: x * r, y: a.y }, w: .035, z: 3.98, hex: C.mote })), [], [{ pts: [a, b, c, d], z: 4, hex: C.pale }, { pts: [a, { x: a.x, y: a.y - .1 }, { x: d.x, y: d.y - .1 }, d], z: 3.97, hex: C.cap }]); }
    case 'wheel': { const inner = pts!.map(p => ({ x: p.x * .72, y: p.y * .72 })); return S.piece(pts!.flatMap(p => [{ a: o, b: { x: p.x * .74, y: p.y * .74 }, w: .28, z: 4.36, hex: C.mote }]), [dot(0, 0, r * .2, C.pale, 4.35), dot(0, 0, r * .09, C.rock, 4.34), ...pts!.map(p => dot(p.x * .86, p.y * .86, .1, C.cap, 4.35))], [{ pts: pts!, z: 4.4, hex: C.top }, { pts: inner, z: 4.38, hex: C.rock }]); }
    case 'ring': { const n = 14; return S.piece([{ a: { x: 0, y: r }, b: { x: 0, y: r + .16 }, w: .1, z: 4, hex: C.dark }, ...Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n, b = (i + 1.15) * 2 * Math.PI / n; return { a: { x: r * Math.cos(a), y: r * Math.sin(a) }, b: { x: r * Math.cos(b), y: r * Math.sin(b) }, w: .08, z: 3.99, hex: C.gold }; })], [], [{ pts: [{ x: -.22, y: r + .5 }, { x: 0, y: r + .1 }, { x: .22, y: r + .5 }, { x: 0, y: r + .68 }], z: 4.01, hex: C.dark }]); }
    case 'roller': return S.piece([], [dot(0, 0, r, C.dark, 3.6), dot(r * .4, r * .16, r * .3, C.gold, 3.59), dot(r * .48, r * .16, r * .13, C.darker, 3.58)], [{ pts: [{ x: -r * .8, y: r * .42 }, { x: -r * 1.9, y: r * .1 }, { x: -r * .82, y: -r * .42 }], z: 3.61, hex: C.dark }]);
    case 'heart': return S.piece([], [dot(0, 0, r * .72, C.gold, 3.8), dot(0, 0, r * .46, C.heart, 3.79)], [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + .4, p = (d: number, w: number) => ({ x: Math.cos(a + w) * d, y: Math.sin(a + w) * d }); return { pts: [p(r * .8, -.5), p(r * 1.35, 0), p(r * .8, .5)], z: 3.81, hex: C.dark }; }));
    case 'core': { const shell = Array.from({ length: 7 }, (_, i) => { const a = i * 2 * Math.PI / 7 + .2, d = r * (1.32 + .2 * any(i, 2)); return { x: d * Math.cos(a), y: d * Math.sin(a) * 1.05 }; }); return S.piece([], [dot(0, 0, r * .8, C.darker, 3.7), dot(0, 0, r * .62, C.gold, 3.69), dot(0, 0, r * .4, C.heart, 3.68)], shade(shell, C.dark, C.lit, 3.75)); }
    case 'head': return S.piece([], [dot(-.34, .02, .13, C.gold, 3.6), dot(.34, .02, .13, C.gold, 3.6)], [...shade(pts!, C.dark, C.lit, 3.65), { pts: [{ x: -.55, y: .22 }, { x: -.12, y: .1 }, { x: -.12, y: .24 }, { x: -.5, y: .36 }], z: 3.59, hex: C.darker }, { pts: [{ x: .12, y: .1 }, { x: .55, y: .22 }, { x: .5, y: .36 }, { x: .12, y: .24 }], z: 3.59, hex: C.darker }]);
    case 'hand': return S.piece([-.27, 0, .27].map(x => ({ a: { x, y: -.5 }, b: { x, y: .02 }, w: .05, z: 3.4, hex: C.darker })), [], shade(pts!, C.dark, C.lit, 3.45));
    case 'bit': return S.piece([], [], shade(pts!, C.dark, C.lit, 3.8));
    default: return S.piece([], [], shade(pts!, C.rock, C.top, 4.2));
  }
}
const MOTES = 46;
/** The sky of the ruins with the great ring across it, and everything that floats there. */
export function ruinsView(S: Shapes, things: readonly Thing[], { from, to }: Span, home: number) {
  const sky = S.gradient([[0, C.low], [.42, C.middle], [1, C.high]], 9.8), R = 60, bands = [[R, R + 7.5, .13], [R + 3.4, R + 3.75, .3], [R + 11, R + 12, .08]].map(([a, b, v]) => S.arc(C.ring, 9.6, a, b, v));
  const isles = [.9, .74].map((stays, k) => ({ stays, m: S.piece([], [], Array.from({ length: Math.ceil(((to - from) * (1 - stays) + 70) / (k ? 11 : 9)) }, (_, i) => { const w = (k ? 1.5 : 1) * (.6 + any(i, k + 3) * 1.2), x = i * (k ? 11 : 9) + any(i, k) * 6, y = (any(i, k + 5) - .3) * (k ? 11 : 9), h = w * .62; return shade([{ x: x - w, y }, { x: x - w * .55, y: y - h * .7 }, { x: x + w * .1, y: y - h * 1.1 }, { x: x + w * .65, y: y - h * .6 }, { x: x + w, y: y + h * .1 }, { x: x + w * .5, y: y + h * .3 }, { x: x - w * .6, y: y + h * .28 }], k ? C.isle : '#9477ac', k ? C.isle2 : '#a586b4', k ? 8.4 : 8.8); }).flat()) }));
  const motes = Array.from({ length: MOTES }, (_, i) => S.box(i % 3 ? C.mote : C.pale, 7 + i * .001)), views = things.map(q => paint(S, q)), glows = things.map(q => ['roller', 'heart', 'core', 'hand'].includes(q.kind) ? S.cloud(q.kind === 'heart' || q.kind === 'core' ? C.gold : C.warn, q.kind === 'hand' ? 3.5 : 3.55) : null);
  const line = S.box(C.line, 1.2), claw = S.triangle(C.dark, 1.1), aim = Array.from({ length: 4 }, () => S.box(C.line, .9)), bar = S.box(C.darker, .6), full = S.box(C.gold, .59); let t = 0; let last: Thing | null = null, since = 9; const eyes = new Map<Thing, number>();
  isles.forEach(({ m }, k) => { m.visibility = k ? .42 : .3; m.bright = true; }); const show = (on: boolean) => { for (const m of [sky, ...bands, ...isles.map(l => l.m), ...motes]) m.setEnabled(on); };
  return {
    draw(on: boolean, dt: number, view: { x: number; y: number; w: number; h: number }, he: Vec, tether: { from: Vec; to: Vec; out: number } | null, sight: Thing | null) {
      show(on); if (!on) { for (const m of [...views, ...glows, line, claw, ...aim, bar, full]) m?.setEnabled(false); return; } t += dt;
      put(sky, view); sky.scaling.set(view.w * 1.1, view.h * 1.1, 1); const cx = view.x - (view.x - from) * .02, k = view.h / 9; for (const b of bands) { put(b, { x: cx, y: view.y + view.h * .5 - (R + 9) * k * .62 }); b.scaling.set(k * .62, k * .62, 1); }
      for (const { stays, m } of isles) { m.position.x = from + (view.x - from) * stays - 30; m.position.y = home + (view.y - home) * (stays + .05) + 2; }
      const W = view.w * 1.3, H = view.h * 1.3; motes.forEach((m, i) => { const s = .03 + .11 * any(i, 1) ** 2, near = .35 + .4 * any(i, 6), wrap = (v: number, L: number) => ((v % L) + L) % L - L / 2; put(m, { x: view.x + wrap(any(i, 2) * W - view.x * near + Math.sin(t * .2 + i) * .3 + t * .05 * (i % 5 - 2), W), y: view.y + wrap(any(i, 3) * H - view.y * near + t * (.04 + .06 * any(i, 4)), H) }, t * (.2 + any(i, 5)) + i); m.scaling.set(s, s, 1); });
      things.forEach((q, i) => {
        const m = views[i], g = glows[i], near = !q.gone && Math.abs(q.at.x - view.x) < view.w / 2 + q.r * 1.5 + 1 && Math.abs(q.at.y - view.y) < view.h / 2 + q.r * 1.5 + 1; m.setEnabled(near); g?.setEnabled(near && q.glow > .02); if (q.struck > .9 && !q.gone && q.health < q.most) { last = q; since = 0; } if (!near) return;
        let a = q.angle; if (q.kind === 'roller') { const goal = Math.atan2(he.y - q.at.y, he.x - q.at.x), was = eyes.get(q) ?? goal, d = Math.atan2(Math.sin(goal - was), Math.cos(goal - was)); a = q.glow > .5 ? q.angle : was + d * Math.min(1, dt * 7); eyes.set(q, a); }
        const beat = q.kind === 'heart' ? 1 + .1 * q.glow : 1; put(m, q.at, a); m.scaling.set(beat, beat, 1); m.pale = clamp(q.struck * .8, 0, .8); if (g) { const r = q.kind === 'core' ? 1.6 + 1.1 * q.glow : q.kind === 'heart' ? 1.1 + .4 * q.glow : q.r * 2.1; put(g, q.at); g.scaling.set(r, r, 1); g.visibility = clamp(q.glow, 0, 1) * (q.kind === 'heart' || q.kind === 'core' ? .55 : .8); }
      });
      line.setEnabled(!!tether); claw.setEnabled(!!tether); if (tether) { const { from: a, to: b, out } = tether, e = { x: a.x + (b.x - a.x) * Math.min(1, out), y: a.y + (b.y - a.y) * Math.min(1, out) }; span(line, a, e, .035); put(claw, e, Math.atan2(b.y - a.y, b.x - a.x)); claw.scaling.set(.08, .08, 1); }
      aim.forEach((m, i) => { m.setEnabled(!!sight); if (!sight) return; const r = clamp(sight.r, .35, 1.3) + .16 + .04 * Math.sin(t * 6), a = t * .9 + i * Math.PI / 2, o = rotate(r, 0, a); put(m, { x: sight.at.x + o.x, y: sight.at.y + o.y }, a + Math.PI / 2); m.scaling.set(r * .55, .06, 1); });
      since += dt; const shown = !!last && !last.gone && since < 2.5 && last.kind !== 'core'; bar.setEnabled(shown); full.setEnabled(shown); if (shown && last) { const y = last.at.y + last.r + .28, w = .8, u = clamp(last.health / last.most, 0, 1); put(bar, { x: last.at.x, y }); bar.scaling.set(w + .06, .13, 1); put(full, { x: last.at.x - w * (1 - u) / 2, y }); full.scaling.set(w * u, .07, 1); }
    },
  };
}
