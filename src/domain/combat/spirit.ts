/** What builds up in somebody who fights well, until it is enough for the one move nothing stops. It knows no buttons and no bones. */
import { clamp } from '../math';

/** For every point of damage he does; for a blow caught on his arms; for one knocked aside, or dodged in time; and for every point he takes, of a whole bar. */
const GAINS = { hit: .009, block: .04, parry: .16, dodge: .1, hurt: .004 } as const;

/** What a dash in the middle of a combination takes, so that another one can follow. */
export const LINK = 1 / 3;

export class Spirit {
  /** 0 to 1. */ level = 0;
  get full() { return this.level >= 1; }
  gain(what: keyof typeof GAINS, times = 1) { this.level = clamp(this.level + GAINS[what] * times, 0, 1); }
  /** All of it, or nothing. */
  spend() { if (!this.full) return false; this.level = 0; return true; }
  get links() { return this.level >= LINK - 1e-9; }
  linksAfter(damage: number) { return this.level + GAINS.hit * damage >= LINK; }
  /** Enough for one more dash into the next combination: it is paid. */
  link() { if (!this.links) return false; this.level = Math.max(0, this.level - LINK); return true; }
  empty() { this.level = 0; }
}
