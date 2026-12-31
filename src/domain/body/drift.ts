/**
 * Without weight. Whatever speed he has he keeps; he pushes himself off with his legs, lands on them, holds on to what he touches, and pulls himself along the
 * hook. What he pushes goes the other way. Where he is, the rigid bodies say: he only tells them what he does.
 */
import { SIZE } from '../anatomy';
import { clamp, lerp, RAD, Spring, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { wallAhead, type Ground } from '../terrain';
import type { Air, Thing } from '../zone/thing';
import { bend, blend, build, moved, shapeOf, type Shape } from './figure';

/** What he and the rigid bodies tell each other. */
export class Drifter {
  /** He is adrift. */ on = false; at: Vec = { x: 0, y: 0 }; v: Vec = { x: 0, y: 0 };
  /** What he touches: which way is away from it, and how fast it goes there. No thing: the ground. */ touch: { n: Vec; at: Vec; v: Vec; thing: Thing | null } | null = null;
  /** All that could be near him. */ things: readonly Thing[] = [];
  /** Blows on their way, for whoever is hit; and what he has just done, to be heard. */ blows: { at: Vec; dir: Vec; kick: boolean }[] = []; did: 'off' | 'puff' | 'hook' | 'caught' | null = null;
}
export interface Wish { x: number; y: number; jump: boolean; /** Lets go of the hook button, and where he points it. */ hook: boolean; aims: boolean; aim: Vec | null; punch: boolean; kick: boolean; arms: readonly boolean[]; skill: number }

/** Kilograms. */ export const HIM = 74;
/** How large he is to the rigid bodies, m: his legs folded. */ export const GIRTH = .42;
/** m/s: off with both legs, and with nothing to push against. How fast he gets by paddling alone, and how quickly, m/s². */
const OFF = [5.6, 7.4], PUFF = 2.6, PADDLE = 2.7, GAINS = 4.2;
/** Seconds before he can swim on again like that, and in which nothing holds him after a push. */
const AGAIN = .9, FREE = .45;
/** The hook: how far, how fast it flies and how fast it pulls him in, m and m/s. */
export const FAR = 13; const FLIES = 34, REELS = 10;
/** Along a surface, m/s. */
const CREEPS = 2;

const sin = (u: number) => Math.sin(2 * Math.PI * u);
const floating = (u: number): Shape => ({ tilt: 0, rel: [3, 4, 4], head: -8, thigh: [44 + 6 * sin(u), 12 - 6 * sin(u + .1)], knee: [58 - 8 * sin(u), 40 + 7 * sin(u + .2)], foot: [-26, -32], arm: [66 + 9 * sin(u + .3), 34 - 8 * sin(u)], elbow: [34, 44 + 6 * sin(u + .5)] });
/** Head first and long. */
const flying = (u: number): Shape => ({ tilt: 0, rel: [-3, -4, -4], head: -24, thigh: [3 + 5 * sin(u), -5 - 4 * sin(u)], knee: [8, 24 + 5 * sin(u)], foot: [-54, -58], arm: [160 + 4 * sin(u), 22 - 6 * sin(u)], elbow: [10, 24] });
/** Down on both feet, ready to push off again. */
const folded: Shape = { tilt: 0, rel: [10, 10, 8], head: -14, thigh: [104, 88], knee: [122, 112], foot: [18, 24], arm: [58, 36], elbow: [40, 52] };
const pushed: Shape = { tilt: 0, rel: [-4, -5, -4], head: -16, thigh: [4, -8], knee: [5, 12], foot: [-52, -56], arm: [152, 134], elbow: [14, 20] };
/** One arm forward on the line. */
const drawn: Shape = { tilt: 0, rel: [0, -2, -2], head: -18, thigh: [16, -4], knee: [34, 30], foot: [-44, -50], arm: [168, 28], elbow: [6, 40] };
const punches: Shape = { tilt: 0, rel: [12, 10, 8], head: -12, thigh: [52, -14], knee: [66, 24], foot: [-20, -48], arm: [92, -30], elbow: [4, 96] };
const kicks: Shape = { tilt: 0, rel: [-14, -8, -4], head: 14, thigh: [96, 6], knee: [8, 74], foot: [6, -30], arm: [30, -34], elbow: [50, 40] };

export class Drift {
  t = 0; v: Vec; private u = 0; private shape: Shape; private lean = new Spring(); private free = 0; private rest = 0; private pushes = 0; private hit: { t: number; kick: boolean; to: Vec | null; done: boolean } | null = null;
  /** The line: to what, where on it, how much of the way it has gone, and whether it pulls. */
  line: { thing: Thing; spot: Vec; out: number; holds: boolean } | null = null;
  /** What the hook would get now. */ sight: Thing | null = null;
  constructor(pose: Pose, v: Vec, public f: Facing, private him: Drifter) {
    this.v = him.v = { ...v }; him.at = { ...pose.pelvis }; him.on = true; him.touch = null; him.blows = []; this.shape = shapeOf(pose, 0); this.shape.tilt = 0; this.lean.reset(wrap(pose.tilt)); this.free = .25;
  }
  end() { this.him.on = false; this.line = null; }
  /** Where the line ends now. */
  get end_() { return this.line && this.line.thing.world(this.line.spot); }
  /** Feet on something. */
  get stands() { return !!this.him.touch && this.free <= 0; }

  /** The nearest surface to that place: things, the walls and the ground. */
  private surface(p: Vec, reach: number, ground: Ground): { at: Vec; n: Vec; d: number; thing: Thing | null } | null {
    let best: ReturnType<Drift['surface']> = null; const take = (q: { at: Vec; n: Vec; d: number }, thing: Thing | null) => { if (q.d < (best?.d ?? reach)) best = { ...q, thing }; };
    for (const q of this.him.things) if (!q.gone && !q.thin && Math.abs(q.at.x - p.x) < q.r + reach && Math.abs(q.at.y - p.y) < q.r + reach) take(q.nearest(p), q);
    const g = ground(p.x); if (p.y - g < reach) take({ at: { x: p.x, y: g }, n: { x: 0, y: 1 }, d: p.y - g }, null);
    for (const side of [1, -1]) { const { d, top } = wallAhead(ground, p.x, side, reach); if (d < reach && top > p.y) take({ at: { x: p.x + side * d, y: p.y }, n: { x: -side, y: 0 }, d }, null); }
    return best;
  }
  /** What he would hook: ahead of where he points, near rather than far. */
  private choose(dir: Vec | null): Thing | null {
    const { at } = this.him, l = dir ? Math.hypot(dir.x, dir.y) || 1 : 1, u = dir ? { x: dir.x / l, y: dir.y / l } : { x: this.f * .94, y: .34 }; let best: Thing | null = null, least = Infinity;
    for (const q of this.him.things) { if (q.gone || q.kind === 'bit' || q === this.him.touch?.thing) continue; const x = q.at.x - at.x, y = q.at.y - at.y, d = Math.hypot(x, y) || 1, c = (x * u.x + y * u.y) / d; if (d - q.r > FAR || d < 1.6 || c < (dir ? .55 : -.1)) continue; const cost = d + (dir ? 26 : 12) * (1 - c) - (q.kind === 'ring' ? 1.5 : 0); if (cost < least) { least = cost; best = q; } }
    return best;
  }
  /** `air`: he is kept between its floor and its ceiling. */
  step(dt: number, want: Wish, ground: Ground, air: Air | null): Pose {
    const { him } = this, v = this.v = him.v, at = him.at; him.did = null; this.t += dt; this.u += dt * .32; this.free -= dt; this.rest -= dt; this.pushes = Math.max(0, this.pushes - dt);
    const long = Math.hypot(want.x, want.y), stick = long > .15 ? { x: want.x / Math.max(1, long), y: want.y / Math.max(1, long) } : null, touch = this.free <= 0 ? him.touch : null, near = this.surface(at, 1.5, ground);

    // ---------- the hook ----------
    this.sight = want.aims ? this.choose(want.aim ?? stick) : null;
    if (want.hook) { if (this.line) this.line = null; else if (want.arms.some(a => a)) { const q = this.choose(want.aim ?? stick); if (q) { const s = q.nearest(at); this.line = { thing: q, spot: q.thin || q.r < .8 ? { x: 0, y: 0 } : q.local(s.at), out: 0, holds: false }; him.did = 'hook'; } } }
    if (this.line) {
      const { line } = this, to = this.end_!, x = to.x - at.x, y = to.y - at.y, d = Math.hypot(x, y) || 1; if (!line.holds) { line.out += FLIES * dt / d; if (line.out >= 1) { line.holds = true; him.did = 'caught'; } }
      const u = { x: x / d, y: y / d }, q = line.thing;
      if (line.holds) { // it pulls both together, the lighter one more
        const other = q.fixed ? { x: 0, y: 0 } : q.v, closing = (v.x - other.x) * u.x + (v.y - other.y) * u.y, wish = Math.min(REELS * lerp(.85, 1.1, want.skill), 2.4 + Math.max(0, d - 1) * 2.6), more = clamp(wish - closing, 0, 34 * dt), share = q.fixed ? 1 : q.mass / (q.mass + HIM);
        v.x += u.x * more * share; v.y += u.y * more * share; const k = more * (1 - share) * q.mass; if (!q.fixed) q.knock({ x: -u.x * k, y: -u.y * k }, to);
        const side = (v.x - other.x) * -u.y + (v.y - other.y) * u.x, slow = side * (1 - Math.exp(-1.8 * dt)); v.x += u.y * slow; v.y -= u.x * slow; this.free = 0;
      }
      if (q.gone || d > FAR + 4 || line.holds && (d < (q.thin ? .75 : .95) || touch?.thing === q)) this.line = null;
    }

    // ---------- pushing off, holding on, paddling ----------
    if (want.jump) {
      const by = near && near.d < .95 ? near : null; this.line = null;
      if (by) {
        const a = stick && stick.x * by.n.x + stick.y * by.n.y > -.35 ? { x: stick.x + by.n.x * .45, y: stick.y + by.n.y * .45 } : by.n, l = Math.hypot(a.x, a.y) || 1, s = lerp(OFF[0], OFF[1], want.skill), of = by.thing ? by.thing.speedAt(by.at) : { x: 0, y: 0 }, share = by.thing && !by.thing.fixed ? by.thing.mass / (by.thing.mass + HIM) : 1;
        v.x = of.x + a.x / l * s * share; v.y = of.y + a.y / l * s * share; by.thing?.knock({ x: -a.x / l * s * (1 - share) * by.thing.mass, y: -a.y / l * s * (1 - share) * by.thing.mass }, by.at); this.free = FREE; this.pushes = .42; him.did = 'off';
      } else if (this.rest <= 0) { const a = stick ?? { x: this.f * .9, y: .3 }; v.x += a.x * PUFF; v.y += a.y * PUFF; this.rest = AGAIN; this.pushes = .3; him.did = 'puff'; }
    }
    const held = this.free <= 0 && touch && !this.line ? touch : null;
    if (held) { // it takes him along, and he climbs about on it
      const { n, v: of } = held, along = stick ? stick.x * -n.y + stick.y * n.x : 0, away = stick ? stick.x * n.x + stick.y * n.y : 0, k = 1 - Math.exp(-9 * dt), to = { x: of.x - n.y * along * CREEPS, y: of.y + n.x * along * CREEPS };
      if (away > .75) { v.x += n.x * GAINS * dt; v.y += n.y * GAINS * dt; } else { const x = (to.x - v.x) * k - n.x * 9 * dt, y = (to.y - v.y) * k - n.y * 9 * dt, share = held.thing && !held.thing.fixed ? held.thing.mass / (held.thing.mass + HIM) : 1; v.x += x * share; v.y += y * share; held.thing?.knock({ x: -x * share * HIM, y: -y * share * HIM }, held.at); /* it is drawn to him just as hard */ }
    } else if (stick && !this.line?.holds) { const has = v.x * stick.x + v.y * stick.y, more = clamp(PADDLE - has, 0, GAINS * dt); v.x += stick.x * more; v.y += stick.y * more; }
    if (air) { const out = at.y < air.low ? air.low - at.y : at.y > air.high ? air.high - at.y : 0; if (out) v.y += (clamp(out * 9, -14, 14) - (v.y * out < 0 || Math.abs(v.y) > 4 ? v.y * 2.5 : 0)) * dt; }
    const speed = Math.hypot(v.x, v.y), slow = Math.exp(-dt * (speed > 8 ? 1.2 : .1)); v.x *= slow; v.y *= slow;

    // ---------- fist and foot ----------
    if ((want.punch || want.kick) && (!this.hit || this.hit.t > .3)) {
      const s = { x: at.x, y: at.y + .3 }; let aim: Vec | null = null, least = 1.9; for (const q of him.things) if (!q.gone && !q.thin) { const c = q.nearest(s), d = c.d + ((c.at.x - s.x) * this.f < 0 ? .5 : 0) - (q.health < Infinity ? .9 : 0); if (c.d < 1.9 && d < least) { least = d; aim = c.at; } }
      this.hit = { t: 0, kick: want.kick, to: aim, done: false }; if (aim) { const x = aim.x - s.x, y = aim.y - s.y, l = Math.hypot(x, y) || 1; if (l > .7) { v.x += x / l * 1.9; v.y += y / l * 1.9; this.free = Math.max(this.free, .25); } }
    }
    const { hit } = this; if (hit) { hit.t += dt; if (hit.t > .42) this.hit = null; }

    // ---------- which way up, and the shape of him ----------
    const face = hit?.to ? Math.sign(hit.to.x - at.x) : this.line ? Math.sign(this.end_!.x - at.x) : stick && Math.abs(stick.x) > .3 ? Math.sign(stick.x) : 0; if (face && face !== this.f && (!held || Math.abs(held.n.x) < .5)) this.turn(face as Facing);
    const { f } = this, soon = near && near.d < 1.5 && !this.line && this.pushes <= 0 && (held || (near.n.x * (v.x - (near.thing?.v.x ?? 0)) + near.n.y * (v.y - (near.thing?.v.y ?? 0))) < -.4) ? near : null, straight = speed > 2.4 ? clamp((speed - 2.4) / 2.6, 0, 1) : 0, course = Math.atan2(v.x * f, v.y);
    const upright = hit || !straight ? 6 * RAD : course * straight; let goal = this.line?.holds ? Math.atan2((this.end_!.x - at.x) * f, this.end_!.y - at.y) * .82 : soon ? Math.atan2(soon.n.x * f, soon.n.y) + .12 : this.pushes > 0 ? course : upright;
    this.lean.step(this.lean.x + wrap(goal - this.lean.x), soon ? 2.3 : hit ? 2.4 : 1.35, .9, dt); this.lean.x = wrap(this.lean.x);
    const like = hit ? hit.kick ? kicks : punches : this.line ? drawn : held ? folded : soon ? blend(floating(this.u), folded, clamp(1.6 - near!.d, 0, 1)) : this.pushes > 0 ? pushed : blend(floating(this.u), flying(this.u), straight);
    this.shape = blend(this.shape, like, 1 - Math.exp(-dt * (hit ? 26 : this.pushes > 0 ? 20 : held ? 14 : 7)));
    const q = moved(build(this.shape, 0, this.lean.x, f), at.x, at.y);

    // ---------- hands and feet where they belong, and none of them in a stone ----------
    const limb = (leg: boolean, i: number, to: Vec) => { if (leg) [q.knees[i], q.ankles[i]] = bend(q.hips[i], to, SIZE.thigh, SIZE.shin, 1, f); else [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], to, SIZE.upper, SIZE.fore, -1, f); };
    if (soon && soon.d < 1) { // both feet on it, a little apart
      const n = soon.n, w = clamp(2.2 - 2 * soon.d, 0, 1); for (const i of [0, 1]) { const u = (i ? -.13 : .15) * f, root = { x: at.x + n.y * u, y: at.y - n.x * u }, s = soon.thing ? soon.thing.nearest(root) : this.surface(root, 1.6, ground); if (!s || s.d < .05) continue; const to = { x: s.at.x + s.n.x * SIZE.foot.height, y: s.at.y + s.n.y * SIZE.foot.height }, a = q.ankles[i]; limb(true, i, { x: lerp(a.x, to.x, w), y: lerp(a.y, to.y, w) }); q.soles[i] = lerp(q.soles[i], -Math.atan2(s.n.x * f, s.n.y), w); }
    }
    if (this.line) { const to = this.end_!, i = want.arms[0] ? 0 : 1, s = q.shoulders[i], d = Math.hypot(to.x - s.x, to.y - s.y) || 1, r = Math.min(d, (SIZE.upper + SIZE.fore) * .96); limb(false, i, { x: s.x + (to.x - s.x) / d * r, y: s.y + (to.y - s.y) / d * r }); }
    if (hit?.to) { const i = 0, s = hit.kick ? q.hips[i] : q.shoulders[i], x = hit.to.x - s.x, y = hit.to.y - s.y, d = Math.hypot(x, y) || 1, go = hit.t < .1 ? hit.t / .1 : hit.t < .2 ? 1 : clamp(1 - (hit.t - .2) / .18, 0, 1), r = Math.min(d, hit.kick ? .86 : .59), a = hit.kick ? q.ankles[i] : q.hands[i]; limb(hit.kick, i, { x: lerp(a.x, s.x + x / d * r, go), y: lerp(a.y, s.y + y / d * r, go) }); }
    if (hit && !hit.done && hit.t >= .1) { hit.done = true; const tip = hit.kick ? q.ankles[0] : q.hands[0], from = hit.kick ? q.hips[0] : q.shoulders[0], x = tip.x - from.x, y = tip.y - from.y, l = Math.hypot(x, y) || 1; him.blows.push({ at: { ...tip }, dir: { x: x / l, y: y / l }, kick: hit.kick }); }
    for (const i of [0, 1]) for (const leg of [true, false]) { const p = leg ? q.ankles[i] : q.hands[i], r = leg ? SIZE.foot.height : .045; for (const s of him.things) { if (s.gone || s.thin || Math.abs(s.at.x - p.x) > s.r + .2 || Math.abs(s.at.y - p.y) > s.r + .2) continue; const c = s.nearest(p); if (c.d < r - .005) limb(leg, i, { x: c.at.x + c.n.x * r, y: c.at.y + c.n.y * r }); } }
    return q;
  }
  /** The same seen from the other side. */
  private turn(f: Facing) { this.f = f; this.lean.negate(); }
  /** A shove from outside, m/s. */
  shove(x: number, y: number) { this.him.v.x += x; this.him.v.y += y; this.free = Math.max(this.free, .3); }
}
