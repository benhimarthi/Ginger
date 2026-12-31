/**
 * The boss of the weightless ruins: a heart with loose stones around it that it carries by its will alone. Its fists come down where he stands, sweep the ground,
 * and it throws stones. With both fists broken the heart sinks and lies open. Now and then it takes the weight from everything in its hall: then he can fly up to it.
 */
import { clamp, lerp, type Vec } from '../math';
import { block, crag, Thing, type Air } from './thing';
import type { Blow, Event, Hero } from './zone';

/** The hall it fights in: its floor and both ends. */
export interface Hall { from: number; to: number; y: number; air: Air }
type Act = 'sleeps' | 'gathers' | 'waits' | 'raises' | 'slams' | 'rests' | 'draws' | 'sweeps' | 'throws' | 'lifts' | 'floats' | 'sinks' | 'lies' | 'mends' | 'dies' | 'dead';
/** What it can take: the heart, and more for every heart of the ruins still whole; and each fist. */
export const HEART = 200, MORE = 70, FIST = 55;
/** Seconds: a fist hangs over him, stays in the ground, is drawn back, sweeps; how long nothing has weight, and it lies open. */
const HANGS = .95, STUCK = 1.35, DRAWN = .85, SWEEP = 1.05, FLOATS = 11, OPEN = 6.5;
const BITS = 7;
/** Its middle above the ground in a sweep, m: half in the ground, to be jumped over, or high enough to duck under. */
const LOW = .1, HIGH = 1.86;

export class Colossus {
  readonly core: Thing; readonly head: Thing; readonly hands: Thing[]; readonly bits: Thing[]; act: Act = 'sleeps'; t = 0;
  /** Only its fist has come, to frighten him, over this place. */ visit: { from: number; to: number; y: number; left: number } | null = null;
  private side: 0 | 1 = 0; private mark: Vec = { x: 0, y: 0 }; private way: 1 | -1 = 1; low = true; private turn = 0; private aimed = 0; private lifts = 0; /** Blows since it last did that. */ private since = 9; private hitBy = false; private seed = 5;
  /** How many hearts of the ruins still beat for it. */ whole = 3;
  constructor(readonly hall: Hall) {
    const m = { x: (hall.from + hall.to) / 2 + 4, y: hall.y + 16 }; this.core = new Thing({ kind: 'core', at: m, r: .72, mass: 900, health: HEART }); this.head = new Thing({ kind: 'head', at: { x: m.x, y: m.y + 3 }, pts: [{ x: -.95, y: .42 }, { x: -.5, y: -.55 }, { x: .1, y: -.8 }, { x: .62, y: -.42 }, { x: .95, y: .36 }, { x: .4, y: .7 }, { x: -.45, y: .66 }], mass: 500 });
    this.hands = [-1, 1].map(s => new Thing({ kind: 'hand', at: { x: m.x + s * 4, y: m.y }, pts: [{ x: -.62, y: .5 }, { x: -.78, y: -.1 }, { x: -.5, y: -.58 }, { x: .5, y: -.58 }, { x: .78, y: -.1 }, { x: .62, y: .5 }], mass: 320, health: FIST }));
    this.bits = Array.from({ length: BITS }, (_, i) => new Thing({ kind: 'bit', at: { x: m.x + i - 3, y: m.y + 2 }, pts: i % 3 ? crag(.75 + .12 * i, .9, 31 + i) : block(.6, .5), mass: 60 })); this.hide();
  }
  get things() { return [this.core, this.head, ...this.hands, ...this.bits]; }
  private hide() { for (const q of this.things) q.gone = true; }
  /** Its strength, 0 to 1, and all it could have. */
  get most() { return HEART + MORE * this.whole; } get strength() { return this.core.health / this.most; }
  get fights() { return this.act !== 'sleeps' && this.act !== 'dead' && !this.visit; } get beaten() { return this.act === 'dies' || this.act === 'dead'; }
  /** The heart can be struck. */
  get open() { return this.act === 'lies' || this.act === 'floats'; }
  private go(act: Act) { this.act = act; this.t = 0; this.hitBy = false; }
  private any() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  /** As if he had never been there. */
  reset(whole = this.whole) { this.whole = whole; this.visit = null; this.hall.air.on = false; this.go('sleeps'); this.lifts = this.turn = 0; this.since = 9; for (const q of this.things) { q.put(q.home, 0); q.glow = 0; } this.hide(); }
  begin() { if (this.act !== 'sleeps') return; for (const q of this.things) { q.gone = false; } this.core.health = this.most; for (const h of this.hands) h.health = FIST; this.go('gathers'); }
  /** Only a fist, for so many blows. */
  call(from: number, to: number, y: number) { if (this.act !== 'sleeps') return; this.visit = { from, to, y, left: 4 }; const [h] = this.hands; h.gone = false; h.health = FIST; h.put({ x: (from + to) / 2, y: y + 11 }); this.head.gone = false; this.head.put({ x: (from + to) / 2 + 5, y: y + 13 }); this.side = 0; this.go('waits'); }
  /** Struck there. Returns what it cost. */
  hurt(q: Thing, damage: number, events: Event[]): number {
    if (q === this.core) { if (!this.open) { events.push({ what: 'clang', at: { ...q.at }, hard: .5 }); return 0; } const d = this.act === 'floats' ? damage * 1.15 : damage; q.health = Math.max(0, q.health - d); q.struck = 1; events.push({ what: 'crack', at: { ...q.at }, hard: .6 }); if (!q.health) { this.go('dies'); this.hall.air.on = true; events.push({ what: 'dies', at: { ...q.at }, hard: 1 }); } return d; }
    if (q.kind === 'hand') { q.health = Math.max(0, q.health - damage); q.struck = 1; events.push({ what: 'crack', at: { ...q.at }, hard: .5 }); if (!q.health) { q.gone = true; events.push({ what: 'breaks', at: { ...q.at }, hard: 1 }); if (this.visit) this.leave(); else if (this.hands.every(h => h.gone) && !this.open) this.go('sinks'); else if (this.hands[this.side] === q && this.act !== 'floats') this.go('waits'); } return damage; }
    q.struck = .6; return 0;
  }
  private leave() { this.visit = null; this.hide(); this.go('sleeps'); }
  /** Pulls a stone to where it should be: `hz` how briskly. */
  private to(q: Thing, at: Vec, hz: number, angle = 0, damp = .9) { const w = 2 * Math.PI * hz, x = w * w * (at.x - q.at.x) - 2 * damp * w * q.v.x, y = w * w * (at.y - q.at.y) - 2 * damp * w * q.v.y, l = Math.hypot(x, y), k = l > 420 ? 420 / l : 1; q.pull = { x: x * k, y: y * k }; q.w += (clamp((angle - q.angle) * 5, -6, 6) - q.w) * .1; }

  step(dt: number, he: Hero, blows: Blow[], events: Event[]) {
    if (this.act === 'sleeps' || this.act === 'dead') return; this.t += dt; const { t, core, head, hands, bits, hall, visit } = this, y = visit ? visit.y : hall.y, from = visit ? visit.from : hall.from, to = visit ? visit.to : hall.to, wild = visit ? 0 : 1 - this.strength, quick = 1 + .55 * wild, { act } = this;
    const hand = hands[this.side], x = clamp(he.at.x, from + 1.4, to - 1.4), inside = (v: number) => clamp(v, from + 3, to - 3);

    // Where the rest of it hangs.
    const far = this.open || act === 'sinks' ? 0 : 1, away = he.at.x < (from + to) / 2 ? 1 : -1, heart = act === 'lies' || act === 'sinks' ? { x: core.at.x, y: y + 1.12 } : act === 'floats' ? { x: inside((from + to) / 2 + 3 * Math.sin(t * .5)), y: y + 4.6 + .8 * Math.sin(t * .8) } : { x: inside(x + away * 4.6), y: y + 4.7 + .25 * Math.sin(t * 1.7 + 1) };
    if (act === 'gathers') { heart.x = inside((from + to) / 2 + 4); }
    if (act !== 'dies') {
      if (!visit) { this.to(core, heart, act === 'sinks' ? .9 : act === 'lies' ? 1.4 : .55, 0); this.to(head, { x: core.at.x + clamp((he.at.x - core.at.x) * .06, -.4, .4), y: core.at.y + (act === 'lies' ? 1.75 : 2.05) + .1 * Math.sin(t * 2.1) }, .9, act === 'lies' ? .35 : clamp((he.at.x - core.at.x) * -.03, -.2, .2)); }
      else this.to(head, { x: (from + to) / 2 + clamp((he.at.x - (from + to) / 2) * .4, -6, 6), y: y + 7.2 + .2 * Math.sin(t * 2) }, .5);
      if (!visit) bits.forEach((q, i) => { if (q.gone || act === 'throws' && i < 3 && t > .7 + i * .28 / quick) return; const a = this.turn + i * 2 * Math.PI / BITS, r = act === 'lies' ? 3.4 : 2.1 + .35 * (i % 2); this.to(q, act === 'throws' && i < 3 ? { x: core.at.x + (i - 1) * 1.7, y: core.at.y + 3.2 } : { x: core.at.x + r * Math.cos(a), y: core.at.y + r * .9 * Math.sin(a) }, act === 'gathers' ? .35 : .8, a); }); this.turn += dt * (act === 'floats' ? 1.3 : .5);
      hands.forEach((h, i) => { if (h.gone || h === hand && ['raises', 'slams', 'rests', 'draws', 'sweeps'].includes(act) || act === 'floats') return; this.to(h, visit ? { x: x + 2.5, y: y + 5.5 } : { x: core.at.x + (i ? 2.9 : -2.9), y: core.at.y - .3 + .3 * Math.sin(t * 2 + i * 2) }, act === 'gathers' ? .4 : .75); });
    }
    core.glow = this.open ? 1 : .35; for (const h of hands) h.glow = h === hand && (act === 'raises' || act === 'draws') ? clamp(t / .5, 0, 1) : 0;
    const strikes = (q: Thing, push: number, damage: number, floors: boolean) => { if (this.hitBy || !he.points.some(p => q.nearest(p).d < .16)) return; this.hitBy = true; const v = Math.hypot(q.v.x, q.v.y) || 1; blows.push({ at: { ...q.at }, dir: { x: q.v.x / v, y: Math.max(.1, q.v.y / v) }, push, damage, floors, over: true }); };

    switch (act) {
      case 'gathers': if (t > 2.6) { events.push({ what: 'roars', at: { ...head.at }, hard: 1 }); this.go('waits'); } break;
      case 'waits': if (t > (visit ? 1 : lerp(1.5, .7, wild))) this.next(events); break;
      case 'raises': { // it hangs over him and follows, and for the last moment it no longer does
        const over = HANGS / quick; if (t < over - .3) this.aimed = x; this.to(hand, { x: this.aimed, y: y + 5 + .4 * clamp(t * 2, 0, 1) }, 1.7 * quick, Math.PI * 0); if (t > over) { this.go('slams'); events.push({ what: 'swish', at: { ...hand.at }, hard: .8 }); } break;
      }
      case 'slams': {
        hand.pull = { x: (this.aimed - hand.at.x) * 60 - hand.v.x * 12, y: -150 * quick }; if (hand.at.y - y < 1.7) strikes(hand, 150, 24, true);
        if (hand.at.y - y < .68 || t > .9) { events.push({ what: 'slam', at: { x: hand.at.x, y }, hard: 1 }); const d = he.at.x - hand.at.x; if (!this.hitBy && he.firm && Math.abs(d) < 2.5 && Math.abs(he.at.y - y) < 1.4) blows.push({ at: { x: hand.at.x, y: y + .5 }, dir: { x: Math.sign(d) || 1, y: .3 }, push: 60, damage: 5, floors: false, over: true }); this.go('rests'); } break;
      }
      case 'rests': this.to(hand, { x: this.aimed, y: y + .56 }, 3); if (t > STUCK / Math.sqrt(quick)) this.go('waits'); break;
      case 'draws': this.to(hand, { x: clamp(this.mark.x, from + .9, to - .9), y: y + (this.low ? LOW : HIGH) }, 1.6 * quick); if (t > DRAWN / quick) { this.go('sweeps'); events.push({ what: 'swish', at: { ...hand.at }, hard: 1 }); } break;
      case 'sweeps': { const v = 11.5 * Math.sqrt(quick); hand.pull = { x: (this.way * v - hand.v.x) * 14, y: (y + (this.low ? LOW : HIGH) - hand.at.y) * 90 - hand.v.y * 16 }; strikes(hand, 120, 17, true); const end = this.way > 0 ? hand.at.x > to - 1.2 : hand.at.x < from + 1.2; if (t > SWEEP || end) this.go('waits'); break; }
      case 'throws': bits.slice(0, 3).forEach((q, i) => { const at = .7 + i * .28 / quick; if (t >= at && t - dt < at) { const x = he.at.x + he.v.x * .3 - q.at.x, y = he.at.y + .3 - q.at.y, l = Math.hypot(x, y) || 1, v = 11 * Math.sqrt(quick); q.v = { x: x / l * v, y: y / l * v }; q.pull = { x: 0, y: 0 }; q.knocks.push({ j: { x: q.v.x * q.mass, y: q.v.y * q.mass }, at: { ...q.at } }); events.push({ what: 'swish', at: { ...q.at }, hard: .5 }); } }); if (t > 2.6) this.go('waits'); break;
      case 'lifts': if (t > 1.1) { hall.air.on = true; events.push({ what: 'lift', at: { x: core.at.x, y }, hard: 1 }); this.go('floats'); } break;
      case 'floats': {
        hands.forEach((h, i) => { if (h.gone) return; const a = Math.atan2(he.at.y - core.at.y, he.at.x - core.at.x), u = Math.sin(t * 1.6 * quick + i * 3), goes = u > .55 ? { x: he.at.x, y: he.at.y } : { x: core.at.x + 2.6 * Math.cos(a + (i ? 1 : -1) * 1.25), y: core.at.y + 2.6 * Math.sin(a + (i ? 1 : -1) * 1.25) }; this.to(h, goes, u > .55 ? .75 * quick : .7); h.glow = clamp((u - .3) * 3, 0, 1); const p = h.nearest(he.at); if (p.d < .5 && u > .55 && this.aimed < t) { this.aimed = t + 1.6; blows.push({ at: p.at, dir: p.n, push: 110, damage: 7, floors: false, over: true }); } });
        if (t > FLOATS) { hall.air.on = false; events.push({ what: 'drop', at: { x: core.at.x, y }, hard: 1 }); this.go(hands.every(h => h.gone) ? 'mends' : 'waits'); } break;
      }
      case 'sinks': if (t > 1.1) { events.push({ what: 'slam', at: { x: core.at.x, y }, hard: .6 }); this.go('lies'); } break;
      case 'lies': if (t > OPEN) this.go('mends'); break;
      case 'mends': if (t > 1) { for (const h of hands) if (h.gone) { h.gone = false; h.health = FIST; h.put({ x: core.at.x, y: core.at.y + 3 }); } events.push({ what: 'roars', at: { ...head.at }, hard: .8 }); this.go('waits'); } break;
      case 'dies': for (const q of this.things) q.pull = { x: 0, y: 0 }; if (t - dt <= 0) for (const q of [head, ...hands, ...bits]) { const x = q.at.x - core.at.x, y = q.at.y - core.at.y, l = Math.hypot(x, y) || 1; q.knocks.push({ j: { x: x / l * 6 * q.mass, y: y / l * 6 * q.mass }, at: { x: q.at.x + .2, y: q.at.y } }); } core.glow = 1 + t; if (t > 1.6 && !core.gone) { core.gone = true; events.push({ what: 'bursts', at: { ...core.at }, hard: 1 }); } if (t > 7) { hall.air.on = false; this.act = 'dead'; } break;
    }
    if (!visit && act !== 'throws') for (const q of bits.slice(0, 3)) if (Math.hypot(q.v.x, q.v.y) > 6) this.graze(q, he, blows); if (act === 'throws') for (const q of bits.slice(0, 3)) if (Math.hypot(q.v.x, q.v.y) > 6) this.graze(q, he, blows);
  }
  private last = 0;
  private graze(q: Thing, he: Hero, blows: Blow[]) { const now = this.turn; if (now - this.last < .25 || q.nearest(he.at).d > .4) return; this.last = now; const v = Math.hypot(q.v.x, q.v.y); blows.push({ at: { ...q.at }, dir: { x: q.v.x / v, y: q.v.y / v }, push: 80, damage: 9, floors: false, over: false }); }
  private next(events: Event[]) {
    const { visit, hands } = this; if (visit) { if (visit.left-- <= 0) { events.push({ what: 'roars', at: { ...this.head.at }, hard: .5 }); this.leave(); return; } this.side = 0; this.go('raises'); return; }
    const whole = hands.filter(h => !h.gone); if (!whole.length) { this.go('sinks'); return; } this.side = hands.indexOf(whole[Math.floor(this.any() * whole.length)]) as 0 | 1;
    // After every third of its strength it takes the weight away.
    if (1 - this.strength > (this.lifts + .55) / 3 && this.lifts < 3 && this.since >= 4) { this.lifts++; this.since = 0; events.push({ what: 'roars', at: { ...this.head.at }, hard: 1 }); this.aimed = 0; this.go('lifts'); return; }
    this.since++; const u = this.any(); if (u < .5) this.go('raises'); else if (u < .78) { const { from, to } = this.hall; this.way = this.any() < .5 ? 1 : -1; this.low = this.any() < .6; const x = this.hands[this.side].at.x; this.mark = { x: this.way > 0 ? Math.max(from, this.heX - 6) : Math.min(to, this.heX + 6), y: x }; this.go('draws'); } else this.go('throws');
  }
  /** Where he was seen last. */ heX = 0;
}
