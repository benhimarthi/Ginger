/** What somebody who fights is doing right now, as a state machine. It knows moves, buttons and time; not a single bone. */
import { lerp } from '../math';
import { Machine, type Table } from './machine';
import { Spirit } from './spirit';
import { done, leads } from './combos';
import { FISTS, follow, type Blow, type Press, type Style } from './style';

/** rest: hands down. ready: hands up. guard: behind his arms. wind, charge (the button is still held: he stays drawn back and gathers strength), strike, hold, recover: a blow drawn back, on its way, where it landed, coming home. dodge: out of the way of whatever comes. parry: his arm knocks it aside. hurt: hit, he can do nothing. */
export type Doing = 'rest' | 'ready' | 'guard' | 'wind' | 'charge' | 'strike' | 'hold' | 'recover' | 'dodge' | 'parry' | 'hurt';
export type Slip = 'back' | 'spot' | 'in'; export type Form = 'duck' | 'sway' | 'lift';
/** Seconds: two buttons this close are pressed together; a dodge lasts, and nothing lands for; a press during another move still counts for so long; a combination goes on if the next press comes within the second; hands stay up for the third. */
/** A dodge just in time gives him so much of his guard back, also when it was broken. */
export const DODGED = .25;
const TOGETHER = .1, DODGES = .36, SLIPS = .3, KEEPS = .35, /** And so many more after it wait for so long each. */ WAITS = 3, /** After a dash into the next combination nobody gets away for so long, s. */ LINKED = .85, /** Nor after the last blow of one, as long as he has the energy for that dash. */ STILL = .45, LATER = .8, LINKS = .5, READY = 3;
/** A guard gives way after so much damage caught on it, and for so long he cannot take it up again; it comes back after a moment without a blow, so much a second; and what it is worth when it is back. */
/** A parry takes so long, and only this first part of it meets a blow, s. */
const PARRIES = .34, MEETS = .22;
const /** Seconds before he can strike again after a hit. */ DIZZY = .5, /** A blow that met nothing takes so much longer to come home. */ WHIFFS = 1.5, HOLDS = 42, BROKEN = 1.7, /** Nothing meets him for so long when he gets away, s. */ ESCAPES = .3, RESTS = 1.1, MENDS = .3, AGAIN = .6, /** Stunned by that, s. */ REELS = .6;
/** So many moves in a row that lead nowhere, and it is over; one of the combinations goes on to its end. After it he has to get his breath back before he can strike again, s. */
const PACKAGE = 3, BREATH = .5;
/** A button held for so long is no quick blow any more; from then on it takes so long until all his strength is in it, and he can keep it for so long, s. */
const HELD = .2, GATHERS = .7, KEPT = 1.6, /** With that much in it nothing stops him any more. */ STEADY = .5;
/** The super move: he gathers for so long, then he rushes at him for so long at the most, s. */
const SURGES = .5, RUSHES = .45;
/** Seconds before he lets go of a big one that everybody can see it coming. */
const TELLS = .3, /** Whose series is dodged is off his balance for so long, s. */ SPOILT = .9;
/** This much of the way home, and the next move of a combination may start: fists, feet. */
const CHAINS = { hand: .3, foot: .75 };

const STATES: Table<Doing, Fighter> = {
  rest: { enter: c => c.forget(), to: [{ go: 'wind', when: c => c.wants }, { go: 'guard', when: c => c.covers }, { go: 'ready', when: c => c.engaged }] },
  ready: { enter: c => c.finish(), to: [{ go: 'wind', when: c => c.wants }, { go: 'guard', when: c => c.covers }, { go: 'rest', when: c => !c.engaged }] },
  guard: { to: [{ go: 'wind', when: c => c.wants }, { go: 'ready', when: c => !c.covers }] },
  wind: { enter: c => c.begin(), to: [{ go: 'charge', when: (c, t) => t >= c.time(0) && c.waits }, { go: 'strike', when: (c, t) => t >= c.time(0) }] },
  charge: { to: [{ go: 'wind', when: (c, t) => c.unleashed && t >= SURGES && (c.there || t >= SURGES + RUSHES) }, { go: 'wind', when: (c, t) => c.full && !c.unleashed && (!c.waits || t > (GATHERS + KEPT) * c.pace) }, { go: 'strike', when: (c, t) => !c.unleashed && (!c.waits || t > (GATHERS + KEPT) * c.pace) }, { go: 'wind', when: c => !c.blow!.charges && c.holding_ >= HELD }] },
  strike: { enter: c => c.release(), to: [{ go: 'hold', when: (c, t) => c.met || t >= c.time(1) }] },
  hold: { to: [{ go: 'recover', when: (c, t) => t >= c.time(2) }] },
  recover: { enter: c => c.falter(), to: [{ go: 'wind', when: (c, t) => c.series && t >= c.time(3) * .3 }, { go: 'wind', when: (c, t) => c.wants && t >= c.time(3) / (c.whiffed ? WHIFFS : 1) /* who goes on with his combination does not wait */ * (c.blow!.leg ? CHAINS.foot : CHAINS.hand) }, { go: 'ready', when: (c, t) => t >= c.time(3) }] },
  dodge: { to: [{ go: 'wind', when: (c, t) => c.wants && !c.passing && t >= DODGES * .7 }, { go: 'ready', when: (c, t) => t >= DODGES }] },
  parry: { to: [{ go: 'wind', when: (c, t) => c.wants && c.evaded && t >= PARRIES * .5 }, { go: 'ready', when: (c, t) => t >= PARRIES }] },
  hurt: { enter: c => c.forget(), to: [{ go: 'ready', when: (c, t) => t >= c.dazed && !c.caught }] },
};

export class Fighter {
  private machine = new Machine<Doing, Fighter>(STATES, 'rest', this);
  /** The move under way or just done, and those before it in this combination. */
  move: string | null = null; chain: string[] = [];
  /** What each of them really was, where the distance turned it into another. */ private turned: (string | undefined)[] = []; get played() { return this.chain.map((m, i) => this.turned[i] ?? m); }
  /** It has hit something. */
  met = false;
  /** Kept up by himself: behind his arms. */
  guard = false; low = false; into = false; up_ = false; air = false; dazed = 0; /** How much longer than usual everything takes him. */ pace = 1;
  /** Seconds since the last blow, given or taken. */
  since = 99;
  /** How far away the other one is, m; null: nobody says, and every move is as written down. */ gap: number | null = null; /** The only button this combination has needed so far. */ private solo: Press | null = null;
  private asked: Press | null = null; private left = 0; private idle = 99;
  constructor(public style: Style = FISTS) {}
  /** Something else in his hands, or nothing any more: another way of fighting. */
  adopt(style: Style) { if (style === this.style) return; this.forget(); if (this.busy || this.doing !== 'rest') this.machine.go(this.engaged ? 'ready' : 'rest'); this.style = style; this.chain = []; this.move = null; }

  get doing() { return this.machine.at; }
  get t() { return this.machine.t; }
  get busy() { return this.blow !== null; }
  get blow() { const { doing: d } = this; return this.move && (d === 'wind' || d === 'charge' || d === 'strike' || d === 'hold' || d === 'recover') ? this.loaded ?? this.style.moves[this.move] : null; }
  /** Which of his buttons are down right now, and which one this move came from. */
  held = { punch: false, kick: false }; private button: 'punch' | 'kick' | null = null;
  /** For how long it has been, since the move began, s; how much strength is in it, 0 to 1; and the blow with that in it, once it is on its way. */
  holding_ = 0; load = 0; private loaded: Blow | null = null;
  /** He stays drawn back as long as the button of this blow is held. Not every blow is one to gather for. */
  get waits() { const { button: b, blow: s } = this; return !!b && this.held[b] && !!this.style.held && !!this.style.moves[this.style.held[b]].charges && !!s && (!!s.charges || !s.grabs && !s.flips && !s.sweeps && s.aim !== 'shin' && !(s.leaps && !s.leg) && !this.air && !this.low); }
  /** Gathering for a big one; and all his strength is in it. */
  get gathers() { return this.doing === 'charge' && !!this.blow?.charges; }
  get full() { return this.load >= 1 && !!(this.blow?.charges || this.blow?.series) && !!this.style.series; }
  /** What he has built up, and that he has let all of it go: from the first moment to the last blow nothing stops him but the heel of a backflip, or somebody who is quicker. */
  readonly spirit = new Spirit(); unleashed = false; /** Near enough to begin. */ there = false;
  /** False: there is not enough of it, or he cannot right now. */
  unleash() {
    const { doing: d, style: s } = this; if (!this.spirit.full || !s.held || !s.series || d === 'hurt' || d === 'dodge' || d === 'parry' || this.caught || this.passing || this.blow?.series || this.blow?.flips || this.blow?.grabs || this.blow?.leaps) return false;
    this.forget(); this.spirit.spend(); this.winded = this.dizzy = 0; this.missed = this.met = this.there = false; this.since = 0; this.strong = 1; this.unleashed = true; this.load = 1; this.button = null; this.move = s.held.punch; this.chain = [this.move]; this.row = 1; this.queue = [...s.series.super]; this.machine.go('charge'); return true;
  }
  /** On his way to him, in the middle of the super move. */
  get rushes() { return this.unleashed && this.doing === 'charge' && this.t >= SURGES; }
  /** That is the end of it. */
  subside() { if (!this.unleashed) return; this.unleashed = false; this.queue = []; this.load = 0; }
  /** Seconds until he means to let go of it, if he knows. */
  announces: number | null = null;
  /** A big one is on its way. 1: he gathers for it and can still be stopped; 2: not any more; 3: here it comes. */
  get alarm(): 0 | 1 | 2 | 3 { const { blow: s, announces: a } = this; return this.unleashed && this.doing === 'charge' ? this.t < SURGES - TELLS ? 2 : 3 : this.gathers ? a !== null && a <= TELLS ? 3 : this.steady ? 2 : 1 : s?.flips && !s.series && this.doing === 'wind' ? 3 : 0; }
  /** What lands first when he lets go of it now. */
  get opens(): Blow | null { if (this.unleashed) return this.style.moves[this.queue[0]] ?? null; const s = this.style.series?.[this.button!]; return s?.length && this.gathers && this.load + (this.announces ?? 0) / GATHERS / this.pace >= .98 ? this.style.moves[this.style.series![this.button!][0]] : this.blow; }
  /** One of a series was dodged: the rest of it is gone as well, and he stumbles after it. */
  spoil() { this.unleashed = false; this.queue = []; this.load = 0; this.unbalance(SPOILT, .5); }
  /** Half of it is in there: whatever hits him now hurts, but does not stop him. */
  get steady() { return this.unleashed || this.gathers && this.load >= STEADY; }
  /** The rest of the series is still to come. */
  get series() { return this.queue.length > 0; }
  /** What is stronger wins: gathered for before not, a leg before an arm. */
  get rank() { const { blow: s } = this; return !s ? 0 : ((s.charges || s.series) && this.load >= STEADY ? 2 : 0) + (s.cut ? 1.5 : +s.leg); }
  release() { const s = this.style.moves[this.move!], c = s.charges, k = this.load; this.loaded = c ? { ...s, push: s.push + (c.push - s.push) * k, damage: s.damage + (c.damage - s.damage) * k } : null; }
  get engaged() { return this.since < READY; }
  /** Seconds until he can strike again after a combination; as long as the other one is still flying from it, it is not over. */
  winded = 0; flying = false; /** Moves without a pause, linked or not. */ row = 0;
  /** That button carries the combination on, or there is none yet. */
  private goes(p: Press) { return this.row < PACKAGE || !!this.onward(p); }
  private onward(p: Press) { const { low, into, up_: up } = this, { combos } = this.style; return leads(combos, this.chain, p, { low, into, up }) ?? (this.solo === p ? leads(combos, this.chain, p === 'punch' ? 'kick' : 'punch') : null) /* one button alone gets to the end as well */; }
  /** The combination this was the last move of, or null. */
  get ends() { return done(this.style.combos, this.chain); }
  /** There is more to come after this one, if he presses on. */
  get flows() { return this.chain.length > 1 && !this.series && (!!this.onward('punch') || !!this.onward('kick')); }
  /** The combination is over. */
  protected conclude() { const n = this.row; if (this.landed && this.ends && this.spirit.links) this.still = STILL; this.landed = false; this.chain = []; this.row = 0; if (n >= PACKAGE) this.winded = Math.max(this.winded, BREATH); }
  /** Through his guard: that gives him new breath, and the blows so far do not count. */
  fresh() { this.row = this.winded = 0; }
  /** With a dash he can break off this combination, once a blow of it got through, also just after its last one, and begin another: the other one stays caught meanwhile, for `linked` s. */
  linked = 0; private still = 0; /** Whoever he has caught stays caught, though no blow is on its way. */ get grips() { return this.linked > 0 || this.still > 0; }
  /** It goes on, or it could: this blow puts nobody down who is caught in it. Only the last one does, when he has no energy left for another. */
  stays(/** Damage this blow does: that brings some, too. */ damage: number) { const { blow: s, ends } = this; return !!s && !this.unleashed && !this.series && !s.series && !s.grabs && this.chain.length > 0 && (!ends || this.spirit.linksAfter(damage)); }
  /** Another combination has begun that way: whoever counts them has to be told. */ renewed = false;
  get links() {
    const { blow: s } = this; if (!this.spirit.links || this.series || this.unleashed || this.caught) return false; if (this.still > 0 && !s) return true;
    return this.landed && this.chain.length > 0 && !s?.charges && !s?.series && !s?.grabs && (!!this.ends || !s?.flips && !s?.leaps) && (this.busy || this.idle < LINKS);
  }
  /** So far that it can start now: the blow under way has done its work, and he is on his feet. */
  get breaks() { const { blow: s } = this; return this.links && !s?.flips && !s?.leaps && (!s || this.doing === 'recover' || this.doing === 'hold' && this.part > .5 || this.doing === 'wind'); }
  /** One of this combination has got through. */ landed = false;
  renew() { if (!this.breaks || !this.spirit.link()) return false; this.chain = []; this.row = 0; this.winded = 0; this.landed = false; this.asked = null; this.after = []; this.still = 0; this.linked = LINKED; this.renewed = true; this.machine.go('ready'); return true; }
  /** Nothing leads on from its last move: over at once. */
  finish() { this.unleashed = false; const { chain, row } = this; if (row >= PACKAGE && (this.ends || this.style.moves[chain.at(-1)!]?.series)) this.conclude(); }
  /** To push somebody off he always has breath enough. */
  get wants() { const { asked: p } = this; return p !== null && (p === 'shove' || this.dizzy <= 0) && (p === 'shove' || this.flying || this.winded <= 0 && this.goes(p)); }
  time(n: 0 | 1 | 2 | 3) { return (this.style.moves[this.move!].times[n]) * this.pace * (n === 3 && this.whiffed ? WHIFFS : 1); }
  /** Into thin air: it takes him longer to get his balance back. Not in the middle of a series, nor when he comes down from the air anyway. */
  whiffed = false; falter() { const s = this.blow; this.whiffed = !!s && !this.met && !this.series && !s.flips && !s.leaps && !s.grabs && !!s.damage; }
  /** Open: whoever hits him now, in the middle of his own blow or after one that met nothing, hits him harder. */
  get open() { const { doing: d } = this; return !this.steady && this.busy && (d === 'wind' || d === 'charge' || d === 'strike' || d === 'recover' && this.whiffed); }
  /** How far through this state, 0 to 1. */
  get part() { const n = ['wind', 'strike', 'hold', 'recover'].indexOf(this.doing); return this.doing === 'charge' ? 1 : n < 0 ? 0 : Math.min(1, this.t / this.time(n as 0 | 1 | 2 | 3)); }
  /** On its way, and has not hit anything yet. */
  get live() { return !this.met && !this.missed && (this.doing === 'hold' || this.doing === 'strike' && (this.blow!.cut ? !!this.blow!.cut.thrust || this.part > .3 : this.blow!.path === 'straight' && (!this.blow!.leg || this.blow!.flips) || this.part > (this.blow!.knee ? .85 : this.blow!.leg ? .8 : .6))); /* one from below goes up in front of him first, and a leg has to be nearly stretched */ }
  /** Seconds until it lands, or null. */
  get due() { return this.doing === 'wind' ? this.time(0) - this.t + this.time(1) : this.doing === 'charge' ? this.gathers ? null : this.time(1) : this.doing === 'strike' && !this.met ? this.time(1) - this.t : null; }

  press(p: Press) {
    const both = this.tapped < TOGETHER && (this.last_ === 'punch' && p === 'kick' || this.last_ === 'kick' && p === 'punch'); this.last_ = p; this.tapped = 0; if (this.asked && !both && this.busy && this.row && !this.blow?.series && p !== 'shove' && this.asked !== 'shove') { if (this.after.length < WAITS) this.after.push(p); return; } this.asked = p; this.left = this.busy ? LATER : KEEPS; this.after = [];
    if (both && this.style.start.throw && !this.blow?.series) { this.next = null; this.asked = 'throw'; if (this.doing === 'wind' || this.doing === 'charge' || this.doing === 'strike' && !this.met) { this.chain.pop(); this.row--; this.machine.go('wind'); } }
  }
  /** Pressed as well while the one before was still waiting for its turn: quick fingers lose nothing of a combination. */ private after: Press[] = [];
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
  /** Something thrown at him: he is out of its way, or knocks it aside. */
  get slipsThrown() { return this.loose > 0 || this.doing === 'dodge' && this.t < DODGES * .95; } get wardsThrown() { return this.wards; }
  parries(b: Blow) { return this.wards && !b.grabs && !b.knee && !b.flips && b.aim !== 'shin'; }
  /** His blow meets the other one's on the way: neither gets through, the arm or the leg springs back. */
  clash() { this.missed = true; this.since = 0; this.machine.go('recover'); this.whiffed = false; }
  /** It was in time. */
  evaded = false; /** On his way past the other one, to behind him. */ passing = false; /** From there his next blow is a big one, for so long, s; and this one is. */ lurks = 0; big = false;
  evade() { if (this.doing === 'dodge' && !this.evaded) { this.shield = Math.min(1, this.shield + DODGED); this.broken = 0; } this.evaded = true; this.rests = 0; this.counter = .8; }
  pass() { this.machine.go('dodge'); this.passing = true; }
  past() { this.passing = false; this.machine.go('ready'); this.counter = this.lurks = 1; }
  /** The other one was not there any more. */
  missed = false;
  /** After a dodge that was needed, the next blow is stronger. */
  counter = 0; strong = 1;
  begin() {
    const { next } = this; this.next = null; this.loaded = null; this.missed = this.met = false; this.since = this.idle = 0;
    if (next === 'big') { this.load = 0; this.move = this.style.held![this.button!]; this.chain[this.chain.length - 1] = this.move; this.turned[this.chain.length - 1] = undefined; return; } // still held: it becomes a big one
    if (next === 'series') { // one after the other, by itself
      if (!this.queue.length) { this.queue = [...this.style.series![this.button!]]; this.button = null; this.chain.pop(); this.row--; }
      const m = this.queue.shift()!; this.move = this.style.moves[m].flips && !this.roomy ? this.style.series!.cramped : m; this.chain.push(this.move); this.turned[this.chain.length - 1] = undefined; this.row++; this.asked = null; return;
    }
    this.load = 0; this.queue = []; this.holding_ = 0; this.button = this.asked === 'punch' || this.asked === 'kick' ? this.asked : null;
    if (this.idle > LINKS) this.conclude(); const last = this.turned[this.chain.length - 1] ?? this.chain.at(-1), air = this.air && !(last && this.style.moves[last]?.leaps) /* still coming down from his own leap: that goes on */, on = !air && !!this.onward(this.asked!); const asked = this.asked!, next_ = on ? this.onward(asked)! : follow(this.style, [], asked, { low: this.low, into: this.into, up: this.up_, air }), plain = on || next_ === this.style.start[asked]; this.solo = on && this.solo !== asked ? null : asked; this.move = next_; this.strong = this.counter > 0 ? 1.35 : 1; this.big = this.lurks > 0; this.lurks = 0; this.missed = false; this.counter = 0; if (this.style.moves[this.move].flips && on && !this.roomy && this.style.series) this.move = this.style.series.cramped; if (!on) { this.chain = []; this.landed = false; }
    this.chain.push(this.move); if (plain && this.solo && this.button && this.gap !== null && !this.ends) this.move = this.style.alone?.(this.button, this.chain.length - 1, this.gap) ?? this.move; /* it counts as what is written down */ this.turned[this.chain.length - 1] = this.move; this.row++; this.asked = this.after.shift() ?? null; this.left = LATER; this.met = false; this.since = this.idle = 0;
  }
  /** What the next move is to be, when it is not one he asks for: the big one, or the next of the series; what is left of that; and whether there is room behind him. */
  private next: 'big' | 'series' | null = null; private queue: string[] = []; roomy = true;
  forget() { this.unleashed = false; this.loaded = null; this.load = 0; this.queue = []; this.button = this.next = null; this.move = this.asked = null; this.after = []; this.conclude(); this.met = false; }
  land() { this.met = true; this.since = 0; if (this.doing === 'strike') this.machine.go('hold'); }
  /** His guard is whole again at once: he got away, or is down. */
  mend() { this.shield = 1; this.broken = 0; }
  /** What is left of his guard, 0 to 1, and for how long it is broken. */
  shield = 1; broken = 0; private unworn = 9;
  /** While it is broken: how much of it has come back, 0 to what he starts again with. */ get regains() { return this.broken > 0 ? AGAIN * (1 - this.broken / BROKEN) : null; }
  get covers() { return this.guard && this.broken <= 0; }
  /** The least a charged blow of his takes off a whole guard, 0 to 1: a good chunk when it is half charged. Only a series takes all of it. */
  get chunk() { const { load: k, loaded: b } = this; return !b ? 0 : (k < .5 ? lerp(.25, .6, k * 2) : lerp(.6, .8, k * 2 - 1)) + .1 * +b.leg; }
  /** So much of it is gone at the least, once `damage` has been caught on it as well. */
  chip(least: number, damage: number) { this.shield -= Math.max(0, least - damage / HOLDS); }
  /** A blow caught on his arms, worth so much damage. True: that was too much for them. */
  wear(damage: number) {
    this.unworn = 0; this.since = 0; this.shield -= damage / HOLDS; if (this.shield > 1e-6) return false;
    this.shield = 0; this.broken = BROKEN; this.hurt(REELS); return true;
  }
  /** Hit by a fist or a foot: for so long he is a little dizzy and cannot strike back, s; he can cover himself, dodge and step away as soon as he stands firm. */
  dizzy = 0; daze(more = 1) { if (!this.steady) this.dizzy = DIZZY * more; }
  /** Hit himself: what he was about to do is gone, for `secs`. */
  hurt(secs: number) { if (this.steady) return; this.dazed = Math.max(secs, this.unsteady); this.since = this.linked = this.still = 0; this.landed = false; this.chain = []; this.row = 0; this.machine.go('hurt'); }
  /** In the middle of the other one's combination: he can do nothing until that is over, except get away from it. */
  caught = false; private loose = 0;
  /** Out of it, and what is on its way already misses him. */
  escape() { this.caught = false; this.unsteady = this.dazed = 0; this.loose = ESCAPES; }
  /** Hit in the belly: for so long he is folded over it, s, and how far, 0 to 1. */
  gutted = 0; folds = 0; gutFor = 0;
  gut(push: number) { if (this.steady) return; this.gutted = Math.max(this.gutted, .5 + push / 250); this.folds = Math.max(this.gutted > .1 ? this.folds : 0, Math.min(1, .55 + push / 220)); }
  /** Run into: off his balance, and open to whatever comes, for `secs`. */
  unsteady = 0; /** How badly, 0 to 1. */ sways = 1;
  unbalance(secs: number, sways = 1) { if (this.steady) return; this.unsteady = secs; this.sways = sways; this.hurt(secs); }
  /** He needs his hands for something else. */
  stop() { if (this.doing !== 'rest') this.machine.go('rest'); this.since = Math.max(this.since, READY); this.asked = null; }
  protected breathe(dt: number) { this.linked = Math.max(0, this.linked - dt); this.still = Math.max(0, this.still - dt); if (!this.flying) this.winded = Math.max(0, this.winded - dt); }
  step(dt: number) {
    this.loose -= dt; this.dizzy = Math.max(0, this.dizzy - dt); this.gutted = Math.max(0, this.gutted - dt); this.gutFor = this.gutted ? this.gutFor + dt : 0; if (!this.gutted) this.folds = 0; this.unsteady = Math.max(0, this.unsteady - dt); this.unworn += dt; if (this.broken > 0) { this.broken -= dt; if (this.broken <= 0) this.shield = AGAIN; } else if (this.unworn > RESTS) this.shield = Math.min(1, this.shield + MENDS * dt);
    this.since += dt; this.tapped += dt; this.rests -= dt; this.counter -= dt; this.lurks -= dt; if (this.passing && this.doing !== 'dodge') this.passing = false; if (this.guard) this.since = Math.min(this.since, READY - 1); if (this.busy) this.idle = 0; else this.idle += dt;
    if (this.asked && (this.left -= dt) <= 0) this.asked = null; if (this.idle > LINKS) this.conclude(); this.breathe(dt);
    if (this.doing === 'wind' || this.doing === 'charge') this.holding_ += dt; if (this.gathers && !this.unleashed) { this.load = Math.min(1, this.load + dt / GATHERS / this.pace); this.since = 0; }
    this.next = this.doing === 'charge' ? this.unleashed ? 'series' : !this.blow!.charges ? 'big' : this.full ? 'series' : null : this.doing === 'recover' && this.series ? 'series' : null; this.machine.step(dt);
  }
}
