/** What somebody who fights is doing right now, as a state machine. It knows moves, buttons and time; not a single bone. */
import { Machine, type Table } from './machine';
import { FISTS, follow, type Blow, type Press, type Style } from './style';

/** rest: hands down. ready: hands up. guard: behind his arms. wind, strike, hold, recover: a blow drawn back, on its way, where it landed, coming home. dodge: out of the way of whatever comes. parry: his arm knocks it aside. hurt: hit, he can do nothing. */
export type Doing = 'rest' | 'ready' | 'guard' | 'wind' | 'strike' | 'hold' | 'recover' | 'dodge' | 'parry' | 'hurt';
export type Slip = 'back' | 'spot' | 'in'; export type Form = 'duck' | 'sway' | 'lift';
/** Seconds: two buttons this close are pressed together; a dodge lasts, and nothing lands for; a press during another move still counts for so long; a combination goes on if the next press comes within the second; hands stay up for the third. */
const TOGETHER = .1, DODGES = .36, SLIPS = .3, KEEPS = .35, LINKS = .5, READY = 3;
/** A guard gives way after so much damage caught on it, and for so long he cannot take it up again; it comes back after a moment without a blow, so much a second; and what it is worth when it is back. */
/** A parry takes so long, and only this first part of it meets a blow, s. */
const PARRIES = .34, MEETS = .22;
const HOLDS = 42, BROKEN = 1.7, /** Nothing meets him for so long when he gets away, s. */ ESCAPES = .3, RESTS = 1.1, MENDS = .3, AGAIN = .6, /** Stunned by that, s. */ REELS = .6;
/** So many moves in a row are a combination, and more than the second do not go into one. After it he has to get his breath back before he can strike again, s. */
const PACKAGE = 3, FULL = 5, BREATH = 1;
/** This much of the way home, and the next move of a combination may start: fists, feet. */
const CHAINS = { hand: .3, foot: .75 };

const STATES: Table<Doing, Fighter> = {
  rest: { enter: c => c.forget(), to: [{ go: 'wind', when: c => c.wants }, { go: 'guard', when: c => c.covers }, { go: 'ready', when: c => c.engaged }] },
  ready: { enter: c => c.finish(), to: [{ go: 'wind', when: c => c.wants }, { go: 'guard', when: c => c.covers }, { go: 'rest', when: c => !c.engaged }] },
  guard: { to: [{ go: 'wind', when: c => c.wants }, { go: 'ready', when: c => !c.covers }] },
  wind: { enter: c => c.begin(), to: [{ go: 'strike', when: (c, t) => t >= c.time(0) }] },
  strike: { to: [{ go: 'hold', when: (c, t) => c.met || t >= c.time(1) }] },
  hold: { to: [{ go: 'recover', when: (c, t) => t >= c.time(2) }] },
  recover: { to: [{ go: 'wind', when: (c, t) => c.wants && t >= c.time(3) * (c.blow!.leg ? CHAINS.foot : CHAINS.hand) }, { go: 'ready', when: (c, t) => t >= c.time(3) }] },
  dodge: { to: [{ go: 'wind', when: (c, t) => c.wants && !c.passing && t >= DODGES * .7 }, { go: 'ready', when: (c, t) => t >= DODGES }] },
  parry: { to: [{ go: 'wind', when: (c, t) => c.wants && c.evaded && t >= PARRIES * .5 }, { go: 'ready', when: (c, t) => t >= PARRIES }] },
  hurt: { enter: c => c.forget(), to: [{ go: 'ready', when: (c, t) => t >= c.dazed && !c.caught }] },
};

export class Fighter {
  private machine = new Machine<Doing, Fighter>(STATES, 'rest', this);
  /** The move under way or just done, and those before it in this combination. */
  move: string | null = null; chain: string[] = [];
  /** It has hit something. */
  met = false;
  /** Kept up by himself: behind his arms. */
  guard = false; low = false; into = false; up_ = false; air = false; dazed = 0; /** How much longer than usual everything takes him. */ pace = 1;
  /** Seconds since the last blow, given or taken. */
  since = 99;
  private asked: Press | null = null; private left = 0; private idle = 99;
  constructor(public style: Style = FISTS) {}

  get doing() { return this.machine.at; }
  get t() { return this.machine.t; }
  get busy() { return this.blow !== null; }
  get blow() { const { doing: d } = this; return this.move && (d === 'wind' || d === 'strike' || d === 'hold' || d === 'recover') ? this.style.moves[this.move] : null; }
  get engaged() { return this.since < READY; }
  /** Seconds until he can strike again after a combination; as long as the other one is still flying from it, it is not over. */
  winded = 0; flying = false; /** Moves without a pause, linked or not. */ row = 0;
  /** That button carries the combination on, or there is none yet. */
  private goes(p: Press) { const { chain, row } = this; return row < PACKAGE || row < FULL && !!this.style.links[chain.at(-1)!]?.[p]; }
  /** The combination is over. */
  protected conclude() { const n = this.row; this.chain = []; this.row = 0; if (n >= PACKAGE) this.winded = Math.max(this.winded, BREATH); }
  /** Through his guard: that gives him new breath, and the blows so far do not count. */
  fresh() { this.row = this.winded = 0; }
  /** Nothing leads on from its last move: over at once. */
  finish() { const { chain, row } = this; if (row >= FULL || row >= PACKAGE && !this.style.links[chain.at(-1)!]) this.conclude(); }
  /** To push somebody off he always has breath enough. */
  get wants() { const { asked: p } = this; return p !== null && (p === 'shove' || this.flying || this.winded <= 0 && this.goes(p)); }
  time(n: 0 | 1 | 2 | 3) { return (this.style.moves[this.move!].times[n]) * this.pace; }
  /** How far through this state, 0 to 1. */
  get part() { const n = ['wind', 'strike', 'hold', 'recover'].indexOf(this.doing); return n < 0 ? 0 : Math.min(1, this.t / this.time(n as 0 | 1 | 2 | 3)); }
  /** On its way, and has not hit anything yet. */
  get live() { return !this.met && !this.missed && (this.doing === 'hold' || this.doing === 'strike' && (this.blow!.path === 'straight' && (!this.blow!.leg || this.blow!.flips) || this.part > (this.blow!.knee ? .85 : this.blow!.leg ? .8 : .6))); /* one from below goes up in front of him first, and a leg has to be nearly stretched */ }
  /** Seconds until it lands, or null. */
  get due() { return this.doing === 'wind' ? this.time(0) - this.t + this.time(1) : this.doing === 'strike' && !this.met ? this.time(1) - this.t : null; }

  press(p: Press) {
    const both = this.tapped < TOGETHER && (this.last_ === 'punch' && p === 'kick' || this.last_ === 'kick' && p === 'punch'); this.last_ = p; this.tapped = 0; this.asked = p; this.left = KEEPS;
    if (both && this.style.start.throw) { this.asked = 'throw'; if (this.doing === 'wind' || this.doing === 'strike' && !this.met) { this.chain.pop(); this.row--; this.machine.go('wind'); } }
  }
  private last_: Press | null = null; private tapped = 9;
  /** A dodge: back out of reach, on the spot, or in under it and past him. False: he cannot, right now. In time for a blow, the next one may follow at once. */
  slip: Slip = 'back'; /** On the spot: bent under it, leant back from it, or off the ground over it. */ form: Form = 'sway';
  dodge(way: Slip, form: Form = 'sway') { const { doing: d } = this; if (this.rests > 0 || d === 'strike' || d === 'hold' || d === 'hurt' || (d === 'dodge' || d === 'parry') && !(this.evaded && this.t > SLIPS / 2) || this.passing) return false; this.forget(); this.slip = way; this.form = form; this.evaded = false; this.since = 0; this.rests = DODGES + .3; this.machine.go('dodge'); return true; }
  private rests = 0;
  /** That blow goes past him now. Under it he is still open to what comes low, or takes hold of him. */
  slips(b: Blow) { return this.loose > 0 || this.doing === 'dodge' && this.t < SLIPS && !this.passing && (this.slip === 'back' || !b.grabs && (this.slip === 'in' ? b.aim !== 'shin' && !b.knee : (b.aim === 'shin') === (this.form === 'lift'))); }
  /** Knocks the next blow aside: head high, or lower. False: he cannot, right now. */
  high = true;
  parry(high: boolean) { if (!this.dodge('spot')) return false; this.high = high; this.machine.go('parry'); return true; }
  /** In time to knock aside whatever comes, or to get out of its way. */
  get wards() { return this.doing === 'parry' && !this.evaded && this.t < MEETS; }
  get eludes() { return this.doing === 'dodge' && this.t < SLIPS; }
  parries(b: Blow) { return this.wards && !b.grabs && !b.knee && !b.flips && b.aim !== 'shin'; }
  /** His blow meets the other one's on the way: neither gets through, the arm or the leg springs back. */
  clash() { this.missed = true; this.since = 0; this.machine.go('recover'); }
  /** It was in time. */
  evaded = false; /** On his way past the other one, to behind him. */ passing = false; /** From there his next blow is a big one, for so long, s; and this one is. */ lurks = 0; big = false;
  evade() { this.evaded = true; this.rests = 0; this.counter = .8; }
  pass() { this.machine.go('dodge'); this.passing = true; }
  past() { this.passing = false; this.machine.go('ready'); this.counter = this.lurks = 1; }
  /** The other one was not there any more. */
  missed = false;
  /** After a dodge that was needed, the next blow is stronger. */
  counter = 0; strong = 1;
  begin() {
    if (this.idle > LINKS) this.conclude(); this.move = follow(this.style, this.chain.at(-1) ?? null, this.asked!, { low: this.low, into: this.into, up: this.up_, air: this.air }); this.strong = this.counter > 0 ? 1.35 : 1; this.big = this.lurks > 0; this.lurks = 0; this.missed = false; this.counter = 0; if (!this.style.links[this.chain.at(-1) ?? '']?.[this.asked!]) this.chain = [];
    this.chain.push(this.move); this.row++; this.asked = null; this.met = false; this.since = this.idle = 0;
  }
  forget() { this.move = this.asked = null; this.conclude(); this.met = false; }
  land() { this.met = true; this.since = 0; if (this.doing === 'strike') this.machine.go('hold'); }
  /** What is left of his guard, 0 to 1, and for how long it is broken. */
  shield = 1; broken = 0; private unworn = 9;
  get covers() { return this.guard && this.broken <= 0; }
  /** A blow caught on his arms, worth so much damage. True: that was too much for them. */
  wear(damage: number) {
    this.unworn = 0; this.since = 0; this.shield -= damage / HOLDS; if (this.shield > 1e-6) return false;
    this.shield = 0; this.broken = BROKEN; this.hurt(REELS); return true;
  }
  /** Hit himself: what he was about to do is gone, for `secs`. */
  hurt(secs: number) { this.dazed = Math.max(secs, this.unsteady); this.since = 0; this.chain = []; this.row = 0; this.machine.go('hurt'); }
  /** In the middle of the other one's combination: he can do nothing until that is over, except get away from it. */
  caught = false; private loose = 0;
  /** Out of it, and what is on its way already misses him. */
  escape() { this.caught = false; this.unsteady = this.dazed = 0; this.loose = ESCAPES; }
  /** Run into: off his balance, and open to whatever comes, for `secs`. */
  unsteady = 0; /** How badly, 0 to 1. */ sways = 1;
  unbalance(secs: number, sways = 1) { this.unsteady = secs; this.sways = sways; this.hurt(secs); }
  /** He needs his hands for something else. */
  stop() { if (this.doing !== 'rest') this.machine.go('rest'); this.since = Math.max(this.since, READY); this.asked = null; }
  protected breathe(dt: number) { if (!this.flying) this.winded = Math.max(0, this.winded - dt); }
  step(dt: number) {
    this.loose -= dt; this.unsteady = Math.max(0, this.unsteady - dt); this.unworn += dt; if (this.broken > 0) { this.broken -= dt; if (this.broken <= 0) this.shield = AGAIN; } else if (this.unworn > RESTS) this.shield = Math.min(1, this.shield + MENDS * dt);
    this.since += dt; this.tapped += dt; this.rests -= dt; this.counter -= dt; this.lurks -= dt; if (this.passing && this.doing !== 'dodge') this.passing = false; if (this.guard) this.since = Math.min(this.since, READY - 1); if (this.busy) this.idle = 0; else this.idle += dt;
    if (this.asked && (this.left -= dt) <= 0) this.asked = null; if (this.idle > LINKS) this.conclude(); this.breathe(dt);
    this.machine.step(dt);
  }
}
