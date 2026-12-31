/** A zone with its own law: what is loose in it, the hearts that make its boss strong, a few minions, and the boss. */
import { clamp, type Vec } from '../math';
import { Colossus, type Hall } from './colossus';
import { airAt, block, Thing, type Air, type Shaped } from './thing';

/** What it has to know about him: hips, speed, the ends of his body, and whether he has firm ground under his feet. */
export interface Hero { at: Vec; v: Vec; points: readonly Vec[]; firm: boolean; dead: boolean }
/** Something strikes him. */
export interface Blow { at: Vec; dir: Vec; push: number; damage: number; floors: boolean; /** His guard does not help. */ over: boolean }
/** What has just happened, to be seen and heard. */
export interface Event { what: 'slam' | 'swish' | 'crack' | 'clang' | 'breaks' | 'heart' | 'pops' | 'roars' | 'lift' | 'drop' | 'dies' | 'bursts' | 'bump'; at: Vec; hard: number }
export interface Plan { airs: Air[]; loose: Shaped[]; hearts: Vec[]; rollers: Vec[]; hall: Hall; /** Here its fist comes down to frighten him. */ haunt: { from: number; to: number; y: number } }

/** The minions never have any weight. At most so many after him at once; from how near they see him, and how far they go from home, m. */
const MOST = 3, SEES = 11, ROAMS = 17;
/** Seconds: it gathers itself, darts, and is dazed after it; and m/s. */
const WINDS = .62, DARTS = .5, DAZED = 1.2, DART = 8.5;
const ROLLER = { r: .3, mass: 24, health: 22 }, BEATS = 40;

export class Roller {
  readonly thing: Thing; state: 'idles' | 'follows' | 'winds' | 'darts' | 'dazed' = 'idles'; t = 0; private to: Vec = { x: 1, y: 0 }; private spent = false; /** Called by the boss, not at home anywhere. */ called = false;
  constructor(at: Vec) { this.thing = new Thing({ kind: 'roller', at, ...ROLLER }); }
  go(state: Roller['state']) { this.state = state; this.t = 0; this.spent = false; }
  step(dt: number, he: Hero, free: boolean, blows: Blow[], events: Event[]) {
    const { thing: q } = this, x = he.at.x - q.at.x, y = he.at.y + .25 - q.at.y, d = Math.hypot(x, y) || 1, u = { x: x / d, y: y / d }, w = { x: q.home.x - q.at.x, y: q.home.y - q.at.y }, off = Math.hypot(w.x, w.y); this.t += dt; q.pull = { x: 0, y: 0 }; q.glow = 0;
    const toward = (p: Vec, speed: number, gain: number) => { const l = Math.hypot(p.x, p.y) || 1, k = Math.min(speed, l * 1.4) / l; q.pull = { x: clamp((p.x * k - q.v.x) * gain, -14, 14), y: clamp((p.y * k - q.v.y) * gain, -14, 14) }; };
    if (this.state !== 'dazed' && this.state !== 'idles' && (he.dead || !this.called && off > ROAMS)) this.go('idles');
    switch (this.state) {
      case 'idles': toward({ x: w.x + Math.sin(this.t * 1.1 + q.home.x) * .8, y: w.y + Math.cos(this.t * .9) * .5 }, 2, 3); if (free && d < SEES && !he.dead && (this.called || off < ROAMS - 3)) this.go('follows'); break;
      case 'follows': toward(d > 2.6 ? { x: x - u.x * 1.6, y: y + .5 } : { x: -u.x * .6, y: .6 }, 3.6, 4); if (this.t > 1 && d < 4) this.go('winds'); break;
      case 'winds': toward({ x: -u.x, y: -u.y * .5 }, .8, 5); q.glow = clamp(this.t / .4, 0, 1); q.w += -Math.sign(x) * 60 * dt; this.to = u; if (this.t > WINDS) { this.go('darts'); q.knocks.push({ j: { x: this.to.x * DART * q.mass, y: this.to.y * DART * q.mass }, at: { ...q.at } }); events.push({ what: 'swish', at: { ...q.at }, hard: .3 }); } break;
      case 'darts': q.glow = 1; if (!this.spent && he.points.some(p => Math.hypot(p.x - q.at.x, p.y - q.at.y) < q.r + .24)) { this.spent = true; blows.push({ at: { ...q.at }, dir: { x: this.to.x, y: Math.max(.05, this.to.y) }, push: 45, damage: 6, floors: false, over: false }); q.knocks.push({ j: { x: -this.to.x * DART * 1.5 * q.mass, y: 2.5 * q.mass }, at: { ...q.at } }); events.push({ what: 'bump', at: { ...q.at }, hard: .5 }); this.go('dazed'); } else if (this.t > DARTS) this.go('dazed'); break;
      case 'dazed': q.pull = { x: -q.v.x * 1.2, y: -q.v.y * 1.2 }; if (this.t > DAZED) this.go('follows'); break;
    }
  }
}

export class Zone {
  readonly airs: Air[]; readonly loose: Thing[]; readonly hearts: Thing[]; readonly rollers: Roller[]; readonly guests: Roller[]; readonly boss: Colossus; readonly things: Thing[];
  /** Pieces of what has broken: they fly off and are gone after a while. */ readonly crumbs: Thing[]; private next = 0; private fresh = new Map<Thing, number>();
  events: Event[] = []; blows: Blow[] = []; private haunted = false; private helped = 0; private beat = 0;
  constructor(readonly plan: Plan) {
    this.airs = [...plan.airs, plan.hall.air]; this.loose = plan.loose.map(q => new Thing(q)); this.hearts = plan.hearts.map(at => new Thing({ kind: 'heart', at, r: .42, mass: 1e6, health: BEATS })); this.rollers = plan.rollers.map(at => new Roller(at)); this.boss = new Colossus(plan.hall);
    this.guests = [0, 1].map(() => { const g = new Roller({ x: (plan.hall.from + plan.hall.to) / 2, y: plan.hall.y + 7 }); g.called = true; g.thing.gone = true; return g; }); this.crumbs = Array.from({ length: 12 }, (_, i) => { const q = new Thing({ kind: 'bit', at: { x: plan.hall.from, y: plan.hall.y }, pts: block(.16 + .03 * (i % 4), .14 + .03 * (i % 3)), mass: 6 }); q.gone = true; return q; });
    this.things = [...this.loose, ...this.hearts, ...[...this.rollers, ...this.guests].map(r => r.thing), ...this.boss.things, ...this.crumbs];
  }
  get beating() { return this.hearts.filter(h => !h.gone).length; }
  /** Whatever stands in the way of the flag. */
  get barred() { return !this.boss.beaten; }
  /** He starts anew at x: what is before him is as it was; hearts he has broken stay broken. `all`: those, too. */
  reset(x: number, all = false) {
    this.haunted = this.plan.haunt.to < x; this.helped = 0; for (const q of this.loose) { q.put(q.home, 0); } for (const h of this.hearts) if (all || h.at.x > x + 2 && !h.gone) { h.gone = false; h.health = h.most; }
    for (const r of this.rollers) { r.thing.gone = r.thing.home.x < x - 6; r.thing.health = r.thing.most; r.thing.put(r.thing.home); r.go('idles'); } for (const g of this.guests) g.thing.gone = true; for (const c of this.crumbs) c.gone = true; if (!this.boss.beaten || all || x < this.plan.hall.from - 5) this.boss.reset(this.beating); this.events = []; this.blows = [];
  }
  /** Which of them he could strike right now, nearest first: for his eyes and his fists. */
  prey(at: Vec, far: number): Thing | null { let best: Thing | null = null, least = far; for (const q of this.things) { if (q.gone || q.health === Infinity || q.kind === 'core' && !this.boss.open || q.kind === 'hand' && q.at.y > at.y + 1.5) continue; const d = q.nearest(at).d; if (d < least) { least = d; best = q; } } return best; }
  /** Struck by him, with whatever. Returns the damage. */
  strike(q: Thing, at: Vec, dir: Vec, push: number, damage: number): number {
    if (q.gone) return 0; const k = q.kind === 'roller' ? .75 : q.kind === 'hand' || q.kind === 'core' ? 1.2 : 1; q.knock({ x: dir.x * push * k * 1.6, y: dir.y * push * k * 1.6 }, at); q.struck = 1;
    if (this.boss.things.includes(q)) return this.boss.hurt(q, damage, this.events);
    if (q.health === Infinity) { this.events.push({ what: 'bump', at: { ...at }, hard: clamp(push / 120, .2, 1) }); return 0; }
    q.health -= damage; const r = [...this.rollers, ...this.guests].find(r => r.thing === q); if (r) { r.go('dazed'); if (q.health <= 0) { q.gone = true; this.crumble(q.at, dir, 5); this.events.push({ what: 'pops', at: { ...q.at }, hard: .6 }); } return damage; }
    if (q.health <= 0) { q.gone = true; this.boss.whole = this.beating; this.crumble(q.at, dir, 9); this.events.push({ what: 'heart', at: { ...q.at }, hard: 1 }); } else this.events.push({ what: 'crack', at: { ...at }, hard: .5 }); return damage;
  }
  private crumble(at: Vec, dir: Vec, n: number) { for (let i = 0; i < n; i++) { const c = this.crumbs[this.next = (this.next + 1) % this.crumbs.length], a = i * 2.4, v = 2.5 + i % 3; c.gone = false; c.put({ x: at.x + Math.cos(a) * .2, y: at.y + Math.sin(a) * .2 }, a); c.knocks.push({ j: { x: (Math.cos(a) * v + dir.x * 2) * c.mass, y: (Math.sin(a) * v + dir.y * 2 + 1) * c.mass }, at: { x: c.at.x + .03, y: c.at.y } }); this.fresh.set(c, 4); } }
  /** One step of all of them: says what pushes each, and who strikes him. */
  step(dt: number, he: Hero) {
    this.blows = []; this.beat += dt; for (const q of this.things) q.struck = Math.max(0, q.struck - dt * 5); for (const h of this.hearts) h.glow = .5 + .5 * Math.max(0, Math.sin(this.beat * 5)) ** 6;
    for (const [c, t] of this.fresh) if (t < dt) { c.gone = true; this.fresh.delete(c); } else this.fresh.set(c, t - dt);
    for (const q of this.loose) { q.pull = { x: 0, y: 0 }; if (q.fixed) continue; if (q.around) { const { at, speed } = q.around, x = q.at.x - at.x, y = q.at.y - at.y, d = Math.hypot(x, y) || 1, r = Math.hypot(q.home.x - at.x, q.home.y - at.y), u = { x: x / d, y: y / d }, v = speed * r; q.pull = { x: -u.x * v * v / r + (-u.x * (d - r)) * 3 + (-u.y * v - q.v.x) * .9, y: -u.y * v * v / r + (-u.y * (d - r)) * 3 + (u.x * v - q.v.y) * .9 }; }
      else if (airAt(this.airs, q.home.x)) q.pull = { x: (q.home.x - q.at.x) * .1 - q.v.x * .28, y: (q.home.y - q.at.y) * .1 - q.v.y * .28 }; } // the ruins remember their place
    const all = [...this.rollers, ...this.guests].filter(r => !r.thing.gone); let busy = all.filter(r => r.state !== 'idles').length; for (const r of all) { if (Math.abs(r.thing.at.x - he.at.x) > 40) continue; const free = r.state !== 'idles' || busy < MOST; r.step(dt, he, free, this.blows, this.events); if (free && r.state !== 'idles') busy++; }
    const { boss, plan: { haunt, hall } } = this; boss.heX = he.at.x;
    if (!this.haunted && he.firm && he.at.x > haunt.from + 6 && he.at.x < haunt.to) { this.haunted = true; boss.call(haunt.from, haunt.to, haunt.y); this.events.push({ what: 'roars', at: { x: he.at.x, y: haunt.y + 8 }, hard: .8 }); }
    if (boss.visit && (he.at.x > haunt.to + 2 || he.at.x < haunt.from - 6)) boss.reset(); if (boss.fights && !boss.beaten && he.at.x < hall.from - 12) boss.reset(); /* he has fled */ if (!boss.visit && he.firm && he.at.x > hall.from + 5 && he.at.x < hall.to && !boss.beaten) boss.begin();
    if (boss.fights && !boss.beaten) { const turn = 1 - boss.strength > .66 ? 2 : 1 - boss.strength > .33 ? 1 : 0; if (turn > this.helped) { this.helped = turn; this.guests.forEach((g, i) => { g.thing.gone = false; g.thing.health = g.thing.most; g.thing.put({ x: clamp(he.at.x + (i ? 7 : -7), hall.from + 1, hall.to - 1), y: hall.y + 6 }); g.go('follows'); }); } }
    boss.step(dt, he, this.blows, this.events); if (boss.beaten) for (const g of this.guests) if (!g.thing.gone) { g.thing.gone = true; this.crumble(g.thing.at, { x: 0, y: 1 }, 3); }
  }
}
