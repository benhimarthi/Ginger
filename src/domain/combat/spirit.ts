/** What builds up in somebody who fights well, until it is enough for the one move nothing stops. It knows no buttons and no bones. */
import { clamp } from '../math';

/** For every point of damage he does; for a blow caught on his arms; for one knocked aside, or dodged in time; and for every point he takes, of a whole bar. */
const GAINS = { hit: .009, block: .04, parry: .16, dodge: .1, hurt: .004 } as const;

export class Spirit {
  /** 0 to 1. */ level = 0;
  get full() { return this.level >= 1; }
  gain(what: keyof typeof GAINS, times = 1) { this.level = clamp(this.level + GAINS[what] * times, 0, 1); }
  /** All of it, or nothing. */
  spend() { if (!this.full) return false; this.level = 0; return true; }
  empty() { this.level = 0; }
}
