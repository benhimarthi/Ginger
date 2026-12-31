/** The place to practise: one thing after the other, as in the menu. */
import { LADDERS } from '../ladder';
import { BEAMS, COIL_AT, course, GAPS, PANELS, PARKED, POOLS, RANGE, RINGS, ROPES, SILLS, SLABS, SOFT, SPAR, surface } from '../terrain';
import type { Land } from './land';

export const COURSE: Land = {
  ground: course, ropes: ROPES, slabs: SLABS, ladders: LADDERS, gaps: GAPS, panels: PANELS, sills: SILLS, pools: POOLS, rings: RINGS, beams: BEAMS, soft: SOFT, parked: PARKED,
  coils: COIL_AT.map(x => ({ x, y: surface(course, SLABS, x, 99) })), gun: { x: RANGE.heavy, way: -1 }, foes: { at: RANGE.foes, fighter: SPAR.foe, way: 1 },
};
