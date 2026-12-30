/** What the grappling hook can catch: rings, the edges of walls and platforms, the undersides of platforms and steep walls. And which of them he means. */
import { clamp, type Vec } from '../math';
import { slopeOf, type Decks, type Ring } from '../terrain';
import { OFF, type Surface } from './cling';
import type { Corner } from './hang';

/** Something to catch. He swings on a ring; to a corner or a bare surface he is pulled. `way` leads into the wall. */
export interface Anchor extends Vec { corner?: Corner; surface?: Surface; /** A spot on the ground: he is dragged there. */ floor?: true; /** Hooked in flight: it only slings him on. */ sling?: true; /** Somebody to fight: that one is dragged here. */ foe?: true; way?: 1 | -1 }
/** Where the shoulders are pulled to. */
export const pulledTo = ({ x, y, corner: c, surface, way }: Anchor): Vec => (c ? { x: c.edge - c.way * .25, y: c.top - .5 } : surface === 'wall' ? { x: x - way! * OFF.wall, y: y - .2 } : { x, y: y - .5 });
/** How far it reaches from the shoulders, and how far to the side at most compared with up when he swings on it. */
export const REACH = 9; const ASIDE = 2.6;
/** He means a target this close to where he points: as an angle, and in metres. */
const NEAR = .2, BESIDE = .55;
/** Dragged over the ground: how far at least, and how far it stops from whatever is in the way. */
const LEAST = 1.5, SHORT = .55;

export const sees = (decks: Decks, a: Vec, b: Vec) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / .15); for (let i = 1; i < n; i++) if (decks.inside({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n })) return false; return true; };
/** How far he can be dragged over the ground from here towards there: up to walls, steps, edges and low gaps, and that short of them. */
export function drags(decks: Decks, x: number, to: number) {
  const way = Math.sign(to - x), far = Math.abs(to - x); let y = decks.solid(x), u = 0;
  while (u < far + SHORT) { u += .04; const next = decks.solid(x + way * u); if (Math.abs(next - y) > .125) { u -= .04; break; } y = next; } // a cliff is steep, a step is upright
  const go = clamp(u - SHORT, 0, far); return Math.hypot(go, decks.solid(x + way * go) - decks.solid(x)) < .8 ? 0 : go;
}
/** Pulled down out of the air towards a spot on the ground: where he touches it, to slide the rest of the way, and how far that is. */
export function swoops(decks: Decks, from: Vec, to: number) {
  const dx = Math.abs(to - from.x), way = Math.sign(to - from.x); if (dx < LEAST) return null;
  const at = to - way * clamp(dx * .5, 1.2, 4.5), y = decks.ground(at), far = drags(decks, at, to);
  return far && y < from.y - .9 && [[.3, 1.5], [0, 1.2], [-.5, .7], [-1.1, .15]].every(([a, b]) => sees(decks, { x: from.x, y: from.y + a }, { x: at, y: y + b })) ? { at, far, way } : null;
}
/** Can he be pulled in a straight line from here to hang at this corner, head and hips and all? */
export function pullsTo(decks: Decks, from: Vec, c: Corner) {
  const to = pulledTo({ x: c.edge, y: c.top, corner: c });
  if ((to.x - from.x) * c.way < -.15 || to.y - from.y < -.2) return false;
  return sees(decks, from, { x: c.edge - c.way * .06, y: c.top + .04 }) && [.35, 0, -.5].every(up => sees(decks, { x: from.x, y: from.y + up }, { x: to.x, y: to.y + up }));
}
/** Everything in reach. */
export function targets(decks: Decks, rings: readonly Ring[], from: Vec): Anchor[] {
  const list: Anchor[] = rings.filter(r => { const up = r.y - from.y; return up >= 1 && Math.hypot(r.x - from.x, up) <= REACH && Math.abs(r.x - from.x) <= up * ASIDE && sees(decks, from, r); });
  for (const c of decks.corners(from.x, REACH)) if (Math.hypot(c.edge - from.x, c.top - from.y) <= REACH && pullsTo(decks, from, c)) list.push(c.anchor);
  return list;
}
/** The nearest one that way, rings first; failing that the nearest ring behind. `not`: what he hangs on already. */
export function nearest(list: readonly Anchor[], from: Vec, way: number, swinging: boolean, not: Anchor | null): Anchor | null {
  let best: Anchor | null = null, least = Infinity;
  for (const r of list) {
    const dx = (r.x - from.x) * way; if (r === not || swinging && dx < .5 || r.corner && dx < 0) continue;
    const far = Math.hypot(dx, r.y - from.y) + (r.corner ? 2 * REACH : dx < -.6 ? REACH : 0); if (far < least) { best = r; least = far; }
  }
  return best;
}
/** In flight anything solid will do, much further off; with no way given, the ground ahead of him. */
export function slings(decks: Decks, from: Vec, dir: Vec | null, way: number): { aim: Anchor | null; end: Vec } {
  const AFAR = 40, ray = (x: number, y: number) => { const l = Math.hypot(x, y) || 1, at = (d: number): Vec => ({ x: from.x + x / l * d, y: from.y + y / l * d }); let d = 0; while (d < AFAR && !decks.inside(at(d))) d += .15; const end = at(d); return { aim: d < AFAR && d > 4 ? { ...end, sling: true as const } : null, end }; };
  if (dir) return ray(dir.x, dir.y);
  for (const a of [-.3, -.45, -.6, -.8, -1]) { const r = ray(way * Math.cos(a), Math.sin(a)); if (r.aim) return r; }
  return { aim: null, end: from };
}
/** What he points at: the target closest to that line, or whatever solid thing the line meets, and the ground: from where he `stands` or, in the air, from above. `end` is how far the line goes. */
export function pointed(decks: Decks, list: readonly Anchor[], from: Vec, dir: Vec, not: Anchor | null, stands = false): { aim: Anchor | null; end: Vec } {
  const long = Math.hypot(dir.x, dir.y) || 1, u = { x: dir.x / long, y: dir.y / long }; let best: Anchor | null = null, least = Infinity;
  for (const r of list) {
    const x = r.x - from.x, y = r.y - from.y, along = x * u.x + y * u.y, off = Math.abs(x * u.y - y * u.x), angle = Math.atan2(off, along);
    if (r !== not && along > 0 && (angle < NEAR || off < BESIDE) && angle < least) { best = r; least = angle; }
  }
  if (best) return { aim: best, end: best };
  const at = (d: number): Vec => ({ x: from.x + u.x * d, y: from.y + u.y * d }); let d = 0; while (d < REACH && !decks.inside(at(d))) d += .06;
  const under = (to: Vec) => { const s = Math.abs(decks.ground(to.x) - to.y) < .3 ? swoops(decks, from, to.x) : null, x = s ? s.at + s.way * s.far : 0; return s ? { x, y: decks.ground(x), floor: true as const } : null; };
  // With something in the way, as far as he gets.
  const top = (to: number) => { const way = Math.sign(to - from.x) || 1; if (slopeOf(decks.solid, to, .15) * way > .6) for (let v = .1; v < 1.2; v += .1) if (Math.abs(slopeOf(decks.solid, to + way * v, .15)) < .4) return to + way * (v + 1.1); return to; }; // close to the top of a cliff: over it
  const spot = (at: number) => { const to = top(at), far = drags(decks, from.x, to), x = from.x + Math.sign(to - from.x) * far; return stands && far && Math.hypot(far, decks.ground(x) - decks.ground(from.x)) >= LEAST ? { x, y: decks.ground(x), floor: true as const } : null; };
  if (d >= REACH) {
    const end = at(REACH); let aim = u.y < .06 && end.y - decks.ground(end.x) < 2 ? spot(end.x) : null;
    if (!aim && stands) { let least = .9, x = 0; for (let v = 1.5; v < REACH; v += .2) { const q = at(v), high = q.y - decks.ground(q.x); if (high < least) { least = high; x = q.x; } } if (least < .9) aim = spot(x); } // just over the top of something
    return { aim, end: aim ?? end }; } // about level: as far along the ground as it reaches
  let lo = Math.max(0, d - .06), hi = d; for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (decks.inside(at(m))) hi = m; else lo = m; }
  const end = at(lo), side = Math.sign(u.x) || 1, above = decks.inside({ x: end.x, y: end.y + .05 }), solid = (y: number) => decks.inside({ x: end.x + side * .08, y: end.y + y }) && !decks.inside({ x: end.x - side * .2, y: end.y + y });
  // A ceiling, or a wall upright and tall enough for hands and feet: on a hillside there is nothing to hold.
  const surface: Surface | null = above && !solid(-.3) ? 'roof' : solid(.3) && solid(-.5) && solid(-1.1) ? 'wall' : null; if (!surface) { const aim = u.y >= 0 && Math.abs(decks.ground(end.x) - end.y) > .3 ? null : stands ? spot(end.x) : under(end); return { aim, end: aim ?? end }; }
  const aim: Anchor = { ...end, surface, way: surface === 'wall' ? side as 1 | -1 : undefined }, goal = pulledTo(aim), high = goal.y - decks.under(goal);
  return { aim: goal.y - from.y > (surface === 'roof' ? .1 : -.4) && high > 1.45 && [.2, 0, -.5].every(h => sees(decks, { x: from.x, y: from.y + h }, { x: goal.x, y: goal.y + h })) ? aim : null, end };
}
