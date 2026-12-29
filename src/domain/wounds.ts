/** What each limb has been through. A limb that has had too much comes off. Limbs: 0, 1 = near and far leg, 2, 3 = near and far arm. */
import { clamp, type Vec } from './math';
import type { Ground } from './terrain';
import { blastForce } from './blast';

export const LIMBS = 4;
/** Damage at which a limb comes off, what an ordinary grenade right beside it does, and how much of a hit by hand or ball stays: that can never tear one off. */
export const TEARS = 100;
const DAMAGE = 88, KNOCK = .1, MOST = TEARS - 10;

export class Wounds {
  readonly of = Array<number>(LIMBS).fill(0);
  private seed = 23;
  private any(from: number, to: number) { this.seed = this.seed * 16807 % 2147483647; return from + (to - from) * this.seed / 2147483647; }
  /** A blast: every limb suffers by its own distance. `eased` is the share a skilled recovery lets through. Returns the limb it tears off, or -1: never more than one at a time. */
  blast(ground: Ground, at: Vec, limbs: readonly (Vec | null)[], size: number, eased = 1): number {
    let worst = -1;
    limbs.forEach((p, i) => {
      if (!p) return;
      this.of[i] += DAMAGE * blastForce(ground, at, p, size) ** 1.8 * eased * this.any(.75, 1.25);
      if (this.of[i] >= TEARS && (worst < 0 || this.of[i] > this.of[worst])) worst = i;
    });
    limbs.forEach((_, i) => { if (i !== worst) this.of[i] = Math.min(this.of[i], TEARS - 1); });
    if (worst >= 0) this.of[worst] = TEARS;
    return worst;
  }
  knock(limb: number, impulse: number) { if (this.of[limb] < MOST) this.of[limb] = clamp(this.of[limb] + impulse * KNOCK, 0, MOST); }
  heal() { this.of.fill(0); }
}
