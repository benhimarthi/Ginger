/** The driver: how he gets on, sits, stands on the pedals, pulls and leans, and gets off again. His hands and feet are led to where they belong; hips and back follow what the machine does under him. */
import { SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, smooth, Spring, wrap, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import type { Ground } from '../terrain';
import { bend, shapeOf } from '../body/figure';
import { centreOfMass, chestLean, shoulderOf, spinePoints, type Trunk } from '../body/trunk';
import type { Drive, Vehicle } from './vehicle';

/** Seconds to get on and to get off. */
const ON = .62, OFF = .5;
/** Standing beside it: hips above the ground, and where his feet and hands are from there, forwards and up. */
const BESIDE = { hips: .95, feet: [v(.08, 0), v(-.11, 0)], hands: [v(.11, -.12), v(.14, -.12)] };
/** The foot reaches so far before the ankle to the pedal. */
const BALL = .11;
function v(x: number, y: number): Vec { return { x, y }; }

/** One way of holding himself, all of it in the world. */
interface Hold { pelvis: Vec; tilt: number; rel: number[]; head: number; hands: Vec[]; ankles: Vec[]; soles: number[] }

export class Ride {
  /** Seconds since he took hold of it; and since he began to get off, or null. */
  t = 0; private off: number | null = null; private from: Hold; private fromAt: Vec;
  /** Standing up, bent low, and one foot on the ground: 0 to 1. */
  private up = new Spring(); private low = new Spring(); private foot = new Spring(1);
  /** The machine shoves him about: hips up and down, back to and fro, the head after it. */
  private dip = new Spring(); private sway = new Spring(); private nod = new Spring(); private was: Vec; private hard = v(0, 0);
  private rocks = 0;
  constructor(readonly on: Vehicle, p: Pose, private ground: Ground) { this.from = holdOf(p); this.fromAt = { ...on.at }; this.was = { ...on.v }; on.driver = this; if (on.upset) on.rights = this.fresh = true; } private fresh = false;
  /** 0 beside it, 1 sitting on it. */
  get seated() { return this.off !== null ? 1 - smooth(this.off / OFF) : smooth(this.t / ON); }
  get leaving() { return this.off !== null; }
  get done() { return this.off !== null && this.off >= OFF; }
  leave() { this.off ??= 0; }
  /** What the machine is asked to do; nothing as long as he is not on it. */
  step(dt: number, want: Drive, skill: number, arms: readonly boolean[]): Pose {
    this.t += dt; if (this.off !== null) this.off += dt; const { on } = this, { spec } = on; if (this.fresh && !on.rights) { this.fresh = false; this.fromAt = { ...on.at }; } const free = this.t > ON * .8 && this.off === null;
    on.drive(dt, free ? want : { ...want, move: 0, back: false, down: false, hop: false, brake: true });
    const f: Facing = on.facing < 0 ? -1 : 1, ax = (on.v.x - this.was.x) / dt, ay = (on.v.y - this.was.y) / dt; this.was = { ...on.v }; const k = 1 - Math.exp(-dt * 30); this.hard.x += (clamp(ax, -40, 40) - this.hard.x) * k; this.hard.y += (clamp(ay, -60, 60) - this.hard.y) * k;
    const { crank } = spec, push = free && on.gas > .2 && !on.flying, sprints = want.sprint > .5 && push, loose = lerp(1.5, .8, skill);
    this.up.step(!free || want.down ? 0 : on.flying ? .85 : on.rearing ? .45 : crank ? sprints || push && on.slope * f > .12 ? 1 : 0 : spec.two && want.back ? .5 : 0, 3.2, .8, dt);
    this.low.step(free && want.down ? 1 : 0, 3, .9, dt); this.foot.step(spec.two && !on.flying && Math.abs(on.speed) < 1.1 && !(push && Math.abs(on.speed) > .5) ? 1 : 0, 4.5, 1, dt);
    this.dip.step(clamp(-this.hard.y * .0045, -.12, .1) * loose, 5, .5, dt); this.sway.step(clamp(-this.hard.x * f * (spec.two ? -.006 : .018), -.3, .3) * loose, 2.6, .55, dt); this.nod.step(clamp(-this.hard.y * .004 - this.hard.x * f * .012, -.35, .35) * loose, 3.4, .4, dt);
    if (crank && (push || on.braking)) on.crank += (push ? Math.max(on.speed, 1.2) / spec.r * crank.gear : 0) * dt;
    this.rocks = crank ? this.up.x * Math.cos(on.crank) : 0;
    const sits = this.sitting(f, want), s = this.seated; if (s >= 1) return pose(sits, f, arms);
    return pose(this.off === null ? this.between(this.shifted(), sits, s, this.t / ON, f) : this.between(this.beside(f), sits, s, 1 - this.off / OFF, f), f, arms);
  }
  /** On the machine. */
  private sitting(f: Facing, want: Drive): Hold {
    const { on } = this, { spec } = on, up = this.up.x, low = this.low.x, pitch = on.angle * f, climbs = clamp(on.slope * f, -.4, .5), wide = Math.abs(on.facing), rear = on.rearing ? clamp(on.nose, 0, 1) : 0;
    const hips = v(spec.seat.x + spec.stands.x * up - .05 * low - .16 * rear + (spec.two ? this.sway.x * .1 : 0) + this.rocks * .03, spec.seat.y + spec.stands.y * up - .02 * low + this.dip.x * (spec.two ? .5 + .6 * up : .35) + Math.abs(this.rocks) * .025), pelvis = on.spot(hips);
    const lean = (spec.lean + spec.tuck * (low + up * .35) + this.sway.x + (spec.two ? climbs * .5 : 0) - rear * .25) * wide - pitch * (spec.two ? 1 : .95), third = lean * .2 + low * .1 + up * .04 - this.dip.x * .5;
    const tilt = lean - third * 1.5, rel = [third * .9, third, third * .6], hands = [0, 1].map(i => on.spot(v(spec.grip.x + (i ? .02 : 0), spec.grip.y))), soles: number[] = [], ankles: Vec[] = [];
    for (const i of [0, 1]) {
      const a = on.crank + i * Math.PI; let peg = spec.pegs[i], sole = 0;
      if (spec.crank) { peg = on.pedal(i); sole = -.22 - .16 * Math.sin(a - .6); } else if (!spec.two) sole = .95 - (i ? 0 : .12 * on.gas); else sole = -.12 - .1 * up;
      const back = v(peg.x - BALL * Math.cos(sole) - SIZE.foot.height * Math.sin(sole) * -1, peg.y - BALL * Math.sin(sole) + SIZE.foot.height * Math.cos(sole)); let at = on.spot(back), turn = sole + pitch;
      if (!i && spec.two && this.foot.x > .01) { const k = clamp(this.foot.x, 0, 1), x = pelvis.x + f * .16, g = this.ground(x), stand = v(x, g + SIZE.foot.height); at = mix(at, stand, smooth(k)); at.y += Math.sin(Math.PI * k) * .06; turn = lerp(turn, 0, k); }
      ankles.push(at); soles.push(turn);
    }
    // One foot on the ground: he slides down to that side a little.
    pelvis.y -= .035 * clamp(this.foot.x, 0, 1) * (spec.two ? 1 : 0); void want;
    return { pelvis, tilt, rel, head: -chestLean({ pelvis, tilt, rel }) * .82 - pitch * .1 + this.nod.x * .6 + (on.flying ? .12 : 0), hands, ankles, soles };
  }
  /** Where he stood when he took hold of it. */
  private shifted(): Hold { const x = this.on.at.x - this.fromAt.x, y = this.on.at.y - this.fromAt.y, m = (p: Vec) => v(p.x + x, p.y + y), h = this.from; return { ...h, pelvis: m(h.pelvis), hands: h.hands.map(m), ankles: h.ankles.map(m) }; }
  /** Standing next to it. */
  private beside(f: Facing): Hold { const x = this.on.at.x + (this.on.spec.seat.x + .1) * f, g = this.ground(x), p = v(x, g + BESIDE.hips), at = (q: Vec) => v(p.x + f * q.x, p.y + q.y); return { pelvis: p, tilt: 0, rel: [0, 0, 0], head: 0, hands: BESIDE.hands.map(at), ankles: BESIDE.feet.map(q => { const u = p.x + f * q.x; return v(u, this.ground(u) + SIZE.foot.height); }), soles: [0, 0] }; }
  /** From standing to sitting: first the hands, then the far leg swings over while the near one still carries him, then that one too. */
  private between(a: Hold, b: Hold, s: number, t: number, f: Facing): Hold {
    const { spec } = this.on, over = Math.sin(Math.PI * clamp((t - .15) / .7, 0, 1)), grabs = smooth(t / .4), swings = smooth((t - .15) / .65), last = smooth((t - .55) / .45), high = spec.two ? .1 : .42, far = mix(a.ankles[1], b.ankles[1], swings), near = mix(a.ankles[0], b.ankles[0], last);
    far.y += over * (spec.two ? .5 : .55); far.x -= f * over * (spec.two ? .3 : -.1); near.y += Math.sin(Math.PI * last) * (spec.two ? .08 : .5);
    const pelvis = mix(a.pelvis, b.pelvis, s); pelvis.y += high * Math.sin(Math.PI * s) * (spec.two ? 1 : 1);
    return { pelvis, tilt: a.tilt + wrap(b.tilt - a.tilt) * s + over * .22, rel: a.rel.map((r, i) => lerp(r, b.rel[i], s) + over * .06), head: lerp(a.head, b.head, s), hands: a.hands.map((h, i) => mix(h, b.hands[i], grabs)), ankles: [near, far], soles: [lerp(a.soles[0], b.soles[0], last), lerp(a.soles[1], b.soles[1], swings) - over * .5] };
  }
  /** Lets go of it, whatever happens. */
  drop() { if (this.on.driver === this) this.on.driver = null; }
}

function holdOf(p: Pose): Hold { const s = shapeOf(p, 0); return { pelvis: { ...p.pelvis }, tilt: s.tilt * RAD, rel: s.rel.map(a => a * RAD), head: s.head * RAD, hands: p.hands.map(q => ({ ...q })), ankles: p.ankles.map(q => ({ ...q })), soles: [...p.soles] }; }
/** The whole of him, from where his hips, hands and feet are. */
function pose(h: Hold, f: Facing, arms: readonly boolean[]): Pose {
  const trunk: Trunk = { pelvis: h.pelvis, tilt: h.tilt, rel: h.rel }, spine = spinePoints(trunk, f), chest = chestLean(trunk), sh = shoulderOf(spine), hang = v(sh.x + f * .08, sh.y - .5);
  const headAngle = chest + h.head, len = SIZE.neck + SIZE.head * .8, legs = h.ankles.map(a => bend(h.pelvis, a, SIZE.thigh, SIZE.shin, 1, f)), hands = h.hands.map((q, i) => bend(sh, arms[i] ? q : hang, SIZE.upper, SIZE.fore, -1, f));
  return {
    facing: f, pelvis: { ...h.pelvis }, tilt: h.tilt, spine, head: v(spine[3].x + f * (Math.sin(headAngle) * len + .02), spine[3].y + Math.cos(headAngle) * len), headAngle,
    hips: [{ ...h.pelvis }, { ...h.pelvis }], knees: legs.map(l => l[0]), ankles: legs.map(l => l[1]), soles: h.soles, shoulders: [{ ...sh }, { ...sh }], elbows: hands.map(l => l[0]), hands: hands.map(l => l[1]),
    com: centreOfMass(trunk, f, hands.map(l => l[1]), legs.map(l => l[1])), support: null,
  };
}
