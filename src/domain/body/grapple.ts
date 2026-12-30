/** The grappling hook: it flies out trailing its line and catches. To an edge or a bare surface it pulls him, over the ground it drags him, on a ring it is the rope he swings on until he lets go. Then it is wound in again. */
import { ARM, SIZE } from '../anatomy';
import { clamp, lerp, mix, smooth, type Vec } from '../math';
import type { Pose } from '../pose';
import { Rope } from '../rope';
import type { Decks, Ring } from '../terrain';
import { nearest, pointed, slings, targets, type Anchor } from './aim';
import { bend } from './figure';

/** How fast it flies out and comes back, m/s. */
const FLIES = 34, RETURNS = 30, /** At somebody, who may see it coming. */ AT_FOE = 16;
/** Seconds: the arm swings back, then up, and lets go of the hook. */
const BACK = .1, AWAY = .19;
/** From the shoulders to the upper hand. */
const HOLD = .52, POINTS = 14, SHORTEST = .7;

export class Grapple {
  state: 'in' | 'throw' | 'out' | 'held' | 'back' = 'in';
  /** Where the hook is. */
  head: Vec = { x: 0, y: 0 };
  /** What it would go for now. */
  aim: Anchor | null = null;
  /** What he hangs on once it holds. */
  rope: Rope | null = null;
  /** The line he still hangs on while he throws again. */
  last: Rope | null = null;
  /** What it was thrown at, and what it holds. */
  caught: Anchor | null = null; private to: Vec = { x: 0, y: 0 };
  /** Seconds in this state; and how much of the arm the throw has. */
  private t = 0; private k = 0; private a = 0;
  constructor(readonly rings: readonly Ring[]) {}

  /** Everything he could catch from here, while he is choosing; and where he points. */
  marks: readonly Anchor[] = []; sight: Vec | null = null;
  /** `choosing`: the button is held; `dir`: which way he points, or null for the nearest one ahead, going `way`. */
  look(decks: Decks, from: Vec, way: number, swinging: boolean, choosing: boolean, dir: Vec | null, stands: boolean) {
    const list = targets(decks, this.rings, from), not = this.state === 'held' ? this.caught : null;
    if (dir) { const { aim, end } = pointed(decks, list, from, dir, not, stands); this.aim = aim; this.sight = end; } else { this.aim = nearest(list, from, way, swinging, not); if (choosing && !this.aim && stands) { const { aim } = pointed(decks, list, from, { x: way, y: 0 }, not, true); if (aim?.floor) this.aim = aim; } /* nothing to be seen: along the ground */ this.sight = choosing ? this.aim : null; }
    this.marks = choosing ? list : []; this.pointing = choosing && this.sight ? this.sight : null;
  }
  /** The same in flight. */
  scan(decks: Decks, from: Vec, way: number, choosing: boolean, dir: Vec | null) { const { aim, end } = slings(decks, from, dir, way); this.aim = aim; this.sight = choosing && (aim || dir) ? end : null; this.marks = []; this.pointing = this.sight; }
  blind() { this.aim = this.sight = this.pointing = null; this.marks = []; }
  private pointing: Vec | null = null; /** How far the second hand is with it. */ private pair = 0;
  get free() { return this.state === 'in' || this.state === 'back' || this.state === 'held'; }
  /** At what it is aimed at, or, with nothing there, that way or just up ahead. */
  throw(from: Vec, facing: number) { this.caught = this.aim; this.to = this.aim ?? this.sight ?? { x: from.x + facing * 3.4, y: from.y + 3 }; this.pointing = this.sight = null; this.marks = []; if (this.state === 'held') this.last = this.rope; this.state = 'throw'; this.t = 0; }
  private quick = 1;
  /** Thrown at somebody, it goes where that one goes. */
  after(at: Vec) { if (this.caught?.foe && (this.state === 'throw' || this.state === 'out')) this.to = Object.assign(this.caught, { x: at.x, y: at.y }); }
  /** It has caught somebody. */
  get holds() { return this.state === 'held' && !!this.caught?.foe; }
  /** On its way to somebody: seconds until it is there, or null. */
  get lands() { const { caught: c, state } = this; if (!c?.foe || state !== 'throw' && state !== 'out') return null; return Math.hypot(c.x - this.head.x, c.y - this.head.y) / AT_FOE + (state === 'throw' ? Math.max(0, AWAY * this.quick - this.t) : 0); }
  /** True at the moment it catches. */
  step(dt: number, p: Pose, i: number, swinging: boolean, quick: number, both = false): boolean {
    this.t += dt; this.quick = quick; const { state } = this, thrown = state === 'throw' || state === 'out' || state === 'in' && !!this.pointing || state === 'held' && !!this.pointing;
    this.k = clamp(this.k + (thrown ? dt / (this.pointing && this.free ? .15 : .07) : -dt / .2), 0, 1); if (this.k) this.swingArm(p, i, swinging, quick);
    // Taking aim, the other hand comes to the first one.
    this.pair = clamp(this.pair + (state === 'in' && this.pointing && both ? dt / .2 : -dt / .15), 0, 1);
    if (this.pair && both) { const o = 1 - i, at = p.hands[i], s = p.shoulders[o]; [p.elbows[o], p.hands[o]] = bend(s, mix(p.hands[o], { x: at.x - p.facing * .05, y: at.y - .045 }, smooth(this.pair)), SIZE.upper, SIZE.fore, -1, p.facing); }
    const hand = p.hands[i];
    if (state === 'in' || state === 'throw') this.head = { ...hand };
    if (state === 'throw' && this.t >= AWAY * quick) { this.state = 'out'; this.t = 0; }
    if (state === 'out' || state === 'back') {
      const to = state === 'out' ? this.to : hand, d = Math.hypot(to.x - this.head.x, to.y - this.head.y), go = (state === 'out' ? this.caught?.sling ? FLIES * 2.6 : this.caught?.foe ? AT_FOE : FLIES : this.caught?.sling ? RETURNS * 2 : RETURNS) * dt;
      if (d > go) { this.head.x += (to.x - this.head.x) * go / d; this.head.y += (to.y - this.head.y) * go / d; }
      else { this.head = { ...to }; if (state === 'back') this.state = 'in'; else if (this.caught) return true; else this.back(); }
    }
    return false;
  }
  /** Back a little and up towards the ring, stretched; a hand on another line goes straight up. */
  private swingArm(p: Pose, i: number, swinging: boolean, quick: number) {
    const f = p.facing, s = p.shoulders[i], own = p.hands[i], turn = (v: Vec) => { const a = Math.atan2((v.x - s.x) * f, s.y - v.y); return a < -1.6 ? a + 2 * Math.PI : a; };
    const choosing = this.free && this.pointing, up = turn(choosing || this.to), q = this.state === 'throw' ? smooth((this.t / quick - BACK) / (AWAY - BACK)) : 1;
    if (choosing) this.a = up; // the arm already shows where it will go
    else if (this.state === 'throw' || this.state === 'out') this.a = lerp(swinging ? up - .7 : -.75, up, q);
    const k = smooth(this.k), a = lerp(turn(own), this.a, k), r = lerp(Math.hypot(own.x - s.x, own.y - s.y), ARM * lerp(.8, choosing ? .88 : .97, q), k);
    [p.elbows[i], p.hands[i]] = bend(s, { x: s.x + Math.sin(a) * r * f, y: s.y - Math.cos(a) * r }, SIZE.upper, SIZE.fore, -1, f);
  }
  /** It holds: a line from there to where the hands close on it. */
  hold(shoulder: Vec): { rope: Rope; s: number } {
    const c = this.caught!, r = { x: c.x, y: c.y }, d = Math.hypot(shoulder.x - r.x, shoulder.y - r.y), s = Math.max(SHORTEST, d - HOLD), rope = this.rope = new Rope({ ...r, length: s + .3 });
    rope.held = { s, at: { x: r.x + (shoulder.x - r.x) * s / d, y: r.y + (shoulder.y - r.y) * s / d } };
    this.bite(); return { rope, s };
  }
  /** It holds, and pulls him there. */
  bite() { const { x, y } = this.caught!; if (this.caught!.corner || this.caught!.surface || this.caught!.floor || this.caught!.sling || this.caught!.foe) this.rope = null; this.state = 'held'; this.last = null; this.t = this.k = 0; this.head = { x, y }; }
  /** He is off his feet, but the line still holds. */
  haul() { this.bite(); this.t = 1; }
  /** Winds it in to a hand that has nothing to do with it. */
  wind(dt: number, hand: Vec) { if (this.state !== 'back') return; const d = Math.hypot(hand.x - this.head.x, hand.y - this.head.y), go = RETURNS * dt; if (d <= go) this.stow(); else this.head = { x: this.head.x + (hand.x - this.head.x) * go / d, y: this.head.y + (hand.y - this.head.y) * go / d }; }
  back() { if (this.state === 'in') return; this.state = 'back'; this.t = 0; this.rope = null; }
  /** Put away at once. */
  stow() { this.state = 'in'; this.blind(); this.rope = this.last = null; this.k = 0; }
  /** The line as it runs now, from the hook to the hand or hands; it snakes on the way and pulls straight when it catches. */
  line(hands: readonly Vec[]): Vec[] {
    if (this.state === 'in' || this.state === 'throw') return [];
    const a = this.head, b = hands[0], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, held = this.state === 'held';
    const wave = (held ? .16 * Math.exp(-this.t * 14) : .16) * Math.min(1, d / 2), pts = Array.from({ length: POINTS }, (_, i) => {
      const u = i / (POINTS - 1), w = wave * Math.sin(Math.PI * u) * Math.sin(u * 11 - this.t * 30); return { x: a.x + dx * u - dy / d * w, y: a.y + dy * u + dx / d * w };
    });
    return held && hands[1] ? [...pts, hands[1]] : pts;
  }
}
