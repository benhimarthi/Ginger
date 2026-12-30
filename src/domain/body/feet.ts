/** Footwork: planting, rolling heel to toe, swinging, and stepping to keep balance. */
import { LEG, SIZE } from '../anatomy';
import { clamp, lerp, RAD, rotate, smooth, wrap, type Facing, type Vec } from '../math';
import type { Targets } from '../pose';
import { blended, swingAnkle } from '../style/style';
import { edgeAhead, slopeOf, wallAhead, type Ground } from '../terrain';
import { airLeg, type Flight } from './air';
import type { Frame } from './frame';
import { sideOf } from './trunk';

const F = SIZE.foot;
/** How far the pelvis turning takes a hip along with its leg, m. */
const HIP_TURN = .035;

/** Crouched, the hips hang back and the feet step out ahead of them; and where the back foot goes when it kneels, m. */
const AHEAD = .14, KNEELS = -.6;
/** Behind a gun: where the front and the back foot stand, m from the hips. */
const APART = [.27, -.23];
/** The most one foot stands above the other in a fight, m. */
const STAIR = .2;

/** Ankle range, from toes pointed to toes pulled up, and how far the toes trail in a run. */
const POINT = 60 * RAD, FLEX = 20 * RAD, TRAIL = 20 * RAD;
/** Angle of the shin of a leg reaching from hip to ankle: 0 = upright, negative = foot kicked up behind. */
function shinLean(hip: Vec, ankle: Vec, f: Facing) {
  const dx = (ankle.x - hip.x) * f, dy = hip.y - ankle.y, d = clamp(Math.hypot(dx, dy), .05, LEG * .999), { thigh: a, shin: b } = SIZE;
  return Math.atan2(dx, dy) - Math.acos(clamp((b * b + d * d - a * a) / (2 * b * d), -1, 1));
}

export interface Foot {
  mode: 'plant' | 'swing' | 'held' | 'air' | 'slide';
  x: number;            // ground contact under the ankle while planted
  ankle: Vec;
  pitch: number;        // sole relative to the ground, + = toes up
  slope: number;        // ground angle under the sole, facing-relative
  t: number; dur: number; from: Vec; fromPitch: number; fromSlope: number; to: number;
  since: number;        // seconds since landing
  strike: number;       // pitch at landing
  plain?: boolean;      // on its way straight to the next step, without the measured swing
  set?: boolean;        // on its way to a place that is settled, wherever the body goes
  push: boolean;        // still on the ground, pushing the body into a jump
}

export class Feet {
  list: Foot[];
  facing: Facing = 1;
  /** Walking or running, as opposed to standing. */
  moving = false;
  /** Where the last step before a leap has to land, in time to push off. */
  mark: number | null = null;
  /** He stands with his feet wide apart, one ahead of the other. */
  /** One of them is busy kicking: the other one stays where it is. */
  firm = false;
  /** He moves in his fighting stance: the foot on the side he goes to steps first, the other one follows, and they never pass each other. */
  shuffles = false;
  /** How much further apart than usual. */
  broad = 1;
  get wide() { return this.wide_; }
  set wide(on: boolean) { if (on !== this.wide_) this.shifts = true; this.wide_ = on; }
  /** A blow on his guard pushes him back over the ground: he slides with his feet wide apart, not one before the other. */
  braced = false;
  private wide_ = false; private shifts = false;
  private phase = 0;
  private stepRest = 0; private knelt = false; private wasKneel = 0;
  /** A planted leg that cannot reach its foot even with the heel up. */
  private strained = [false, false];

  constructor(private ground: Ground, x: number) {
    this.list = [.1, -.1].map(o => ({
      mode: 'plant' as const, x: x + o, ankle: { x: x + o, y: ground(x + o) + F.height }, pitch: 0, slope: 0,
      t: 0, dur: 1, from: { x: 0, y: 0 }, fromPitch: 0, fromSlope: 0, to: 0, since: 9, strike: 0, push: false,
    }));
  }

  get planted() { return this.list.filter(q => q.mode === 'plant'); }
  get ankles() { return this.list.map(q => q.ankle); }
  /** How far the near foot is ahead of the far one, -1 to 1. */
  get stride() { return clamp((this.list[0].ankle.x - this.list[1].ankle.x) * this.facing / .7, -1, 1); }

  // ---------- one foot on the ground ----------
  slopeAt(x: number) {
    const f = this.facing, a = this.ground(x - f * F.heel), b = this.ground(x + f * F.ball);
    // Straight between heel and ball, however steep: a slope. Otherwise a stair's edge, where the foot stays level.
    const bent = Math.abs(this.ground(x + f * (F.ball - F.heel) / 2) - (a + b) / 2);
    return Math.abs(b - a) < .075 || bent < .015 ? Math.atan2(b - a, F.heel + F.ball) : 0;
  }
  private restY(x: number, slope: number) {
    const f = this.facing;
    if (slope) return this.ground(x);
    return Math.max(this.ground(x), this.ground(x - f * F.heel), this.ground(x + f * F.ball));
  }
  /** Ankle of a grounded foot: rolls over the heel when toes are up, over the ball when the heel lifts. */
  roll(x: number, pitch: number, slope: number): Vec {
    const px = pitch > 0 ? -F.heel : F.ball;
    const p = rotate(px, 0, slope), a = rotate(-px, F.height, slope + pitch);
    return { x: x + this.facing * (p.x + a.x), y: this.restY(x, slope) + p.y + a.y };
  }
  /** Raise an ankle until neither heel nor toe is in the ground. */
  private clear(a: Vec, ang: number): Vec {
    let up = 0;
    for (const lx of [-F.heel, F.ball, F.toe]) {
      const s = rotate(lx, -F.height, ang);
      up = Math.max(up, this.ground(a.x + this.facing * s.x) - (a.y + s.y));
    }
    return { x: a.x, y: a.y + up };
  }
  private lift(i: number, dur: number, to: number) {
    const q = this.list[i];
    Object.assign(q, { mode: 'swing', t: 0, dur, from: { ...q.ankle }, fromPitch: q.pitch, fromSlope: q.slope, to, plain: false, set: false });
  }
  private plant(i: number, x: number, strike = 0) {
    const q = this.list[i];
    Object.assign(q, { mode: 'plant', x, slope: this.slopeAt(x), since: 0, strike, pitch: strike });
    q.ankle = this.roll(x, strike, q.slope);
  }

  // ---------- both feet, every tick ----------
  /** Advance the gait, or take a balancing step when standing. */
  step(c: Frame, hip: Vec, reach: Targets, sliding = false) {
    if (sliding) { this.ride(c, hip); return; }
    this.advanceGait(c);
    this.list.forEach((q, i) => {
      const held = reach[i ? 'foot1' : 'foot0'];
      if (held && c.grounded) { this.follow(q, held, c); return; }
      if (q.mode === 'held') this.lift(i, .38 * c.heavy, c.x + sideOf(i) * .1);
      if (q.mode === 'plant') this.maybeLift(q, i, c, hip.x);
      if (q.mode === 'swing') this.swing(q, i, c, hip);
    });
    this.keepBalance(c);
  }

  /** Sliding: both soles stay on the slope, one foot ahead, and travel with the body. */
  private ride(c: Frame, hip: Vec) {
    const f = c.facing, k = 1 - Math.exp(-c.dt * 9), front = this.foremost;
    this.moving = false;
    this.list.forEach((q, i) => {
      if (q.mode !== 'slide') { q.x = q.ankle.x; q.mode = 'slide'; }
      const high = Math.max(0, q.ankle.y - this.roll(q.x, q.pitch, q.slope).y); // a foot caught in mid-step comes down
      q.x = lerp(q.x + c.vx * c.dt, hip.x + f * (this.braced ? i === front ? .3 : -.38 : i === front ? .34 : .02), 1 - Math.exp(-c.dt * ((hip.x - q.x) * f > .25 ? 16 : 9)));
      const slope = this.slopeAt(q.x);
      q.slope = lerp(q.slope, slope, 1 - Math.exp(-c.dt * 25));
      q.pitch = lerp(q.pitch, (this.braced ? i === front ? 6 : -14 : i === front ? 9 : 2) * RAD, k);
      q.ankle = this.roll(q.x, q.pitch, q.slope);
      q.ankle.y += Math.max(0, high - 2.5 * c.dt);
      q.ankle = this.clear(q.ankle, q.pitch + q.slope);
    });
  }
  /** Grip again: the feet stay where they are and the gait carries on from there. */
  stopSliding() { this.list.forEach((q, i) => { if (q.mode === 'slide') this.plant(i, q.x, q.pitch); }); }
  /** Highest hips from which both sliding feet are in reach. */
  slideCeiling(px: number) {
    return Math.min(...this.list.map(q => q.ankle.y + Math.sqrt(Math.max(.05, (LEG * .97) ** 2 - (px - q.ankle.x) ** 2))));
  }

  private advanceGait(c: Frame) {
    const was = this.moving, [a, b] = this.list;
    this.moving = c.grounded && !c.stay && !this.shuffles && c.speed > (was ? .12 : .3);
    if (!this.moving) return;
    if (!was) {
      // Start with the trailing foot, or carry on if one is already in the air.
      const s = this.list.findIndex(q => q.mode === 'swing');
      const i = s >= 0 ? s : (a.x - b.x) * c.dir > 0 ? 1 : 0;
      this.phase = c.duty + (s >= 0 ? this.list[s].t * (1 - c.duty) : 0) - i * .5;
    }
    this.phase = (this.phase + c.dt / c.cycle + 1) % 1;
  }

  private follow(q: Foot, target: Vec, c: Frame) {
    q.mode = 'held';
    const k = 1 - Math.exp(-c.dt * 18 * c.hz), g = this.clear(target, 0);
    q.ankle = { x: lerp(q.ankle.x, g.x, k), y: lerp(q.ankle.y, g.y, k) };
    const up = clamp((q.ankle.y - this.ground(q.ankle.x) - F.height) / .3, 0, 1);
    q.pitch = lerp(q.pitch, -25 * RAD * up, k); q.slope *= 1 - k;
    q.ankle = this.clear(q.ankle, q.pitch + q.slope);
  }

  /** A planted foot leaves when its turn comes, or when the body has gone too far past it. */
  private maybeLift(q: Foot, i: number, c: Frame, hipX: number) {
    q.since += c.dt;
    if (!this.moving || this.mark !== null && Math.abs(q.x - this.mark) < .25) return; // the foot that will push off stays
    const turn = this.turn(i), past = (hipX - q.x) * c.dir, due = turn >= c.duty && q.since > c.duty * c.cycle / 2; // one that came down a little early has had its turn
    if (due && turn < .95 || past > .6 + .15 * c.sprint || past > .2 && this.strained[i])
      this.lift(i, Math.max(.16, (due ? 1 - turn : 1 - c.duty) * c.cycle), q.x);
  }

  private swing(q: Foot, i: number, c: Frame, hip: Vec) {
    const { run: r, facing: f } = c;
    const was = q.pitch;
    q.t += c.dt / q.dur;
    if (this.mark !== null && this.list.every(o => o === q || o.mode !== 'swing' || o.t <= q.t)) {
      const time = Math.max(.04, ((this.mark - c.x) * c.dir - .12) / Math.max(1, c.speed));
      if ((1 - q.t) * q.dur > time) q.t += c.dt * ((1 - q.t) / time - 1 / q.dur);
    }
    // Keep aiming at where the body will be, so the foot lands under it.
    if (this.moving && !q.set) q.to = c.x + c.vx * ((1 - Math.min(1, q.t)) * q.dur + c.duty * c.cycle / 2) - c.dir * (lerp(.08, lerp(.16, .11, c.sprint), r) - AHEAD * c.duck);
    if (this.shuffles && !q.set) q.to = this.post(i, c, (1.5 - Math.min(1, q.t)) * q.dur);
    // Never onto a wall: stop short of it.
    const wall = wallAhead(this.ground, c.x, c.dir, 1.2).d; if (wall < 1.2) q.to = c.x + c.dir * Math.min((q.to - c.x) * c.dir, wall - F.toe - .03);
    // Nor over a deep edge: the last step is on it, then the body goes over.
    const edge = edgeAhead(this.ground, c.x, c.dir, 1.2); if (edge < 1.2) q.to = c.x + c.dir * Math.min((q.to - c.x) * c.dir, edge - .06);
    const strike = (c.vx * f < 0 ? -22 * clamp(-c.vx * f - .1, 0, 1) : lerp(18, 4, r) * clamp(c.vx * f / 1.2, 0, 1)) * (this.shuffles ? .3 : 1) * RAD; // going backwards the toes come down first
    q.strike = strike;
    if (q.t >= 1) { this.plant(i, q.to, strike); return; }
    const slope = this.slopeAt(q.to), end = this.roll(q.to, strike, slope), t = q.t, dy = end.y - q.from.y;
    let peak = Math.max(q.from.y, end.y);
    for (let k = 1; k < 8; k++) peak = Math.max(peak, this.ground(lerp(q.from.x, end.x, k / 8)) + F.height);
    const hop = Math.min(1, Math.abs(end.x - q.from.x) / .2 + .3);
    const bump = (lerp(.035, .2, r) + .22 * Math.max(0, c.climb)) * hop + (peak - Math.max(q.from.y, end.y));
    const climb = dy > 0 ? smooth(t * 1.7) : smooth((t - .4) / .6);
    q.ankle = {
      x: lerp(q.from.x, end.x, smooth(t) * .75 + t * .25),
      y: q.from.y + dy * climb + bump * Math.sin(Math.PI * Math.pow(t, lerp(.9, .62, r))),
    };
    if (c.style && !q.plain) {
      // Offset towards the measured swing, fading out at both ends: lift-off and landing belong to the ground.
      const w = c.style * smooth(t / .15) * smooth((1 - t) / lerp(.3, .2, r * (1 - c.sprint))), x = blended(c.mix, s => swingAnkle(s, t).x);
      // Walking on a slope, the whole swing is tilted with it.
      const span = Math.abs(end.x - q.from.x), tilt = (1 - r) * clamp(dy / Math.max(.2, span), -.7, .7) * Math.sign((end.x - q.from.x) * f);
      q.ankle = { x: lerp(q.ankle.x, hip.x + f * x, w), y: lerp(q.ankle.y, hip.y + blended(c.mix, s => swingAnkle(s, t).y) + tilt * x, w) };
    }
    q.pitch = lerp(q.fromPitch, strike, smooth(t * 1.15)); q.slope = lerp(q.fromSlope, slope, smooth(t));
    // The foot hangs from the shin: in a run the toes trail behind the lifted leg, and the ankle never folds further than it can.
    const shin = shinLean(hip, q.ankle, f), trail = r * smooth(t / .15) * smooth((.85 - t) / .4), sole = lerp(q.pitch + q.slope, shin - TRAIL, trail);
    const want = clamp(sole, shin - POINT, lerp(shin + FLEX, Math.max(shin + FLEX, strike + slope), smooth((t - .78) / .16))) - q.slope, turn = 24 * c.dt;
    q.pitch = clamp(want, was - turn, was + turn);
    q.ankle = this.clear(q.ankle, q.pitch + q.slope);
  }

  /** Where a foot belongs in the fighting stance, `ahead` seconds from now. */
  private post(i: number, c: Frame, ahead: number) { const [a, b] = this.list, front = (a.x - b.x) * c.facing >= 0 ? 0 : 1; return this.level(c.x + c.vx * ahead + c.facing * APART[i === front ? 0 : 1] * this.broad, this.list[1 - i].ankle.x); }
  /** On stairs or a hill the feet stay closer together, or he would sink down between them: that spot, or one nearer to `from`, no more than a stair up or down. */
  private level(x: number, from: number) { const y = this.ground(from); for (let k = 0; k < 12 && Math.abs(this.ground(x) - y) > STAIR; k++) x = lerp(x, from, .12); return x; }
  private shuffle(c: Frame) {
    if (!c.grounded || c.stay || this.list.some(q => q.mode === 'swing' || q.mode === 'held')) return;
    const goes = c.speed > .15 ? c.dir : 0, off = this.list.map((q, i) => { const d = this.post(i, c, 0) - q.x; return Math.abs(d) + (goes && d * goes > 0 && (q.x - this.list[1 - i].x) * goes > 0 ? .04 : 0); }), i = off[0] > off[1] ? 0 : 1;
    if (off[i] > (this.firm ? .3 : goes ? .1 : .06)) this.lift(i, clamp(.2 - .035 * c.speed, .1, .2) * Math.sqrt(c.heavy), this.post(i, c, .2));
  }
  /** Standing: if a foot is no longer where the body needs it, take a step. */
  private keepBalance(c: Frame) {
    if (this.shuffles) { this.shuffle(c); return; }
    const [a, b] = this.list, f = c.facing;
    this.stepRest -= c.dt;
    // Going down the foot slides back at once; coming up it stays until the hips are half way.
    this.knelt = c.kneel > this.wasKneel + 1e-5 && c.kneel > .02 || this.knelt && c.kneel > .45; this.wasKneel = c.kneel;
    if (!c.grounded || c.stay || this.firm || this.moving || this.stepRest >= 0 || this.list.some(q => q.mode === 'swing' || q.mode === 'held')) return;
    const front = (a.x - b.x) * f >= 0 ? 0 : 1, kneeling = this.knelt, home = (i: number) => {
      const x = c.x + f * APART[i === front ? 0 : 1] * this.broad; if (this.wide_ && !kneeling && Math.abs(this.ground(x) - this.ground(c.x)) < .14) return x; // not over an edge or on another stair
      return c.x + f * (i === front ? .11 : kneeling ? KNEELS : -.1);
    };
    const off = this.list.map((q, i) => Math.abs(home(i) - q.x)), worst = off[0] > off[1] ? 0 : 1;
    if (off[worst] <= (this.shifts ? .05 : .12)) { this.shifts = false; return; }
    this.lift(worst, this.shifts && this.wide_ ? .2 : clamp(.36 - off[worst] * .3, .24, .36) * c.heavy, home(worst));
    this.stepRest = .05;
  }

  // ---------- what the pelvis needs to know ----------
  /** A foot that kicked comes down there after `dur` seconds, or before a wall or an edge: where that is. Until then the other one carries him, and his hips stay up. */
  comeDown(i: number, x: number, dur: number) {
    const from = this.list[1 - i].x, way = Math.sign(x - from) || 1, far = Math.min(Math.abs(x - from), wallAhead(this.ground, from, way, 1.5).d - F.toe - .03, edgeAhead(this.ground, from, way, 1.5) - .1);
    const to = this.level(from + way * Math.max(.05, far), from); this.lift(i, dur, to); this.list[i].plain = this.list[i].set = true; return to;
  }
  /** Average ground height under both feet. */
  footing() {
    const [a, b] = this.list.map(q => q.mode === 'swing' && q.set ? lerp(this.ground(q.from.x), this.ground(q.to), smooth(q.t * 1.5)) : this.ground(q.mode === 'swing' ? lerp(q.from.x, q.to, .5) : q.ankle.x));
    return (a + b) / 2;
  }
  /** How far a leg is through its own stride, 0 = landing. */
  turn(i: number) { return (this.phase + i * .5) % 1; }
  /** Rise and fall of a running body, 1 = lowest. */
  beat(duty: number, ahead: number) { return Math.cos(4 * Math.PI * (this.phase + ahead - duty / 2)); }
  /** Height of the line through the last, current and next footholds: a staircase becomes a ramp. */
  path(x: number) {
    const pts = this.list.flatMap(q => (q.mode === 'swing' ? [q.x, q.to] : [q.x])).sort((a, b) => a - b);
    let k = 1;
    while (k < pts.length - 1 && x > pts[k]) k++;
    const a = pts[k - 1], b = pts[k], t = b - a < .01 ? .5 : clamp((x - a) / (b - a), 0, 1);
    return lerp(this.ground(a), this.ground(b), t);
  }
  /**
   * Highest pelvis from which the legs still reach, `ahead` seconds from now: feet about to land already
   * count and feet about to leave no longer do. This is what carries the hips over a nearly straight leg.
   */
  ceiling(c: Frame, pelvisX: number, stretch: number, tiptoe: boolean, ahead = 0) {
    const px = pelvisX + c.vx * ahead;
    let top = 99;
    this.list.forEach((q, i) => {
      const turn = this.turn(i);
      if (q.mode === 'plant' ? this.moving && ((c.duty - turn + 1) % 1) * c.cycle < Math.max(ahead, .02) : q.mode !== 'swing' || (1 - q.t) * q.dur > ahead) return;
      const landing = q.mode === 'swing', x = landing ? q.to : q.x, slope = landing ? this.slopeAt(x) : q.slope;
      // The further the hips are past the foot, the more its heel may lift.
      const heel = tiptoe ? 1 : clamp(((px - x) * this.facing - .03) / .2, 0, 1);
      const a = this.roll(x, landing ? q.strike : heel ? -45 * RAD * heel : Math.max(0, q.pitch) * clamp(1 - ahead / .1, 0, 1), slope), gap = Math.abs(px - a.x);
      // The pelvis turns with the stride, so each hip is a little on its own foot's side.
      const dx = gap + .01 - HIP_TURN * clamp(gap / .3, 0, 1);
      top = Math.min(top, a.y + Math.sqrt(Math.max(.05, (LEG * stretch) ** 2 - dx * dx)));
    });
    return top;
  }
  /** Seconds until the next foot touches down, or null. */
  nextLanding() {
    const left = this.list.filter(q => q.mode === 'swing').map(q => Math.max(0, (1 - q.t) * q.dur));
    return left.length ? Math.min(...left) : null;
  }
  /** Ground span covered by the planted soles. */
  support(): [number, number] | null {
    const down = this.planted, f = this.facing;
    return down.length ? [Math.min(...down.map(q => q.x - (f > 0 ? F.heel : F.toe))), Math.max(...down.map(q => q.x + (f > 0 ? F.toe : F.heel)))] : null;
  }

  // ---------- air ----------
  /** The foot that pushes off a leap: planted, with the hips already over or past it. -1 = not now. */
  /** Where a planted foot stands. */
  at(i: number) { return this.list[i].x; }
  pusher(hipX: number) { return this.list.findIndex(q => q.mode === 'plant' && (hipX - q.x) * this.facing > -.05); }
  /** Which leg goes first when there is no foot to push with. */
/** Over an edge at x: the leg that steps out. The one already on its way or ahead of the body; otherwise the front foot pushes off and the other leg swings through. */
  stepping(x: number) {
    const i = this.list.findIndex(q => q.mode === 'swing'), front = this.foremost;
    return i >= 0 ? i : (this.list[front].ankle.x - x) * this.facing > .08 ? front : 1 - front;
  }
  get foremost() { return (this.list[0].ankle.x - this.list[1].ankle.x) * this.facing >= 0 ? 0 : 1; }
  /** Feet on the ground stay there and push until the leg is straight. */
  leaveGround() { this.list.forEach(q => { q.push = q.mode === 'plant' || q.mode === 'slide'; q.mode = 'air'; }); }
  /** Move through the poses of the flight. Returns true when a foot meets the ground on the way down. */
  fly(c: Frame, pelvis: Vec, vy: number, flight: Flight) {
    const f = c.facing;
    let touched = false;
    this.list.forEach((q, i) => {
      if (q.push) {
        q.pitch = Math.max(-62 * RAD, q.pitch - 11 * c.dt);
        q.ankle = this.roll(q.x, q.pitch, q.slope);
        if (Math.hypot(pelvis.x - q.ankle.x, pelvis.y - q.ankle.y) < LEG * .985 && flight.since < .16) return;
        q.push = false;
      }
      const want = airLeg(flight, i), k = 1 - Math.exp(-c.dt * (6 + 60 * Math.min(.2, flight.since)));
      q.ankle = { x: lerp(q.ankle.x + c.vx * c.dt, pelvis.x + f * want.ankle.x, k), y: lerp(q.ankle.y + vy * c.dt, pelvis.y + want.ankle.y, k) };
      q.pitch += clamp(wrap(want.sole - q.pitch - q.slope), -16 * c.dt, 16 * c.dt); q.slope *= 1 - k;
      const free = q.ankle.y;
      q.ankle = this.clear(q.ankle, q.pitch + q.slope);
      // A foot brushing the edge of a wall the hips are not above is no landing.
      if (vy < 0 && q.ankle.y > free + 1e-4 && q.ankle.y - this.ground(q.ankle.x) < .3 + .4 * Math.abs(slopeOf(this.ground, q.ankle.x)) && Math.abs(this.ground(q.ankle.x) - Math.min(this.ground(pelvis.x), this.ground(c.x))) < .5) touched = true;
    });
    return touched;
  }
  /** The feet go wherever the rolling body takes them. */
  carry(ankles: Vec[], soles: number[]) { this.moving = false; this.list.forEach((q, i) => Object.assign(q, { mode: 'air', push: false, ankle: { ...ankles[i] }, x: ankles[i].x, pitch: wrap(soles[i]), slope: 0 })); }
  /** Both soles flat against a wall, one high and one low. */
  brace(c: Frame, wall: number, hipY: number) {
    const k = 1 - Math.exp(-c.dt * 26), high = this.foremost;
    this.moving = false;
    this.list.forEach((q, i) => {
      const to = { x: wall - c.facing * F.height, y: hipY - (i === high ? .1 : .47) };
      q.mode = 'air'; q.push = false;
      q.ankle = { x: lerp(q.ankle.x, to.x, k), y: Math.max(this.ground(c.x) + F.height, lerp(q.ankle.y, to.y, k)) };
      q.pitch += wrap(Math.PI / 2 - q.pitch - q.slope) * k; q.slope *= 1 - k; q.x = q.ankle.x;
    });
  }
  /** Come down on both feet, or on the leading one and straight into the next stride. */
  land(c: Frame, lead: number) {
    if (lead < 0) {
      this.list.forEach((q, i) => this.plant(i, q.ankle.x, Math.min(0, q.pitch)));
      this.phase = 0; this.moving = false;
      return;
    }
    this.plant(lead, this.list[lead].ankle.x, clamp(this.list[lead].pitch, -20 * RAD, 10 * RAD));
    // The other leg may already be out in front: then it only has to come down.
    const ahead = (this.list[1 - lead].ankle.x - this.list[lead].ankle.x) * c.facing > .06, on = ahead ? .2 : 0;
    this.lift(1 - lead, (.5 - on) * c.cycle, c.x); this.list[1 - lead].plain = ahead;
    this.phase = (lead * .5 + on) % 1; this.moving = true;
  }

  /** Planted feet roll from heel to toe under the moving hips. */
  settle(c: Frame, hips: Vec[]) {
    const f = c.facing;
    this.list.forEach((q, i) => {
      if (q.mode !== 'plant') return;
      const past = (hips[i].x - q.x) * f, backwards = c.vx * f < -.1;
      let p = q.strike * (1 - smooth(q.since / .1));
      if (!backwards && this.moving) p -= clamp((past - .16) * 2.6, 0, .95) * (1 - .6 * c.style); // a sprinter straightens the leg first
      if (c.kneel && !this.moving && i !== this.foremost) p = lerp(p, -64 * RAD, c.kneel * clamp((this.list[1 - i].x - q.x) * f / .4, 0, 1)); // up on the toes behind
      const far = (pitch: number) => { const a = this.roll(q.x, pitch, q.slope); return Math.hypot(a.x - hips[i].x, a.y - hips[i].y) > LEG * .99; };
      // Out of reach: let the heel come up (or the toes, when the foot is far in front).
      if (far(p)) { const s = past > -.2 ? -1 : 1; for (let k = 0; k < 30 && far(p); k++) p += s * 2 * RAD; }
      this.strained[i] = far(p);
      const rate = lerp(12, 22, c.sprint) * c.dt;
      q.pitch = clamp(p, q.pitch - rate, q.pitch + rate);
      q.ankle = this.roll(q.x, q.pitch, q.slope);
    });
  }

  face(f: Facing) {
    this.facing = f;
    this.list.forEach(q => { q.slope *= -1; if (q.mode === 'plant') q.slope = this.slopeAt(q.x); });
  }
  place(x: number, f: Facing) {
    this.facing = f; this.moving = false; this.phase = 0;
    this.list.forEach((_, i) => this.plant(i, x + f * (i ? -.12 : .1)));
  }
}
