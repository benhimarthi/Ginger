/** The grappling hook: thrown at a ring overhead it flies there trailing its line, catches, and is the rope he swings on until he lets go. Then it is wound in again. */
import { ARM, SIZE } from '../anatomy';
import { clamp, lerp, smooth, type Vec } from '../math';
import type { Pose } from '../pose';
import { Rope } from '../rope';
import type { Ring } from '../terrain';
import { bend } from './figure';

/** How far it reaches from the shoulders, how far to the side at most compared with up, and how fast it flies out and comes back, m/s. */
export const REACH = 9; const ASIDE = 2.6, FLIES = 34, RETURNS = 30;
/** Seconds: the arm swings back, then up, and lets go of the hook. */
const BACK = .1, AWAY = .19;
/** From the shoulders to the upper hand. */
const HOLD = .52, POINTS = 14, SHORTEST = .7;

export class Grapple {
  state: 'in' | 'throw' | 'out' | 'held' | 'back' = 'in';
  /** Where the hook is. */
  head: Vec = { x: 0, y: 0 };
  /** The ring it would go for now. */
  aim: Ring | null = null;
  /** What he hangs on once it holds. */
  rope: Rope | null = null;
  /** The line he still hangs on while he throws again. */
  last: Rope | null = null;
  private ring: Ring | null = null; private to: Vec = { x: 0, y: 0 };
  /** Seconds in this state; and how much of the arm the throw has. */
  private t = 0; private k = 0; private a = 0;
  constructor(readonly rings: readonly Ring[]) {}

  /** The nearest ring that way, or failing that the nearest behind; `clear`: nothing stands between. */
  look(from: Vec, way: number, swinging: boolean, clear: (a: Vec, b: Vec) => boolean) {
    let best: Ring | null = null, least = Infinity;
    for (const r of this.rings) {
      const dx = (r.x - from.x) * way, up = r.y - from.y, d = Math.hypot(dx, up);
      if (d > REACH || up < 1 || Math.abs(dx) > up * ASIDE || this.state === 'held' && r === this.ring || swinging && dx < .5) continue;
      const far = d + (dx < -.6 ? REACH : 0); if (far < least && clear(from, r)) { best = r; least = far; }
    }
    this.aim = best;
  }
  get free() { return this.state === 'in' || this.state === 'back' || this.state === 'held'; }
  /** At the ring it looks at, or, with none in reach, just up ahead. */
  throw(from: Vec, facing: number) { this.ring = this.aim; this.to = this.aim ?? { x: from.x + facing * 3.4, y: from.y + 3 }; if (this.state === 'held') this.last = this.rope; this.state = 'throw'; this.t = 0; }
  /** True at the moment it catches. */
  step(dt: number, p: Pose, i: number, swinging: boolean, quick: number): boolean {
    this.t += dt; const { state } = this, thrown = state === 'throw' || state === 'out';
    this.k = clamp(this.k + (thrown ? dt / .07 : -dt / .2), 0, 1); if (this.k) this.swingArm(p, i, swinging, quick);
    const hand = p.hands[i];
    if (state === 'in' || state === 'throw') this.head = { ...hand };
    if (state === 'throw' && this.t >= AWAY * quick) { this.state = 'out'; this.t = 0; }
    if (state === 'out' || state === 'back') {
      const to = state === 'out' ? this.to : hand, d = Math.hypot(to.x - this.head.x, to.y - this.head.y), go = (state === 'out' ? FLIES : RETURNS) * dt;
      if (d > go) { this.head.x += (to.x - this.head.x) * go / d; this.head.y += (to.y - this.head.y) * go / d; }
      else { this.head = { ...to }; if (state === 'back') this.state = 'in'; else if (this.ring) return true; else this.back(); }
    }
    return false;
  }
  /** Back a little and up towards the ring, stretched; a hand on another line goes straight up. */
  private swingArm(p: Pose, i: number, swinging: boolean, quick: number) {
    const f = p.facing, s = p.shoulders[i], own = p.hands[i], turn = (v: Vec) => { const a = Math.atan2((v.x - s.x) * f, s.y - v.y); return a < -1.6 ? a + 2 * Math.PI : a; };
    const up = turn(this.to), q = this.state === 'throw' ? smooth((this.t / quick - BACK) / (AWAY - BACK)) : 1;
    if (this.state === 'throw' || this.state === 'out') this.a = lerp(swinging ? up - .7 : -.75, up, q);
    const k = smooth(this.k), a = lerp(turn(own), this.a, k), r = lerp(Math.hypot(own.x - s.x, own.y - s.y), ARM * lerp(.8, .97, q), k);
    [p.elbows[i], p.hands[i]] = bend(s, { x: s.x + Math.sin(a) * r * f, y: s.y - Math.cos(a) * r }, SIZE.upper, SIZE.fore, -1, f);
  }
  /** It holds: a line from the ring to where the hands close on it. */
  hold(shoulder: Vec): { rope: Rope; s: number } {
    const r = this.ring!, d = Math.hypot(shoulder.x - r.x, shoulder.y - r.y), s = Math.max(SHORTEST, d - HOLD), rope = this.rope = new Rope({ x: r.x, y: r.y, length: s + .3 });
    rope.held = { s, at: { x: r.x + (shoulder.x - r.x) * s / d, y: r.y + (shoulder.y - r.y) * s / d } };
    this.state = 'held'; this.last = null; this.t = this.k = 0; this.head = { x: r.x, y: r.y }; return { rope, s };
  }
  back() { if (this.state === 'in') return; this.state = 'back'; this.t = 0; this.rope = null; }
  /** Put away at once. */
  stow() { this.state = 'in'; this.rope = this.aim = this.last = null; this.k = 0; }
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
