/** A firearm in his hands: drawn from the thigh or the back, pointed with one arm or both, fired, kicked back and loaded again. The arms follow the gun. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { fitted, type Attachment } from './attachments';
import { bend } from './figure';

export interface Rocket { size: number; push: number; top: number }
/** What makes one firearm differ from another. */
export interface Firearm {
  name: string; rounds: number;
  /** Seconds between two shots, and to load: a beginner's and a master's. */
  again: number; loads: readonly [number, number];
  /** Worked by hand after each shot: the bolt, or the pump under the barrel, and the seconds that takes a beginner and a master; `loads` is then the time for one round, and he can stop to shoot. Without, it does both by itself. */
  action?: 'bolt' | 'pump'; works?: readonly [number, number];
  /** It goes on firing as long as the trigger is held; every shot lifts the muzzle a little more. */
  auto?: boolean;
  /** Many small ones in each round: how many, how wide they fly apart to each side, rad, and from where on they lose their force, until a tenth is left at `range`, m. */
  pellets?: { count: number; cone: number; fades: number };
  /** Flat on his back: how far behind the middle of his trunk, which is some 10 cm thick to each side, and how much it leans, rad. */
  stow?: { off: number; lean: number; /** How far up along the back, m. */ up?: number };
  /** Lies on his shoulder while he only carries it: where the hand is from the middle of his shoulders, m, and the muzzle above level, rad. */
  rests?: { out: number; down: number; tilt: number };
  /** Shoots one that drives itself and explodes: 1 = a grenade; how much faster it gets every second and at most, m/s. */
  rocket?: Rocket;
  /** From the hand to the muzzle, along the barrel and above it, m. */
  muzzle: { out: number; up: number };
  /** Where its magazine sits, seen from the hand, m, and along which angle it is long, rad: he drops the empty one. */
  magazine?: { x: number; y: number; axis: number };
  /** What one shot heats it, 0 to 1: the hotter the sooner it jams. */
  heats?: number;
  /** Hardly to be heard or seen; it has a big magazine. */
  quiet?: boolean; big?: boolean;
  /** One round in so many can be seen all the way. */
  tracers?: number;
  /** A red beam shows where it points; or a scope: how far he sees with it, m. */
  laser?: boolean; scope?: number;
  /** Where he wears it, how far in front of the shoulders he holds it with both hands, with one and while loading, m, and how much slower it is to draw. */
  worn: 'thigh' | 'back'; reach: readonly [number, number, number]; draw: number;
  /** From the first hand to where the other one holds it and to its magazine, along the barrel and down, m. */
  fore: { out: number; down: number }; well: { out: number; down: number };
  /** How hard it kicks, how much it spreads, and what a bullet does: 1 = the pistol. */
  kick: number; spread: number; power: number;
  /** How fast its bullets fly, m/s, and how far, m. */
  speed: number; range: number;
}
export const PISTOL: Firearm = { name: 'Pistol', rounds: 12, heats: .04, magazine: { x: -.043, y: -.055, axis: 1.27 }, again: .16, loads: [2, 1.05], muzzle: { out: .2, up: .055 }, worn: 'thigh', reach: [.53, .57, .33], draw: 1, fore: { out: -.015, down: .035 }, well: { out: -.015, down: .035 }, kick: 1, spread: 1, power: 1, speed: 75, range: 60 };
/** Bolt action, after a Karabiner 98k, the stock in his shoulder: after every shot he works the bolt by hand, and it is loaded round by round. Five shots, but each hits three times as hard, straighter and further. */
export const CARBINE: Firearm = { name: 'Carbine', rounds: 5, again: .12, loads: [.8, .45], action: 'bolt', works: [1.35, .65], muzzle: { out: .7, up: .05 }, worn: 'back', reach: [.28, .3, .25], draw: 1.6, fore: { out: .27, down: -.012 }, well: { out: .05, down: -.1 }, kick: 1.5, spread: .25, power: 3.2, speed: 140, range: 110 };
/** Pump action: up close nothing hits harder, further away the pellets spread and lose their force. */
export const SHOTGUN: Firearm = { name: 'Shotgun', rounds: 6, again: .1, loads: [.75, .42], action: 'pump', works: [.85, .42], pellets: { count: 8, cone: 4 * RAD, fades: 4 }, stow: { off: .065, lean: -4 * RAD, up: .13 }, muzzle: { out: .52, up: .05 }, worn: 'back', reach: [.28, .3, .24], draw: 1.4, fore: { out: .29, down: -.015 }, well: { out: .09, down: .035 }, kick: 1.9, spread: .7, power: .5, speed: 85, range: 24 };
/** Fires ten rounds a second while the trigger is held. A master keeps it on the target; in a beginner's hands it climbs. */
export const AK47: Firearm = { name: 'AK-47', rounds: 30, heats: .022, tracers: 3, magazine: { x: .13, y: -.06, axis: -1.03 }, again: .1, auto: true, loads: [2.7, 1.45], stow: { off: .105, lean: -6 * RAD, up: .1 }, muzzle: { out: .56, up: .05 }, worn: 'back', reach: [.28, .3, .24], draw: 1.4, fore: { out: .25, down: -.012 }, well: { out: .1, down: .09 }, kick: .25, spread: .75, power: 1.1, speed: 110, range: 80 };
/** After an RPG-7: one rocket at a time, on his shoulder. It flies slowly enough to be seen, and whoever is near where it hits is blown away, he too. The gas that leaves behind him takes the kick. */
export const RPG: Firearm = { name: 'RPG', rounds: 1, again: .5, loads: [4, 2.2], rocket: { size: 1.7, push: 45, top: 48 }, stow: { off: .06, lean: 7 * RAD, up: .28 }, rests: { out: .2, down: .05, tilt: 21 * RAD }, muzzle: { out: .36, up: .075 }, worn: 'back', reach: [.2, .22, .06], draw: 2.2, fore: { out: .15, down: 0 }, well: { out: .4, down: -.04 }, kick: .3, spread: .45, power: 3.5, speed: 16, range: 75 };
/** He carries this many firearms at most. */
export const CARRIES = 5;
/** The barrel is this much above the shoulders, m. */
export const BARREL = .125;
/** The knob of the bolt, from the hand: turned down, and how much it is lifted and pulled back, m. */
export const KNOB = { x: -.015, y: .045, up: .06, back: .11 };
/** How far the pump slides back, m. */
export const PUMPS = .1;
/** How much it turns with the forearm that carries it, and how far the muzzle hangs below it, rad. */
const WRIST = [.65, -18 * RAD] as const;
/** A long one is carried with both hands before the chest, after two recordings (Mixamo's Rifle Run and Rifle Crouch Walk): the hand on the grip from the middle of his shoulders, m, and the muzzle above level, rad. Not running it points down; running it is nearly level. */
const LOW = { out: .1, down: .3, tilt: -27 * RAD }, RUNS = { out: .1, down: .25, tilt: 6 * RAD };
/** How far it goes along with the swing his arms would have, and how much it rocks with it, rad per m. */
const ROCKS = { along: .09, tilt: .24 };
/** How far the shoulders go along when the hands are pushed back. */
const GIVES = .35;
/** How far off the shots go at worst, rad: a beginner's hands, on the move, in the air, with one hand. */
const SHAKES = 5.5 * RAD, STEADY = .5 * RAD;

/** How one that can fire by itself does it: as long as the trigger is held, three at a time, or one. */
export const MODES = ['auto', 'burst', 'single'] as const;
/** How many in a burst; */
const BURST = 3;
/** What cools a gun in a second; from this heat on it may jam, how likely at most with every shot, and how long it takes a beginner and a master to clear it, s. */
const COOLS = .1, JAMS = { from: .55, most: .1, clears: [1.7, .75] };
export interface Shot { /** Seen all the way. */ tracer?: boolean; from: Vec; dir: Vec; power: number; speed: number; range: number; /** From the muzzle back to his chest, m: something may already be there. */ behind: number;
  /** The other pellets fly these ways; from `fades` on, m, they lose their force. */ more?: Vec[]; fades?: number; rocket?: Rocket }

export class Gun {
  rounds: number;
  /** What it is with everything that is on it. */
  kind: Firearm;
  constructor(readonly base: Firearm = PISTOL, public on: readonly Attachment[] = []) { this.kind = fitted(base, on); this.rounds = this.kind.rounds; }
  /** 0 = in its holster, 1 = pointed. */
  out = 0;
  /** Seconds since the last shot. */
  since = 9;
  /** Loading: how far, 0 to 1, or null. */
  loading: number | null = null;
  /** How hot it is, 0 to 1. */
  heat = 0;
  /** A round is stuck in it: how far he is with getting it out, 0 to 1, or null. */
  stuck: number | null = null;
  private firing = 0; private rests = 0;
  get mode() { return this.kind.auto ? MODES[this.firing] : 'single'; }
  /** The next way to fire. */
  change() { if (this.kind.auto) { this.firing = (this.firing + 1) % MODES.length; this.rests = this.burst = 0; } }
  /** Puts it on, instead of what was in its place; or takes it off again. */
  attach(a: Attachment) {
    if (!a.fits.includes(this.base.name)) return; const has = this.on.includes(a); this.on = [...this.on.filter(q => q.slot !== a.slot), ...(has ? [] : [a])]; const was = this.kind;
    this.kind = fitted(this.base, this.on); if (this.kind.rounds !== was.rounds) this.rounds = this.rounds === was.rounds ? this.kind.rounds : Math.min(this.rounds, this.kind.rounds);
  }
  /** The same settings as another one of its kind. */
  like(g: Gun) { this.firing = g.firing; this.on = g.on; this.kind = g.kind; this.rounds = this.kind.rounds; this.heat = g.heat; }
  /** How far the handle or the slide is pulled back to clear it, 0 to 1. */
  get racks() { return this.stuck === null ? 0 : Math.abs(Math.sin(this.stuck * 2 * Math.PI)); }
  /** Working the bolt: how far, 0 to 1, or null. */
  working: number | null = null; private cocked = true; private low = 0;
  /** The trigger of one that goes on by itself: held, and how many shots so far. */
  private pulled = false; private burst = 0;
  /** The bolt: how far its handle is lifted and how far it is pulled back, 0 to 1. */
  get bolt() {
    const w = this.working; if (this.kind.action === 'pump') return { lift: 0, back: w === null ? 0 : smooth((w - .08) / .32) - smooth((w - .55) / .35) };
    if (w === null) { const k = this.kind.action === 'bolt' && this.loading !== null ? 1 : 0; return { lift: k, back: k }; }
    return { lift: smooth((w - .12) / .13) - smooth((w - .75) / .13), back: smooth((w - .25) / .22) - smooth((w - .52) / .23) };
  }
  /** The hand the picture can trust to be on it, and where that is from the grip: the other hand leaves it for the bolt and the rounds. */
  steady: { hand: number; off: Vec } = { hand: 0, off: { x: 0, y: 0 } };
  /** Fired in this very step. */
  fired: Shot | null = null;
  /** The trigger was pulled and nothing came. */
  clicked = false;
  /** Which way he wants to point it: rad above level, the way he faces. */
  private aim = 0; private kept = false; private asked = 0;
  /** What the shots do to it: the muzzle up, rad, and the hands back, m. */
  private up = new Spring(); private back = new Spring();
  private hand: Vec = { x: 0, y: 0 }; private t = 0;
  /** Rad above level as it is really held, for the picture and for the bullet. */
  tilt = 0;
  get drawn() { return this.out > .02; }
  /** In his hands, or on its way there: until he puts it away or needs them for something else. */
  get raised() { return this.kept; }
  /** 0 = up where he aims, 1 = he only carries it. */
  carried = 1;
  /** The way the barrel points. */
  dir(f: Facing): Vec { return { x: Math.cos(this.tilt) * f, y: Math.sin(this.tilt) }; }
  /** Where the hand holds it. */
  get grip() { return this.hand; }
  muzzle(f: Facing): Vec { const d = this.dir(f), { out, up } = this.kind.muzzle; return { x: this.hand.x + d.x * out - d.y * f * up, y: this.hand.y + d.y * out + d.x * f * up }; }
  /** How far the last shots have pushed the hands back, m, and how high he points, rad. */
  get pushed() { return this.back.x; }
  get points() { return this.aim; }
  /** Where the hand finds it while he wears it, and how it lies there: in the holster on his thigh, or up along his back. */
  stowed(p: Pose): { at: Vec; tilt: number } {
    const f = p.facing, turn = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, (b.x - a.x) * f); if (this.kind.worn === 'thigh') return { at: mix(p.hips[0], p.knees[0], .22), tilt: turn(p.hips[0], p.knees[0]) };
    const a = turn(p.spine[0], p.spine[3]), m = p.spine[0], { off, lean, up = 0 } = this.kind.stow ?? { off: .055, lean: 4 * RAD, up: .14 }; return { at: { x: m.x + (Math.cos(a) * up - Math.sin(a) * off) * f, y: m.y + Math.cos(a) * off + Math.sin(a) * up }, tilt: a + lean };
  }
  /** Where he carries it while he does not aim: a long one before his chest, if he has both hands for it, else it hangs in the one, along the forearm; the wrist gives a little. */
  private hanging(p: Pose, one: number, both: boolean, runs: number, ground: (x: number) => number): { at: Vec; tilt: number } {
    const e = p.elbows[one], h = p.hands[one], f = p.facing;
    if (this.kind.worn === 'back' && both) {
      const c = mix(p.shoulders[0], p.shoulders[1], .5), swing = clamp((h.x - c.x) * f, -.4, .4), go = (k: 'out' | 'down' | 'tilt') => this.kind.rests?.[k] ?? lerp(LOW[k], RUNS[k], runs), at = { x: c.x + (go('out') + swing * ROCKS.along) * f, y: c.y - go('down') };
      return { at, tilt: this.clear(at, go('tilt') + swing * ROCKS.tilt, f, ground) };
    }
    let a = Math.atan2(h.y - e.y, (h.x - e.x) * f); if (a > 2.4) a -= 2 * Math.PI;
    return { at: h, tilt: this.clear(h, clamp(a * WRIST[0] + WRIST[1], -1.35, .7), f, ground) };
  }
  /** Tilted that much, or as much more as it takes to keep the muzzle off the ground. */
  private clear(h: Vec, t: number, f: Facing, ground: (x: number) => number) {
    const { out } = this.kind.muzzle, free = (a: number) => [.5, .75, 1].every(s => h.y + Math.sin(a) * out * s > ground(h.x + Math.cos(a) * out * s * f) + .06);
    if (free(t)) return t;
    while (t < 1.35 && !free(t)) t += .1; for (let k = 0, d = .05; k < 4; k++, d /= 2) t += free(t) ? -d : d; return t; // up a hill he lifts it
  }
  /** Take it out, without pointing it at anything yet. */
  ready() { this.kept = true; if (!this.rounds) this.loading ??= 0; }

  /** Back where he wears it. */
  holster() { this.kept = false; this.asked = 0; this.loading = this.working = null; this.rests = 0; if (this.stuck !== null) this.stuck = 0; }

  /**
   * `able`: his hands are free for it. `point`: where to, from the shoulders, or null for straight ahead; `holds`: he is taking aim; `fire`: he let go.
   * `arms`: which of the two he has. `moves`: how much he is shaken about, 0 to 1. Turns the arms of `p` to it.
   */
  step(dt: number, p: Pose, o: { able: boolean; point: Vec | null; holds: boolean; fire: boolean; arms: readonly [boolean, boolean]; skill: number; moves: number; heavy: number; any: () => number; /** He puts it away for another one. */ away?: boolean; /** The trigger is held. */ pulls?: boolean; /** How high the ground is there. */ ground?: (x: number) => number; /** How fast he goes, m/s. */ speed?: number }) {
    const f = p.facing, { up, back } = this, one = o.arms[0] ? 0 : 1, both = o.arms[0] && o.arms[1], skill = o.skill; this.t += dt; this.fired = null; this.clicked = false; this.since += dt; if (this.since > .3) this.heat = Math.max(0, this.heat - COOLS * dt);
    if (!o.able || !o.arms[0] && !o.arms[1]) { this.out = Math.max(0, this.out - dt / .12); this.holster(); if (!this.out) return; }
    else if (o.away) { this.holster(); this.out = Math.max(0, this.out - dt / (lerp(.24, .13, skill) * this.kind.draw)); }
    else {
      const auto = this.mode === 'auto', over = auto && this.pulled && !o.pulls && this.burst > 0; if (auto && o.pulls && !this.pulled) this.burst = 0; this.pulled = !!o.pulls;
      if (over) this.asked = 0; else if (o.fire || auto && o.pulls) { this.asked = .5; if (o.fire && this.mode === 'burst') this.rests = BURST; } else if (this.rests > 0) this.asked = .5; else if (this.working === null && this.out >= 1) this.asked = Math.max(0, this.asked - dt); // asked for while he draws it or works the bolt: as soon as that is done
      if (o.holds || this.asked) this.kept = true;
      this.out = clamp(this.out + (this.kept ? dt / (lerp(.3, .15, skill) * this.kind.draw) : -dt / .35), 0, 1);
    }
    if (o.point && (o.holds || o.fire || this.asked)) this.aim = clamp(Math.atan2(o.point.y, Math.max(.05, o.point.x * f)), -80 * RAD, 85 * RAD); else if (!this.raised) this.aim = 0;
    if (this.stuck !== null && this.out >= 1 && (this.stuck += dt / lerp(JAMS.clears[0], JAMS.clears[1], skill) / (both ? 1 : 1.7)) >= 1) { this.stuck = null; this.rounds--; if (!this.rounds) this.loading = 0; } // the stuck one is thrown out
    // Empty: it loads by itself, slowly with one hand.
    if (this.loading !== null) { this.loading += dt / (lerp(this.kind.loads[0], this.kind.loads[1], skill) * (both ? 1 : 1.9)); if (this.loading >= 1) { this.rounds = this.kind.works ? this.rounds + 1 : this.kind.rounds; this.loading = this.rounds < this.kind.rounds ? 0 : null; if (this.loading === null && this.kind.works) this.working = this.kind.action === 'bolt' ? .5 : 0; } }
    if (this.kind.works && this.loading !== null && this.asked && this.rounds) { this.loading = null; this.working = this.kind.action === 'bolt' ? .5 : 0; } // one is enough to shoot: he shuts it
    if (!this.cocked && this.loading === null && this.out >= 1 && this.since > this.kind.again) {
      this.working = (this.working ?? 0) + dt / (lerp(this.kind.works![0], this.kind.works![1], skill) * (both ? 1 : 1.7));
      if (!this.rounds && this.working >= .5 && this.kind.action === 'bolt') { this.working = null; this.loading = 0; } else if (this.working >= 1) { this.working = null; this.cocked = true; } // empty: it stays open while he loads
    }
    this.low = clamp(this.low + (this.loading === null ? -dt : dt) / .18, 0, 1);
    up.step(0, lerp(1.9, 4.2, skill), .62, dt); back.step(0, 5.5, .7, dt);
    // Not aiming, not busy with it: it belongs to the hand, not the hand to it.
    { const busy = o.holds || this.asked > 0 || this.since < .8 || this.loading !== null || this.working !== null || this.stuck !== null || !this.cocked; this.carried = this.out < .05 ? +!busy : clamp(this.carried + (busy ? -dt / lerp(.2, .12, skill) : dt / .3), 0, 1); }
    const hangs = smooth(this.carried), carry = hangs ? this.hanging(p, one, both, clamp(((o.speed ?? 0) - 1.6) / 1.2, 0, 1), o.ground ?? (() => -1e9)) : null, swings = this.kind.worn === 'thigh' || !both ? hangs : 0;
    // Nobody holds it quite still.
    const loose = this.kind.spread * lerp(SHAKES, STEADY, skill) * (both ? 1 : 1.7) * (1 + 1.6 * o.moves), sway = loose * .45 * (Math.sin(this.t * 2.3) * .7 + Math.sin(this.t * 5.7 + 1) * .3);
    const clears = this.stuck === null ? 0 : smooth(Math.min(this.stuck, 1 - this.stuck) / .15), l = this.kind.works ? smooth(this.low) : this.loading === null ? 0 : smooth(Math.min(this.loading, 1 - this.loading) / .16), k = smooth(this.out);
    this.tilt = lerp(this.kind.worn === 'thigh' ? -70 * RAD : this.stowed(p).tilt, lerp(this.aim + sway + up.x, carry?.tilt ?? 0, hangs), k) + l * .35 + clears * .22 + this.bolt.back * (1 - l) * .05;
    { const g = back.x * GIVES, x = -Math.cos(this.aim) * g * f, y = -Math.sin(this.aim) * g; p.shoulders = [0, 1].map(i => ({ x: p.shoulders[i].x + x, y: p.shoulders[i].y + y })) as Pose['shoulders']; } // the shoulders give way
    const s = p.shoulders[one], c = mix(p.shoulders[0], p.shoulders[1], .5), { kind } = this, high = BARREL - kind.muzzle.up, reach = lerp(kind.reach[both ? 0 : 1], kind.reach[2], l) - back.x, at = { x: c.x + Math.cos(this.aim + sway * .6 + up.x * .55) * reach * f, y: c.y + Math.sin(this.aim + sway * .6 + up.x * .55) * reach + high - l * .16 };
    // Out of the holster, up along the body and forward.
    const hip = this.stowed(p).at, mid = { x: c.x + f * .2, y: c.y - .24 }, own = p.hands[one], way = k < .5 ? mix(hip, mid, smooth(k * 2)) : mix(mid, carry ? mix(at, carry.at, hangs) : at, smooth(k * 2 - 1)), take = smooth(this.out / .25);
    [p.elbows[one], p.hands[one]] = bend(s, mix(own, way, take), SIZE.upper, SIZE.fore, -1, f); this.hand = { ...p.hands[one] };
    if (kind.action === 'bolt' && (this.working !== null || l && both)) { // this hand leaves the grip for the bolt, and to fetch rounds; the other one and the shoulder hold it
      const d = this.dir(f), on = (x: number, y: number): Vec => ({ x: this.hand.x + d.x * x - d.y * f * y, y: this.hand.y + d.y * x + d.x * f * y }), { lift, back: pulled } = this.bolt, w = this.working, grabs = w === null ? 0 : smooth(w / .1) - smooth((w - .9) / .1);
      const belt = { x: p.pelvis.x + f * .1, y: p.pelvis.y + .08 }, rounds = mix(on(kind.well.out, -kind.well.down), belt, Math.sin(Math.PI * (this.loading ?? 0)) ** 2);
      const to = mix(mix(this.hand, rounds, both ? l : 0), on(KNOB.x - KNOB.back * pulled, KNOB.y + KNOB.up * lift), grabs); [p.elbows[one], p.hands[one]] = bend(s, to, SIZE.upper, SIZE.fore, -1, f);
    }
    if (both) { // the other hand closes round the first one; to load it goes down to the belt for another magazine
      const g = this.dir(f), w = mix(mix({ x: kind.fore.out, y: kind.fore.down }, { x: kind.well.out, y: kind.well.down }, kind.action === 'bolt' ? 0 : l), { x: .06, y: -.04 }, clears), slid = kind.action === 'pump' ? w.x - PUMPS * this.bolt.back : w.x, under = { x: this.hand.x + g.x * slid + f * .012, y: this.hand.y + g.y * (slid + .015) - w.y }, belt = { x: p.pelvis.x + f * .1, y: p.pelvis.y + .08 }, q = this.loading ?? 0, fetch = kind.action === 'bolt' ? 0 : kind.action ? l * Math.sin(Math.PI * q) ** 2 : l * (q < .55 ? smooth(q / .3) : 1 - smooth((q - .55) / .2)), rack = !kind.action && q > .78 ? Math.sin(Math.PI * clamp((q - .78) / .2, 0, 1)) * .1 : 0, pulls = this.racks * .09;
      const to = mix({ x: under.x - g.x * (rack + pulls), y: under.y + rack * .9 - g.y * pulls }, belt, fetch), i = 1 - one; [p.elbows[i], p.hands[i]] = bend(p.shoulders[i], mix(p.hands[i], to, smooth((this.out - .45) / .5) * (1 - swings)), SIZE.upper, SIZE.fore, -1, f);
    }
    { const i = kind.action === 'bolt' && both && this.out >= 1 ? 1 - one : one; this.steady = { hand: i, off: { x: p.hands[i].x - this.hand.x, y: p.hands[i].y - this.hand.y } }; }
    // His eyes go along the barrel.
    p.headAngle = lerp(p.headAngle, clamp(p.headAngle * .3 - this.aim * .75, -.95, .8), k * (1 - l * .6) * (1 - hangs));
    if (!this.asked || this.out < 1 || this.carried || this.since < this.kind.again || this.loading !== null || this.stuck !== null || !this.cocked) return;
    this.asked = 0; if (this.rests > 0) this.rests--; if (!this.rounds) { this.clicked = true; this.loading = 0; return; }
    const off = this.tilt + (o.any() * 2 - 1) * loose * .5; this.fired = { from: this.muzzle(f), dir: { x: Math.cos(off) * f, y: Math.sin(off) }, power: kind.power, speed: kind.speed, range: kind.range, behind: kind.muzzle.out + .2, tracer: !!kind.tracers && (this.rounds % kind.tracers === 0 || this.rounds <= 4) /* the last ones tell him that it is nearly empty */, rocket: kind.rocket }; this.since = 0; this.rounds--; this.burst++; this.cocked = !kind.works;
    if (kind.pellets) { const { count, cone, fades } = kind.pellets, wide = cone * lerp(1.35, 1, skill); this.fired.fades = fades; this.fired.more = Array.from({ length: count - 1 }, (_, i) => { const a = off + wide * ((i + .5 + (o.any() - .5) * .8) / (count - 1) * 2 - 1); return { x: Math.cos(a) * f, y: Math.sin(a) }; }); }
    const kick = this.kind.kick * lerp(1.9, .75, skill) * (both ? 1 : 1.6) / Math.sqrt(o.heavy); up.v += 8.5 * kick; back.v += (kind.auto ? 7 : kind.worn === 'thigh' ? 6.2 : 4.8) * kick; if (!this.rounds && kind.action !== 'bolt') { this.loading = 0; this.rests = 0; }
    this.heat = Math.min(1, this.heat + (kind.heats ?? 0)); const risk = (this.heat - JAMS.from) / (1 - JAMS.from); if (kind.heats && risk > 0 && this.rounds && o.any() < risk * JAMS.most * (1.4 - skill)) { this.stuck = 0; this.asked = this.rests = 0; this.clicked = true; }
  }
}
