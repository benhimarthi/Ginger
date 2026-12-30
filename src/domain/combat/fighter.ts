/** What somebody who fights is doing right now, as a state machine. It knows moves, buttons and time; not a single bone. */
import { Machine, type Table } from './machine';
import { FISTS, follow, type Press, type Style } from './style';

/** rest: hands down. ready: hands up. guard: behind his arms. wind, strike, hold, recover: a blow drawn back, on its way, where it landed, coming home. hurt: hit, he can do nothing. */
export type Doing = 'rest' | 'ready' | 'guard' | 'wind' | 'strike' | 'hold' | 'recover' | 'hurt';
/** Seconds: a press during another move still counts for so long; a combination goes on if the next press comes within the second; hands stay up for the third. */
const KEEPS = .35, LINKS = .5, READY = 3;
/** This much of the way home, and the next move of a combination may start: fists, feet. */
const CHAINS = { hand: .3, foot: .75 };

const STATES: Table<Doing, Fighter> = {
  rest: { enter: c => c.forget(), to: [{ go: 'wind', when: c => c.wants }, { go: 'guard', when: c => c.guard }, { go: 'ready', when: c => c.engaged }] },
  ready: { to: [{ go: 'wind', when: c => c.wants }, { go: 'guard', when: c => c.guard }, { go: 'rest', when: c => !c.engaged }] },
  guard: { to: [{ go: 'wind', when: c => c.wants }, { go: 'ready', when: c => !c.guard }] },
  wind: { enter: c => c.begin(), to: [{ go: 'strike', when: (c, t) => t >= c.time(0) }] },
  strike: { to: [{ go: 'hold', when: (c, t) => c.met || t >= c.time(1) }] },
  hold: { to: [{ go: 'recover', when: (c, t) => t >= c.time(2) }] },
  recover: { to: [{ go: 'wind', when: (c, t) => c.wants && t >= c.time(3) * (c.blow!.leg ? CHAINS.foot : CHAINS.hand) }, { go: 'ready', when: (c, t) => t >= c.time(3) }] },
  hurt: { enter: c => c.forget(), to: [{ go: 'ready', when: (c, t) => t >= c.dazed }] },
};

export class Fighter {
  private machine = new Machine<Doing, Fighter>(STATES, 'rest', this);
  /** The move under way or just done, and those before it in this combination. */
  move: string | null = null; chain: string[] = [];
  /** It has hit something. */
  met = false;
  /** Kept up by himself: behind his arms. */
  guard = false; low = false; dazed = 0; /** How much longer than usual everything takes him. */ pace = 1;
  /** Seconds since the last blow, given or taken. */
  since = 99;
  private asked: Press | null = null; private left = 0; private idle = 99;
  constructor(public style: Style = FISTS) {}

  get doing() { return this.machine.at; }
  get t() { return this.machine.t; }
  get busy() { return this.blow !== null; }
  get blow() { const { doing: d } = this; return this.move && (d === 'wind' || d === 'strike' || d === 'hold' || d === 'recover') ? this.style.moves[this.move] : null; }
  get engaged() { return this.since < READY; }
  get wants() { return this.asked !== null; }
  time(n: 0 | 1 | 2 | 3) { return (this.style.moves[this.move!].times[n]) * this.pace; }
  /** How far through this state, 0 to 1. */
  get part() { const n = ['wind', 'strike', 'hold', 'recover'].indexOf(this.doing); return n < 0 ? 0 : Math.min(1, this.t / this.time(n as 0 | 1 | 2 | 3)); }
  /** On its way, and has not hit anything yet. */
  get live() { return !this.met && (this.doing === 'hold' || this.doing === 'strike' && (this.blow!.path === 'straight' || this.part > .6)); /* one from below goes up in front of him first */ }
  /** Seconds until it lands, or null. */
  get due() { return this.doing === 'wind' ? this.time(0) - this.t + this.time(1) : this.doing === 'strike' && !this.met ? this.time(1) - this.t : null; }

  press(p: Press) { this.asked = p; this.left = KEEPS; }
  begin() {
    if (this.idle > LINKS) this.chain = []; this.move = follow(this.style, this.chain.at(-1) ?? null, this.asked!, this.low); if (!this.style.links[this.chain.at(-1) ?? '']?.[this.asked!]) this.chain = [];
    this.chain.push(this.move); this.asked = null; this.met = false; this.since = this.idle = 0;
  }
  forget() { this.move = this.asked = null; this.chain = []; this.met = false; }
  land() { this.met = true; this.since = 0; if (this.doing === 'strike') this.machine.go('hold'); }
  /** Hit himself: what he was about to do is gone, for `secs`. */
  hurt(secs: number) { this.dazed = secs; this.since = 0; this.machine.go('hurt'); }
  /** He needs his hands for something else. */
  stop() { if (this.doing !== 'rest') this.machine.go('rest'); this.since = Math.max(this.since, READY); this.asked = null; }
  step(dt: number) {
    this.since += dt; if (this.guard) this.since = Math.min(this.since, READY - 1); if (this.busy) this.idle = 0; else this.idle += dt;
    if (this.asked && (this.left -= dt) <= 0) this.asked = null; if (this.idle > LINKS) this.chain = [];
    this.machine.step(dt);
  }
}
