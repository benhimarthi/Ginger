/** Everybody who can shoot or be shot, and the bullets between them. Each body has its own world of rigidbodies; the bullets go through all of them. */
import { Flights, type Flying } from '../domain/flights';
import { BITES, DEEP } from '../domain/body/hurl';
import type { Vehicle } from '../domain/vehicle/vehicle';
import { CARRIED, LETS_GO } from '../domain/combat/heave';
import { clamp, type Vec } from '../domain/math';
import type { Facing } from '../domain/math';
import type { Rival } from '../domain/body/fists';
import type { Blow } from '../domain/combat/style';
import { Beating, Tally } from '../domain/combat/tally';
import type { Sparring } from '../domain/combat/sparring';
import { Shots, type Met } from '../domain/shots';
import type { Puppet } from './puppet';

/** Dummies further away than this wait, m; and seconds until a dead one is whole again. */
const NEAR = 45, BACK = 5;
/** What comes out behind a rocket launcher: how far behind the hand it is worst, m, and how strong, 1 = a grenade. */
const REAR = { back: 1, size: .5 };
/** Left alone and still for this long, s, a dummy costs nothing until something happens to it. */
const RESTS = 1;

/** A dash runs into whoever is this near, m, shoves him, N·s, and leaves him open for so long, s. */
/** What a throw takes off a guard that it cannot open. */
/** So hard a punch or a kick has to be to put somebody down, N·s; anything quicker never does. */
const POWERFUL = 65;
const GRABBED = .25, /** And a dash into it. */ BUMPED = .1;
const TOUCHES = .72, SHOVES = 62, /** Further away than this no combination holds him, m; and when he is about to come after him. */ HOLDS = 2.2, REACHES = 2.8, /** Whose blow somebody slipped under is off his balance for so long, s, and from behind he is sent flying so fast, m/s. */ STUMBLES = .75, /** A blow knocked aside: how much further than usual the arm still meets it, m, the knock, N·s, and for how long whoever struck is open, s. */ PARRIED = { reach: .4, knock: 5, open: 1.3 }, COUNTERS = { x: 8.5, y: 3.8 }, OPEN = 2.5, /** Off a guard he bounces so fast, m/s, and is off his balance himself for so long, s. */ BOUNCES = 2;
/** Somebody sent flying can be caught up with for so long, s; it takes about that long to be there. And hit again up there he goes up once more, m/s, and it hurts him less. */
const /** One clean blow holds him for so long, s: the next one of the combination has to be on its way by then. */ FOLLOWS = .36, CATCH = 1.6, SOON = .5, /** Hit in the middle of a jump he goes back so fast, m/s. */ KNOCKED = 2.2, JUGGLES = { x: 1.2, y: 3.2 }, /** Half a shin and half a head together, m. */ THICK = .18, /** From this far away the heel of a backflip finds a head best, m. */ ROUNDS = .85, /** Whose attack it beats is open for so long, s. */ BEATEN = .6, /** Thrown down by a flip kick to the head. */ FLOORED = { x: 3.6, y: 2.4 }, SOFTER = .7;
/** Two who stand keep this far apart, m. From this closing speed on, m/s, one knocks the other back. */
/** The same between two who fight: an arm's length. */
const /** Between two combinations he only pushes him along, and he is open for so long, s. */ THROUGH = { push: 40, open: .7 }, SPACE = .78, /** A fist or a shoe is this big, m. */ BULK = .07, /** And with a knee, or a grip. */ CLOSE = .54, APART = .5, RAMS = 2.6;

/** Dragged in on a hook: up to this near, m, how fast at most and how soon, m/s and m/s², and open for so long once he is there, s. */
const DRAGS = { to: .95, fast: 9, gains: 40, open: 2 };

/** Two blows clash if the second would land within so long after the first, s, and they are near enough for both, or the fists or feet come this close to each other, m; and it throws both back, m/s. */
const CLASHES = { within: .09, reach: .45, gap: .14, back: 2.6, /** Two kicks: they slide apart, this fast at first, m/s. */ slide: 4.6 };

/** Hit in the middle of his own blow, or after one into thin air: so much harder, and dizzy for so much longer. */
const /** Bare arms are not much of a guard against a blade: so much more of it gets through. */ BARE = 2.2, /** From the third blow of a combination on, a guard has to take only so much of each. */ WEARS = .5, COUNTERED = { harder: 1.3, longer: 1.5 };

const lerpTo = (a: number, b: number, t: number) => a + (b - a) * t, isLow = (q: Vehicle) => !q.spec.two;
/** Something else a bullet or a blade can meet. */
export interface Else { met(a: Vec, b: Vec): { t: number; hit(at: Vec, dir: Vec, power: number): void } | null }
export class Fight {
  others: Else | null = null;
  /** Who has hit how often in a row. */
  private tallies = new Map<Puppet, Tally>();
  /** What each of them has taken. */
  private beatings = new Map<Puppet, Beating>();
  beating(q: Puppet) { let t = this.beatings.get(q); if (!t) this.beatings.set(q, t = new Beating()); return t; }
  tally(q: Puppet) { let t = this.tallies.get(q); if (!t) this.tallies.set(q, t = new Tally()); return t; }
  /** Blows that have just landed. */
  blows: { at: Vec; by: number; who: Puppet; damage: number; blocked: boolean; push: number; age: number; /** Only taken hold of. */ grabs?: boolean; /** It sent him flying. */ hurls?: boolean; /** Two blows met half way. */ clash?: boolean; /** Into his own blow. */ counter?: boolean; /** Knocked aside just in time, not only caught on his arms. */ parried?: boolean; /** A blade: into him, or on the other one's blade. */ steel?: 'cuts' | 'rings' }[] = [];
  /** The last hit by the player. */
  last: { who: Puppet; part: number; damage: number; down: boolean; dead: boolean; age: number; /** On his arms. */ blocked?: boolean; /** In the middle of his own blow. */ counter?: boolean } | null = null;
  readonly shots: Shots; private dead = new Map<Puppet, number>(); private calm = new Map<Puppet, number>();
  constructor(private solid: (p: Vec) => boolean, /** The player first. */ public all: Puppet[], private homes: readonly { x: number; way: 1 | -1 }[] = [], /** Those who fight back, by their place among the others. */ private minds: readonly (Sparring | null)[] = []) { this.shots = new Shots(solid); this.flights = new Flights(solid); }
  /** Blades that have left somebody's hand. */ readonly flights: Flights;
  /** Close enough to matter. */
  awake(p: Puppet) { return Math.abs(p.centre(0).x - this.all[0].centre(0).x) < NEAR; }
  /** Standing or lying where it belongs, with nothing left to work out. */
  resting(q: Puppet) { return (this.calm.get(q) ?? 0) > RESTS; }
  /** Before the player's own step: tells him what there is to aim at. */
  look() { const me = this.all[0]; me.brain.foes = this.all.slice(1).filter(q => !q.dead && this.awake(q)).map(q => q.centre(3));
    const seen = (q: Puppet, hostile: boolean): Rival => ({ x: q.state === 'up' ? q.brain.x : q.centre(0).x, head: q.centre(4), chest: q.centre(3), belly: q.centre(2), shin: q.centre(6), hostile, tool: q.brain.blade?.name, reach: q.brain.fists.tool?.reach ?? 0, coming: q.brain.fists.due !== null ? q.brain.fists.blow! : q.brain.fists.alarm === 3 ? q.brain.fists.opens! : undefined, down: q.state !== 'up', guarded: q.brain.fists.guards, gathers: q.brain.fists.gathers || q.brain.hurl.gathers, throwing: q.brain.hurl.gathers, flies: !!q.flung?.up, ahead: q.flung && q.flung.t < CATCH ? q.soon(SOON) : undefined }); let best: Puppet | null = null, least = Math.max(4, me.brain.sight), n = -1; const x = me.centre(0).x, f = me.brain.facing;
    this.all.forEach((q, i) => { if (!i || q.dead || !this.awake(q)) return; const u = q.centre(0).x - x, away = Math.abs(u) + (u * f < 0 ? .8 : 0) + (q.state === 'up' ? 0 : .5) + (this.minds[i - 1] || me.brain.sight < 4 ? 0 : 99) /* stepping back from somebody, he does not take his eyes off him for a dummy */, d = q.flung && q.flung.t < CATCH ? away * .35 : away; if (d < least) { least = d; best = q; n = i - 1; } if (this.minds[i - 1]) q.brain.rival = me.dead ? null : seen(me, true); });
    me.brain.rival = best && seen(best, !!this.minds[n]);
    // Who could be caught with the hook, and whose hook is on its way to whom.
    let prey: Puppet | null = null, far = 8, k = -1; this.all.forEach((q, i) => { if (!i) return; const b = q.brain; b.prey = b.incoming = null; if (q.dead || !this.awake(q)) return; const u = q.centre(0).x - x, d = Math.abs(u) + (u * f < 0 ? 4 : 0); if (q.state === 'up' && d < far) { far = d; prey = q; k = i - 1; } if (!me.dead && me.state === 'up') b.prey = { at: me.centre(3), hostile: !!this.minds[i - 1] }; });
    const it = prey as Puppet | null; me.brain.prey = it && { at: it.centre(3), hostile: !!this.minds[k] }; me.brain.incoming = null; for (const q of this.all.slice(1)) if (q.brain.hook.lands !== null) me.brain.incoming = q.brain.hook.lands; if (it) it.brain.incoming = me.brain.hook.lands;
    this.all.forEach((q, i) => { const t = q.state === 'up' && !q.dead ? this.flights.coming(i, q.centre(3).x) : null; if (t !== null && (!i || this.awake(q)) && (q.brain.incoming === null || t < q.brain.incoming)) q.brain.incoming = t; q.brain.within = this.flights.near(i, q.centre(0))?.blade ?? null; }); }
  /** After the player's own step: the others, and the bullets. */
  step(dt: number) {
    const [me, ...others] = this.all; if (this.last) this.last.age += dt;
    for (const [n, q] of others.entries()) {
      if (!this.awake(q)) continue;
      for (const b of me.blasts) if (b.age <= dt) this.calm.delete(q);
      me.meets(q); if (q.brain.incoming !== null) this.calm.delete(q);
      const mind = !q.dead && q.state === 'up' ? this.minds[n] : null, busy = mind?.cares(q.brain); if (busy) { this.calm.delete(q); mind!.step(dt, q.brain, me.brain.fists.due, q.health); }
      if (!this.resting(q)) { q.step(dt); this.calm.set(q, q.still && !q.aches && (q.dead || !q.brain.input.move) ? (this.calm.get(q) ?? 0) + dt : 0); }
      for (const b of me.blasts) if (b.age <= dt) { const had = q.health, dead = q.dead; q.blast(b.at, b.size); const damage = Math.round(had - q.health); if (damage > 0 && !dead && !(this.last && this.last.age < .01 && this.last.damage > damage)) this.last = { who: q, part: -1, damage, down: q.state === 'down', dead: q.dead, age: 0 }; }
      if (!q.dead) { this.dead.delete(q); const home = this.homes[n]; if (home && !busy && q.brain.fists.engaged) q.brain.input.move = 0; else if (home && !busy && q.state === 'up' && q.brain.grounded) this.goHome(q, home); continue; }
      const t = (this.dead.get(q) ?? 0) + dt; this.dead.set(q, t); if (t > BACK) { this.dead.delete(q); this.calm.delete(q); q.mend(); }
    }
    this.strikes(dt); this.flies(dt); this.runsOver(); this.catches(dt); this.snares(dt); this.rams(); this.keepApart(dt);
    this.all.forEach((q, i) => { if (i && !this.awake(q)) return; const s = q.brain.gun.fired; if (!s || q.state !== 'up') return; this.shots.add(s, i); if (s.rocket) this.rear(i, s.from, s.dir, s.behind); });
    this.shots.step(dt, (a, b, by, rocket) => {
      let first: Met | null = null; { const m = !by && this.others?.met(a, b); if (m) first = { t: m.t, then: (at, dir, power) => m.hit(at, dir, power ?? 1) }; } if (rocket) { for (const m of [...me.brain.mounts, ...me.brain.rides]) { const t = m.met(a, b); if (t !== null && (!first || t < (first as Met).t)) first = { t, then: () => {} }; } }
      this.all.forEach((q, i) => { if (i === by || !this.awake(q)) return; const m = q.between(a, b); if (m && (!first || m.t < first.t)) first = { t: m.t, then: (at, dir, power) => { this.calm.delete(q); const damage = q.shot(m.part, at, dir, power); if (!by && damage) { const same = this.last && this.last.who === q && this.last.age < .06 ? this.last.damage : 0; /* pellets of one shot */ this.last = { who: q, part: m.part, damage: damage + same, down: q.state === 'down', dead: q.dead, age: 0 }; } } }; });
      return first;
    });
    for (const { at, size } of this.shots.booms) me.booms.push({ at, size }); // his next step sets it off, for everybody
  }
  /** Blades on their way: whoever is in it dodges, knocks it aside, or has it in him from then on. */
  private flies(dt: number) {
    this.flights.knocks = []; this.all.forEach((q, i) => { const { brain: b } = q; if (i && !this.awake(q)) return; if (b.hurl.thrown && q.state === 'up') { this.flights.add(b.hurl.thrown, i); b.hurl.thrown = null; } if (b.takes && q.state === 'up') { const f = this.flights.near(i, q.centre(0)); b.takes = false; if (f) { const out = this.all.find(p => p !== q && this.planted.get(f) === p); if (out && !out.dead) { this.calm.delete(out); out.pierced(3, f.at, { x: b.facing * -1, y: .1 }, Math.min(5, out.health - 1), 12); } this.flights.take(f); this.planted.delete(f); b.away.delete(f.blade); b.take(f.blade); } } });
    const back = this.flights.step(dt, (a, c, f) => {
      let best: { q: Puppet; part: number; t: number } | null = null; for (const [i, q] of this.all.entries()) if (i !== f.by && (!f.by || !i) && this.awake(q)) { const m = q.between(a, c); if (m && (!best || m.t < best.t)) best = { q, ...m }; } { const m = !f.by && this.others?.met(a, c); if (m && (!best || m.t < (best as { t: number }).t)) return { t: m.t, then: at => { const v = Math.hypot(f.vel.x, f.vel.y) || 1; m.hit(at, { x: f.vel.x / v, y: f.vel.y / v }, 2 + 7 * f.power); return 'bounces'; } }; } if (!best) return null; const { q, part: met, t } = best;
      return { t, then: at => {
        const { fists } = q.brain, way = Math.sign(f.vel.x) || 1, v = Math.hypot(f.vel.x, f.vel.y) || 1, dir = { x: f.vel.x / v, y: f.vel.y / v }, faces = q.brain.facing !== way, blow = (o: { damage: number; blocked?: boolean; parried?: boolean; steel?: 'cuts' | 'rings' }) => { this.blows.push({ at, by: f.by, who: q, push: 40 + 70 * f.power, age: 0, blocked: false, ...o }); if (!f.by) this.last = { who: q, part, damage: o.damage, down: q.state === 'down', dead: q.dead, age: 0, blocked: !!o.blocked }; }; let part = met; this.calm.delete(q);
        if (q.state === 'up' && !q.dead) { if (fists.slipsThrown || q.risen) { fists.evade(); fists.spirit.gain('dodge'); return 'past'; } if (faces && fists.wardsThrown) { fists.evade(); fists.spirit.gain('parry'); blow({ damage: 0, blocked: true, parried: true, steel: 'rings' }); return 'bounces'; } }
        if (f.power < BITES) { const damage = q.struckBy(part, at, dir, 16, 3, false); blow({ damage }); return 'bounces'; }
        const guards = q.state === 'up' && fists.guards && faces; if (guards && f.power < 1 && part <= 4) part = 9; /* his arm is in the way */ const k = (f.power - BITES) / (1 - BITES), hurts = f.power >= 1 || f.power >= DEEP && part === 4 ? 999 : (30 + 45 * k) * (part === 4 ? 1.5 : part < 4 ? 1 : .7);
        const damage = q.pierced(part, at, dir, hurts, 60 + 60 * f.power); blow({ damage, steel: 'cuts' }); if (damage) { this.all[f.by].brain.fists.spirit.gain('hit', Math.min(damage, 30)); this.tally(q).end(); } this.planted.set(f, q);
        let holds: (() => { at: Vec; turn: number } | null) | null = null; const a = Math.atan2(dir.y, dir.x), d = f.blade.long - .13, hand = { x: at.x - dir.x * d, y: at.y - dir.y * d }; return () => (holds ??= q.keeps(part, hand, a))();
      } };
    });
    for (const f of back) { this.planted.delete(f); this.all[f.by]?.brain.away.delete(f.blade); }
  }
  /** Whom they are in. */ private planted = new Map<Flying, Puppet>();
  /** Fists and feet: what the limb really touches on its way is what it hits. */
  private tips = new Map<Puppet, Vec>(); /** The fastest fist or foot has been in this blow. */ private pace = new Map<Puppet, number>();
  /** Who is being thrown, and by whom. */
  private holds: { by: Puppet; q: Puppet }[] = [];
  private throws() {
    this.holds = this.holds.filter(({ by, q }) => {
      const { fists } = by.brain; if (by.state === 'up' && fists.blow?.grabs && fists.doing === 'hold' && fists.part < LETS_GO) { this.calm.delete(q); if (fists.holding) { const s = by.pose().shoulders, f = by.brain.facing; q.hoist(fists.holding, fists.part < CARRIED ? { x: (s[0].x + s[1].x) / 2 - f * .1, y: (s[0].y + s[1].y) / 2 + .15 } : null); fists.gripped = q.centre(0); } return true; }
      return false; // he flies on as he was going
    });
  }
  /** Whom each of them has in the middle of a series: he stays where he is until the last blow. */
  private pinned = new Map<Puppet, Puppet>();
  /** What the foot of a flip kick has brushed on its way up. */
  private brushed = new Map<Puppet, { of: Blow; m: { part: number; t: number } }>();
  /** A flip kick is meant for the head: only when it has gone past that without touching it does it count where it touched him first. */
  private heel(me: Puppet, q: Puppet, from: Vec, to: Vec) {
    const of = me.brain.fists.blow!, c = q.centre(4), w = { x: to.x - from.x, y: to.y - from.y }, k = clamp(((c.x - from.x) * w.x + (c.y - from.y) * w.y) / (w.x * w.x + w.y * w.y || 1), 0, 1), head = to.y < c.y - .2 ? null /* the foot itself is to be up there, not only his shin */ : q.between(from, to, true, true) ?? (Math.hypot(from.x + w.x * k - c.x, from.y + w.y * k - c.y) < THICK * (me.brain.fists.unleashed ? 2 : of.series ? 1.3 : 1) ? { part: 4, t: k } : null); if (head) { this.brushed.delete(me); return head; }
    if (this.brushed.get(me)?.of !== of || me.brain.fists.doing === 'strike' && me.brain.fists.part < .1) this.brushed.delete(me); const body = q.between(from, to, true); if (body && body.part < 4 && !this.brushed.has(me)) this.brushed.set(me, { of, m: body });
    if (to.y < q.centre(4).y + .6 && me.brain.fists.doing !== 'hold') return null; const m = this.brushed.get(me)?.m ?? null; this.brushed.delete(me); return m;
  }
  private strikes(dt: number) {
    for (const [me, q] of this.pinned) { const { fists } = me.brain; if (me.state === 'up' && q.state === 'up' && fists.blow?.series && !fists.missed && (fists.series || !fists.met && fists.doing !== 'recover')) q.brain.pin(); else this.pinned.delete(me); }
    this.throws(); for (const [q, t] of this.tallies) t.step(dt, this.all.some(p => p !== q && p.flung?.up)); for (const [q, t] of this.beatings) { t.step(dt); if (!this.all.includes(q)) this.beatings.delete(q); } for (const q of this.tallies.keys()) if (!this.all.includes(q)) this.tallies.delete(q);
    for (const b of this.blows) b.age += dt; this.blows = this.blows.filter(b => b.age < .25);
    this.all.forEach((me, by) => {
      const { fists } = me.brain, f = me.brain.facing, { blow: spec, side } = fists; if (spec && !fists.met && !fists.missed && (fists.doing === 'wind' || fists.doing === 'strike') && me.state === 'up' && this.awake(me) && this.all.some(q => q !== me && (!by || q === this.all[0]) && this.yields(me, q, spec))) return; if (!spec || !fists.live || me.state !== 'up' || !this.awake(me)) { this.tips.delete(me); this.pace.delete(me); return; } if (this.all.some(q => q !== me && (!by || q === this.all[0]) && this.evades(me, q, spec))) return; if (this.all.some(q => q !== me && (!by || q === this.all[0]) && this.clashes(me, q, spec))) { this.tips.delete(me); this.pace.delete(me); return; } const steel = spec.cut && !spec.cut.haft ? me.blade() : null, last = this.tips.get(me), { from: root, to: tip, v: now } = steel ? { ...steel, v: last ? Math.hypot(steel.to.x - last.x, steel.to.y - last.y) / dt : 0 } : me.limb(spec.leg, side, spec.knee), v = Math.max(now, this.pace.get(me) ?? 0), long = Math.hypot(tip.x - root.x, tip.y - root.y) || 1; if ((spec.charges || spec.series && spec.leg && !spec.flips) && (tip.x - me.centre(0).x) * f < (spec.leg ? .45 : .3)) return; /* still coming from behind him */ const to = steel ? { ...tip } : { x: tip.x + (tip.x - root.x) / long * BULK, y: tip.y + (tip.y - root.y) / long * BULK }, from = spec.path === 'rising' ? { x: root.x + (to.x - root.x) * .4, y: root.y + (to.y - root.y) * .4 } : root;
      // An uppercut: also the way the fist itself went since the last step, and once it is up, the whole arm.
      this.pace.set(me, v); const was = this.tips.get(me); this.tips.set(me, to); const lines: Vec[] = steel ? [from, steel.hand, ...(was ? [was] : [])] /* the blade, and the way its point has gone */ : spec.path === 'rising' ? [from, ...(was ? [was] : []), ...(fists.doing === 'hold' ? [root] : [])] : spec.series && spec.leg && !spec.flips ? [from, me.centre(0)] /* however close he is */ : [from];
      let best: { q: Puppet; part: number; t: number; from: Vec } | null = null; for (const from of lines) for (const q of this.all) if (q !== me && this.awake(q) && (!by || q === this.all[0])) { const m = spec.flips ? this.heel(me, q, from, to) : q.between(from, to, true); if (m && (spec.path !== 'rising' || m.part === 4 || fists.doing === 'hold') /* on its way up only the chin counts */ && (!best || m.t < best.t)) best = { q, from, ...m }; } if (!best) return;
      if (spec.flips && best.part > 4) return; if (spec.series && spec.aim === 'shin' && best.q.state === 'up' && best.part <= 4) best.part = 6; if (spec.knee && best.q.state === 'up') best.part = Math.min(best.part, 1); /* up there it is the belly, whatever it brushed on the way */ else if (spec.leg && spec.path === 'straight' && spec.aim !== 'shin' && best.q.state === 'up' && best.part % 5 < 3 && best.part > 4) best.part = 0; /* so with a kick that goes up past his thigh */ if (best.q.brain.fists.slips(spec)) { this.beating(best.q).over(); best.q.brain.fists.counter = .8; fists.missed = true; return; }
      if (best.part === 3 && spec.leg && spec.hurls && !spec.series && spec.aim === 'head' && to.y > best.q.centre(4).y - .3) best.part = 4; /* the chest was only on its way */ if (spec.grabs) { const { q } = best; if (q.state !== 'up' || !q.brain.upright) return; if (q.brain.fists.steady || q.risen) { fists.missed = true; return; } if (q.brain.fists.guards && (q.brain.facing !== f || q.brain.input.guard)) { /* his arms are in the way: no hold on him, but that costs his guard something */ fists.missed = true; const c = q.centre(3), at = { x: c.x - f * .15, y: c.y }; this.calm.delete(q); q.struckBy(3, at, { x: f, y: 0 }, spec.push * .5, 0, true, 1, 1, false, GRABBED); if (q.brain.fists.broken <= 0) this.beating(q).over(); this.blows.push({ at, by, who: q, damage: 0, blocked: true, push: spec.push, age: 0 }); return; } fists.land(); this.calm.delete(q); const damage = q.grabbed(spec.damage * fists.power); this.holds.push({ by: me, q }); this.tally(me).add(damage); this.tally(q).end(); this.blows.push({ at: q.centre(3), by, who: q, damage, blocked: false, push: spec.push, age: 0, grabs: true }); if (!by) this.last = { who: q, part: 3, damage, down: true, dead: q.dead, age: 0, blocked: false }; return; }
      const { q, part, t, from: o } = best, at = { x: o.x + (to.x - o.x) * t, y: o.y + (to.y - o.y) * t }, power = fists.power * clamp(v / spec.speed, .5, 1.15), risen = q.risen, blocked = risen || q.state === 'up' && q.brain.fists.guards && (q.brain.facing !== f || q.brain.input.guard /* he turns to it */); /* high or low: for the legs he lifts his shin */
      const a = Math.atan2(spec.lifts, 1), dir = { x: Math.cos(a) * f, y: Math.sin(a) }, push = spec.push * power; fists.touch(at); this.calm.delete(q); me.jarred(spec.leg, side, { x: -dir.x * push * .12, y: -dir.y * push * .12 });
      const up = !!q.flung?.up, lies = q.lies; if (blocked && fists.full && !risen) q.brain.fists.shield = 0; /* no guard holds that */ const mine = this.tally(me), counter = !blocked && q.state === 'up' && !!spec.damage && q.brain.fists.open, beat = this.beating(q), hard = !blocked && !!spec.damage && q.state === 'up'; const ends = !!fists.ends, stays = q.state === 'up' && fists.stays(blocked ? 0 : Math.round(spec.damage * power * mine.worth(false, ends) / q.brain.heavy ** .5)) && (fists.chain.length > 1 || q.brain.fists.caught); if (fists.renewed) { fists.renewed = false; beat.next(); } if (hard) beat.add(!!spec.series || !!spec.hurls, ends); const damage = q.struckBy(part, at, dir, fists.series || fists.flows ? push * .55 : push /* the rest of the series still has to find him */, spec.damage * power * (up ? SOFTER : 1) * (counter ? COUNTERED.harder : 1) * (blocked && steel && !q.brain.fists.tool ? BARE : 1) * (blocked && fists.row > 2 && !fists.chunk ? WEARS : 1), blocked, spec.drives, mine.worth(!!spec.series, ends), !!steel, fists.chunk, { series: fists.series, hard: fists.chunk > 0, falls: beat.spent && !stays && !fists.series && (steel ? ends : spec.push > POWERFUL && (ends || !fists.flows)) }); if (spec.damage) { if (blocked && !risen) q.brain.fists.spirit.gain('block'); else if (damage) { q.brain.fists.spirit.gain('hurt', damage); if (!fists.unleashed) fists.spirit.gain('hit', damage); } } if (blocked && q.brain.fists.broken <= 0) beat.over(); if (counter) q.brain.fists.daze(COUNTERED.longer); if (blocked && q.brain.fists.broken > 0) me.brain.fists.fresh(); if (!blocked && spec.damage && damage) { mine.add(damage); this.tally(q).end(); if (q.state === 'up' && !q.brain.fists.steady) { this.caught.set(q, { by: me, t: 0 }); q.brain.fists.caught = fists.landed = true; } }
      if (fists.series && q.state === 'up') this.pinned.set(me, q);
      if (q.state === 'up' && q.brain.ramming) q.brain.rebuff(1.5); // it meets his dash, and ends it
      if (q.state === 'up' && !q.brain.grounded && !blocked) q.brain.bump(0, f * KNOCKED * clamp(push / 60, .6, 1.4)); // out of his jump, back the way he came
      const floors = !stays && !!spec.flips && part === 4 && !blocked && !lies && !up && (!beat.spent || fists.unleashed) /* the heel of a backflip, right on the head */, hurls = floors || !stays && (!!spec.hurls && mine.hits > 1 || fists.big) && !blocked && !lies && (up || beat.spent || fists.unleashed && !fists.series), go = floors ? FLOORED : hurls ? spec.hurls ?? COUNTERS : JUGGLES, k = clamp(power, .8, 1.1); if (floors || (hurls || up) && !q.brain.fists.steady) q.fling({ x: go.x * f * k, y: go.y * k }, hurls ? -f * (spec.steep ? 4 : 2.5) : -f); if (q.state === 'down') beat.over(); if (spec.sweeps && !blocked) q.swept(); if (!me.brain.grounded) me.brain.bump(0, me.brain.vx * .2); this.blows.push({ at, by, who: q, damage, blocked, push, age: 0, hurls, counter, steel: steel ? blocked && q.brain.fists.tool ? 'rings' : 'cuts' : undefined }); if (!by && spec.damage) this.last = { who: q, part, damage, counter, down: q.state === 'down', dead: q.dead, age: 0, blocked };
    });
  }
  /** Both strike at the same moment: the two blows meet between them, neither does any harm, and both are knocked back. High ones meet high ones, low ones low ones. A kick wins against a punch, wherever it goes, and a charged blow against one that is not. */
  private clashes(me: Puppet, q: Puppet, spec: Blow) {
    const a = me.brain, b = q.brain, his = b.fists.blow, d = (q.centre(0).x - me.centre(0).x) * a.facing, meets = (s: Blow) => !s.grabs && !s.flips && !!s.damage; if (!his || q.state !== 'up' || b.facing === a.facing || !meets(spec) || !meets(his) || a.fists.rank === b.fists.rank && (spec.aim === 'shin') !== (his.aim === 'shin') || b.fists.missed) return false;
    const due = b.fists.due; if (d < .2 || Math.abs(q.centre(0).y - me.centre(0).y) > .7) return false;
    const of = (p: Puppet, s: Blow) => s.cut && p.blade()?.to || p.limb(s.leg, p.brain.fists.side).to, one = of(me, spec), two = of(q, his), close = a.fists.doing === 'strike' && due !== null && due <= CLASHES.within && d <= Math.min(spec.from, his.from) + CLASHES.reach; if (!close && (b.fists.met || b.fists.doing !== 'strike' && b.fists.doing !== 'hold')) return false; if (!close && (two.x - one.x) * a.facing > CLASHES.gap) return false; /* further away, only when fists or feet really meet */
    if (a.fists.rank !== b.fists.rank) { const wins = a.fists.rank > b.fists.rank; (wins ? b : a).fists.missed = true; return !wins; } // one he gathered for goes through one he did not; and a leg is stronger than an arm: the punch is worth nothing, the kick goes on
    const at = { x: (me.centre(3).x + q.centre(3).x) / 2, y: (one.y + two.y) / 2 }, push = Math.min(150, (spec.push + his.push) * .8), k = clamp(push / 100, .6, 1.3);
    const kicks = spec.leg && his.leg; // foot against foot: that throws them apart
    for (const [p, s, side] of [[me, spec, a.fists.side], [q, his, b.fists.side]] as const) { const f = p.brain.facing; this.calm.delete(p); p.brain.fists.clash(); p.jarred(s.leg, side, { x: -f * 5 * k, y: 1.5 }); if (kicks) p.brain.repel(-f * CLASHES.slide * clamp(k, .8, 1.15)); else p.brain.drive(-f * CLASHES.back * k); }
    this.blows.push({ at, by: this.all.indexOf(me), who: q, damage: 0, blocked: false, push, age: 0, clash: true, steel: spec.cut && his.cut ? 'rings' : undefined }); return true;
  }
  /** Whoever is on his way round with a backflip kick is not stopped by anything: whatever the other one does goes past him, and the heel finds him in the middle of it. */
  private yields(me: Puppet, q: Puppet, spec: Blow) {
    const { fists } = q.brain, { doing } = fists, d = (q.centre(0).x - me.centre(0).x) * me.brain.facing; if (spec.flips || q.state !== 'up' || !fists.blow?.flips || doing === 'recover' || q.brain.facing === me.brain.facing || d < -.2 || d > 2.2) return false;
    const mine = me.brain.fists; mine.series ? mine.spoil() : mine.clash(); mine.unbalance(BEATEN, .4); this.calm.delete(me); me.brain.vx = 0; me.brain.drive(-me.brain.facing * clamp(6 * (ROUNDS - d), 0, 4.5)); return true; // he breaks off, at arm's length, and cannot cover himself in time
  }
  /** He was quicker: the blow goes past him. In under it he comes up behind whoever struck, who stumbles after his own blow. */
  private evades(me: Puppet, q: Puppet, spec: Blow) {
    const { fists } = q.brain, d = (q.centre(0).x - me.centre(0).x) * me.brain.facing; if (q.state !== 'up' || d < 0 || d > 1.7 || q.brain.facing === me.brain.facing && fists.doing === 'parry' || !(fists.doing === 'dodge' && fists.slips(spec) || fists.parries(spec))) return false; this.beating(q).over();
    if (fists.doing === 'parry') {
      if (d > spec.from + PARRIED.reach) return false; const mine = me.brain.fists, f = me.brain.facing; if (mine.doing === 'strike' && mine.part < .5) return true; // not there yet
      const { to: at } = me.limb(spec.leg, mine.side); mine.missed = true; mine.subside(); fists.evade(); fists.spirit.gain('parry'); this.calm.delete(me); me.jarred(spec.leg, mine.side, { x: -f * PARRIED.knock * .5, y: (fists.high ? 1 : -1) * PARRIED.knock }); me.brain.drive(-f * 1.6); mine.unbalance(PARRIED.open); this.tally(me).end();
      this.blows.push({ at, by: this.all.indexOf(me), who: q, damage: 0, blocked: true, parried: true, push: spec.push, age: 0 }); return true;
    }
    const more = me.brain.fists.series; me.brain.fists.missed = true; fists.evade(); fists.spirit.gain('dodge'); if (more) me.brain.fists.spoil(); /* and with it the rest of his series */ if (fists.slip === 'in' && q.brain.facing !== me.brain.facing && q.brain.slipPast(me.brain.x)) me.brain.fists.unbalance(STUMBLES, .5); return true;
  }
  /** Who is caught in whose combination: from the first blow that got through until the last move is over, or until he is away from it. When nothing follows that first one soon, he is free again. */
  private caught = new Map<Puppet, { by: Puppet; t: number }>();
  private catches(dt: number) {
    for (const [q, on] of this.caught) { const { fists } = q.brain, { by } = on, his = by.brain.fists; on.t += dt; const goes = his.busy && his.doing !== 'recover' && his.doing !== 'charge' && !his.met; if (on.t > FOLLOWS && !goes && !his.grips && (his.row < 2 || his.doing === 'charge') || !fists.caught || q.state !== 'up' || by.state !== 'up' || !his.row && !his.grips || Math.abs(q.centre(0).x - by.centre(0).x) > (his.grips || his.links ? REACHES : HOLDS) || !this.all.includes(by)) { fists.caught = false; this.caught.delete(q); } }
  }
  /** Who drags whom in on the hook of `owner`. */
  private drags: { by: Puppet; who: Puppet; owner: Puppet; t: number; from: number }[] = [];
  /** The hook has caught somebody: he is dragged in and comes off his balance. Off his guard it only bounces. And if he knocks it aside in that very moment, he has the line, and it is the other way round. */
  private snares(dt: number) {
    for (const me of this.all) {
      const { hook } = me.brain; if (!hook.holds || this.drags.some(d => d.owner === me)) continue; if (this.drags.some(d => d.who === me || d.by === me)) { hook.back(); continue; } const away = (q: Puppet) => Math.hypot(q.centre(3).x - hook.head.x, q.centre(3).y - hook.head.y);
      const q = (me === this.all[0] ? this.all.slice(1).filter(q => this.awake(q)) : [this.all[0]]).sort((a, b) => away(a) - away(b))[0]; if (!q || q.state !== 'up' || !q.brain.upright || me.state !== 'up' || !me.brain.upright || away(q) > .7) { hook.back(); continue; }
      const { fists } = q.brain, facing = (me.brain.x - q.brain.x) * q.brain.facing > 0; this.calm.delete(q); if (fists.steady) { hook.back(); continue; } if (fists.eludes) { fists.evade(); hook.back(); continue; }
      if (q.brain.unhookable && facing) { this.blows.push({ at: { ...hook.head }, by: this.all.indexOf(me), who: q, damage: 0, blocked: true, push: 45, age: 0 }); hook.back(); continue; } // off his arms
      const turned = fists.wards && facing; if (turned) { fists.evade(); this.blows.push({ at: { ...hook.head }, by: this.all.indexOf(me), who: q, damage: 0, blocked: true, parried: true, push: 60, age: 0 }); }
      const [by, who] = turned ? [q, me] : [me, q]; this.tally(who).end(); if (!q.brain.hook.free) q.brain.hook.back(); this.drags.push({ by, who, owner: me, t: 0, from: Math.abs(me.brain.x - q.brain.x) });
    }
    this.drags = this.drags.filter(on => {
      const { by, who, owner } = on, a = by.brain, b = who.brain, d = Math.abs(a.x - b.x), way = Math.sign(a.x - b.x) || 1; on.t += dt; this.calm.delete(who); this.calm.delete(by);
      const lost = by.state !== 'up' || who.state !== 'up' || !a.upright || !b.upright || !owner.brain.hook.holds, there = d <= DRAGS.to;
      if (lost || there || on.t > 1.2) { a.tug = null; owner.brain.hook.back(); if (who.state === 'up') { b.hauled(0); if (there) { b.fists.unbalance(DRAGS.open, .35); } } return false; }
      b.fists.unbalance(.3, .3); b.hauled(way * Math.min(DRAGS.fast, 3 + DRAGS.gains * on.t)); const c = who.centre(3); a.tug = { to: c, k: clamp((on.from - d) / Math.max(.1, on.from - DRAGS.to), 0, 1) }; owner.brain.hook.head = owner === by ? { x: c.x + way * .1, y: c.y } : { ...a.pose.hands[0] }; return true;
    });
  }
  /** A dash into somebody: it ends there, and he staggers back, open to anything. With his guard up already whoever dashed only bounces back a little, and can strike at once. */
  /** Whoever stands in the way of a vehicle: a slow one pushes him along, a fast one throws him over its front. */
  slowed: { q: Vehicle; dv: number }[] = [];
  private runsOver() {
    this.slowed = []; for (const q of this.all[0].brain.rides) {
      const { v, spec } = q, u = Math.abs(v.x), way = Math.sign(v.x) as 1 | -1; if (u < 1.2 || q.upset) continue;
      this.all.forEach((him, i) => {
        if (him.state !== 'up' || him.brain.ride || !this.awake(him) || !i && !q.driver && (u < 4 || q.alone < 2)) return; // not by the one he has just jumped off
        const c = him.centre(0), d = (c.x - q.at.x) * way; if (d < 0 || d > spec.reach + .12 || c.y - .9 > q.at.y + .7 || c.y + .9 < q.at.y - spec.r) return;
        this.calm.delete(him); const m = spec.mass + 70, share = 70 / (70 + m); if (u < 4) { him.brain.bump(way * (spec.reach + .12 - d), v.x * .9); this.slowed.push({ q, dv: -v.x * share * .1 }); return; }
        const at = { x: c.x - way * .1, y: c.y }, hurts = Math.min(75, (u - 3) * (spec.two ? 2.4 : 3.1)), damage = him.struckBy(isLow(q) ? 2 : 1, at, { x: way, y: .2 }, 60, hurts, false); him.fling({ x: v.x * lerpTo(.75, 1.02, 1 - share), y: 2.2 + u * .16 }, way * Math.min(6, u * .35));
        this.blows.push({ at, by: 0, who: him, damage, blocked: false, push: Math.min(150, 50 + u * 6), age: 0, hurls: true }); if (i) this.last = { who: him, part: 1, damage, down: true, dead: him.dead, age: 0 }; this.slowed.push({ q, dv: -v.x * share * .7 });
      });
    }
  }
  private rams() {
    this.all.forEach((me, by) => {
      if (me.state !== 'up' || !me.brain.ramming) return; const f = me.brain.facing;
      for (const q of this.all) {
        if (q === me || q.dead || q.state !== 'up' || !this.awake(q)) continue; const c = q.centre(3), d = (q.centre(0).x - me.centre(0).x) * f; if (d < 0 || d > TOUCHES || Math.abs(q.centre(0).y - me.centre(0).y) > .8) continue;
        this.calm.delete(q); const at = { x: c.x - f * .1, y: c.y }, held = q.risen || q.brain.fists.guards && (q.brain.facing !== f || q.brain.input.guard); const on = me.brain.fists.linked > 0, topples = !on && !q.risen && q.brain.fists.broken > 0 && q.brain.fists.unsteady > 0; q.struckBy(3, at, { x: f, y: .1 }, held ? SHOVES / 2 : on ? THROUGH.push : SHOVES, 0, held, 0, 1, false, BUMPED, { hard: false, falls: false }); if (topples && q.state === 'up' && !q.brain.fists.steady) { /* his guard has just been broken and he is still stumbling: the only time a dash puts him down */ q.fling({ x: f * 3.4, y: 2.2 }, -f * 1.5); me.brain.rammed(); this.blows.push({ at, by, who: q, damage: 0, blocked: false, push: SHOVES, age: 0 }); return; }
        if (held && q.brain.fists.broken > 0) me.brain.rammed(); /* that was the last of it: he stumbles, and whoever dashed stays close */ else if (held) { me.brain.rebuff(BOUNCES, true); me.lean(-f * .5); } else { me.brain.rammed(); q.brain.fists.unbalance(on ? THROUGH.open : OPEN, on ? .5 : 1); }
        this.blows.push({ at, by, who: q, damage: 0, blocked: held, push: SHOVES, age: 0 }); return;
      }
    });
  }
  /** Nobody walks through anybody: they stop at each other, and at a run he knocks the other one back. */
  private keepApart(dt: number) {
    const [me, ...others] = this.all, a = me.brain; const stands = (q: Puppet) => q.state === 'up' && (q.brain.upright || q.brain.hopping), rises = (q: Puppet) => q.state === 'rising'; if (!stands(me) && !rises(me)) return;
    for (const [n, q] of others.entries()) {
      const b = q.brain; if (!this.awake(q) || !(stands(q) || rises(q) && stands(me))) continue; const d = b.x - a.x, way = Math.sign(d) || 1, near = Math.abs(me.centre(0).y - q.centre(0).y) < .7, real = (q.centre(0).x - me.centre(0).x) * way, fight = !!this.minds[n] || a.fists.engaged || b.fists.engaged, over = (fight ? [a, b].some(q => q.fists.blow?.knee || q.fists.blow?.grabs || q.fists.blow?.series && !q.fists.blow.cut) ? CLOSE : SPACE : APART) + (a.fists.kicks ? 0 : .22 * Math.max(a.ducked, b.ducked)) - Math.min(Math.abs(d), Math.abs(d) < 1.5 ? (b.pose.pelvis.x - a.pose.pelvis.x) * way : 9) /* from hip to hip: he leans into a blow */; if (!near || a.fists.passing || b.fists.passing) continue;
      // Reeling from a blow, a body can swing back further than where he stands: then it meets the other one.
      if (real < APART && Math.abs(d) < 1.5) { const u = (me.going - q.going) * way + clamp((APART - real) * 12, 0, 2.5); if (u > 0) { me.lean(-way * u * .3); q.lean(way * u * .7); } }
      if (over <= 0) continue;
      if (rises(q)) { a.bump(-way * Math.min(over, 2.5 * dt), 0); continue; } if (rises(me)) { b.bump(way * Math.min(over, 2.5 * dt), 0); continue; } // room to get up
      this.calm.delete(q); const u = (a.vx - b.vx) * way, by = Math.min(over, 5 * dt) / 2, v = u > 0 ? (a.vx + b.vx) / 2 : null;
      if (u > RAMS && !a.fists.busy && !b.fists.busy) { const c = q.centre(3); this.last = null; q.struckBy(3, { x: c.x - way * .1, y: c.y }, { x: way, y: .1 }, 22 * u, u, false); a.bump(-way * by, a.vx * .35); a.stun = Math.max(a.stun, .35); this.blows.push({ at: c, by: 0, who: q, damage: 0, blocked: false, push: 22 * u, age: 0 }); continue; }
      a.bump(-way * by, v ?? a.vx); b.bump(way * by, v ?? b.vx);
    }
  }
  /** The gas behind the launcher knocks over whoever stands there. */
  private rear(by: number, from: Vec, dir: Vec, behind: number) {
    const at = { x: from.x - dir.x * (behind + REAR.back), y: from.y - dir.y * (behind + REAR.back) };
    this.all.forEach((q, i) => { if (i === by || !this.awake(q) || Math.hypot(q.centre(1).x - at.x, q.centre(1).y - at.y) > 1.4) return; this.calm.delete(q); q.blast(at, REAR.size); });
  }
  /** How far a shot of the player would go from there, m, up to `far`. */
  reach(from: Vec, dir: Vec, far = 12) {
    const at = (d: number): Vec => ({ x: from.x + dir.x * d, y: from.y + dir.y * d }); let end = far;
    for (let d = 0; d < far; d += .3) if (this.solid(at(d))) { let lo = Math.max(0, d - .3), hi = d; for (let n = 0; n < 6; n++) { const m = (lo + hi) / 2; if (this.solid(at(m))) hi = m; else lo = m; } end = lo; break; }
    if (end > .01) { const to = at(end); let t = 1; for (const q of this.all.slice(1)) { const m = this.awake(q) && q.between(from, to); if (m && m.t < t) t = m.t; } end *= t; }
    return end;
  }
  /** Knocked away it walks back to its place, and turns to where it looked. */
  private goHome(q: Puppet, home: { x: number; way: 1 | -1 }) {
    const { brain: b } = q, d = home.x - b.x; b.input.crouch = q.buckled; if (q.aches) { b.input.move = 0; return; } b.input.move = Math.abs(d) > .5 && b.stun < .2 ? Math.sign(d) * .7 : 0;
    if (!b.input.move && b.facing !== home.way && Math.abs(b.vx) < .2) b.input.move = home.way * .25;
  }
}
