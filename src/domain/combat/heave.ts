/**
 * Picking a grown man up and throwing him over behind: down on bent knees and in under him, up slowly out of the legs, then arched back and
 * over all at once. He is held at the hips, so that everything else of him hangs from there and comes after.
 */
import { lerp, smooth, type Vec } from '../math';

/** When (0 to 1 of the hold), where the hips of the one he lifts are (in front of his own, and above the ground, m), how far he leans (+ = forward, rad), sinks and pushes his hips forward, m. */
const KEYS: readonly (readonly [at: number, x: number, y: number, lean: number, sink: number, hips: number])[] = [
  [0, .52, .96, .2, 0, 0], [.2, .44, .84, .85, .26, 0], [.34, .42, .9, .75, .24, .02], [.56, .32, 1.36, 0, .02, .12], [.7, .04, 1.74, -.75, -.04, .2], [.8, -.45, 1.8, -1.35, -.02, .24], [.88, -1, 1.5, -1.5, .02, .2], [1, -1, 1.3, -.9, .06, .06],
];
/** From when on nothing holds him any more. */
export const LETS_GO = .84;
/** Until when his chest lies over the shoulder of the one who lifts him. */
export const CARRIED = .68;
/** Seconds between two trembles of the legs under the weight, and how far, m. */
const TREMBLES = 58, SHAKES = .006;

export interface Heave { at: Vec; lean: number; sink: number; hips: number }
export function heave(u: number): Heave {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < u) i++; const a = KEYS[i], b = KEYS[i + 1], t = smooth((u - a[0]) / (b[0] - a[0])), k = (n: 1 | 2 | 3 | 4 | 5) => lerp(a[n], b[n], t);
  const strains = smooth((u - .2) / .1) * (1 - smooth((u - .5) / .15)); return { at: { x: k(1), y: k(2) }, lean: k(3), sink: k(4) + strains * SHAKES * Math.sin(u * TREMBLES), hips: k(5) };
}
