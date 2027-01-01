/**
 * The physical body. Every part is a rigidbody with a collider, joined at the real joints.
 * Body (the "brain") says what pose it wants; this makes real parts chase it with limited strength:
 *   - muscles: joint motors that turn each joint towards the wanted angle
 *   - pins:    a pull on each part towards its wanted place (this is balance and footing)
 * A hit is an ordinary physics impulse. It also weakens the parts around it, so they give way,
 * and shoves the brain, so the feet have to catch the body. Too big a shove and it falls.
 */
import { FUSE } from '../domain/body/toss';
import type { LadderSpec } from '../domain/ladder';
import type { Coil } from '../domain/body/line';
import { Box, Chain, Circle, Edge, Polygon, RevoluteJoint, World, type Body as Rigid, type Contact, type Fixture } from 'planck';
import { SIZE } from '../domain/anatomy';
import { Body } from '../domain/body/body';
import { blastForce, outcome, type Outcome } from '../domain/blast';
import { clamp, lerp, RAD, rotate, wrap, type Facing, type Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { Rope, type RopeSpec } from '../domain/rope';
import { atEnd, inside, spanOf, shapeOfGround, surface, type LowGap, type Panel, type Sill, type Ring, type Slab, type Soft, wallAhead, wayOut, type Ground } from '../domain/terrain';
import type { Pool } from '../domain/water';
import { airAt } from '../domain/zone/thing';
import { Wounds } from '../domain/wounds';
import { faceTurn, goalsOf, type Goal } from './goals';
import { HEAD, HOPS, isFoot, isLeg, LIMB, hangsOn, LIMB_PARTS, MASS, PART_OF, PARTS, LIMP, TAUT } from './parts';

const F = SIZE.foot;
export interface Collider { points: Vec[]; strength: number | null }
export const MAX_BALLS = 10, MAX_GRENADES = 6;
/** Seconds without a blast before health comes back. */
const HEAL = 5;
/** How fast the hook drags a body that lies on the ground, m/s, and the health a metre of that costs. */
const HAULS = 6.5, SCRAPES = 4;
/** Health lost per m/s when it pulls him into something. */
const SLAMS = 2.4;
/** And when the hook tears out and he lands on his back. */
const TORN = 4;
/** Seconds a beginner and a master can hold their breath, how much sooner it is gone in a hurry, seconds to get it back, and what drowning costs, health per second. */
const HOLDS = [14, 24], PUFFED = 1.5, CATCHES = 2.5, DROWNS = 12;
/** Health a pistol bullet costs: hips, belly, waist, chest, head, then thigh, shin, foot, upper arm, forearm. How hard it knocks, N·s: far more than a real one, so that it shows. And how hurt a leg must be to give way. */
const SHOT = [28, 30, 30, 34, 100, 16, 13, 9, 12, 9], PUSHES = 46, BUCKLES = 40;
export type State = 'up' | 'down' | 'rising';

/** Force of a blast that can tear off two parts at once. */
const HUGE = 1.1;
/** A rope further away than this hangs still, m. */
const FAR = 25;
/** Nothing turns faster than this round its joint in a limp body, rad/s. */
const WHIRL = 22;
/** The joints' own limits are soft: they may give this much, rad, before the bones stop it. */
const SPARE = .06;
/** Nobody can beat him down again for so long after he got up, s. */
const SAFE = .5;
/** A blast this strong throws whoever stands behind a machine gun off it. */
const OFF_IT = .12;

/** N·s / 60 of blows that add up to knock him down: three good punches, or two kicks. */
const /** Sent flying: how much of it is left each time he is hit again up there, and how the air slows him down, 1/s. */ LESS = .8, DRAG = 1.6;
const FLOORS = 34; /** What a blow does to where he stands, m/s for each N·s. */
/** How stiffly whoever is picked up is held at the hips, 1/s, how strong the one who lifts is, N, and what everything falls with. */
const HOIST = 15, ARMS = 3400, /** N/m */ RESTS = 4200, GRAVITY_ = 10.5;
const DRIVES = .034;
/** The speed a blow of that push sends him sliding at behind his guard, m/s per N·s. */
const SLIDES = .027;
/** From what push on a blow that gets through sends him flying back like that too, N·s, and at what speed. */
const FLINGS = 95, FLUNG = .029;
/** A hard blow with fist or foot: he stumbles backwards so fast, m/s, and is off his balance for so long, s. */
const STUMBLES = 4, TOTTERS = .6;
/** A blow that breaks his guard: he stumbles back that fast, m/s, and is off his balance for so long, s. */
const BREAKS = { back: 1.8, secs: .9 };
export class Puppet {
  private world = new World({ gravity: { x: 0, y: -10.5 }, allowSleep: false });
  brain: Body;
  readonly parts: Rigid[] = [];
  private balls: { body: Rigid; r: number; life: number }[] = [];
  /** 1 = full control of that part, 0 = limp. */
  strength = PARTS.map(() => 1);
  state: State = 'up';
  /** Last hit, for display. */
  last = { part: -1, impulse: 0, result: '' };
  /** Pull on one part while the body is down (dragging a ragdoll). */
  tug: { part: number; to: Vec } | null = null;

  /** 0 to 100. At 0 it stays down for a while. */
  health = 100;
  /** Air left, 1 to 0, and whether the want of it was the end. */
  breath = 1; drowned = false;
  /** The last blast it felt. */
  blasted: Outcome | null = null;
  private grenades: { body: Rigid; fuse: number; size: number; /** Its speed and its place a step ago, and whom it has come off. */ was: Vec; from: Vec; hit: Puppet | null; own: boolean }[] = [];
  /** Explosions still to be seen. */
  blasts: { at: Vec; age: number; size: number }[] = [];
  private unhurt = 0;
  /** What each part has been through, and which have come off: 0 = on, otherwise the way the body faced. The same rigidbodies go on as loose pieces. */
  readonly wounds = new Wounds();
  readonly loose = PARTS.map((): Facing | 0 => 0);
  /** Parts whose own joint is broken. */
  readonly broken = new Set<number>();
  private roots: { a: Vec; b: Vec }[] = [];

  private joints: RevoluteJoint[] = [];
  private goals: Goal[] = [];
  private facing: Facing = 1;
  private hold = 0;
  private timer = 0;
  private quiet = 0;
  private lost = 0;
  private turning = 0;
  private recover = 1;
  private clutch: { part: number; t: number; hand?: 0 | 1 } | null = null;
  /** After a bullet: seconds each arm hangs without strength, he is down on one knee, and bent over. */
  private numb = [0, 0]; private knee = 0; private bent_ = 0;
  /** A leg was hit: he kneels. */
  get buckled() { return this.knee > 0; }
  /** Something still hurts that shows. */
  get aches() { return this.knee > 0 || this.bent_ > 0 || this.numb.some(t => t > 0) || !!this.clutch; }
  private queue: { part: number; j: Vec }[] = [];
  private incoming = new Map<Contact, number>();
  private headTurn = 0;
  /** A ball presses for several ticks: they add up to one hit. */
  private impact = { part: -1, x: 0, y: 0, age: 9 };

  /** The body just came down on the ground, on its feet or not: how fast, m/s, and where. */
  landed = { hit: 0, x: 0, y: 0, vx: 0 };
  /** Where the body just hit a wall in flight, or null. */
  struck: Body['struck'] = null;
  /** Where the hook has just been torn out. */
  ripped: Vec | null = null;
  private falling = 0;
  /** The last landing that hurt: how fast, and what it cost and broke. */
  fell: { speed: number; damage: number; badly?: boolean; lost?: string } | null = null;
  /** Ropes hanging in this world. */
  readonly ropes: Rope[];

  constructor(private ground: Ground, x = 0, ropes: RopeSpec[] = [], private slabs: readonly Slab[] = [], ladders: readonly LadderSpec[] = [], private gaps: readonly LowGap[] = [], panels: readonly Panel[] = [], sills: readonly Sill[] = [], pools: readonly Pool[] = [], rings: readonly Ring[] = [], coils: readonly Coil[] = [], soft: readonly Soft[] = []) {
    this.ropes = ropes.map(r => new Rope(r));
    this.brain = new Body(ground, x, this.ropes, slabs, ladders, gaps, panels, sills, pools, rings); this.brain.soft = soft; this.brain.line.coils = coils.map(at => ({ at, gone: 0 }));
    const earth = this.world.createBody();
    earth.createFixture(new Chain(shapeOfGround(ground) as Vec[]), { friction: .8 });
    { const { from, to } = spanOf(ground); for (const x of [from, to]) { const y = Math.max(0, ground(x)); earth.createFixture(new Edge({ x, y: y - 2 }, { x, y: y + 40 })); } }
    for (const s of slabs) earth.createFixture(new Box((s.to - s.from) / 2, s.thick / 2, { x: (s.from + s.to) / 2, y: s.y - s.thick / 2 }, 0), { friction: .8 });
    for (const g of gaps) earth.createFixture(new Box((g.to - g.from) / 2, (g.top - g.under) / 2, { x: (g.from + g.to) / 2, y: (g.top + g.under) / 2 }, 0), { friction: .8 });
    this.aim(this.brain.pose);
    PARTS.forEach((p, i) => {
      const g = this.goals[i], b = this.world.createBody({ type: 'dynamic', position: g.pos, angle: g.ang, userData: i, linearDamping: .05, angularDamping: .4 });
      this.parts.push(b);
      this.shape(i);
      if (p.parent < 0) { this.joints.push(null!); return; }
      const j = new RevoluteJoint({ enableMotor: true, enableLimit: true, maxMotorTorque: p.torque }, this.parts[p.parent], b, g.pos);
      (j as any).m_referenceAngle = 0;
      this.world.createJoint(j);
      this.joints.push(j);
    });
    this.setRanges();
    this.world.on('pre-solve', c => this.before(c));
    this.world.on('post-solve', (c, imp) => {
      const hit = this.partOf(c), speed = this.incoming.get(c);
      this.incoming.delete(c);
      if (!hit || speed === undefined || this.off(hit.part)) return;
      const n = c.getWorldManifold(null)!.normal, k = imp.normalImpulses.reduce((s, v) => s + (v || 0), 0) * (hit.first ? -1 : 1);
      if (Math.abs(k) > 1.5) this.queue.push({ part: hit.part, j: { x: n.x * k, y: n.y * k } });
    });
  }

  /** What is under this point. */
  private top(p: Vec) { return surface(this.ground, this.slabs, p.x, p.y); }

  // ---------- construction ----------
  private shape(i: number) {
    const p = PARTS[i], b = this.parts[i], opt = { friction: .7, restitution: .05, filterGroupIndex: -1 };
    for (let f = b.getFixtureList(); f;) { const n = f.getNext(); b.destroyFixture(f); f = n; }
    const add = (s: any, area: number, m = p.mass) => b.createFixture(s, { ...opt, density: m / area });
    if (i === 0) add(new Circle(p.width / 2), Math.PI * (p.width / 2) ** 2);
    else if (i === HEAD) add(new Circle({ x: 0, y: p.len }, SIZE.head), Math.PI * SIZE.head ** 2);
    else if (isFoot(i)) {
      const f = this.side(i);
      add(new Polygon([{ x: -f * F.heel, y: -F.height }, { x: f * F.toe, y: -F.height }, { x: f * .1, y: -.02 }, { x: -f * F.heel, y: -.02 }]), .013);
    } else add(new Box(p.width / 2, p.len / 2, { x: 0, y: (p.up ? 1 : -1) * p.len / 2 }), p.width * p.len);
  }
  /** Has this part come off, by itself or with what it hangs on? */
  private off(i: number) { return this.loose[i] !== 0; }
  /** Is this hand (0 near, 1 far) or foot (2, 3) gone? */
  gone(end: number) { return this.off([9, 14, 7, 12][end]); }
  /** The way a part faces: a lost one keeps what it had. */
  private side(i: number): Facing { return this.loose[i] || this.facing; }
  /** Without health, without its head, or in two halves, it is dead. */
  get dead() { return this.health <= 0 || [1, 2, 3, HEAD].some(i => this.broken.has(i)); }
  /** Break the joint a part hangs on. */
  sever(part: number) {
    const j = this.joints[part] as any; if (!j) return;
    this.roots[part] = { a: { x: j.m_localAnchorA.x, y: j.m_localAnchorA.y }, b: { x: j.m_localAnchorB.x, y: j.m_localAnchorB.y } };
    this.world.destroyJoint(j); this.joints[part] = null!; this.broken.add(part);
    if (this.clutch) { delete this.brain.targets.hand0; delete this.brain.targets.hand1; this.clutch = null; } this.numb = [0, 0]; this.knee = this.bent_ = 0;
    PARTS.forEach((_, i) => {
      if (this.off(i) || !hangsOn(i, part)) return;
      this.loose[i] = this.facing; const q = this.joints[i]; if (q) { if (this.state !== 'down') this.slacken(i); q.setMaxMotorTorque(1.5); q.setMotorSpeed(0); q.enableLimit(true); }
    });
    if (part === HEAD) this.parts[HEAD].setAngularDamping(2.5); // or it would roll for ever
    LIMB_PARTS.forEach((p, l) => { this.brain.missing[l] = p.some(i => this.off(i)); });
    if (this.dead) { this.health = 0; if (this.state !== 'down') this.fall(0); }
  }
  /** Everything back on, as new. */
  mend() {
    const { line } = this.brain; line.renew(); line.spares = Math.max(1, line.spares);
    this.wounds.heal(); this.scraped = this.slammed = this.tore = null; this.blasted = this.fell = null; if (!this.broken.size && !this.dead) { this.health = 100; this.breath = 1; this.drowned = false; return; }
    const at = this.parts[0].getPosition(), f = this.brain.facing;
    for (const i of this.broken) {
      const { a, b } = this.roots[i], j = new RevoluteJoint({ enableMotor: true, enableLimit: true, maxMotorTorque: PARTS[i].torque, localAnchorA: a, localAnchorB: b } as any, this.parts[PARTS[i].parent], this.parts[i]);
      (j as any).m_referenceAngle = 0; this.world.createJoint(j); this.joints[i] = j;
    }
    this.broken.clear(); this.loose.fill(0); this.brain.missing.fill(false); this.parts[HEAD].setAngularDamping(.4); for (const i of [7, 12]) this.shape(i);
    // Set down whole, in a crouch.
    Object.assign(this.brain.input, { jump: false, flip: false, forth: false, back: false });
    this.brain.place(at.x, f, .6); this.brain.step(1 / 120); this.aim(this.brain.pose); this.turnTo(f); this.setRanges();
    this.parts.forEach((q, i) => { const g = this.goals[i]; q.setTransform(g.pos, g.ang); q.setLinearVelocity({ x: 0, y: 0 }); q.setAngularVelocity(0); });
    this.brain.fists.spirit.fresh(); this.strength = PARTS.map(() => 1); this.state = 'up'; this.lost = this.timer = 0; this.health = 100; this.breath = 1; this.drowned = false;
  }
  private range(i: number): [number, number] {
    const [a, b] = PARTS[i].range;
    return this.side(i) > 0 ? [a * RAD, b * RAD] : [-b * RAD, -a * RAD];
  }
  /** A limp body: how far each joint is bent, counted through from tick to tick, and the limits it has right now. */
  private bent: number[] = PARTS.map(() => 0); private give: [number, number][] = PARTS.map(() => [0, 0]);
  /** What a human joint allows. The hip depends on the knee below it. */
  private human(i: number): [number, number] {
    let [a, b] = LIMP[i]; if (i === LIMB(0) || i === LIMB(1)) b = TAUT + (b - TAUT) * clamp(this.joints[i + 1] ? Math.abs(this.bent[i + 1]) / (80 * RAD) : 1, 0, 1);
    return this.side(i) > 0 ? [a * RAD, b * RAD] : [-b * RAD, -a * RAD];
  }
  /** He goes limp in whatever pose he was in: the limits start there and close in quickly. */
  private slacken(i: number) { const [a, b] = this.human(i), at = this.bent[i] = this.bend(i); this.give[i] = [Math.min(a, at), Math.max(b, at)]; }
  private close(i: number, dt: number) {
    const [a, b] = this.human(i), g = this.give[i], by = 6 * dt; g[0] = g[0] < a ? Math.min(a, g[0] + by) : Math.max(a, g[0] - by); g[1] = g[1] > b ? Math.max(b, g[1] - by) : Math.min(b, g[1] + by);
    this.joints[i].enableLimit(true); this.joints[i].setLimits(g[0], g[1]);
  }
  private limp(i: number) { return this.state === 'down' || this.off(i); }
  /** A hard knock can push a joint through its limit within a tick: turn everything beyond it back, and stop it from going on. */
  private withhold() {
    this.joints.forEach((j, i) => { if (!j || !this.limp(i)) return; const q = this.parts[i], up = this.parts[PARTS[i].parent].getAngularVelocity(), w = q.getAngularVelocity() - up; if (Math.abs(w) > WHIRL) q.setAngularVelocity(up + Math.sign(w) * WHIRL); });
    this.joints.forEach((j, i) => {
      if (!j || !this.limp(i)) return; const q = this.parts[i], up = this.parts[PARTS[i].parent], [a, b] = this.give[i], at = this.bent[i] += wrap(q.getAngle() - up.getAngle() - this.bent[i]), over = at - clamp(at, a - SPARE, b + SPARE); if (!over) return;
      const o = j.getAnchorA(), ox = o.x, oy = o.y, spin = q.getAngularVelocity() - up.getAngularVelocity(), stop = spin * over > 0 ? spin : 0; this.bent[i] -= over;
      let top = i; while (this.joints[top]) top = PARTS[top].parent; // both sides share it by their weight, and the body as a whole goes on as it was
      const all = PARTS.map((_, k) => k).filter(k => this.carries(top, k)), mass = (ks: number[]) => ks.reduce((m, k) => m + PARTS[k].mass, 0), sum = () => { let x = 0, y = 0, vx = 0, vy = 0; for (const k of all) { const p = this.parts[k], m = PARTS[k].mass / M, c = p.getWorldCenter(), v = p.getLinearVelocity(); x += c.x * m; y += c.y * m; vx += v.x * m; vy += v.y * m; } return { x, y, vx, vy }; };
      const M = mass(all), out = all.filter(k => this.carries(i, k)), share = mass(out) / M, was = sum();
      for (const k of all) {
        const p = this.parts[k], by = out.includes(k) ? share - 1 : share, turn = over * by, halt = stop * by, c = p.getPosition(), r = rotate(c.x - ox, c.y - oy, turn); p.setTransform({ x: ox + r.x, y: oy + r.y }, p.getAngle() + turn);
        if (halt) { const v = p.getLinearVelocity(), m = p.getWorldCenter(); p.setLinearVelocity({ x: v.x - halt * (m.y - oy), y: v.y + halt * (m.x - ox) }); p.setAngularVelocity(p.getAngularVelocity() + halt); }
      }
      const now = sum(); for (const k of all) { const p = this.parts[k], c = p.getPosition(), v = p.getLinearVelocity(); p.setTransform({ x: c.x + was.x - now.x, y: c.y + was.y - now.y }, p.getAngle()); p.setLinearVelocity({ x: v.x + was.vx - now.vx, y: v.y + was.vy - now.vy }); }
    });
  }
  /** Lying nearly still it comes to rest, instead of trembling between the ground and its joints. */
  private settle(dt: number) {
    if (this.tug || this.haul || this.afloat || this.timer < .5) { this.calm = 0; return; } let e = 0; this.parts.forEach((q, i) => { const v = q.getLinearVelocity(); e += PARTS[i].mass / MASS * Math.hypot(v.x, v.y); });
    this.calm = clamp(this.calm + (e < .3 ? dt : -4 * dt) / .4, 0, 1); if (!this.calm) return; const k = Math.exp(-dt * 4 * this.calm); this.parts.forEach(q => { const v = q.getLinearVelocity(); q.setLinearVelocity({ x: v.x * k, y: v.y * k }); q.setAngularVelocity(q.getAngularVelocity() * k); });
  }
  private calm = 0;
  /** Does part k still hang on part i? */
  private carries(i: number, k: number): boolean { return k === i || k > 0 && !!this.joints[k] && this.carries(i, PARTS[k].parent); }
  private setRanges() { this.joints.forEach((j, i) => { if (j && !this.limp(i)) j.setLimits(...this.range(i)); }); }

  private aim(p: Pose) { this.goals = goalsOf(p); this.headTurn = faceTurn(p, this.goals); }

  // ---------- hits ----------
  private partOf(c: Contact) {
    const a = c.getFixtureA().getBody(), b = c.getFixtureB().getBody(), pa = a.getUserData(), pb = b.getUserData();
    if (typeof pa === 'number' && pb === 'ball') return { part: pa, first: true, ball: b };
    if (typeof pb === 'number' && pa === 'ball') return { part: pb, first: false, ball: a };
    return null;
  }
  private before(c: Contact) {
    const a = c.getFixtureA().getBody(), b = c.getFixtureB().getBody();
    const part = [a, b].find(q => typeof q.getUserData() === 'number'), other = part === a ? b : a;
    if (part && other.isStatic()) {
      if (this.off(part.getUserData() as number)) return; // a loose piece
      // While it is on its feet the brain does the footing; the ground only matters for loose parts.
      if (this.state === 'up' && (this.brain.riding || this.brain.rolling || this.brain.creeping || this.brain.climbing || this.brain.crawling || this.brain.flipping || this.brain.dashing || this.brain.tumbling || this.brain.hanging || this.brain.wallRunning || this.brain.clinging || this.brain.gliding || (this.brain.swimming || this.brain.drifting)) && this.strength[part.getUserData() as number] > .35) { c.setEnabled(false); return; }
      const i = part.getUserData() as number, limb = i > HEAD;
      // Already on the wrong side of the surface: colliding would trap it there. floor() brings it back.
      const m = part.getWorldCenter();
      if (m.y < this.top(m) || this.split(i) > .04) { c.setEnabled(false); return; }
      if (limb && this.state === 'up' && (this.strength[i] > .35 || isLeg(i)) || this.state === 'rising' && this.timer > .3) c.setEnabled(false);
      return;
    }
    const hit = this.partOf(c);
    if (hit) { // only count what the ball brings, not the body walking into it
      const v = hit.ball.getLinearVelocity(), at = this.parts[hit.part].getWorldCenter(), p = hit.ball.getPosition();
      const d = Math.hypot(at.x - p.x, at.y - p.y) || 1, own = (v.x * (at.x - p.x) + v.y * (at.y - p.y)) / d;
      if (own > 1.2) this.incoming.set(c, own);
    }
  }

  /** Nothing about it moves any more, apart from its breath. */
  get still() { return this.state !== 'rising' && this.parts.every(q => { const v = q.getLinearVelocity(); return Math.hypot(v.x, v.y) < .06 && Math.abs(q.getAngularVelocity()) < .5; }); }
  /** The first part between two points, and how far along, 0 to 1. */
  between(a: Vec, b: Vec, /** Not his arms. */ trunk = false, /** Nothing but his head. */ head = false): { part: number; t: number } | null {
    let best: { part: number; t: number } | null = null; const out = { normal: { x: 0, y: 0 }, fraction: 0 } as any, way = { p1: a, p2: b, maxFraction: 1 };
    this.parts.forEach((q, part) => { if (trunk && part > HEAD && !isLeg(part) || head && part !== HEAD) return; for (let x = q.getFixtureList(); x; x = x.getNext()) if (x.rayCast(out, way, 0) && (!best || out.fraction < best.t)) best = { part, t: out.fraction }; });
    if (!this.off(HEAD)) { // the neck has no shape of its own
      const n = this.parts[HEAD].getPosition(), h = this.centre(HEAD), u = { x: h.x - n.x, y: h.y - n.y }, w = { x: b.x - a.x, y: b.y - a.y }, c = w.x * u.y - w.y * u.x, t = ((n.x - a.x) * u.y - (n.y - a.y) * u.x) / c, k = ((n.x - a.x) * w.y - (n.y - a.y) * w.x) / c;
      if (Math.abs(c) > 1e-9 && t >= 0 && t <= 1 && k >= 0 && k <= 1 && (!best || t < (best as { t: number }).t)) best = { part: HEAD, t };
    }
    return best;
  }
  /** A bullet went in there: the part is knocked back, the shock runs through the body, a leg gives way. Returns the damage. */
  shot(part: number, at: Vec, dir: Vec, power = 1): number {
    const push = PUSHES * Math.min(power, Math.sqrt(power)), j = { x: dir.x * push, y: dir.y * push }, loose = this.off(part), damage = loose || this.dead ? 0 : Math.round(SHOT[part < 5 ? part : 5 + (part - 5) % 5] * power / this.brain.heavy ** .5);
    this.unhurt = 0; this.health = Math.max(0, this.health - damage); if (damage) { this.wounds.pierce(part, damage * 1.6); this.blasted = this.fell = this.scraped = this.slammed = this.tore = null; }
    if (loose || this.dead && this.state === 'down') { this.parts[part].applyLinearImpulse({ x: j.x * .5, y: j.y * .5 }, at, true); return damage; }
    const gives = this.dead || isLeg(part) && this.wounds.of[part] > BUCKLES; if (gives && this.state !== 'down') this.fall(j.x / MASS);
    this.punch(part, j, at); if (damage && !this.dead) this.wince(part, power); if (this.dead) this.last.result = 'shot dead'; return damage;
  }

  /** Something thrown went in there, and stays. `hurts`: all he has left, or more: that is his end. Returns the damage. */
  pierced(part: number, at: Vec, dir: Vec, hurts: number, push: number): number {
    const loose = this.off(part), damage = loose || this.dead ? 0 : Math.round(Math.min(hurts, this.health)), j = { x: dir.x * push, y: dir.y * push };
    this.unhurt = 0; this.health = Math.max(0, this.health - damage); if (damage) { this.wounds.pierce(part, damage * 1.1); this.blasted = this.fell = this.scraped = this.slammed = this.tore = null; }
    if (loose || this.dead && this.state === 'down') { this.parts[part].applyLinearImpulse({ x: j.x * .5, y: j.y * .5 }, at, true); return damage; }
    if (this.dead) { this.fall(j.x / MASS * 1.4); this.punch(part, j, at); this.last.result = 'run through'; return damage; }
    this.braced = .5; if (this.state === 'up') { this.brain.fists.hurt(.7); this.brain.drive(dir.x * 1.6 / this.brain.heavy); } this.punch(part, { x: j.x * .4, y: j.y * .4 }, at); this.wince(part, 1.4); return damage;
  }
  /** Keeps something that is in that part where it is: where it is now, or null once it has nothing to hold on to. */
  keeps(part: number, at: Vec, turn: number): () => { at: Vec; turn: number } | null {
    const q = this.parts[part], own = q.getLocalPoint(at), a = turn - q.getAngle(); let died = this.dead; return () => { if (died && !this.dead) return null; died ||= this.dead; const p = q.getWorldPoint(own); return { at: { x: p.x, y: p.y }, turn: q.getAngle() + a }; };
  }

  /** Damage of the last blows, which wears off slowly: past FLOORS he goes down, and only then. */
  private shaken = 0; /** Seconds in which a blow only drives him back. */ private braced = 0;
  /** The hand or foot he strikes with, where it really is: from the elbow or knee to a little beyond it, and how fast. */
  limb(leg: boolean, side: 0 | 1, knee = false): { from: Vec; to: Vec; v: number } {
    const i = LIMB(side) + (knee ? 0 : leg ? 1 : 4), q = this.parts[i], a = q.getPosition(), b = this.far(i), u = q.getLinearVelocityFromWorldPoint(b), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, on = leg ? .1 : .05;
    return { from: { x: a.x, y: a.y }, to: { x: b.x + (b.x - a.x) / l * on, y: b.y + (b.y - a.y) / l * on }, v: Math.hypot(u.x, u.y) };
  }
  /** What he has in his hands, where it really is: from where it is sharp to its point. */
  blade(): { from: Vec; to: Vec; hand: Vec } | null {
    const { wield } = this.brain.fists, b = wield.held; if (!b || this.off(LIMB(wield.one) + 4)) return null; const h = this.far(LIMB(wield.one) + 4), hand = { x: h.x, y: h.y }, f = this.brain.facing;
    return { hand, from: wield.along(hand, b.edge, f), to: wield.along(hand, b.long + wield.slid, f) };
  }
  /** His feet are gone from under him: down on one knee. */
  swept() { if (this.state === 'up' && !this.brain.fists.steady) { this.knee = Math.max(this.knee, .9); this.brain.fists.hurt(.6); this.brain.sag(); } }
  /** Sent flying by the last blow of a combination: how long ago, s, how often he was hit again up there, and whether he still is. */
  flung: { t: number; again: number; up: boolean } | null = null;
  /** All of him goes off at that speed, turning over backwards. */
  fling(v: Vec, spin: number) {
    if (this.state !== 'down') this.fall(0); const again = this.flung?.up ? this.flung.again + 1 : 0, k = LESS ** again / this.brain.heavy ** .5, c = this.centre(1), on = this.parts.filter((_, i) => !this.off(i)), mean = on.reduce((a, q) => { const u = q.getLinearVelocity(); return { x: a.x + u.x / on.length, y: a.y + u.y / on.length }; }, { x: 0, y: 0 });
    for (const q of on) { const p = q.getWorldCenter(), u = q.getLinearVelocity(); q.setLinearVelocity({ x: v.x * k + (u.x - mean.x) * .3 - spin * (p.y - c.y), y: v.y * k + (u.y - mean.y) * .3 + spin * (p.x - c.x) }); q.setAngularVelocity(q.getAngularVelocity() * .3 + spin); }
    this.flung = { t: 0, again, up: true }; this.timer = this.quiet = 0; this.last.result = 'sent flying';
  }
  /** On the ground, all of him. */
  get lies() { const c = this.centre(1); return this.state === 'down' && c.y - this.ground(c.x) < .45; }
  /** Where he will be in so many seconds, if nothing stops him. */
  soon(secs: number) { return this.centre(0).x + (this.flung?.up ? this.going * (1 - Math.exp(-DRAG * secs)) / DRAG : 0); }
  /** Fast at first, then the air slows him down, so that he can be caught. */
  private fly(dt: number) {
    const s = this.flung; if (!s) return; s.t += dt; if (this.state !== 'down') { this.flung = null; return; } if (!s.up) return;
    const c = this.centre(1); if (s.t > .15 && c.y - this.ground(c.x) < .45) { s.up = false; return; }
    this.parts.forEach((q, i) => { if (this.off(i)) return; const u = q.getLinearVelocity(); q.setLinearVelocity({ x: u.x * Math.exp(-DRAG * dt), y: u.y }); });
  }
  /** Somebody has hold of him, and throws him. */
  grabbed(hurts: number) { const damage = Math.round(hurts / this.brain.heavy ** .5); this.unhurt = 0; this.health = Math.max(0, this.health - damage); this.blasted = this.fell = this.scraped = this.slammed = this.tore = null; this.fall(0); this.last.result = 'thrown'; return damage; }
  /** Held at the hips, there: all the rest of him hangs from that. */
  hoist(to: Vec, /** Where his chest lies: over a shoulder. */ on: Vec | null) {
    if (on) { const c = this.centre(3), v = this.parts[3].getLinearVelocity(), x = RESTS * (on.x - c.x) - 260 * v.x, y = RESTS * (on.y - c.y) - 260 * v.y, k = Math.min(1, 1500 / (Math.hypot(x, y) || 1)); this.parts[3].applyForceToCenter({ x: x * k, y: y * k }, true); }
    const c = this.centre(0), v = this.parts[0].getLinearVelocity(), f = { x: MASS * (HOIST ** 2 * (to.x - c.x) - 1.5 * HOIST * v.x), y: MASS * (HOIST ** 2 * (to.y - c.y) - 1.5 * HOIST * v.y + GRAVITY_) }, k = Math.min(1, ARMS / (Math.hypot(f.x, f.y) || 1));
    [.5, .3, .2].forEach((w, i) => this.parts[i].applyForceToCenter({ x: f.x * k * w, y: f.y * k * w }, true));
  }
  /** What he struck gives his hand or foot a knock as well. */
  jarred(leg: boolean, side: 0 | 1, j: Vec) { const i = LIMB(side) + (leg ? 1 : 4); this.parts[i].applyLinearImpulse(j, this.far(i), true); this.strength[i] = Math.min(this.strength[i], .75); }
  /** How fast its trunk goes, and a push to all of it, m/s. */
  get going() { return (this.parts[0].getLinearVelocity().x + this.parts[3].getLinearVelocity().x) / 2; }
  lean(dv: number) { this.parts.forEach((q, i) => { if (this.off(i)) return; const v = q.getLinearVelocity(); q.setLinearVelocity({ x: v.x + dv, y: v.y }); }); }
  /** Getting up, and for a moment after it, everything ends on his arms and costs him nothing, until he strikes himself. */
  private safe = 0; get risen() { return !this.dead && (this.state === 'rising' || this.state === 'up' && this.safe > 0); }
  /** A fist or a foot landed there. `blocked`: on his arms. Returns the damage. */
  struckBy(part: number, at: Vec, dir: Vec, push: number, hurts: number, blocked: boolean, drives = 1, /** Late in a combination it costs less health, but shakes him no less. */ worth = 1, /** With something sharp. */ cuts = false, /** The least it takes off a guard, 0 to 1. */ chunk = 0, /** From somebody who fights him, with whatever: that only makes him stumble, until he has taken too much. */ fought?: { /** Gathered for. */ hard: boolean; falls: boolean; /** The rest of a series still has to find him. */ series?: boolean }): number {
    blocked ||= this.risen; if (blocked && chunk && !this.dead && !this.risen) this.brain.fists.chip(chunk, hurts * lerp(1.2, .8, this.brain.control)); const opened = blocked && !this.dead && !this.risen && this.brain.fists.wear(hurts * lerp(1.2, .8, this.brain.control)), whole = push; if (blocked) { push *= .4; hurts *= this.risen ? 0 : .2; } const loose = this.off(part), steady = this.brain.fists.steady && this.state === 'up' && !this.dead, full = loose || this.dead ? 0 : hurts / this.brain.heavy ** .5, damage = Math.round(full * worth), j = { x: dir.x * push, y: dir.y * push };
    this.unhurt = 0; this.health = Math.max(0, this.health - damage); if (damage && cuts) this.wounds.pierce(part, damage * 1.1); if (damage) this.blasted = this.fell = this.scraped = this.slammed = this.tore = null;
    if (loose || this.dead && this.state === 'down') { this.parts[part].applyLinearImpulse({ x: j.x * .5, y: j.y * .5 }, at, true); return damage; }
    if (steady && this.health > 0) { this.punch(part, { x: j.x * .15, y: j.y * .15 }, at); return damage; } // too much strength in him already: it hurts, and that is all
    if (this.state === 'up') this.shaken += Math.round(full); if (!blocked) { this.brain.fists.hurt(.1 + push / 400); if (hurts) this.brain.fists.daze(); }
    if (this.state === 'up' && (this.dead || this.shaken > FLOORS && (!fought || fought.falls))) { this.shaken = 0; this.fall(j.x / MASS * 1.4); }
    // On his guard: the harder the blow, the further he slides. Otherwise he staggers back.
    if (this.state === 'up' && fought && !blocked && (fought.hard || whole > FLINGS) && this.brain.grounded) { this.brain.drive(dir.x * STUMBLES * clamp(whole / 140, .75, 1.15) / this.brain.heavy); this.brain.fists.unbalance(TOTTERS, part < 3 ? .1 : .8); }
    else if (this.state === 'up' && opened && !fought?.series && this.brain.grounded) { this.brain.drive(dir.x * BREAKS.back / this.brain.heavy); this.brain.fists.unbalance(BREAKS.secs, .9); }
    else if (this.state === 'up' && !((blocked && !opened || whole > FLINGS && part <= HEAD) && this.brain.braceFor(dir.x * whole * (blocked && !opened ? SLIDES : FLUNG) / this.brain.heavy, blocked && !opened))) this.brain.drive(dir.x * whole * (blocked && !opened ? .7 : 1) * (isLeg(part) ? .4 : 1) * drives * DRIVES / this.brain.heavy);
    const goes = Math.min(1, 34 / push); if (this.state === 'up') { this.lean(j.x * (1 - goes) / MASS / this.brain.heavy); j.x *= goes; j.y *= goes; } // a hard one moves all of him, not only what it hit
    this.braced = .5; this.punch(blocked && !isLeg(part) ? LIMB(0) + 4 : part, j, at); if (this.state === 'up' && !blocked) { if (part < 3) { if (fought && hurts && !fought.series /* there the heel still has to find his head: he only bends a little */) this.brain.fists.gut(whole); else this.bent_ = Math.max(this.bent_, .45); } else if (part === HEAD) this.brain.fists.gutted = 0; /* that straightens him */ else if (isLeg(part)) this.knee = Math.max(this.knee, .35); }
    if (this.dead) this.last.result = 'knocked out'; return damage;
  }

  /** What he does about it, by where it hurts: holds his belly and bends over it, goes down on one knee, or lets the arm hang and holds it with the other hand. */
  private wince(part: number, power: number) {
    if (this.state !== 'up' || part === HEAD) return; const k = Math.min(1.5, .7 + .3 * power), free = !this.brain.gun.drawn && !this.brain.post;
    if (part < HEAD) { this.bent_ = 1.7 * k; if (free) this.clutch = { part, t: 1.7 * k }; }
    else if (isLeg(part)) this.knee = 1.5 * k;
    else { const i = part < LIMB(1) ? 0 : 1; this.numb[i] = 2.6 * k; if (free && !this.off(LIMB(1 - i) + 3)) this.clutch = { part: LIMB(i) + 3, t: 2.4 * k, hand: (1 - i) as 0 | 1 }; }
  }
  private sore(dt: number) {
    this.braced -= dt; this.shaken = Math.max(0, this.shaken - 2 * dt);
    this.knee = Math.max(0, this.knee - dt); this.bent_ = Math.max(0, this.bent_ - dt); this.brain.hunched = this.bent_ > 0 && this.state === 'up';
    this.numb = this.numb.map((t, i) => { if (t > 0) for (const p of [LIMB(i) + 3, LIMB(i) + 4]) this.strength[p] = Math.min(this.strength[p], t > .5 ? .4 : lerp(.8, .4, t / .5)); return Math.max(0, t - dt); });
  }

  /** Punch: an impulse (N·s) on one part at a point. */
  punch(part: number, j: Vec, at: Vec) {
    // A light part cannot soak up a big punch by itself: past a point the rest goes into what it is attached to.
    let left = Math.hypot(j.x, j.y), i = part;
    const ux = j.x / (left || 1), uy = j.y / (left || 1);
    while (left > 0) {
      const share = PARTS[i].parent < 0 ? left : Math.min(left, PARTS[i].mass * 11);
      const b = this.parts[i];
      b.applyLinearImpulse({ x: ux * share, y: uy * share }, i === part ? at : b.getWorldCenter(), true);
      left -= share; i = PARTS[i].parent;
      if (i < 0 || !this.joints[part] && part) break;
    }
    this.react(part, j);
  }
  /** j is what arrived now, mag the size of the whole hit so far. */
  private react(part: number, j: Vec, mag = Math.hypot(j.x, j.y)) {
    const heavy = this.brain.heavy; if (this.off(part)) return;
    this.wounds.knock(part, Math.hypot(j.x, j.y));
    const sev = clamp(mag / 90 / heavy, 0, 1.4);
    this.last = { part, impulse: mag, result: sev < .18 ? 'absorbed' : sev < .5 ? 'flinch' : 'stagger' };
    // Shock: full at the hit, fading joint by joint.
    this.strength = this.strength.map((s, i) => {
      let drop = Math.min(1, .3 + sev * 1.1) * Math.pow(.78, HOPS[part][i]);
      if (isFoot(i) && i !== part) drop *= .35;
      return Math.min(s, Math.max(0, 1 - drop));
    });
    this.hold = .05 + sev * .12;
    this.recover = 2.4 / (.6 + sev * 1.4) / heavy;
    if (this.state !== 'up') { if (this.state === 'rising' && sev > .4 && this.braced <= 0) this.fall(0); return; }

    const dv = j.x / MASS * 2.2 / heavy, going = this.brain.vx;
    // A sprint is no easier to knock over than a run.
    const speed = this.brain.riding || this.brain.hanging || this.brain.laddering || this.brain.gliding || this.brain.clinging || (this.brain.swimming || this.brain.drifting) ? Math.abs(dv) : Math.abs(going + dv - this.brain.input.move * Math.max(1.3, Math.abs(going) - 2.3));
    this.brain.shove(dv, sev);
    const limit = this.brain.grounded || this.brain.riding || this.brain.hanging || this.brain.wallRunning || this.brain.gliding || this.brain.clinging || (this.brain.swimming || this.brain.drifting) ? 2.9 : 1.5;
    if (this.braced > 0) return; // hand to hand: what floors him is the damage
    if (speed > limit || part === HEAD && sev > .95 || isLeg(part) && sev > .85) this.fall(dv * .35);
    else if (sev > .25 && part <= HEAD && !this.clutch) this.clutch = { part, t: .35 + sev * .6 };
  }
  private fall(dv: number) {
    if (this.state !== 'down') this.joints.forEach((j, i) => { if (j && !this.off(i)) this.slacken(i); }); this.haul = null; this.state = 'down'; this.brain.fists.mend(); this.brain.letGoOfGun(); this.timer = 0; this.quiet = 0; this.clutch = null; delete this.brain.targets.hand0; delete this.brain.targets.hand1; this.numb = [0, 0]; this.knee = this.bent_ = 0; this.brain.letGoOfRope(); this.brain.hook.stow();
    { const at = this.brain.toss.cancel(this.brain.pose); if (at) this.throwGrenade(at, { x: this.brain.vx * .5, y: .5 }, 1, FUSE); } // the pin was out: it falls beside him
    this.last.result = 'knocked down';
    this.parts.forEach((b, i) => { if (this.off(i)) return; const v = b.getLinearVelocity(); b.setLinearVelocity({ x: v.x + dv, y: v.y }); });
  }
  /** Off his feet in the slide, but his hand is still on the line: it drags him on over the ground. */
  private haul: { to: Vec; way: number; t: number; from: number; loose: boolean } | null = null;
  /** How far the line has dragged him along the ground, and what that cost. */
  scraped: { far: number; damage: number; /** What sent him down. */ why?: 'snapped' | 'fast' | 'crumbled' } | null = null;
  get dragged() { return this.haul !== null; }
  /** The line is still pulling. */
  get roped() { return !!this.haul && !this.haul.loose; }
  private trip() {
    const b = this.brain, hook = b.hook, way = Math.sign(b.vx) || b.facing; this.fall(0); this.last.result = 'tripped on the line'; this.blasted = this.fell = null; this.scraped = { far: 0, damage: 0 }; this.slammed = this.tore = null;
    // The feet stay behind, the chest is pulled on.
    this.parts.forEach((q, i) => { if (this.off(i)) return; const v = q.getLinearVelocity(); q.setLinearVelocity({ x: v.x * (isLeg(i) ? .55 : 1.05), y: v.y + (i === 0 ? .8 : 0) }); });
    hook.haul(); this.haul = { to: { ...hook.head }, way, t: 0, from: this.centre(3).x, loose: false };
  }
  /** The rope snapped as it dragged him: he goes down and slides on until the ground has stopped him. */
  private unrope(why: 'snapped' | 'fast' | 'crumbled') {
    this.fall(0); this.last.result = why === 'fast' ? 'came in too fast' : why === 'crumbled' ? 'the ground gave way' : 'the rope snapped'; this.blasted = this.fell = this.slammed = this.tore = null; this.scraped = { far: 0, damage: 0, why };
    this.haul = { to: { ...this.centre(3) }, way: Math.sign(this.brain.vx) || this.brain.facing, t: 0, from: this.centre(3).x, loose: true };
  }
  private hauled(dt: number) {
    const o = this.haul, b = this.brain, arm = this.off(PART_OF.hand0) ? PART_OF.hand1 : PART_OF.hand0, tip = this.parts[arm]; b.hook.wind(dt, this.centre(arm)); if (!o) return;
    o.t += dt; this.timer = Math.min(this.timer, .6);
    const c = tip.getWorldCenter(), chest = this.parts[3], v = chest.getLinearVelocity(), left = (o.to.x - c.x) * o.way, speed = Math.max(0, v.x * o.way);
    if (!o.loose && (left < .35 || o.t > 1.8 || this.off(arm) || o.t > .4 && speed < .5)) { b.hook.back(); o.loose = true; } if (this.afloat || o.t > 3 || o.loose && speed < .5) { b.hook.back(); this.haul = null; return; }
    if (o.loose) this.parts.forEach((q, i) => { if (!this.off(i) && this.centre(i).y - this.top(this.centre(i)) < .3) { const u = q.getLinearVelocity(); q.setLinearVelocity({ x: u.x * Math.exp(-dt * 5), y: u.y }); } });
    else { const f = clamp((HAULS - v.x * o.way) * 300, 0, 1300) * o.way; tip.applyForceToCenter({ x: f * .45, y: 60 }); chest.applyForceToCenter({ x: f * .55, y: 0 }); }
    // The ground takes the skin off whatever lies on it.
    const low = this.parts.map((_, i) => !this.off(i) && this.centre(i).y - this.top(this.centre(i)) < .22), hurt = SCRAPES * speed * dt * Math.min(1, low.filter(Boolean).length / 4);
    this.unhurt = 0; this.health = Math.max(0, this.health - hurt); const s = this.scraped!; s.damage += hurt; s.far = Math.abs(chest.getPosition().x - o.from);
  }
  /** Pulled so hard that the hook came out, and what sitting down on his back cost. */
  tore: { damage: number; /** The ground was too weak. */ soft?: boolean } | null = null;
  private tear(stands: boolean, snapped = false, soft = false) {
    this.scraped = this.slammed = this.fell = this.blasted = null; this.tore = { damage: 0, soft }; if (stands) return;
    const b = this.brain, way = b.facing; this.tore.damage = TORN; this.unhurt = 0; this.health = Math.max(0, this.health - TORN);
    this.fall(0); this.last.result = snapped ? 'the rope snapped' : 'the hook tore out'; if (!snapped) { b.hook.haul(); b.hook.back(); }
    // All his weight was on the line: the chest goes over backwards, the feet slip out in front.
    this.parts.forEach((q, i) => { if (this.off(i)) return; const v = q.getLinearVelocity(); q.setLinearVelocity({ x: v.x + way * (isLeg(i) ? 1.6 : -1.8), y: v.y + (isLeg(i) ? .8 : 0) }); });
  }
  /** The line pulled him right into what he had aimed at. */
  slammed: { speed: number; damage: number } | null = null;
  private slam(speed: number) {
    const damage = Math.round(Math.max(3, (speed - 4) * SLAMS)); this.scraped = this.fell = this.blasted = null; this.slammed = { speed, damage }; this.tore = null; this.unhurt = 0; this.health = Math.max(0, this.health - damage); this.last.result = 'pulled into the wall';
  }
  /** Flew into a wall: limp at once, thrown back off it, the legs and arms still carried on a little. */
  private smash(v: number) {
    this.last = { part: 3, impulse: MASS * Math.abs(v), result: '' };
    this.fall(0); this.last.result = 'hit a wall';
    this.parts.forEach((b, i) => {
      if (this.off(i)) return;
      const own = b.getLinearVelocity(), back = i <= HEAD ? .42 : isLeg(i) ? .22 : .3;
      b.setLinearVelocity({ x: -v * back, y: own.y * .6 + (i <= HEAD ? .6 : .2) });
      b.setAngularVelocity(b.getAngularVelocity() * .3 + Math.sign(v) * (i <= HEAD ? .8 : 0));
    });
  }
  /** What being thrown off a vehicle cost him, or jumping off it. */
  unseated: { jolt: number; damage: number; leapt: boolean; age: number } | null = null;
  /** Off the saddle: he flies on with the speed it had. */
  private unseat({ v, spin, jolt, leapt }: NonNullable<Body['thrown']>) {
    const damage = leapt ? 0 : Math.round(clamp((jolt - 3) * 2.6, 0, 60) / this.brain.heavy ** .5); this.scraped = this.slammed = this.fell = this.blasted = this.tore = null; this.unseated = { jolt, damage, leapt: !!leapt, age: 0 }; this.unhurt = 0; this.health = Math.max(0, this.health - damage);
    this.fall(0); this.last.result = leapt ? 'jumped off' : 'thrown off'; const c = this.centre(1);
    this.parts.forEach((q, i) => { if (this.off(i)) return; const p = q.getWorldCenter(), k = i <= HEAD ? 1 : .94; q.setLinearVelocity({ x: v.x * k - spin * (p.y - c.y), y: v.y + spin * (p.x - c.x) }); q.setAngularVelocity(spin); });
  }
  /** Go limp on purpose. */
  drop() { if (this.state !== 'down') { this.last = { part: -1, impulse: 0, result: '' }; this.fall(0); } }

  throwBall(from: Vec, vel: Vec, mass: number) {
    const r = .06 + .035 * Math.sqrt(mass);
    const body = this.world.createBody({ type: 'dynamic', bullet: true, position: from, linearVelocity: vel, userData: 'ball', angularDamping: .6 });
    body.createFixture(new Circle(r), { density: mass / (Math.PI * r * r), friction: .6, restitution: .25 });
    this.balls.push({ body, r, life: 14 });
    if (this.balls.length > MAX_BALLS) this.world.destroyBody(this.balls.shift()!.body);
  }

  // ---------- explosions ----------
  /** A grenade that goes off when its fuse runs out. It bounces off the ground but not off the character. */
  throwGrenade(from: Vec, vel: Vec, size = 1, fuse = 1.3, /** He threw it himself. */ own = false) {
    if (this.grenades.length >= MAX_GRENADES) return;
    const body = this.world.createBody({ type: 'dynamic', bullet: true, position: { x: from.x, y: Math.max(from.y, this.ground(from.x) + .1) }, linearVelocity: vel, userData: 'grenade', angularDamping: 9 });
    body.createFixture(new Circle(.08), { density: 20, friction: .9, restitution: .2, filterGroupIndex: -1 });
    this.grenades.push({ body, fuse, size, was: { ...vel }, from: { ...from }, hit: null, own });
  }
  /** It struck something: where, and how hard, m/s. */
  clinks: { at: Vec; v: number }[] = [];
  /** Those of the player that fly into somebody else's body come off it. */
  meets(q: Puppet) {
    for (const g of this.grenades) { const p = g.body.getPosition(), v = g.body.getLinearVelocity(), to = { x: p.x, y: p.y }; if (g.hit === q || Math.hypot(v.x, v.y) < 2 || !q.between(g.from, to)) continue; g.hit = q; g.body.setTransform(g.from, 0); g.body.setLinearVelocity({ x: -.25 * v.x, y: .3 * v.y }); this.clinks.push({ at: to, v: 2 }); }
  }
  grenadeList() { return this.grenades.map(g => { const p = g.body.getPosition(); return { at: { x: p.x, y: p.y }, fuse: g.fuse, turn: g.body.getAngle(), own: g.own }; }); }
  /** An explosion: depending on its force and on the mastery of movement it staggers, handsprings away, or is thrown. */
  blast(at: Vec, size = 1) {
    if (this.blasts.length >= MAX_GRENADES) this.blasts.shift();
    this.blasts.push({ at, age: 0, size });
    const manned = this.state === 'up' && (!!this.brain.post || this.brain.riding); for (const m of this.brain.mounts) if (m.hurt(at, size, this.ground) && this.brain.post === m) this.brain.letGoOfGun();
    const b = this.brain, c = this.parts[1].getWorldCenter(), force = blastForce(this.ground, at, c, size), alive = this.health > 0;
    const o = outcome(force, b.control, alive && this.state === 'up' && b.canRetreat(at.x));
    if (o.result === 'nothing') return;
    if (manned && force > OFF_IT) { o.result = 'thrown'; o.damage += o.saved; o.saved = 0; } // both hands on the machine gun: no mastery helps, it throws him off
    const dead = this.dead, whole = PARTS.map((_, i) => (!i || this.broken.has(i) || this.off(i) && !dead ? null : this.centre(i)));
    const lost = this.wounds.blast(this.ground, at, whole, size, o.damage / Math.max(1, o.damage + o.saved), dead ? 3 : force > HUGE ? 2 : 1);
    if (lost.length) o.result = 'thrown';
    this.scraped = this.slammed = this.tore = null; this.blasted = lost.length ? { ...o, lost: PARTS[lost[0]].name } : o; this.fell = null; this.unhurt = 0; this.health = Math.max(0, this.health - o.damage);
    const way = Math.sign(c.x - at.x) || -b.facing;
    if (this.health > 0 && this.state === 'up' && o.result === 'recover') { b.retreat(at.x, force); return; }
    if (this.health > 0 && this.state === 'up' && o.result === 'stagger') { b.shove(way * force * 7, force * 2); return; }
    if (this.state !== 'down') this.fall(0);
    this.timer = 0; this.last.result = this.health > 0 ? 'thrown by a blast' : 'dead';
    lost.forEach(i => this.sever(i));
    // Thrown: the shock wave pushes every part away from it, and off the ground.
    for (const [i, q] of this.parts.entries()) {
      const far = this.off(i) ? 1.35 : 1, p = q.getWorldCenter(), d = Math.hypot(p.x - at.x, p.y - at.y) || 1, v = q.getLinearVelocity(), k = 8 * Math.min(1.3, force) * far;
      q.setLinearVelocity({ x: v.x * .5 + ((p.x - at.x) / d * .7 + way * .3) * k, y: Math.max(0, v.y) + (Math.max(0, p.y - at.y) / d * .5 + .3) * k });
    }
  }
  /** Explosions that somebody else has caused, for its next step. */
  booms: { at: Vec; size: number }[] = [];
  private burn(dt: number) {
    for (const b of this.booms.splice(0)) this.blast(b.at, b.size);
    for (const g of this.grenades) if ((g.fuse -= dt) <= 0) { const p = g.body.getPosition(); this.blast({ x: p.x, y: p.y }, g.size); }
    this.clinks = []; for (const g of this.grenades) { const p = g.body.getPosition(), v = g.body.getLinearVelocity(), d = Math.hypot(v.x - g.was.x, v.y - g.was.y); if (d > 1.2) this.clinks.push({ at: { x: p.x, y: p.y }, v: d }); g.was = { x: v.x, y: v.y }; g.from = { x: p.x, y: p.y }; }
    this.grenades = this.grenades.filter(g => g.fuse > 0 || (this.world.destroyBody(g.body), false));
    this.blasts = this.blasts.filter(q => (q.age += dt) < .6);
    this.unhurt += dt; this.breathe(dt);
    if (this.health > 0 && this.unhurt > HEAL) this.health = Math.min(100, this.health + 25 * dt);
  }

  /** The head is under water. */
  get under() { const h = this.centre(HEAD), w = this.brain.waters.find(q => q.over(h.x)); return !!w && h.y < w.top(h.x) - .09; }
  private breathe(dt: number) {
    if (this.dead) return; const b = this.brain;
    if (!this.under) { this.breath = Math.min(1, this.breath + dt / CATCHES); return; }
    this.breath = Math.max(0, this.breath - dt / lerp(HOLDS[0], HOLDS[1], b.control) * (this.state === 'up' && b.input.move && (b.input.run || b.input.sprint) ? PUFFED : 1));
    if (this.breath) return;
    this.unhurt = 0; this.health = Math.max(0, this.health - DROWNS * dt); if (this.health) return;
    this.drowned = true; this.blasted = this.fell = null; this.fall(0); this.last.result = 'drowned';
  }

  /** The part under a point, or the nearest one within `slack` metres. */
  partAt(p: Vec, slack = .1): number {
    let best = -1, d = slack;
    const order = [4, 8, 9, 3, 2, 1, 0, 5, 6, 7, 13, 14, 10, 11, 12];
    for (const i of order) if (!this.off(i) && this.parts[i].getFixtureList()?.testPoint(p)) return i;
    for (const i of order) if (!this.off(i)) { const c = this.parts[i].getWorldCenter(), e = Math.hypot(c.x - p.x, c.y - p.y) - .1; if (e < d) { d = e; best = i; } }
    return best;
  }

  // ---------- every tick ----------
  step(dt: number) {
    for (const m of this.brain.mounts) m.rest(dt); // also while he lies on the ground
    const b = this.brain;
    this.timer += dt; b.recharge(dt); if (this.unseated && (this.unseated.age += dt) > 5) this.unseated = null;
    if (this.safe > 0) { this.safe -= dt; if (b.fists.busy || b.input.strike || b.input.kick) this.safe = 0; else if (this.state === 'up' && b.fists.engaged && b.rival) b.input.guard = true; }
    this.burn(dt); this.struck = this.ripped = null;
    this.fly(dt); if (this.state === 'down') this.lie(dt);
    if (this.state !== 'down') {
      if (this.state === 'rising') {
        Object.assign(b.input, { move: 0, crawl: false, jump: false, flip: false, over: false, forth: false, back: false, hook: false, aiming: false, aim: null, shoot: false, unarm: false, pointing: false, swap: false, stow: false, nade: false, tossing: false, hurling: false });
        if (!b.gettingUp) { this.state = 'up'; this.safe = SAFE; }
      }
      if (this.clutch) {
        const c = this.parts[this.clutch.part].getWorldCenter();
        this.clutch.t -= dt; const hand = this.clutch.hand ? 'hand1' : 'hand0';
        if (this.clutch.t > 0 && this.state === 'up') { const arm = this.clutch.hand === undefined ? null : 1 - this.clutch.hand, e = arm === null ? c : b.pose.elbows[arm], s = arm === null ? c : b.pose.shoulders[arm]; b.targets[hand] = arm === null ? { x: c.x + b.facing * .09, y: c.y } : { x: lerp(e.x, s.x, .2) + b.facing * .05, y: lerp(e.y, s.y, .2) }; } // where the arm hangs, not where it swings
        else { delete b.targets[hand]; this.clutch = null; }
      }
      b.step(dt); if (b.toss.thrown) { const { from, vel, fuse } = b.toss.thrown; this.throwGrenade(from, vel, 1, fuse, true); } if (b.lost) { this.throwGrenade(b.lost, { x: 0, y: 0 }, 1, FUSE); b.lost = null; } this.struck = b.struck; this.ripped = b.torn && !b.torn.snapped ? b.torn.at : b.slipped; if (b.slipped) { this.scraped = this.slammed = this.fell = this.blasted = null; this.tore = { damage: 0, soft: true }; } if (b.line.broken) this.tore = null; // old news
      if (atEnd(b.x, .5)) { b.x = inside(b.x, .5); b.vx = 0; } // the walls at both ends
      if (b.crash && this.state === 'up') this.smash(b.crash); if (b.slammed) this.slam(b.slammed);
      if (b.buckled && this.state === 'up') { this.fall(0); this.last.result = 'the leg gave way'; }
      if (b.tripped && this.state === 'up') this.trip(); if (b.torn && this.state === 'up') this.tear(b.torn.stands, b.torn.snapped, b.torn.soft); if ((b.unroped || b.skids) && this.state === 'up') this.unrope(b.skids ? 'fast' : b.slipped ? 'crumbled' : 'snapped');
      if (b.thrown && this.state === 'up') this.unseat(b.thrown);
      if (b.spilled && this.state === 'up') { this.fall(0); this.last.result = 'came down in the middle of a flip'; this.crunch(b.spilled, true, true); }
      const old = this.goals;
      this.aim(b.pose);
      if (b.facing !== this.facing) this.turnTo(b.facing);
      this.regain(dt);
      this.drive(old, dt);
    } else { this.hauled(dt); this.slump(); this.buoy(dt); }
    for (const r of this.ropes) if (r.held || Math.abs(r.points[0].x - b.x) < FAR) r.step(dt); // out of sight it waits
    for (const w of b.waters) w.step(dt);

    if (this.tug) {
      const q = this.parts[this.tug.part], c = q.getWorldCenter(), v = q.getLinearVelocity(), k = 900, d = 90;
      q.applyForceToCenter({ x: clamp((this.tug.to.x - c.x) * k - v.x * d, -1500, 1500), y: clamp((this.tug.to.y - c.y) * k - v.y * d, -1500, 1500) });
    }
    this.floor(dt);
    this.incoming.clear();
    this.unwind();
    this.joints.forEach((j, i) => { if (j && this.limp(i)) this.close(i, dt); });
    if (this.brain.airs.length) this.weigh();
    this.world.step(dt, 10, 6); this.withhold();
    this.feelLanding();
    // Safety: a part torn away by a snag is put straight back on its joint.
    this.parts.forEach((q, i) => {
      if (this.split(i) < .05) { if (i > HEAD && !this.off(i)) this.unbury(q, i); return; }
      const a = this.joints[i].getAnchorA(), b = this.joints[i].getAnchorB(), c = q.getPosition();
      const at = { x: c.x + a.x - b.x, y: c.y + a.y - b.y };
      q.setTransform(at, this.clearAngle(i, at, q.getAngle()));
      q.setLinearVelocity(this.parts[PARTS[i].parent].getLinearVelocityFromWorldPoint(a));
    });
    this.withhold(); if (this.state === 'down') this.settle(dt); // putting parts back may have bent them
    const hits = this.queue; this.queue = [];
    this.impact.age += dt;
    if (hits.length) {
      const m = this.impact;
      if (m.age > .12) Object.assign(m, { part: hits.reduce((a, h) => Math.hypot(h.j.x, h.j.y) > Math.hypot(a.j.x, a.j.y) ? h : a).part, x: 0, y: 0 });
      const j = hits.reduce((a, h) => ({ x: a.x + h.j.x, y: a.y + h.j.y }), { x: 0, y: 0 });
      m.x += j.x; m.y += j.y; m.age = 0;
      this.react(m.part, j, Math.hypot(m.x, m.y));
    }
    this.balls = this.balls.filter(q => (q.life -= dt) > 0 || (this.world.destroyBody(q.body), false));
    if (this.state === 'up') this.check(dt);
  }

  /** On its feet the brain knows; a loose body has landed when the ground has taken most of the speed it fell with. */
  private feelLanding() {
    const l = this.landed, b = this.brain; l.hit = 0;
    if (this.state !== 'down') { this.falling = 0; if (b.landed) { Object.assign(l, { hit: b.landed, x: b.x, y: b.pose.pelvis.y, vx: b.vx }); this.crunch(b.landed, false); } return; }
    const v = this.parts[0].getLinearVelocity(), at = this.parts[0].getWorldCenter(), down = -v.y;
    if (down > this.falling) { this.falling = down; return; }
    if (this.afloat) { this.falling = 0; return; } // water is soft enough
    if (down < this.falling * .5) { if (this.falling > 1) { Object.assign(l, { hit: this.falling, x: at.x, y: at.y, vx: v.x }); if (this.timer > .25 && !this.haul) this.crunch(this.falling, true); /* not once more for the landing that knocked it down */ } this.falling = 0; }
  }
  /** A landing from high up hurts what it lands on: the legs, or lying limp whatever is lowest. Too much, and it goes down, or something breaks. */
  private crunch(speed: number, limp: boolean, badly = false) {
    const b = this.brain, how = { limp, badly, mastery: b.control, rolling: b.rolling || b.flipping, heavy: b.heavy };
    if (this.dead || speed <= Wounds.harmless(how)) return;
    const share = PARTS.map((_, i) => {
      if (!i || this.off(i)) return 0; if (!limp) return isLeg(i) ? 1 : 0;
      const c = this.centre(i); return clamp(1.2 - (c.y - this.top(c)) * 2.5, 0, 1);
    });
    const lost = this.wounds.land(speed, share, how), damage = Wounds.cost(speed, how); this.fell = { speed, damage, badly, lost: lost.length ? PARTS[lost[0]].name : undefined }; this.blasted = null;
    const same = this.slammed && limp && this.timer < 3 ? this.slammed : null; if (same) { same.damage += damage; this.fell = null; } // dropping off what it was pulled into is part of it
    this.scraped = this.tore = null; this.slammed = same; this.unhurt = 0; this.health = Math.max(0, this.health - damage);
    if (!limp && (this.dead || lost.length || speed > Wounds.harmless(how) + 1.5)) { this.fall(0); this.last.result = 'landed too hard'; }
    lost.forEach(i => this.sever(i));
  }
  private regain(dt: number) {
    this.hold -= dt; this.turning -= dt;
    if (this.state === 'rising') {
      const s = clamp(this.timer / .5, 0, 1);
      this.strength = this.strength.map(() => .2 + .8 * s);
    } else if (this.hold < 0) this.strength = this.strength.map(s => Math.min(1, s + this.recover * dt * (.35 + s)));
    this.sore(dt);
    this.joints.forEach((j, i) => this.off(i) || j?.enableLimit(this.turning <= 0 && !(this.brain.swimming || this.brain.drifting) && !this.brain.hurl.busy) /* in the crawl, and drawn back to throw, the arms go right round */);
  }

  /** Angle of a joint, whatever number of full turns its two parts have made. */
  private bend(i: number) {
    const [lo, hi] = this.range(i), mid = (lo + hi) / 2;
    return mid + wrap(this.parts[i].getAngle() - this.parts[PARTS[i].parent].getAngle() - mid);
  }
  /** Let the joints' own limits count from the same turn. */
  private unwind() { this.joints.forEach((j, i) => { if (j) (j as any).m_referenceAngle = this.parts[i].getAngle() - this.parts[PARTS[i].parent].getAngle() - (this.limp(i) ? this.bent[i] : this.bend(i)); }); }

  /** Pins and muscles pull every part towards its goal, as strongly as it can manage. */
  private drive(old: Goal[], dt: number) {
    const rising = this.state === 'rising', near0 = (a: number) => (this.brain.swimming || this.brain.drifting ? wrap(a) : a), goalAng: number[] = [], haveAng: number[] = [];
    // The hips and shoulders slide a little as the trunk twists; move the joints with them.
    for (const i of [0, 1]) for (const [part, base] of [[LIMB(i), 0], [LIMB(i) + 3, 3]] as const) {
      if (this.off(part)) continue;
      const g = this.goals[part].pos, o = this.goals[base], a = rotate(g.x - o.pos.x, g.y - o.pos.y, -o.ang);
      const m = (this.joints[part] as any).m_localAnchorA; m.x = a.x; m.y = a.y;
    }
    PARTS.forEach((p, i) => {
      if (this.off(i)) return;
      const b = this.parts[i], g = this.goals[i], s = this.strength[i];
      const near = (a: number, ref: number) => ref + wrap(a - ref);
      if (i === 0) { haveAng[0] = b.getAngle(); goalAng[0] = near(g.ang, haveAng[0]); }
      else {
        const [lo, hi] = this.range(i), mid = (lo + hi) / 2;
        goalAng[i] = goalAng[p.parent] + near(g.ang - this.goals[p.parent].ang, mid);
        haveAng[i] = haveAng[p.parent] + this.bend(i);
        const j = this.joints[i], rel = goalAng[i] - goalAng[p.parent];
        j.setMaxMotorTorque(p.torque * s * s);
        const flow = wrap(g.ang - old[i].ang - this.goals[p.parent].ang + old[p.parent].ang); // how fast the pose itself bends
        j.setMotorSpeed(clamp(flow / dt, -25, 25) + clamp(near0(rel - flow - this.bend(i)) * 22, -25, 25));
      }
      const c = b.getLocalCenter(), t = rotate(c.x, c.y, g.ang), was = rotate(c.x, c.y, old[i].ang), at = b.getWorldCenter(), v = b.getLinearVelocity();
      const cap = rising ? 2.2 : 14, k = rising ? 9 : 34;
      const quick = this.brain.riding ? 70 : 14, lim = (e: number, u: number) => clamp(u, -quick, quick) + clamp(e * k, -cap, cap);
      const tx = g.pos.x + t.x, ty = g.pos.y + t.y;
      const wx = lim(old[i].pos.x + was.x - at.x, (tx - old[i].pos.x - was.x) / dt), wy = lim(old[i].pos.y + was.y - at.y, (ty - old[i].pos.y - was.y) / dt);
      const grip = .85 * s ** 5;
      b.setLinearVelocity({ x: v.x + (wx - v.x) * grip, y: v.y + (wy - v.y) * grip + 10.5 * dt * Math.min(1, s * 1.2) });
      const turn = wrap(g.ang - old[i].ang);
      const spin = clamp(turn / dt, -25, 25) + clamp(near0(goalAng[i] - turn - haveAng[i]) * k, -25, 25);
      b.setAngularVelocity(b.getAngularVelocity() + (spin - b.getAngularVelocity()) * grip);
    });
  }

  /** How far a part's own joint has been pulled open, e.g. by being caught on a stair. */
  private split(i: number) {
    const j = this.joints[i]; if (!j) return 0;
    const a = j.getAnchorA(), b = j.getAnchorB();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  /** The nearest angle at which a part hanging from `at` does not point into the ground. */
  private clearAngle(i: number, at: Vec, ang: number) {
    const tip = isFoot(i) ? { x: F.toe * this.side(i), y: -F.height } : { x: 0, y: PARTS[i].len * (PARTS[i].up ? 1 : -1) };
    for (let d = 0; d < 3; d += .1) for (const a of [ang + d, ang - d]) {
      const t = rotate(tip.x, tip.y, a);
      if (at.y + t.y > this.top({ x: at.x + t.x, y: at.y }) - .02) return a;
    }
    return ang;
  }
  /** A weakened leg can be pressed into the ground by the body above it: turn it out at its joint, a little every tick. */
  private unbury(b: Rigid, i: number) {
    const tip = isFoot(i) ? { x: F.toe * this.facing, y: -F.height } : { x: 0, y: -PARTS[i].len }, w = b.getWorldPoint(tip), out = wayOut(x => this.top({ x, y: w.y }), w);
    if (Math.hypot(out.x, out.y) < .05) return;
    const at = b.getPosition(), ang = b.getAngle();
    let by = clamp(this.clearAngle(i, at, ang) - ang, -.12, .12); if (this.state === 'down') by = clamp(this.bent[i] + by, Math.min(this.bent[i], this.give[i][0]), Math.max(this.bent[i], this.give[i][1])) - this.bent[i]; // only as far as the joint goes
    if (by) b.setTransform(at, ang + by);
  }
  /** Loose limbs do not always collide with the ground: stop any about to go through it, and bring back any that did. */
  private floor(dt: number) {
    this.parts.forEach((b, i) => {
      const len = PARTS[i].len * (PARTS[i].up ? 1 : -1), pts = i === HEAD && this.broken.has(HEAD) ? [[0, len]] : isFoot(i) ? [[-F.heel * this.side(i), -F.height], [F.toe * this.side(i), -F.height]] : [[0, 0], [0, len]];
      const thick = i === HEAD ? SIZE.head : i < HEAD ? PARTS[i].width * .45 : 0;
      let deep = 0, side = 0, soon = 0;
      for (const [x, y] of pts) {
        const w = b.getWorldPoint({ x, y }), top = this.top(w), out = wayOut(x => this.top({ x, y: w.y }), w);
        if (out.x) { if (Math.abs(out.x) > Math.abs(side)) side = out.x; continue; }
        deep = Math.max(deep, top - w.y + (i === HEAD && !y ? 0 : thick));
        soon = Math.max(soon, top - w.y - b.getLinearVelocityFromWorldPoint(w).y * dt);
      }
      let v = b.getLinearVelocity();
      // Hits can drive a foot down at 14 m/s, more than 10 cm in one tick.
      if (soon > .03 && deep < .03) b.setLinearVelocity(v = { x: v.x, y: v.y + (soon - .01) / dt } as typeof v);
      if (side) b.setLinearVelocity({ x: Math.sign(side) * Math.max(v.x * Math.sign(side), Math.min(5, Math.abs(side) * 45)), y: v.y });
      if (side || deep < .012) return;
      const lift = this.split(i) > .04 ? Math.min(.6, deep * 5) : Math.min(9, deep * 45);
      if (v.y < lift) b.setLinearVelocity({ x: v.x * .9, y: lift });
    });
  }

  /** On its feet: let the brain follow the real body, and notice when balance is truly lost. */
  private check(dt: number) {
    const p = this.parts[0].getPosition(), g = this.goals[0].pos, s = this.strength[0];
    this.brain.drift((p.x - g.x) * (1 - s) * 7 * dt);
    const chest = this.parts[3].getAngle(), off = Math.hypot(p.x - g.x, p.y - g.y);
    this.lost = off > .4 || Math.abs(wrap(chest - this.goals[3].ang)) > 1.5 ? this.lost + dt : 0;
    if (this.lost > (this.brain.fists.caught || this.brain.fists.unsteady > 0 ? 1.2 : this.braced > 0 || this.brain.chasing ? .5 : .12)) this.fall(0);
  }

  /** Down: limp, but still a living body. It curls up a little and brings the arms in. */
  private slump() {
    const f = this.facing, stiff = this.dead ? .025 : this.timer < .35 ? .16 : .07;
    const curl: Record<number, number> = { 1: -.12, 2: -.15, 3: -.15, 4: -.2, 5: .5, 6: -.7, 7: 0, 8: .7, 9: 1, 10: .3, 11: -.5, 12: 0, 13: .4, 14: .9 };
    this.strength = this.strength.map(() => stiff);
    this.joints.forEach((j, i) => {
      if (!j || this.off(i)) return;
      j.setMaxMotorTorque(PARTS[i].torque * stiff);
      j.setMotorSpeed(clamp((curl[i] * f - this.bent[i]) * 6, -8, 8));
    });
  }
  private lie(dt: number) {
    if (this.dead) return;
    let e = 0;
    this.parts.forEach((b, i) => { if (this.off(i)) return; const v = b.getLinearVelocity(); e += PARTS[i].mass / MASS * Math.hypot(v.x, v.y); });
    this.quiet = e < .35 && !this.tug ? this.quiet + dt : 0;
    if (this.tug) this.timer = Math.min(this.timer, 1);
    if (this.creeping || (this.quiet > .45 && this.timer > 1 || this.timer > 1.6 && this.afloat || this.timer > 5)) { this.creeping = this.creepOut(); if (!this.creeping) this.rise(); }
  }
  /** Where nothing has weight, none of his parts has any, nor a grenade. */
  private weigh() {
    const { airs } = this.brain, set = (b: Rigid) => { const k = airAt(airs, b.getPosition().x) ? 0 : 1; if (b.getGravityScale() !== k) b.setGravityScale(k); };
    this.parts.forEach(set); const c = this.centre(0), air = this.state === 'down' && airAt(airs, c.x), out = air ? c.y < air.low ? air.low - c.y : c.y > air.high ? air.high - c.y : 0 : 0; if (out) this.parts.forEach(q => { const v = q.getLinearVelocity(); q.setLinearVelocity({ x: v.x * .995, y: v.y * .99 + clamp(out, -1, 1) * .08 }); });
    for (const g of this.grenades) set(g.body); for (const q of this.balls) set(q.body);
  }
  /** Something of the zone has struck him. `floors`: off his feet; `over`: his guard is no use against it. Returns the damage. */
  batter(at: Vec, dir: Vec, push: number, hurts: number, floors: boolean, over: boolean): number {
    if (this.dead || this.state !== 'up' && !floors || this.risen) return 0; const b = this.brain, faces = (at.x - b.x) * b.facing > 0, blocked = !over && faces && b.fists.guards && this.state === 'up';
    if (b.drifting) { b.toss_(dir.x * push * .045, dir.y * push * .045); const damage = Math.round(hurts / b.heavy ** .5); this.unhurt = 0; this.health = Math.max(0, this.health - damage); this.blasted = this.fell = this.scraped = this.slammed = this.tore = null; this.punch(3, { x: dir.x * push * .12, y: dir.y * push * .12 }, at); if (this.dead) { this.fall(0); this.last.result = 'struck down'; } return damage; }
    const damage = this.struckBy(3, at, dir, push, hurts, blocked, 1, 1, false, blocked ? .12 : 0, { hard: false, falls: floors && !blocked }); if (floors && !blocked && !this.dead && this.state === 'up') this.fling({ x: dir.x * 3.4, y: 2.6 }, 1.5); return damage;
  }
  /** Limp in the water: it carries every part, the trunk a little better than the limbs, and takes the speed away. */
  private buoy(dt: number) {
    for (const w of this.brain.waters) this.parts.forEach((q, i) => {
      const c = q.getWorldCenter(); if (!w.over(c.x)) return; const deep = clamp((w.top(c.x) - c.y) / .16 + .5, 0, 1); if (!deep) return;
      const v = q.getLinearVelocity(), slow = Math.exp(-dt * deep * (1.6 + .9 * Math.hypot(v.x, v.y))), lift = i === HEAD ? 13.5 : i < HEAD ? 12.2 : 10;
      q.setLinearVelocity({ x: v.x * slow, y: v.y * slow + lift * deep * dt }); q.setAngularVelocity(q.getAngularVelocity() * Math.exp(-dt * 3 * deep));
    });
  }
  /** Limp in water too deep to stand in. */
  private get afloat() { const c = this.parts[0].getWorldCenter(); if (airAt(this.brain.airs, c.x)) return true; const w = this.brain.waters.find(q => q.over(c.x)); return !!w && c.y < w.pool.y + .1 && w.pool.y - this.ground(c.x) > 1.2; }
  private creeping = false;
  /** Lying under something too low to get up in: it drags itself out the nearer way first. */
  private creepOut() {
    const xs = this.parts.filter((_, i) => !this.off(i)).map(b => b.getWorldCenter().x), min = Math.min(...xs) - .55, max = Math.max(...xs) + .55, g = this.gaps.find(o => max > o.from && min < o.to);
    if (!g || this.parts[0].getPosition().y > g.under) return false;
    const way = max - g.from < g.to - min ? -1 : 1;
    this.parts.forEach((b, i) => { if (!this.off(i)) b.setLinearVelocity({ x: way * .9, y: Math.min(0, b.getLinearVelocity().y) }); });
    return true;
  }
  /** Get up from exactly how it lies: the brain plans the way up, the muscles come back and follow it. */
  private rise() {
    const b = this.brain, keep = { ...b.input };
    b.getUp(this.whole());
    Object.assign(b.input, keep, { move: 0, jump: false });
    this.aim(b.pose);
    this.state = 'rising'; this.setRanges(); this.timer = 0; this.lost = 0; this.hold = 0; this.recover = 2;
  }
  private turnTo(f: Facing) {
    this.facing = f; this.turning = .3;
    this.setRanges(); for (const i of [7, 12]) if (!this.off(i)) this.shape(i);
  }

  /** The pose with limbs that are gone put where they would be, stretched out from the body: the brain plans with all four. */
  private whole(): Pose {
    const p = this.pose(), out = (from: Vec, a: Vec, b: Vec, l1: number, l2: number) => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; return [l1, l1 + l2].map(l => ({ x: from.x + u.x * l, y: from.y + u.y * l })); };
    const sh = this.parts[3].getWorldPoint({ x: 0, y: SIZE.spine[2] * .8 }), s = { x: sh.x, y: sh.y }, on = (from: Vec, to: Vec, l: number) => out(to, from, to, l, 0)[0];
    for (const i of [0, 1]) {
      const t = LIMB(i), end = (k: number) => this.far(k);
      if (this.off(t)) { p.hips[i] = { ...p.pelvis }; [p.knees[i], p.ankles[i]] = out(p.pelvis, p.spine[2], p.pelvis, SIZE.thigh, SIZE.shin); p.soles[i] = p.tilt; }
      else if (this.off(t + 1)) { p.knees[i] = end(t); p.ankles[i] = on(p.hips[i], p.knees[i], SIZE.shin); p.soles[i] = p.tilt; }
      else if (this.off(t + 2)) { p.ankles[i] = end(t + 1); p.soles[i] = this.parts[t + 1].getAngle() * this.facing; }
      if (this.off(t + 3)) { p.shoulders[i] = s; [p.elbows[i], p.hands[i]] = out(s, p.spine[3], p.pelvis, SIZE.upper, SIZE.fore); }
      else if (this.off(t + 4)) { p.elbows[i] = end(t + 3); p.hands[i] = on(p.shoulders[i], p.elbows[i], SIZE.fore); }
    }
    return { ...p, torn: undefined };
  }

  // ---------- what to draw ----------
  /** The end of a part away from the hips. */
  private far(i: number): Vec { const p = PARTS[i], v = this.parts[i].getWorldPoint({ x: 0, y: p.up ? p.len : -p.len }); return { x: v.x, y: v.y }; }
  private torn(): Pose['torn'] {
    if (!this.broken.size) return undefined;
    return { loose: this.loose, ends: PARTS.map((_, i) => this.far(i)), breaks: [...this.broken].map(part => { const { a, b } = this.roots[part], u = this.parts[PARTS[part].parent].getWorldPoint(a), v = this.parts[part].getWorldPoint(b); return { part, body: { x: u.x, y: u.y }, piece: { x: v.x, y: v.y } }; }) };
  }
  pose(): Pose {
    const P = this.parts, at = (i: number, x: number, y: number): Vec => { const v = P[i].getWorldPoint({ x, y }); return { x: v.x, y: v.y }; };
    const o = (i: number) => at(i, 0, 0), g = this.brain.pose, f = this.facing;
    const head = at(HEAD, 0, PARTS[HEAD].len), both = (fn: (l: number) => Vec) => [fn(LIMB(0)), fn(LIMB(1))];
    let cx = 0, cy = 0;
    let m = 0; P.forEach((b, i) => { if (this.off(i)) return; const c = b.getWorldCenter(), w = PARTS[i].mass; m += w; cx += c.x * w; cy += c.y * w; }); cx /= m; cy /= m;
    return {
      facing: f, pelvis: o(0), tilt: -P[0].getAngle() * f, spine: [o(1), o(2), o(3), at(3, 0, SIZE.spine[2])],
      head: { x: head.x + f * .02, y: head.y }, headAngle: -(P[HEAD].getAngle() + (this.state === 'down' ? 0 : this.headTurn)) * this.side(HEAD),
      hips: both(l => o(l)), knees: both(l => o(l + 1)), ankles: both(l => o(l + 2)), soles: [P[7].getAngle() * this.side(7), P[12].getAngle() * this.side(12)],
      shoulders: both(l => o(l + 3)), elbows: both(l => o(l + 4)), hands: both(l => at(l + 4, 0, -SIZE.fore)),
      torn: this.torn(),
      com: { x: cx, y: cy }, support: this.state === 'up' ? g.support : null,
    };
  }
  /** Where a part is, by its centre of mass. */
  centre(part: number): Vec { const c = this.parts[part].getWorldCenter(); return { x: c.x, y: c.y }; }
  thrown() { return this.balls.map(b => { const c = b.body.getPosition(); return { at: { x: c.x, y: c.y }, angle: b.body.getAngle(), r: b.r }; }); }
  /** The real collision shapes, in world space. Strength is null for balls. */
  colliders(): Collider[] {
    return [
      ...this.parts.map((b, i) => ({ points: shapeOf(b.getFixtureList()!), strength: this.strength[i] })),
      ...this.balls.map(b => ({ points: shapeOf(b.body.getFixtureList()!), strength: null })),
    ];
  }
  /** For tests: the fastest part, and how far any joint has come apart. */
  probe() { return this.parts.map((b, i) => ({ at: this.centre(i), v: Math.hypot(b.getLinearVelocity().x, b.getLinearVelocity().y), split: this.split(i) })); }
}

function shapeOf(f: Fixture): Vec[] {
  const s = f.getShape() as any, b = f.getBody();
  const pts: Vec[] = s.getType() === 'circle'
    ? Array.from({ length: 20 }, (_, i) => ({ x: s.m_p.x + s.m_radius * Math.cos(i * Math.PI / 10), y: s.m_p.y + s.m_radius * Math.sin(i * Math.PI / 10) }))
    : s.m_vertices;
  return pts.map(p => { const v = b.getWorldPoint(p); return { x: v.x, y: v.y }; });
}
