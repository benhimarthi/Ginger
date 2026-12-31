/** The first level: from the edge of the city over the mountain, through water and jungle, across the roofs, off the great tower, down the long road, and up the citadel. */
import { claim, SAND, type Span } from '../terrain';
import { Route } from './route';

const r = new Route(1000, 40), every = (from: number, by: number, n: number) => Array.from({ length: n }, (_, i) => from + i * by), wave = (up: number, n = 1) => (t: number) => up * (1 - Math.cos(t * n * 2 * Math.PI)) / 2, soft = (t: number) => t * t * (3 - 2 * t);
r.flat(4).chapter('The edge of the city', 'Run with Run held. Tap Jump just before a wall to get over it.');
r.flat(7).stairs(4).flat(1.2).line(3, -.56).flat(6).block(2.6, .9).flat(9).block(1, 1.1).flat(9).block(1.5, 1.9).flat(11).block(1.5, 2.8).flat(8);
r.chapter('The old mine', 'Run at the low gap and press Crouch to roll through. In the tunnel stay down and crawl.');
r.flat(5).gap(1.2, .9).flat(6).gap(3, .9).flat(7).gap(1.4, 1.5).flat(8).gap(3, .95).gap(5, .62).gap(3, .95).flat(7);
r.chapter('The mountain', 'The steeper it gets the slower he climbs. Over the top press Crouch and slide down.');
r.flat(3).line(6, 2.4).line(6, 4.2).flat(3).line(5, 3.6).line(4, 4.2).flat(7).line(15, -13).line(4, -1.4).flat(9);
r.chapter('The lake', 'Swim across. Hold Crouch to dive, and climb out at the wall. There is a platform to dive from.');
r.flat(3).slab(16, 7, 2.35).lake(7, 3.2, 34).flat(6);
r.chapter('The jungle', 'Jump at the rope, swing with the stick, and jump off at the front.');
r.flat(6).rope(3.5).pit(7, 1.9).flat(9).rope(3.5).abyss(7).flat(8).rope(3.5).abyss(7).flat(8).rope(3.5).abyss(7).flat(8);
r.chapter('The roofs', 'Up the ladder, then run and leap from roof to roof. Hold Jump longer for a wider leap.');
r.flat(3).ladder(6.5).flat(11).abyss(2.6, -.6).flat(12).abyss(3.2, -.3).flat(13).abyss(4.8, -.2).flat(10);
r.chapter('The hanging platforms', 'Jump up to the edge of each platform; he pulls himself up. Then leap on.');
r.slab(5, 6, 2.35).slab(9, 7, 4.7).slab(18.6, 6.4, 4.9).slab(23, 7, 7.25).slab(32.4, 6.6, 6.4).slab(41.4, 5.6, 4.1).slab(49.4, 4.6, 1.9).flat(17).abyss(38).flat(9);
r.chapter('The long walls', 'Run and jump at the wall behind the gap: he runs along it. Jump again to kick off. Sprint for the long one.');
r.flat(6).panel(7.6).abyss(7.6).flat(12).panel(11).abyss(11).flat(10).sill(-1.1, 6.1).sill(6.5, 5.7).abyss(11).flat(7);
r.chapter('The gorge', 'Tap Hook to catch a ring and swing. In the air tap Hook again for the next ring, and Jump to let go.');
r.coil(3).flat(6).ringed([4.25], 5.9, [-1, 9.5]).abyss(8.5).flat(11).ringed(every(4.5, 8, 7), 5.9, [-1.5, 8.5, 24.5, 40.5, 58.5]).abyss(57).flat(8);
r.chapter('The cliffs', 'Tap Hook to catch the edge above, hold the stick up to wind him in, and climb over.');
r.coil(3).flat(6).step(7).flat(11).step(8).flat(11).step(9).flat(7);
r.chapter('The great tower', 'Climb to the top and run off the end. In the air press Jump to open the wings; pull back to stay up.');
r.flat(3).ladder(16).flat(9);
const top = r.x, drop = 52; r.abyss(64, -drop); r.flat(90);
const outpost = r.x + 7; r.chapter('The outpost', 'Press Grab beside the machine gun, or use your own guns, blades and fists.');
r.flat(48);
r.chapter('The catapult', 'Point the hook up the ramp, hold it to pull the line tight, and let go. Or swing across on the ring.');
r.coil(2).flat(7).bend(8, t => 3.6 * t * t).ringed([4.25], 5.9, [-1, 9.5]).abyss(8.5, -3.6);
{ const { x, y } = r; r.soft.push({ from: x + 16, to: x + 24, low: y - .6, high: y, firm: SAND }); } r.flat(30);
const garage = r.x + 8; r.chapter('The road', 'Stand beside a vehicle and press Ride. Push the stick all the way, or sprint, to go faster. Do not brake before the big jump!');
const road: Span = { from: r.x, to: 0 }; r.flat(60).bend(100, wave(1.9, 4)).flat(30).bend(30, wave(.3, 8)).flat(60);
const leap = r.x; r.bend(12, t => 1.9 * t ** 1.8).ringed([3.5], 5.9, [-1, 8]).abyss(7, -.9).bend(22, t => -soft(t)).flat(50).bend(26, t => 8 * soft(t)).flat(10).bend(30, t => -8 * soft(t)).flat(45).bend(24, t => 2.5 * soft(t)).flat(12); road.to = r.x - 14;
r.chapter('The citadel', 'Everything he has learned, one after the other, all the way up.');
r.coil(3).flat(6).step(2.8).flat(9).ladder(12).flat(8).step(8).flat(8).rope(3.5).abyss(7).flat(9).panel(7.6).abyss(7.6).flat(7);
r.slab(4, 6, 2.35).slab(8, 6, 4.7).flat(16).step(7).flat(9);
r.chapter('The guardian', 'He guards well and hits back. Beat him, then climb to the flag.');
const guard = r.x + 14; r.flat(26).ladder(10).flat(10); const goal = r.x - 5; r.flat(6);

const ground = r.ground(), span: Span = { from: r.from, to: r.x };
claim(ground, span);
export const FIRST = {
  ground, span, road, chapters: r.chapters, voids: r.voids, goal: { x: goal, y: r.y }, start: { x: r.chapters[0].x, y: r.chapters[0].y },
  ropes: r.ropes, slabs: r.slabs, ladders: r.ladders, gaps: r.gaps, panels: r.panels, sills: r.sills, pools: r.pools, rings: r.rings, beams: r.beams, coils: r.coils, soft: r.soft,
  /** Where the wide flight begins, and the jump on the road. */ top: { x: top, drop }, leap,
  parked: { bicycle: garage, motorcycle: garage + 5.5, car: garage + 12 }, gun: { x: outpost, way: 1 as const },
  /** Whoever stands about to be fought: three are practice dummies, the last one fights. */
  foes: { at: [outpost + 14, outpost + 21, outpost + 30], fighter: guard, way: -1 as const },
};
