/** The rigidbodies: what they weigh, how big they are, how they are joined and how strong each joint is. */
import { SIZE } from '../domain/anatomy';
import type { Handle } from '../domain/pose';

export interface Spec {
  name: string; parent: number; mass: number; len: number; width: number; up?: boolean;
  /** Joint range for a body facing right, in degrees. Mirrored when it faces left. */
  range: [number, number];
  torque: number;
}
const side = (parentTrunk: number, base: number, near: string): Spec[] => [
  { name: near + ' thigh', parent: 0, mass: 8.5, len: SIZE.thigh, width: .13, range: [-60, 140], torque: 320 },
  { name: near + ' shin', parent: base, mass: 3.8, len: SIZE.shin, width: .09, range: [-156, 3], torque: 240 },
  { name: near + ' foot', parent: base + 1, mass: 1.2, len: 0, width: 0, range: [-80, 65], torque: 90 },
  { name: near + ' upper arm', parent: parentTrunk, mass: 2.4, len: SIZE.upper, width: .09, range: [-120, 205], torque: 90 },
  { name: near + ' forearm', parent: base + 3, mass: 1.7, len: SIZE.fore, width: .075, range: [-3, 150], torque: 55 },
];
export const PARTS: Spec[] = [
  { name: 'pelvis', parent: -1, mass: 11, len: 0, width: .21, range: [0, 0], torque: 0 },
  { name: 'belly', parent: 0, mass: 8, len: SIZE.spine[0], width: .19, up: true, range: [-48, 24], torque: 380 },
  { name: 'waist', parent: 1, mass: 8, len: SIZE.spine[1], width: .19, up: true, range: [-48, 24], torque: 380 },
  { name: 'chest', parent: 2, mass: 15, len: SIZE.spine[2], width: .23, up: true, range: [-48, 24], torque: 380 },
  { name: 'head', parent: 3, mass: 5, len: SIZE.neck + SIZE.head * .8, width: .1, up: true, range: [-65, 60], torque: 45 },
  ...side(3, 5, 'near'), ...side(3, 10, 'far'),
];
/** How far each joint of a limp body goes, in degrees: the usual ranges measured on people (hip 125 forward and 18 back, knee 0 to 148, ankle 20 up and 45 down, shoulder 180 and 55, elbow 0 to 147, the back 90 forward and 30 back in all, the neck 50 and 60). On his feet the muscles of an acrobat may use the wider `range`. */
const LIMP_SIDE: [number, number][] = [[-18, 125], [-148, 0], [-45, 20], [-55, 180], [0, 147]];
export const LIMP: [number, number][] = [[0, 0], [-31, 11], [-31, 11], [-28, 8], [-50, 60], ...LIMP_SIDE, ...LIMP_SIDE];
/** With a straight knee the back of the leg stops the hip much sooner than with a bent one. */
export const TAUT = 85;
export const HEAD = 4;
/** First part of a side: thigh, shin, foot, upper arm, forearm follow each other. */
export const LIMB = (i: number) => 5 + i * 5;
/** The parts of each limb, from the body outwards: near and far leg, near and far arm. */
export const LIMB_PARTS = [[5, 6, 7], [10, 11, 12], [8, 9], [13, 14]];
/** Is this part the other one, or further out on the same branch of the body? */
export const hangsOn = (i: number, other: number): boolean => i === other || i > 0 && hangsOn(PARTS[i].parent, other);
export const MASS = PARTS.reduce((s, p) => s + p.mass, 0);
export const isFoot = (i: number) => i === 7 || i === 12;
export const isLeg = (i: number) => (i >= 5 && i <= 7) || (i >= 10 && i <= 12);

/** Steps between two parts through the joints: how far a shock has to travel. */
export const HOPS = PARTS.map((_, a) => PARTS.map((_, b) => {
  const chain = (i: number) => { const c = [i]; while (PARTS[i].parent >= 0) c.push(i = PARTS[i].parent); return c; };
  const A = chain(a), B = chain(b), m = A.find(i => B.includes(i))!;
  return A.indexOf(m) + B.indexOf(m);
}));

/** The part that moves when a handle is dragged. */
export const PART_OF: Record<Handle, number> = { head: HEAD, chest: 3, pelvis: 0, hand0: 9, hand1: 14, foot0: 7, foot1: 12 };
