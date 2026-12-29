import { TOWER } from './terrain';

/** An upright ladder in front of a wall: how far apart the rungs are, how far it stands off the wall, and how far it sticks out above the top. */
export const RUNG = .28, OFF = .14, ABOVE = 1.15;

/** `wall` is the face it stands against and `way` the direction of the wall seen from the ladder. */
export interface LadderSpec { wall: number; way: 1 | -1; floor: number; top: number }

/** In front of the tall wall before the rooftops, and up the tower. */
export const LADDERS: LadderSpec[] = [{ wall: -76, way: -1, floor: 0, top: 6.5 }, { wall: TOWER.from, way: 1, floor: TOWER.foot, top: TOWER.y }];
/** Where its rungs are, seen from the side. */
export const railOf = (l: LadderSpec) => l.wall - l.way * OFF;
