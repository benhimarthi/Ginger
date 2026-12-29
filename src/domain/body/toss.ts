/** A hand grenade: off his belt, the pin out, the arm back over his shoulder, and thrown. The arm follows the grenade; hips and legs go on with what they do. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { bend } from './figure';

/** He carries this many; so many seconds after he has used one there is another on his belt; and from his hand to the bang it takes so long. */
export const NADES = 4, ANOTHER = 9, FUSE = 2.6;
/** What it falls with, m/s²: the same as the world's. */
export const PULL = 10.5;
/** How fast he can throw it, m/s: a beginner and a master; how far off it goes at worst, rad, and how much too fast or too slow. */
const HARD = [11.5, 17] as const, OFF = [5 * RAD, .5 * RAD] as const, ROUGH = [.08, .01] as const;
/** Seconds for each part of it: a beginner and a master. */
const TAKES = { reach: [.3, .16], pin: [.34, .18], wind: [.24, .13], hurl: [.26, .19], after: [.3, .2] } as const;
type Stage = keyof typeof TAKES;
/** Where the hand is, from the middle of his shoulders: at the pin, all the way back, at the top, where it lets go, and at the end; m. */
const AT = { pin: { x: .22, y: -.2 }, back: { x: -.34, y: .26 }, top: { x: -.04, y: .74 }, off: { x: .34, y: .42 }, end: { x: .3, y: -.34 } };
/** Of the way from back to end, it leaves the hand here. */
const LEAVES = .5;

export interface Thrown { from: Vec; vel: Vec; fuse: number }

/** How to throw it from the hand so that it comes down at `to`, both from the same point, as easily as possible; no harder than `most`. */
export function lob(to: Vec, most: number): Vec {
  const f = Math.sign(to.x) || 1, x = Math.max(.4, Math.abs(to.x)), a = Math.PI / 4 + Math.atan2(to.y, x) / 2, c = Math.cos(a), v = Math.sqrt(PULL * x * x / (2 * c * c * Math.max(.02, x * Math.tan(a) - to.y))), k = Math.min(most, v);
  return { x: k * c * f, y: k * Math.sin(a) };
}

export class Toss {
  left = NADES; private wait = 0;
  stage: Stage | null = null; private u = 0;
  /** He has it in his hand; and its pin is out. */
  held = false; live = false;
  /** Which hand. */
  hand = 0;
  /** Left his hand in this very step, or the pin came out. */
  thrown: Thrown | null = null; clicked = false;
  /** How it would fly if he let go now. */
  vel: Vec = { x: 6, y: 6 };
  /** The button was let go: he throws as soon as he can. */
  go = false;
  /** He is at it, from the first reach until the arm has come down. */
  get busy() { return this.stage !== null; }
  /** The arm is back: he only waits for the word. */
  get ready() { return this.stage === 'wind' && this.u >= 1; }
  /** Bent back with the arm, and forward after it, rad. */
  get lean() {
    const u = smooth(this.u); return this.stage === 'pin' ? .05 * u : this.stage === 'wind' ? lerp(.05, -.24, u) : this.stage === 'hurl' ? lerp(-.24, .32, u) : this.stage === 'after' ? .32 * (1 - u) : 0;
  }
  most(skill: number) { return lerp(HARD[0], HARD[1], skill); }
  /** One more on his belt, now and then. */
  refill(dt: number) { this.wait = this.left < NADES ? this.wait + dt : 0; if (this.wait > ANOTHER) { this.wait = 0; this.left++; } }
  start(hand: number) { if (this.busy || !this.left) return; this.stage = 'reach'; this.u = 0; this.hand = hand; this.go = this.live = this.held = false; }
  /** His hands are needed for something else: back on the belt with it, if the pin is still in. Says where it was if it is out. */
  cancel(p: Pose | undefined): Vec | null { const lost = this.live && this.held && p ? { ...p.hands[this.hand] } : null; if (lost) this.left--; this.stage = null; this.held = this.live = this.go = false; this.thrown = null; return lost; }
  /** Where it leaves his hand. */
  from(p: Pose, f: Facing): Vec { const c = mix(p.shoulders[0], p.shoulders[1], .5); return { x: c.x + AT.off.x * f, y: c.y + AT.off.y }; }

  /** `turned`: he looks the right way. Turns the arms of `p` to it. */
  step(dt: number, p: Pose, o: { turned: boolean; both: boolean; skill: number; any: () => number }) {
    this.thrown = null; this.clicked = false; if (!this.stage) return;
    const f = p.facing, h = this.hand, c = mix(p.shoulders[0], p.shoulders[1], .5), at = (q: Vec): Vec => ({ x: c.x + q.x * f, y: c.y + q.y }), belt = { x: p.pelvis.x + f * .1, y: p.pelvis.y + .07 }, own = p.hands[h], was = this.u;
    if (this.stage !== 'wind' || this.u < 1) this.u = Math.min(1, this.u + dt / (lerp(TAKES[this.stage][0], TAKES[this.stage][1], o.skill) * (this.stage === 'pin' && !o.both ? 1.6 : 1))); // with one hand he takes his teeth
    const u = this.u, k = smooth(u); let to = own, other: Vec | null = null, much = 1;
    if (this.stage === 'reach') { this.held ||= u > .5; to = u < .5 ? mix(own, belt, smooth(u * 2)) : mix(belt, at(AT.pin), smooth(u * 2 - 1)); much = u; other = at({ x: AT.pin.x + .06, y: AT.pin.y + .02 }); }
    else if (this.stage === 'pin') { if (was < .55 && u >= .55) this.live = this.clicked = true; const pulls = smooth((u - .5) / .35); to = o.both ? at(AT.pin) : at({ x: .14, y: .1 }); other = at({ x: AT.pin.x + .06 + .2 * pulls, y: AT.pin.y + .02 + .1 * pulls }); }
    else if (this.stage === 'wind') { const l = Math.hypot(this.vel.x, this.vel.y) || 1; to = mix(at(AT.pin), at(AT.back), k); to.y += .12 * Math.sin(Math.PI * k); other = mix(at({ x: AT.pin.x + .26, y: AT.pin.y + .12 }), at({ x: .5 * Math.abs(this.vel.x) / l, y: .5 * this.vel.y / l }), k); } // the other one points the way
    else if (this.stage === 'hurl') {
      const a = Math.min(1, u / LEAVES) ** 1.6, b = smooth((u - LEAVES) / (1 - LEAVES)); to = u < LEAVES ? mix(mix(at(AT.back), at(AT.top), a), mix(at(AT.top), at(AT.off), a), a) : mix(at(AT.off), at(AT.end), b); other = mix(at({ x: .35, y: .25 }), at({ x: -.12, y: -.38 }), k);
      if (this.held && u >= LEAVES) { const [off, rough] = [lerp(...OFF, o.skill) * (o.any() * 2 - 1), 1 + lerp(...ROUGH, o.skill) * (o.any() * 2 - 1)], { x, y } = this.vel; this.thrown = { from: this.from(p, f), vel: { x: (x * Math.cos(off) - y * Math.sin(off)) * rough, y: (x * Math.sin(off) + y * Math.cos(off)) * rough }, fuse: FUSE }; this.held = this.live = false; this.left--; }
    } else { to = at(AT.end); other = at({ x: -.12, y: -.38 }); much = 1 - k; }
    [p.elbows[h], p.hands[h]] = bend(p.shoulders[h], mix(own, to, smooth(much)), SIZE.upper, SIZE.fore, -1, f);
    if (o.both && other) [p.elbows[1 - h], p.hands[1 - h]] = bend(p.shoulders[1 - h], mix(p.hands[1 - h], other, smooth(much)), SIZE.upper, SIZE.fore, -1, f);
    if (u < 1) return; const next: Record<Stage, Stage | null> = { reach: 'pin', pin: 'wind', wind: 'hurl', hurl: 'after', after: null };
    if (this.stage === 'wind' && !(this.go && o.turned)) return; this.stage = next[this.stage]; this.u = 0; if (!this.stage) this.go = false;
  }
  /** The way it would fly from there until it meets something, a point every so often. */
  path(from: Vec, solid: (p: Vec) => boolean) {
    const out: Vec[] = [], q = { ...from }, v = { ...this.vel }, dt = 1 / 60; for (let i = 0; i < 60 * FUSE; i++) { v.y -= PULL * dt; q.x += v.x * dt; q.y += v.y * dt; if (solid(q)) return { points: out, end: { ...q } }; if (i % 4 === 3) out.push({ ...q }); } return { points: out, end: null };
  }
}
export const aimedAt = (aim: Vec, most: number, from: Vec): Vec => { const l = Math.hypot(aim.x, aim.y); if (l > 1.2) return lob({ x: aim.x - from.x, y: aim.y - from.y }, most); const k = most * clamp(lerp(.3, 1, l), 0, 1) / (l || 1); return { x: aim.x * k, y: aim.y * k }; };
