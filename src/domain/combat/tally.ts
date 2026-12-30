/** Blows that got through one after the other, without being hit himself in between. */
/** So long after the last one the next still belongs to them, s. */
const KEEPS = 1.8;

/** What the first, the second… blow in a row is worth, and all after them. */
const WORTH = [1, .75, .55, .4, .3, .25, .22, .2], /** One of a series he has gathered strength for, at least. */ SERIES = .9, /** And the last one of a combination. */ LAST = .4;

export class Tally {
  private count = 0; private sum = 0; private age = 99;
  get hits() { return this.age < KEEPS ? this.count : 0; }
  get damage() { return this.age < KEEPS ? this.sum : 0; }
  /** The longer it goes on, the less each blow adds. */
  worth(series = false, last = false) { return Math.max(WORTH[Math.min(this.hits, WORTH.length - 1)], series ? SERIES : last ? LAST : 0); }
  add(damage: number) { if (this.age >= KEEPS) this.count = this.sum = 0; this.count++; this.sum += damage; this.age = 0; }
  /** He was hit himself. */
  end() { this.count = this.sum = 0; this.age = 99; }
  /** `holds`: the one he hit is still in the air. */
  step(dt: number, holds = false) { if (!holds || this.age >= KEEPS) this.age += dt; }
}

/** So long apart two blows belong to different combinations, s; how many that got through make one, and of a charged series; how many combinations he takes on his feet; and after how long nothing of it counts any more, s. */
const APART = .95, MAKE = { free: 4, series: 2 } as const, STANDS = 1, FORGETS = 7;
/** What somebody has taken from fists, feet and blades without covering himself. Hard blows only make him stumble; it needs one whole combination after another to put him down. */
export class Beating {
  private blows = 0; private age = 99; private counted = false; private ended = false;
  /** Whole combinations in a row that got through. */ combos = 0;
  /** He covered himself, got out of the way, or has been down. */
  over() { this.combos = this.blows = 0; this.counted = this.ended = false; this.age = 99; }
  add(series = false, /** The last one of a combination: the next blow belongs to another. */ last = false) {
    if (this.age > APART || this.ended) { this.blows = 0; this.counted = false; } this.blows++; this.age = 0; this.ended = last;
    if (!this.counted && this.blows >= (series ? MAKE.series : MAKE.free)) { this.counted = true; this.combos++; }
  }
  /** Whatever comes now belongs to another combination. */
  next() { this.ended = true; }
  /** The next one can put him down. */
  get spent() { return this.combos > STANDS; }
  /** In the middle of the last one: the longer it has gone on. */ get row() { return this.blows; }
  step(dt: number) { this.age += dt; if (this.age > FORGETS) this.over(); }
}
