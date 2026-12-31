/** The weightless ruins: the first of the five parts of the great circle. Firm islands that still have their weight, and nothing between them that has any. */
import type { Land } from '../level/land';
import { Route } from '../level/route';
import { claim, type Span } from '../terrain';
import type { Vec } from '../math';
import { block, crag, even, type Air, type Shaped } from './thing';
import type { Plan } from './zone';

const r = new Route(3000, 10), airs: Air[] = [], loose: Shaped[] = [], hearts: Vec[] = [], rollers: Vec[] = []; let seed = 3;
/** Kilograms for a stone so large. */
const heavy = (w: number, h: number) => Math.round(w * h * 190);
const stone = (x: number, y: number, w: number, h = w * .62, more: Partial<Shaped> = {}) => { loose.push({ kind: 'stone', at: { x, y }, pts: crag(w, h, seed++), mass: heavy(w, h), ...more }); };
const drum = (along: number, up = .3, w = .62, h = .56) => { loose.push({ kind: 'drum', at: { x: r.x + along, y: r.y + up }, pts: block(w, h), mass: 38 }); };
const ring = (x: number, y: number) => { loose.push({ kind: 'ring', at: { x, y }, r: .22, mass: 1e6 }); };
/** Nothing under him, and no weight, for so far. `fill` gets where it begins and puts things into it. */
const space = (wide: number, up: number, fill: (x: number, y: number) => void) => {
  const { x, y } = r, air: Air = { from: x + .2, to: x + wide - .2, low: Math.min(y, y + up) - 5, high: Math.max(y, y + up) + 8, on: true }; airs.push(air); fill(x, y); r.step(-34).flat(wide).step(34 + up); ring(x + wide - .5, y + up + 1.7);
};

r.flat(7); r.chapter('The last firm ground', 'Run, and jump over the edge. Out there nothing has any weight: he simply flies on.');
drum(5); drum(5.7); drum(5.35, .9); r.flat(9).step(.55).flat(5).step(.55).flat(4);
space(13, 0, (x, y) => { stone(x + 5.5, y - .3, 2.6); stone(x + 8.8, y + 3, 1.7); });
r.chapter('Pushing off', 'Jump pushes him off whatever he touches. The stick only steers a little.');
r.flat(3).block(3, .9).flat(4); drum(1); drum(1.8);
space(27, 2.5, (x, y) => { stone(x + 6, y + .3, 3); stone(x + 11.5, y + 3.2, 2.2); stone(x + 13.5, y - 2.2, 2.6); stone(x + 18.5, y + 1.2, 3.2); stone(x + 22.6, y + 4.6, 1.6); ring(x + 15.5, y + 5.6); });
r.chapter('The first heart', 'The hearts make the master of the ruins strong. Break this one with Punch and Kick. Behind it great wheels turn: let one carry him.');
r.flat(5); drum(1); r.flat(8).step(.6).flat(3); hearts.push({ x: r.x + 1.5, y: r.y + 1.25 }); rollers.push({ x: r.x - 2, y: r.y + 1.4 }, { x: r.x + 4, y: r.y + 1.6 }); r.flat(4).step(-.6).flat(6);
space(38, 3, (x, y) => {
  loose.push({ kind: 'wheel', at: { x: x + 10, y: y + .6 }, pts: even(3, 6), mass: 9000, turns: .55 }, { kind: 'wheel', at: { x: x + 18.6, y: y + 3.4 }, pts: even(2.3, 5), mass: 6000, turns: -.8 }, { kind: 'wheel', at: { x: x + 27, y: y + 1.6 }, pts: even(3.2, 6), mass: 9000, turns: .5 }); stone(x + 33.4, y + 5, 1.8); ring(x + 18.6, y + 7.4); rollers.push({ x: x + 23, y: y + 5.5 });
});
r.chapter('From ring to ring', 'Hold Hook, point at a ring and let go: the line pulls him there.');
r.flat(4);
space(30, 0, (x, y) => { ring(x + 9, y + 3.6); ring(x + 17.5, y + 1.2); ring(x + 24.5, y + 4.4); stone(x + 13.5, y - 2.5, 2.4); stone(x + 21, y - 1.6, 1.9); });
r.chapter('The hall of columns', 'Here his weight is back. Climb, swing and roll as he has learned.');
r.coil(1).flat(6).step(1.1).flat(5); drum(-1); r.step(2.4).flat(6).gap(1.6, 1).flat(5).rope(3.5).pit(7, 3.2).flat(6).step(3).flat(6).step(-1.4).flat(4); drum(-3); drum(-2.2);
space(40, 1, (x, y) => {
  const c = { x: x + 20, y: y + 2.4 }; hearts.push({ ...c }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; stone(c.x + 3.7 * Math.cos(a), c.y + 3.7 * Math.sin(a), 1.9, 1.2, { around: { at: c, speed: .42 } }); } stone(x + 6.5, y + .6, 2.8); stone(x + 11.5, y + 4.4, 2); stone(x + 28.6, y + .2, 2.6); stone(x + 33.8, y + 3.4, 2.2); rollers.push({ x: x + 14.5, y: y + 6 }, { x: x + 25.5, y: y - 1.5 }); ring(x + 20, y + 8.6);
});
r.chapter('Something is watching', 'When the fist hangs over him, get away from under it. Stuck in the ground it can be broken.');
const shy = r.x + 1; r.flat(33); const haunt = { from: shy, to: r.x - 5, y: r.y }; hearts.push({ x: r.x - 2.6, y: r.y + 1.25 });
space(48, 4, (x, y) => { stone(x + 8.5, y + 1.4, 2); ring(x + 14, y + 4.6); stone(x + 19.5, y - .6, 1.7); stone(x + 25, y + 4.2, 2.4); loose.push({ kind: 'wheel', at: { x: x + 32.5, y: y + 2 }, pts: even(2.4, 6), mass: 7000, turns: -.9 }); ring(x + 38.5, y + 6.8); stone(x + 42, y + 2.6, 2.2); rollers.push({ x: x + 17, y: y + 3 }, { x: x + 29, y: y - 2 }, { x: x + 37, y: y + 3.4 }); });
r.chapter('The Colossus', 'Dodge its fists, then break them. When its heart lies open, strike it with all he has.');
const from = r.x - 1.6; r.flat(36); const hall = { from, to: r.x, y: r.y, air: { from, to: r.x, low: r.y + .4, high: r.y + 9, on: false } }; r.flat(14); const goal = r.x - 6;

const ground = r.ground(), span: Span = { from: r.from, to: r.x }; claim(ground, span);
/** Where the islands begin and end. */
const islands: Span[] = [...airs, null].map((a, i) => ({ from: i ? airs[i - 1].to + .2 : r.from, to: a ? a.from - .2 : r.x }));
const plan: Plan = { airs, loose, hearts, rollers, hall, haunt };
export const RUINS: Land & { chapters: typeof r.chapters; voids: typeof r.voids; goal: Vec; start: Vec; plan: Plan; islands: Span[]; span: Span; level: (x: number) => number } = {
  ground, span, islands, plan, level: x => { const a = airs.find(a => x > a.from - .2 && x < a.to + .2); if (!a) return ground(x); const l = ground(a.from - .3), h = ground(a.to + .3); return l + (h - l) * (x - a.from) / (a.to - a.from); }, chapters: r.chapters, voids: r.voids, goal: { x: goal, y: r.y }, start: { x: r.chapters[0].x, y: r.chapters[0].y },
  ropes: r.ropes, slabs: r.slabs, ladders: r.ladders, gaps: r.gaps, panels: r.panels, sills: r.sills, pools: r.pools, rings: r.rings, beams: r.beams, coils: r.coils, soft: r.soft, parked: null, gun: null, foes: { at: [], fighter: null, way: -1 },
};
