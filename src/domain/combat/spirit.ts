/** What builds up in somebody who fights well, until it is enough for the one move nothing stops. It knows no buttons and no bones. */
import { clamp } from '../math';

/** For every point of damage he does; for a blow caught on his arms; for one knocked aside, or dodged in time; and for every point he takes, of a whole bar. */
const GAINS = { hit: .009, block: .04, parry: .16, dodge: .1, hurt: .004 } as const;

/** What a dash in the middle of a combination takes, so that another one can follow. */
export const LINK = 1 / 3;

/** What any other dash forward takes; and how much comes back by itself in a second, while there is nobody to fight. */
export const DASH = .15, BACK = .06;

/** Once all of it is let go, that is not possible again for so long, s, however much he has by then. */
export const SUPER_AGAIN = 20;

export class Spirit {
  /** So much of it he has without having fought for it. */ keeps = .6;
  /** 0 to 1. */ level = this.keeps;
  /** He has used up the last of it: first there must be enough for a whole dash again. */ private drained = false;
  /** Until then, s. */ waits = 0;
  get full() { return this.level >= 1 && this.waits <= 0; }
  step(dt: number) { this.waits = Math.max(0, this.waits - dt); }
  gain(what: keyof typeof GAINS, times = 1) { this.level = clamp(this.level + GAINS[what] * times, 0, 1); }
  /** All of it, or nothing. */
  spend() { if (!this.full) return false; this.level = 0; this.waits = SUPER_AGAIN; return true; }
  get links() { return this.level >= LINK - 1e-9; }
  linksAfter(damage: number) { return this.level + GAINS.hit * damage >= LINK; }
  /** Enough for one more dash into the next combination: it is paid. */
  link() { if (!this.links) return false; this.level = Math.max(0, this.level - LINK); return true; }
  /** As long as there is any of it he can dash; the last one takes what is left. */
  get dashes() { if (this.level >= DASH - 1e-9) this.drained = false; return this.level > .005 && !this.drained; }
  dash() { this.level = this.level > DASH + .005 ? this.level - DASH : 0; this.drained = !this.level; }
  rest(dt: number) { if (this.level < this.keeps) this.level = Math.min(this.keeps, this.level + BACK * dt); }
  empty() { this.level = 0; }
  fresh() { this.level = this.keeps; this.waits = 0; this.drained = false; }
}
