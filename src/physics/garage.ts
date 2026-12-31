/** The vehicles as rigid bodies: a hull on two sprung wheels that grip the ground, all in one world of their own. */
import { Box, Chain, Circle, Edge, Polygon, WheelJoint, World, type Body as Rigid } from 'planck';
import { blastForce } from '../domain/blast';
import { clamp, wrap, type Vec } from '../domain/math';
import { atEnd, spanOf, shapeOfGround, slopeOf, type Ground, type LowGap, type Slab } from '../domain/terrain';
import { Vehicle, type Spec } from '../domain/vehicle/vehicle';

const GRAVITY = 10.5;
/** The driver, kg. */
const HIM = 70;
/** So far a spring can be pressed together, m; the more, the harder it gets. */
const GIVES: Record<Spec['name'], number> = { Bicycle: .03, Motorcycle: .16, Car: .17 };
/** Speed lost within so many steps counts as one jolt. */
const STEPS = 5;
/** What a grenade right beside it does to one of 100 kg, m/s. */
const THROWS = 9;

interface Built { hull: Rigid; wheels: Rigid[]; joints: WheelJoint[]; was: Vec[]; manned: boolean | null; falls: number }

export class Garage {
  private world = new World({ gravity: { x: 0, y: -GRAVITY } }); private built = new Map<Vehicle, Built>();
  constructor(private ground: Ground, readonly all: readonly Vehicle[], slabs: readonly Slab[] = [], gaps: readonly LowGap[] = []) {
    const earth = this.world.createBody(), rough = { friction: 1 };
    earth.createFixture(new Chain(shapeOfGround(ground) as Vec[]), rough); { const { from, to } = spanOf(ground); for (const x of [from, to]) { const y = Math.max(0, ground(x)); earth.createFixture(new Edge({ x, y: y - 2 }, { x, y: y + 60 }), { friction: .1 }); } }
    for (const s of slabs) earth.createFixture(new Box((s.to - s.from) / 2, s.thick / 2, { x: (s.from + s.to) / 2, y: s.y - s.thick / 2 }, 0), rough);
    for (const g of gaps) earth.createFixture(new Box((g.to - g.from) / 2, (g.top - g.under) / 2, { x: (g.from + g.to) / 2, y: (g.top + g.under) / 2 }, 0), rough);
    all.forEach(q => this.build(q));
  }
  private build(q: Vehicle) {
    const { spec: s } = q, group = -1; // they pass each other
    const hull = this.world.createBody({ type: 'dynamic', position: { ...q.at }, angularDamping: .15, linearDamping: 0 }); for (const pts of s.hull) hull.createFixture(new Polygon(pts.map(p => ({ ...p }))), { density: 1, friction: .16, restitution: .05, filterGroupIndex: group });
    const wheels = [-1, 1].map(side => { const w = this.world.createBody({ type: 'dynamic', position: { x: q.at.x + side * s.half, y: q.at.y }, angularDamping: .1 }); w.createFixture(new Circle(s.r), { density: s.wheel / (Math.PI * s.r ** 2), friction: 1.6, restitution: .02, filterGroupIndex: group }); return w; });
    const joints = wheels.map(w => this.world.createJoint(new WheelJoint({ enableMotor: true, maxMotorTorque: 0, motorSpeed: 0, frequencyHz: s.hz, dampingRatio: s.damp }, hull, w, w.getPosition(), { x: 0, y: 1 }))!);
    const b: Built = { hull, wheels, joints, was: [], manned: null, falls: 0 }; this.built.set(q, b); this.load(q, b);
  }
  /** With him on it, it is heavier, and its weight lies higher. */
  private load(q: Vehicle, b: Built) {
    const on = q.driver !== null; if (b.manned === on) return; b.manned = on; const { spec: s } = q, mass = s.mass + (on ? HIM : 0), y = on ? s.high : s.low, wide = s.two ? .42 : .85; b.hull.setMassData({ mass, center: { x: 0, y }, I: mass * (wide * wide + y * y) });
  }
  /** Set down on its wheels there, at rest. */
  put(q: Vehicle, x: number, way = q.way, high = 0, v: Vec = { x: 0, y: 0 }) {
    const { spec: s } = q, g = (u: number) => this.ground(x + u), a = high ? 0 : Math.atan2(g(s.half) - g(-s.half), 2 * s.half), y = Math.max((g(s.half) + g(-s.half)) / 2, g(0)) + s.r + high + .01, b = this.built.get(q)!;
    const set = (r: Rigid, at: Vec, angle: number) => { r.setTransform(at, angle); r.setLinearVelocity(v); r.setAngularVelocity(0); r.setAwake(true); };
    set(b.hull, { x, y }, a); b.wheels.forEach((w, i) => { const u = (i ? 1 : -1) * s.half; set(w, { x: x + u * Math.cos(a), y: y + u * Math.sin(a) }, 0); }); q.way = q.facing = way; b.was = []; b.falls = 0; q.jolt = { x: 0, y: 0 }; q.landed = 0; q.air = 0; this.read(q, b, 0);
  }
  /** Everything back to where it stood at first. */
  tidy() { for (const q of this.all) if (!q.driver) this.put(q, q.home.x, q.home.way); }
  /** It runs into somebody: that costs it speed. */
  slow(q: Vehicle, dv: number) { const b = this.built.get(q)!; for (const r of [b.hull, ...b.wheels]) { const v = r.getLinearVelocity(); r.setLinearVelocity({ x: v.x + dv, y: v.y }); } }
  /** An explosion throws them about, the light ones further. */
  blast(at: Vec, size: number) {
    for (const [q, b] of this.built) {
      const c = b.hull.getWorldCenter(), force = blastForce(this.ground, at, c, size); if (force < .05) continue; const m = q.spec.mass + (b.manned ? HIM : 0), k = THROWS * force * Math.min(1.1, Math.sqrt(120 / m)), x = c.x - at.x, y = c.y - at.y + .6, l = Math.hypot(x, y) || 1;
      for (const r of [b.hull, ...b.wheels]) { const v = r.getLinearVelocity(); r.setLinearVelocity({ x: v.x + x / l * k, y: v.y + Math.max(.35, y / l) * k }); r.setAwake(true); } b.hull.setAngularVelocity(b.hull.getAngularVelocity() - Math.sign(x) * k * .45); b.was = [];
    }
  }
  step(dt: number, blasts: readonly { at: Vec; size: number; age: number }[] = []) {
    for (const o of blasts) if (o.age <= dt) this.blast(o.at, o.size);
    let awake = false;
    for (const [q, b] of this.built) { if (!q.driver) q.idle(dt); if (q.rights) { q.rights = false; this.put(q, q.at.x); } this.load(q, b); if (q.driver || b.hull.isAwake()) { awake = true; this.push(q, b, dt); } }
    if (!awake) return;
    this.world.step(dt, 8, 5); for (const [q, b] of this.built) if (q.driver || b.hull.isAwake()) this.read(q, b, dt);
  }
  /** Engine, brakes, springs, and the driver's weight. */
  private push(q: Vehicle, b: Built, dt: number) {
    const { spec: s } = q, m = s.mass + (b.manned ? HIM : 0) + 2 * s.wheel, rear = q.way > 0 ? 0 : 1, soft = GIVES[s.name]; if (q.driver) b.hull.setAwake(true);
    b.joints.forEach((j, i) => {
      const pressed = Math.max(0, j.getJointTranslation()), hard = 1 + 2.2 * (pressed / soft) ** 2; j.setSpringFrequencyHz(s.hz * Math.min(3.2, hard)); // it gets harder the further it is pressed
      const braked = q.goal === 0, share = braked ? q.locked ? i === rear ? 1 : .25 : s.two && Math.abs(q.speed) > 1 ? i === rear ? .55 : .45 : .5 : s.two ? i === rear ? 1 : 0 : .5; j.setMotorSpeed(-q.goal / s.r); j.setMaxMotorTorque(m * q.strength * share * s.r);
    });
    if (q.torque) b.hull.applyTorque(q.torque * b.hull.getInertia(), true);
    if (q.hop && !q.flying) { for (const r of [b.hull, ...b.wheels]) { const v = r.getLinearVelocity(); r.setLinearVelocity({ x: v.x, y: Math.max(v.y, 0) * .5 + q.hop }); } q.air = 1; b.was = []; }
    void dt;
  }
  private read(q: Vehicle, b: Built, dt: number) {
    const p = b.hull.getPosition(), v = b.hull.getLinearVelocityFromLocalPoint({ x: 0, y: 0 }), c = b.hull.getLinearVelocity(); q.at = { x: p.x, y: p.y }; q.angle = b.hull.getAngle(); q.v = { x: v.x, y: v.y }; q.w = b.hull.getAngularVelocity();
    const flew = q.flying; b.wheels.forEach((w, i) => { const o = w.getPosition(), t = q.wheels[i]; t.at = { x: o.x, y: o.y }; t.turn = w.getAngle(); t.down = false; for (let e = w.getContactList(); e; e = e.next) if (e.contact.isTouching()) t.down = true; });
    const down = q.wheels.some(w => w.down); if (down) { q.landed = flew ? Math.max(0, b.falls) : 0; q.air = 0; q.ground += dt; } else { q.air += dt; q.ground = 0; q.landed = 0; b.falls = -c.y; }
    b.was.push({ x: c.x, y: c.y }); if (b.was.length > STEPS + 1) b.was.shift(); const [o] = b.was, t = (b.was.length - 1) * dt; q.jolt = { x: c.x - o.x, y: c.y - o.y + GRAVITY * t };
    // The ground under it, or where it will come down.
    let x = p.x; if (q.flying) { let y = p.y - q.spec.r, vy = v.y; for (let u = 0; u < 3 && y > this.ground(x); u += .05) { x += v.x * .05; y += vy * .05; vy -= GRAVITY * .05; if (atEnd(x, 1)) break; } }
    const s = Math.atan(slopeOf(this.ground, x, q.spec.half)); q.slope += wrap(s - q.slope) * (dt ? clamp(dt * (q.flying ? 6 : 25), 0, 1) : 1);
  }
}
