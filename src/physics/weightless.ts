/** The loose things of a zone as rigid bodies, with him among them. Each has weight only where the zone gives it some. */
import { Box, Chain, Circle, Polygon, World, type Body as Rigid } from 'planck';
import { blastForce } from '../domain/blast';
import { Drifter, GIRTH, HIM } from '../domain/body/drift';
import { clamp, type Vec } from '../domain/math';
import { shapeOfGround, type LowGap, type Slab, type Ground } from '../domain/terrain';
import { airAt, type Thing } from '../domain/zone/thing';
import type { Zone } from '../domain/zone/zone';
import type { Puppet } from './puppet';

const GRAVITY = 10.5;
/** Further from him than this it all stands still, m. */ const NEAR = 48;
/** What touches what: the ground, loose things, the boss, him on his feet, him adrift, minions. */
const EARTH = 1, LOOSE = 2, BOSS = 4, WALKS = 8, DRIFTS = 16, MINION = 32;
/** What a grenade right beside it does to one of 100 kg, m/s. */ const THROWS = 9;
/** What a bullet costs, and the hardest a stone can hit him before it hurts, m/s. */ const SHOT = 6, SOFT = 5.5;

export class Weightless {
  private world = new World({ gravity: { x: 0, y: 0 } }); private bodies = new Map<Thing, Rigid>(); private him: Rigid; readonly drifter = new Drifter(); private adrift = false; private bruised = 0; private spent: object | null = null; private tip: Vec | null = null;
  /** His last blow that struck something here, for the picture and the sound. */ hits: { at: Vec; push: number; damage: number; dir: Vec }[] = [];
  constructor(readonly zone: Zone, private ground: Ground, slabs: readonly Slab[], gaps: readonly LowGap[]) {
    const earth = this.world.createBody(), rough = { friction: .7, filterCategoryBits: EARTH, filterMaskBits: LOOSE | BOSS | DRIFTS | MINION }; earth.createFixture(new Chain(shapeOfGround(ground) as Vec[]), rough);
    for (const s of slabs) earth.createFixture(new Box((s.to - s.from) / 2, s.thick / 2, { x: (s.from + s.to) / 2, y: s.y - s.thick / 2 }, 0), rough); for (const g of gaps) earth.createFixture(new Box((g.to - g.from) / 2, (g.top - g.under) / 2, { x: (g.from + g.to) / 2, y: (g.top + g.under) / 2 }, 0), rough);
    for (const q of zone.things) if (!q.thin) this.build(q);
    this.him = this.world.createBody({ type: 'kinematic', fixedRotation: true, allowSleep: false }); this.him.createFixture(new Circle(GIRTH), { density: HIM / (Math.PI * GIRTH ** 2), friction: .3, restitution: .05, filterCategoryBits: WALKS, filterMaskBits: LOOSE | MINION }); this.drifter.things = zone.things;
  }
  private build(q: Thing) {
    const boss = this.zone.boss.things.includes(q), minion = q.kind === 'roller', crumb = this.zone.crumbs.includes(q), b = this.world.createBody({ type: q.kind === 'wheel' ? 'kinematic' : q.fixed ? 'static' : 'dynamic', position: { ...q.at }, angle: q.angle, active: false });
    b.createFixture(q.pts ? new Polygon(q.pts.map(p => ({ ...p }))) : new Circle(q.r), { density: 1, friction: .7, restitution: minion ? .55 : .25, filterCategoryBits: boss ? BOSS : minion ? MINION : LOOSE, filterMaskBits: boss ? q.kind === 'core' ? EARTH | DRIFTS : q.kind === 'hand' ? DRIFTS : EARTH : crumb ? EARTH : q.kind === 'heart' ? DRIFTS : EARTH | LOOSE | WALKS | DRIFTS | MINION });
    if (!q.fixed) { const m = { mass: 0, center: { x: 0, y: 0 }, I: 0 }; b.getMassData(m as Parameters<Rigid['getMassData']>[0]); const k = q.mass / (m.mass || 1); b.setMassData({ mass: q.mass, center: m.center, I: m.I * k }); } if (q.kind === 'wheel') b.setAngularVelocity(q.turns); this.bodies.set(q, b);
  }
  /** Before his own step. */
  step(dt: number, me: Puppet) {
    const { zone, drifter: d, him } = this, up = me.state === 'up', c = me.centre(0), brain = me.brain; this.hits = []; this.bruised -= dt;
    zone.events = []; zone.step(dt, { at: up ? brain.pose.pelvis : c, v: up ? { x: brain.vx, y: 0 } : { x: 0, y: 0 }, points: [me.centre(4), me.centre(3), c, me.centre(6), me.centre(11)], firm: up && brain.grounded, dead: me.dead });
    for (const o of me.blasts) if (o.age <= dt) this.blast(o.at, o.size); this.fists(me);
    for (const b of zone.blows) { const damage = me.batter(b.at, b.dir, b.push, b.damage, b.floors, b.over); if (damage) this.hits.push({ at: b.at, push: b.push, damage: 0, dir: b.dir }); }

    // ---------- into the world ----------
    for (const [q, b] of this.bodies) {
      const near = !q.gone && Math.abs(q.at.x - c.x) < NEAR; if (b.isActive() !== near) { b.setActive(near); if (near) { b.setTransform(q.at, q.angle); b.setLinearVelocity(q.v); } } if (!near) { q.knocks = []; q.moved = false; continue; }
      if (q.moved) { b.setTransform(q.at, q.angle); b.setLinearVelocity({ x: 0, y: 0 }); b.setAngularVelocity(q.kind === 'wheel' ? q.turns : 0); q.moved = false; } if (q.fixed) continue;
      const boss = q.kind === 'core' || q.kind === 'head' || q.kind === 'hand' || q.kind === 'bit' && zone.boss.bits.includes(q), light = q.kind === 'roller' || (boss ? zone.boss.act !== 'dead' : !!airAt(zone.airs, q.at.x)), v = b.getLinearVelocity(), pull = { x: q.pull.x, y: q.pull.y - (light ? 0 : GRAVITY) }; if (!light && !boss || Math.hypot(pull.x, pull.y) > .02 || q.knocks.length) b.setAwake(b.isAwake() || q.knocks.length > 0 || Math.hypot(q.pull.x, q.pull.y) > .05);
      if (b.isAwake()) b.setLinearVelocity({ x: v.x + pull.x * dt, y: v.y + pull.y * dt }); if (boss && q.kind !== 'bit') b.setAngularVelocity(q.w); else if (q.kind === 'roller' && q.w) { b.setAngularVelocity(clamp(b.getAngularVelocity() + (q.w - b.getAngularVelocity()) * .3, -25, 25)); }
      for (const k of q.knocks) b.applyLinearImpulse(k.j, k.at, true); q.knocks = [];
    }
    // ---------- him ----------
    if (d.on !== this.adrift) { this.adrift = d.on; him.setType(d.on ? 'dynamic' : 'kinematic'); him.getFixtureList()!.setFilterData({ groupIndex: 0, categoryBits: d.on ? DRIFTS : WALKS, maskBits: d.on ? EARTH | LOOSE | BOSS | MINION : LOOSE | MINION }); him.setTransform(d.on ? d.at : c, 0); }
    if (d.on) him.setLinearVelocity(d.v); else { const p = him.getPosition(), at = { x: c.x, y: c.y - .2 }; if (Math.hypot(at.x - p.x, at.y - p.y) > 1) { him.setTransform(at, 0); him.setLinearVelocity({ x: 0, y: 0 }); } else him.setLinearVelocity({ x: (at.x - p.x) / dt, y: (at.y - p.y) / dt }); }
    if (up && !d.on) for (const q of zone.boss.things) { if (q.gone || q.kind !== 'hand' && q.kind !== 'core' || Math.hypot(q.v.x, q.v.y) > 2) continue; const n = q.nearest({ x: brain.x, y: c.y - .35 }); if (n.d < .24) brain.drift((Math.sign(brain.x - q.at.x) || 1) * Math.min(.24 - n.d, 2.5 * dt)); } // it lies there like a rock
    const before = { ...d.v }; this.world.step(dt, 8, 5);
    for (const [q, b] of this.bodies) { if (!b.isActive() || !b.isAwake() && q.kind !== 'wheel') continue; const p = b.getPosition(), v = b.getLinearVelocity(); q.at = { x: p.x, y: p.y }; q.angle = b.getAngle(); q.v = { x: v.x, y: v.y }; q.w = b.getAngularVelocity(); }
    if (!d.on) return; const p = him.getPosition(), v = him.getLinearVelocity(); d.at = { x: p.x, y: p.y }; d.v = { x: v.x, y: v.y }; d.touch = null; let most = -Infinity;
    for (let e = him.getContactList(); e; e = e.next) { const { contact: k } = e; if (!k.isTouching()) continue; const m = k.getWorldManifold(null); if (!m) continue; const first = k.getFixtureA().getBody() === him, n = first ? { x: -m.normal.x, y: -m.normal.y } : { x: m.normal.x, y: m.normal.y }, thing = [...this.bodies].find(([, b]) => b === e!.other)?.[0] ?? null, at = { x: m.points[0].x, y: m.points[0].y }; const s = thing ? thing.speedAt(at) : { x: 0, y: 0 }, into = -(before.x - s.x) * n.x - (before.y - s.y) * n.y;
      if (into > most) { most = into; d.touch = { n, at, v: s, thing }; } }
    if (most > SOFT + 3 * brain.control && this.bruised <= 0 && !brain.tether) { this.bruised = .6; const damage = Math.round((most - SOFT) * 3); me.batter(d.touch!.at, d.touch!.n, 20, damage, false, true); zone.events.push({ what: 'bump', at: { ...d.touch!.at }, hard: clamp(most / 9, .3, 1) }); } else if (most > 1.6) zone.events.push({ what: 'bump', at: { ...d.touch!.at }, hard: clamp(most / 14, .05, .5) });
  }
  private blast(at: Vec, size: number) { for (const q of this.zone.things) { if (q.gone || q.thin) continue; const c = q.nearest(at), force = blastForce(this.ground, at, c.at, size); if (force < .05) continue; const x = q.at.x - at.x, y = q.at.y - at.y, l = Math.hypot(x, y) || 1, v = THROWS * force * Math.min(1.3, Math.sqrt(100 / q.mass)); this.zone.strike(q, c.at, { x: x / l, y: y / l }, v * Math.min(q.mass, 400) / 1.6, 60 * force); } }
  /** His fists, feet and blades, on the ground and adrift. */
  private fists(me: Puppet) {
    const { zone, drifter: d } = this, land = (q: Thing, at: Vec, dir: Vec, push: number, damage: number) => { const did = zone.strike(q, at, dir, push, damage); this.hits.push({ at, push, damage: did, dir }); };
    for (const b of d.blows) { let best: Thing | null = null, least = .3; for (const q of zone.things) if (!q.gone && !q.thin) { const c = q.nearest(b.at).d; if (c < least) { least = c; best = q; } } if (!best) continue; const k = (.8 + .5 * me.brain.control) * (b.kick ? 1.5 : 1); land(best, b.at, b.dir, 95 * k, 10 * k); if (!best.fixed || best.kind === 'heart') { d.v.x -= b.dir.x * 1.1; d.v.y -= b.dir.y * 1.1; } } d.blows = [];
    const { fists } = me.brain, { blow } = fists; if (!blow || !fists.live || me.state !== 'up' || me.brain.drifting) { this.tip = null; if (!blow || fists.doing === 'wind') this.spent = null; return; } if (this.spent === blow) return;
    const steel = blow.cut ? me.blade() : null, { from, to } = steel ?? me.limb(blow.leg, fists.side, !!blow.knee), was = this.tip; this.tip = to; for (const o of was ? [from, was] : [from]) for (const q of zone.things) { if (q.gone || q.thin || q.kind === 'bit') continue; const t = q.met(o, to, q.kind === 'roller' || q.kind === 'heart' ? .1 : .03); if (t === null) continue; const a = Math.atan2(blow.lifts, 1); this.spent = blow; if (!fists.met) fists.touch({ x: o.x + (to.x - o.x) * t, y: o.y + (to.y - o.y) * t }); land(q, { x: o.x + (to.x - o.x) * t, y: o.y + (to.y - o.y) * t }, { x: Math.cos(a) * me.brain.facing, y: Math.sin(a) }, blow.push * fists.power, Math.max(3, blow.damage * fists.power)); return; }
  }
  /** When nobody else is near, his eyes and his fists go to what he could strike here. */
  look(me: Puppet) {
    const b = me.brain; if (b.rival || me.state !== 'up' || b.drifting) return; const c = me.centre(3), q = this.zone.prey(c, 3.2); if (!q) return; const p = q.nearest(c).at, at = { x: p.x + (q.at.x - p.x) * .3, y: p.y + (q.at.y - p.y) * .3 }; if (Math.abs(at.y - c.y) > 1.6) return;
    b.rival = { x: at.x, head: at, chest: at, belly: at, shin: at, hostile: q.kind === 'roller', down: false } as unknown as typeof b.rival;
  }
  /** What a bullet or a thrown blade meets on its way from a to b. */
  met(a: Vec, b: Vec): { t: number; thing: Thing } | null { let best: { t: number; thing: Thing } | null = null; for (const q of this.zone.things) { if (q.gone || q.thin) continue; const t = q.met(a, b); if (t !== null && (!best || t < best.t)) best = { t, thing: q }; } return best; }
  shot(q: Thing, at: Vec, dir: Vec, power: number) { const damage = SHOT * power; this.hits.push({ at, push: 20 * power, damage: this.zone.strike(q, at, dir, 14 * power, damage), dir }); }
}
