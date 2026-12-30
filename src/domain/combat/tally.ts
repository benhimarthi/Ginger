/** Blows that got through one after the other, without being hit himself in between. */
/** So long after the last one the next still belongs to them, s. */
const KEEPS = 1.8;

/** What the first, the second… blow in a row is worth, and all after them. */
const WORTH = [1, 1, .9, .8, .7, .6, .5], /** One of a series he has gathered strength for, at least. */ SERIES = .8;

export class Tally {
  private count = 0; private sum = 0; private age = 99;
  get hits() { return this.age < KEEPS ? this.count : 0; }
  get damage() { return this.age < KEEPS ? this.sum : 0; }
  /** The longer it goes on, the less each blow adds. */
  worth(series = false) { return Math.max(WORTH[Math.min(this.hits, WORTH.length - 1)], series ? SERIES : 0); }
  add(damage: number) { if (this.age >= KEEPS) this.count = this.sum = 0; this.count++; this.sum += damage; this.age = 0; }
  /** He was hit himself. */
  end() { this.count = this.sum = 0; this.age = 99; }
  /** `holds`: the one he hit is still in the air. */
  step(dt: number, holds = false) { if (!holds || this.age >= KEEPS) this.age += dt; }
}
