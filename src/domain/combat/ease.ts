/**
 * The way a blow is spread over its time: almost still, a burst, and a long settling, and the same way home. One curve through all four
 * phases: he gathers and hangs there for a moment, is fastest where it lands, and the last bit of the way is only the settling.
 */
import { clamp, lerp } from '../math';

/** How suddenly he gathers, bursts out and comes home (1 = evenly), and how much of the way is left for the settling. */
export interface Ease { gather: number; burst: number; home: number; settles: number }
/** A fist snaps out and is back at once; a leg is heavy: a longer gathering, a later burst, and it hangs in the air before it comes down. */
export const FIST: Ease = { gather: 2.4, burst: 2, home: 1.8, settles: .06 }, LEG: Ease = { gather: 3, burst: 2.4, home: 2.6, settles: .1 };

/** Quickly there, then slower and slower. */
export const settle = (t: number, k: number) => 1 - (1 - clamp(t, 0, 1)) ** k;
/** Slow, sudden in the middle, slow. */
export const snap = (t: number, k: number) => { t = clamp(t, 0, 1); return t < .5 ? (2 * t) ** k / 2 : 1 - (2 - 2 * t) ** k / 2; };
/** How far out it is, 0 to 1, on its way (`part` of the strike) and while it is held. */
export const reach = (e: Ease, held: boolean, part: number) => held ? lerp(1 - e.settles, 1, settle(part, 3)) : (1 - e.settles) * clamp(part, 0, 1) ** e.burst;
