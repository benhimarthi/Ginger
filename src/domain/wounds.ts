/** What each part of the body has been through. A part that has had too much comes off at its joint, with everything that hangs on it. Parts are numbered as in the physics: 0 the hips, which hang on nothing. */
import { clamp, lerp, type Vec } from './math';
import type { Ground } from './terrain';
import { blastForce } from './blast';

/** How much of the damage each part feels: hips, belly, waist, chest, head; thigh, shin, foot, upper arm and forearm, near and far. The trunk is tougher than a limb. */
const FEELS = [0, .66, .62, .64, .9, ...[0, 1].flatMap(() => [.92, .78, .72, 1, .95])];
/** Damage at which a part comes off, what an ordinary grenade right beside it does, and how much of a hit by hand or ball stays: that can never tear one off. */
export const TEARS = 100;
const DAMAGE = 78, KNOCK = .1, MOST = TEARS - 10;
/** Landing speeds that do no harm, m/s: on its feet with no and with full mastery, what a roll adds to that, falling limp, and coming down in the middle of a flip. Then the damage for every m/s above it. */
const LANDS = [8.5, 11.5], ROLLS = 2.5, LIMP = 7.5, BADLY = 4.7, BREAKS = 24;
/** Health lost for every m/s above it. */
const COSTS = 14;

export class Wounds {
  readonly of = FEELS.map(() => 0);
  /** Where its luck starts. */
  seed = 23;
  private any(from: number, to: number) { this.seed = this.seed * 16807 % 2147483647; return from + (to - from) * this.seed / 2147483647; }
  /** Adds to each part, and returns those it tears off: any that have had enough, never more than `most` at a time. */
  private take(hurt: readonly number[], most: number): number[] {
    const { of } = this; hurt.forEach((h, i) => { if (h > 0) of[i] += h * FEELS[i] * this.any(.5, 1.5); });
    const off = hurt.map((h, i) => ({ i, luck: h > 0 && of[i] >= TEARS ? this.any(0, 1) : -1 })).filter(q => q.luck >= 0).sort((a, b) => b.luck - a.luck).slice(0, most).map(q => q.i);
    hurt.forEach((_, i) => { of[i] = off.includes(i) ? TEARS : hurt[i] > 0 ? Math.min(of[i], TEARS - 1) : of[i]; });
    return off;
  }
  /** A blast: every part suffers by its own distance (null = nothing left to tear there). `eased` is the share a skilled recovery lets through. */
  blast(ground: Ground, at: Vec, parts: readonly (Vec | null)[], size: number, eased = 1, most = 1): number[] {
    return this.take(parts.map(p => (p ? DAMAGE * blastForce(ground, at, p, size) ** 1.8 * eased : 0)), most);
  }
  /** Coming down at `speed`: `share` is how much of it each part takes. */
  land(speed: number, share: readonly number[], how: { limp?: boolean; badly?: boolean; mastery?: number; rolling?: boolean; heavy?: number }): number[] {
    const over = Math.max(0, speed - Wounds.harmless(how)); return over ? this.take(share.map(s => s * over * BREAKS), 1) : [];
  }
  /** Health a landing costs. */
  static cost(speed: number, how: Parameters<typeof Wounds.harmless>[0]) { return Math.round(COSTS * Math.max(0, speed - Wounds.harmless(how))); }
  static harmless({ limp = false, badly = false, mastery = 0, rolling = false, heavy = 1 }) { return (badly ? BADLY : limp ? LIMP : lerp(LANDS[0], LANDS[1], mastery) + (rolling ? ROLLS : 0)) / heavy ** .25; }
  knock(part: number, impulse: number) { if (this.of[part] < MOST) this.of[part] = clamp(this.of[part] + impulse * KNOCK * Math.sign(FEELS[part]), 0, MOST); }
  /** A bullet went in: it hurts the part a lot, but does not tear it off. */
  pierce(part: number, hurt: number) { this.of[part] = Math.max(this.of[part], Math.min(TEARS - 1, this.of[part] + hurt)); }
  heal() { this.of.fill(0); }
}
