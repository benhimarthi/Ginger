/** Swords, spears and knives that have left somebody's hand: on their way, planted in something, or on the ground. */
import type { Blade } from './combat/blades';
import { PULL, BITES, type Thrown } from './body/hurl';
import type { Vec } from './math';

/** So deep the point goes in, m; so long one lies about before he has it back anyway, s; and how near he has to be to take it, m. */
const DEPTH = .13, FORGETS = 30, REACH = 1.15;
export interface Flying {
  blade: Blade; /** Whose it is, by his number. */ by: number; /** The hand end of it, and where its point looks, rad. */ at: Vec; turn: number; vel: Vec; spin: number; power: number;
  /** In somebody: what keeps it there says where it is now, or null when it has fallen out. */ held: (() => { at: Vec; turn: number } | null) | null;
  state: 'flies' | 'drops' | 'planted' | 'lies'; age: number; /** It has struck somebody already, or been knocked aside. */ spent: boolean;
}
/** Somebody it meets on this bit of its way: how far along it, 0 to 1, and what comes of it: he slips it, it bounces off, or it stays in him. */
export interface Meets { t: number; then: (at: Vec) => 'past' | 'bounces' | (() => { at: Vec; turn: number } | null) }
/** What has just happened to one, for whoever listens. */
export interface Knock { at: Vec; what: 'thrown' | 'planted' | 'bounces' | 'taken' }

export class Flights {
  list: Flying[] = []; knocks: Knock[] = [];
  constructor(private solid: (p: Vec) => boolean) {}
  /** Its middle lies so far ahead of the hand, m. */
  private middle(b: Blade) { return (b.long - b.tail) / 2; }
  private along(q: { at: Vec; turn: number }, d: number): Vec { return { x: q.at.x + Math.cos(q.turn) * d, y: q.at.y + Math.sin(q.turn) * d }; }
  tip(q: Flying) { return this.along(q, q.blade.long); }
  add(t: Thrown, by: number) { this.list.push({ blade: t.blade, by, at: { ...t.from }, turn: t.turn, vel: { ...t.vel }, spin: t.spin, power: t.power, held: null, state: 'flies', age: 0, spent: false }); this.knocks.push({ at: { ...t.from }, what: 'thrown' }); }
  /** One of his that he could take from there. */
  near(by: number, at: Vec): Flying | null { return this.list.find(q => q.by === by && (q.state === 'planted' || q.state === 'lies') && [0, this.middle(q.blade)].some(d => { const p = this.along(q, d); return Math.abs(p.x - at.x) < REACH && Math.abs(p.y - at.y) < 1.7; })) ?? null; }
  take(q: Flying) { this.list = this.list.filter(p => p !== q); this.knocks.push({ at: { ...q.at }, what: 'taken' }); }
  /** Whoever threw them is somebody else now. */
  clear(by: number) { this.list = this.list.filter(q => q.by !== by); }
  /** Seconds until the next one gets there, thrown by somebody else, or null. */
  coming(who: number, x: number): number | null { let least: number | null = null; for (const q of this.list) if (q.state === 'flies' && !q.spent && q.by !== who) { const t = (x - this.along(q, this.middle(q.blade)).x) / (q.vel.x || 1e-6); if (t > 0 && t < .8 && (least === null || t < least)) least = t; } return least; }
  /** `meet`: who is between two points. Returns those that go back to whom they belong to. */
  step(dt: number, meet: (a: Vec, b: Vec, q: Flying) => Meets | null): Flying[] {
    const back: Flying[] = [];
    this.list = this.list.filter(q => {
      q.age += dt; const mid = this.middle(q.blade), half = (q.blade.long + q.blade.tail) / 2;
      if (q.held) { const now = q.held(); if (now) { Object.assign(q, now); return true; } q.held = null; q.state = 'drops'; q.vel = { x: 0, y: 0 }; q.spin = 2; q.age = 0; }
      if (q.state === 'planted' || q.state === 'lies') { if (q.age < FORGETS) return true; back.push(q); return false; }
      if (q.age > 8) { back.push(q); return false; }
      const c = this.along(q, mid); q.vel.y -= PULL * dt; if (q.state === 'flies' && !q.spin) q.turn = Math.atan2(q.vel.y, q.vel.x); else q.turn += q.spin * dt;
      const to = { x: c.x + q.vel.x * dt, y: c.y + q.vel.y * dt }, v = Math.hypot(q.vel.x, q.vel.y) || 1, way = { x: q.vel.x / v, y: q.vel.y / v }, ahead = q.state === 'flies' ? Math.min(.45, half) : .05, end = { x: to.x + way.x * ahead, y: to.y + way.y * ahead }, place = (p: Vec) => { q.at = { x: p.x - Math.cos(q.turn) * mid, y: p.y - Math.sin(q.turn) * mid }; }, plant = (at: Vec, deep = DEPTH) => { q.turn = Math.atan2(way.y, way.x); const d = q.blade.long - deep; q.at = { x: at.x - way.x * d, y: at.y - way.y * d }; };
      const bounce = (at: Vec) => { q.spent = true; q.state = 'drops'; q.age = 0; q.vel = { x: -.22 * q.vel.x, y: 1.6 }; q.spin = -7 * Math.sign(way.x); place({ x: at.x - way.x * (ahead + .05), y: at.y - way.y * ahead }); this.knocks.push({ at, what: 'bounces' }); return true; };
      let wall = 2; for (let k = 0; k <= 8; k++) if (this.solid({ x: c.x + (end.x - c.x) * k / 8, y: c.y + (end.y - c.y) * k / 8 })) { wall = k / 8; break; }
      const m = q.state === 'flies' && !q.spent ? meet(c, end, q) : null, point = (t: number): Vec => ({ x: c.x + (end.x - c.x) * t, y: c.y + (end.y - c.y) * t });
      if (m && m.t < wall) { const at = point(m.t), is = m.then(at); if (is === 'past') q.spent = true; else if (is === 'bounces') return bounce(at); else { plant(at); q.held = is; const now = is(); if (now) Object.assign(q, now); q.spent = true; q.state = 'planted'; q.age = 0; this.knocks.push({ at, what: 'planted' }); return true; } }
      if (wall <= 1) { const at = point(wall); if (q.state === 'flies' && q.power >= BITES) { plant(at); q.state = 'planted'; q.age = 0; this.knocks.push({ at, what: 'planted' }); return true; }
        if (q.state === 'flies' && Math.abs(way.x) > .5 && !this.solid({ x: c.x, y: end.y })) return bounce(at);
        q.state = 'lies'; q.age = 0; q.turn = Math.cos(q.turn) < 0 ? Math.PI : 0; let y = at.y; for (let k = 0; k < 40 && this.solid({ x: c.x, y }); k++) y += .02; for (let k = 0; k < 60 && !this.solid({ x: c.x, y: y - .01 }); k++) y -= .01; place({ x: c.x, y: y + .02 }); this.knocks.push({ at, what: 'bounces' }); return true; }
      place(to); return true;
    });
    return back;
  }
}
