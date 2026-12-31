/** The picture of a fight: both of them in it, never further away than one can see them, and never closer than they have room. */
import { clamp } from '../../domain/math';

/** The closest and the furthest, as a share of the usual picture; and room beside the two of them, m. */
export const CLOSEST = .75, FURTHEST = 1.2, ROOM = 1.1;
/** So near he is to somebody for it to be a fight, m, and so far it goes on being one. */
export const BEGINS = 7, ENDS = 9;
/** `d`: how far ahead the other one is, + to the right, m; `usual`: how wide the picture is otherwise, m. Returns how large the picture is, and how far from him its middle. He himself always stays in it. */
export function duel(d: number, usual: number): { size: number; ahead: number } {
  const size = clamp((Math.abs(d) + 2 * ROOM) / usual, CLOSEST, FURTHEST), most = Math.max(0, usual * size / 2 - ROOM); return { size, ahead: clamp(d / 2, -most, most) };
}
