/** Bare hands: guard, punches and kicks. They go over whatever the rest of the body does, and only say where fist and foot should be; what they hit is up to the bodies themselves. */
import { heave } from '../combat/heave';
import { FIST, LEG as HEAVY, reach, settle, snap } from '../combat/ease';
import { ARM, LEG, SIZE } from '../anatomy';
import { clamp, lerp, mix, RAD, rotate, smooth, type Facing, type Vec } from '../math';
import type { Pose } from '../pose';
import { Fighter } from '../combat/fighter';
import type { BladeName } from '../combat/blades';
import type { Blow } from '../combat/style';
import { bend, moved } from './figure';
import { leaned } from './trunk';
import { Wield } from './wield';

/** The one he is up against, by the places to aim for. */
export interface Rival { x: number; head: Vec; chest: Vec; belly: Vec; shin: Vec; /** He is after him. */ hostile: boolean; /** What he has in his hands, and how much further he gets with it, m. */ tool?: BladeName; reach?: number; /** Where the blow he has under way is meant to land, and if it is a foot. */ coming?: { aim: string; leg: boolean }; down: boolean; guarded: boolean; /** He gathers strength for a big one. */ gathers?: boolean; /** He has something drawn back to throw. */ throwing?: boolean; /** Sent flying: still in the air. */ flies?: boolean; /** And where he will be a moment from now: there one can dash after him. */ ahead?: number }
/** A beginner needs this many times as long for a blow, a master the second; and what is behind it, the same way. */
const SLOW = [1.35, .8], FORCE = [.75, 1.15];
/** Where the hands are held, from the shoulders: ready, and close before the face; the one in front first. */
/** How fast an arm swings in a kick, whole swings a second. */
const SWINGS = 8;
/** Against a low kick: from that near the shin comes up, m, so quickly, and down again, s, there, from the hip ahead and above the ground, m. */
const CHECKS = { far: 2, up: .07, down: .14, stays: .12, at: { x: .2, y: .36 } };
const GUARD: Vec[] = [{ x: .32, y: .06 }, { x: .2, y: .03 }], CLOSE: Vec[] = [{ x: .25, y: .19 }, { x: .2, y: .1 }];

export class Fists extends Fighter {
  /** The blade he fights with, if he has one. */
  readonly wield = new Wield(); get tool() { return this.wield.held; }

  /** Hands up, and close before his face, 0 to 1. */
  up = 0; close = 0;
  /** The hand or leg he does it with, where that was when it began and where it goes, from its root; and what is behind it. */
  side: 0 | 1 = 0; power = 1; private from: Vec = { x: 0, y: 0 }; private to: Vec = { x: 1, y: 0 };
  /** A blow has just left. */
  /** Where the hips of the one he has picked up are to be. */
  holding: Vec | null = null; /** Where they really are: there his hands have him. */ gripped: Vec | null = null;
  swung = false; private lead: 0 | 1 = 0; /** The leg that kicked last, and how long ago: the next kick is the other one's. */ private kicked: 0 | 1 = 0; private ago = 9;
  /** Where it landed: there it stops, instead of going through him. */
  private spot: Vec | null = null;
  touch(at: Vec) { this.spot = at; this.land(); }
  /** His shin is up against a low one, 0 to 1, and how long it stays there after the last sign of one, s. */
  checks = 0; private wary = 0;
  /** One leg is off the ground. */
  get kicks() { return !!this.blow?.leg; }
  /** Whatever comes from the front meets his arms. */
  get guards() { return this.close > .55 && this.doing === 'guard'; }
  /** Something else has the body: the hands come down. */
  rest(dt: number) { this.stop(); this.breathe(dt); this.swung = false; this.up = Math.max(0, this.up - dt / .15); this.close = 0; }
  /** After the rest of the body has found its pose. `stands`: with the ground under him. */
  pose(dt: number, p: Pose, o: { skill: number; heavy: number; guard: boolean; arms: readonly boolean[]; lead: 0 | 1; low: boolean; into: boolean; high: boolean; stands: boolean; rival: Rival | null; floor(x: number): number }): Pose {
    const f = p.facing, was = this.doing, had = this.move; this.guard = o.guard; this.low = o.low && o.stands; this.into = o.into; this.up_ = o.high; this.air = !o.stands; this.pace = Math.max(this.blow?.series ? 1.07 : 0, lerp(SLOW[0], SLOW[1], o.skill)) * o.heavy ** .25; /* a series is as quick as arms and legs can follow already */ if (!this.busy && this.up < .1) this.lead = o.lead;
    this.flying = !!o.rival?.flies; this.step(dt); this.ago += dt; this.swung = this.doing === 'strike' && was !== 'strike';
    if (this.doing === 'wind' && (was !== 'wind' || had !== this.move)) {
      const b = this.blow!, more = !!b.charges; let side = b.leg && (more || b.same) ? this.side : (b.leg ? b.front ? this.ago < 2.5 ? 1 - this.kicked : o.lead : 1 - o.lead : b.front ? this.lead : 1 - this.lead) as 0 | 1; if (!b.leg && !o.arms[side]) side = (1 - side) as 0 | 1; if (!b.leg && !o.arms[side]) { this.stop(); return p; }
      const root = b.leg ? p.hips[side] : p.shoulders[side], end = b.leg ? p.ankles[side] : this.last?.[side] ?? p.hands[side]; const o_ = 1 - side, h_ = this.last?.[o_] ?? p.hands[o_]; this.foot = (more || b.series) && b.leg && this.feet ? { x: this.feet[side].x - p.pelvis.x, y: this.feet[side].y - p.pelvis.y } : null; this.other = (more || b.series) && !b.leg ? { x: (h_.x - p.shoulders[o_].x) * f, y: h_.y - p.shoulders[o_].y } : null; this.side = side; if (more) this.coil = 1; if (b.leg) { this.kicked = side; this.ago = 0; } this.from = { x: (end.x - root.x) * f, y: end.y - root.y }; this.power = lerp(FORCE[0], FORCE[1], o.skill) * this.strong; this.spot = null;
    }
    if (this.blow?.flips) return p; // the whole body does that one
    this.up = clamp(this.up + (this.broken > 0 && !this.busy ? -dt / .15 : this.engaged ? dt / lerp(.2, .1, o.skill) : -dt / .35), 0, 1); this.close = clamp(this.close + (this.doing === 'guard' ? dt / lerp(.16, .08, o.skill) : -dt / .1), 0, 1);
    if (!this.up) { this.last = this.feet = null; this.wield.fight(dt, { cut: null, move: null, stage: null, u: 0, close: 0, parry: 0, high: false, at: null, sways: 0, load: 0 }); return p; }
    const { blow: s, side, doing, part } = this, k = smooth(this.up), c = smooth(this.close), after = doing === 'hold' || doing === 'recover';
    const e = s?.leg ? HEAVY : FIST, cocks = !s ? 0 : doing === 'wind' ? settle(part, e.gather) : 1, goes = !s ? 0 : doing === 'recover' ? 1 : after || doing === 'strike' ? reach(e, after, part) : 0, back = doing === 'recover' ? snap(part, e.home) : 0; // drawn back, on its way, and coming home
    const there = goes * (1 - back), wound = cocks * (1 - goes), big = !!s?.charges, load = this.load, kept = (this.coil = big ? 1 : clamp(this.coil - dt / .09, 0, 1)) * +!big * +!!s?.series, shakes = this.gathers ? load * Math.sin(this.t * 74) : 0;
    // Trunk: behind the fist, away from the foot; chin down behind the hands.
    const swings = s?.grabs && doing === 'hold' ? part : doing === 'recover' && s?.grabs ? 1 : 0;
    const heaves = heave(swings); if (!s?.grabs || doing !== 'hold') this.holding = this.gripped = null;
    const bends = !s ? 0 : kept * (s.leg ? .24 : -.16) + ( s.grabs ? (swings ? heaves.lean : .15 * goes) * (1 - back) : big ? (s.leg ? .24 : -.16) * wound * (.7 + .3 * load) + (s.leg ? -.42 : .34) * there + .012 * shakes : s.knee ? -.12 * there : s.sweeps ? -.1 * there : s.leg ? -(s.aim === 'head' ? .5 : s.aim === 'shin' ? .3 : s.leaps ? .4 : .3) * Math.max(cocks * .5, goes) * (1 - back) : s.path === 'rising' ? (s.leaps ? .5 : .34) * wound + (s.leaps ? .34 : -.06) * there : !s.front || s.both || s.path === 'round' ? .2 * there : .1 * there);
    this.stood = o.stands; this.ahead += clamp(this.lead - this.ahead, -7 * dt, 7 * dt);
    this.sway(dt, s, wound, there);
    let q = leaned(p, k * (.07 + .1 * c) + bends, k * (.06 + .16 * c) + (s?.grabs && swings && bends < 0 ? bends * .5 : 0));
    if (s?.grabs && swings && o.stands) { // down and in under him, up out of the legs, over
      const w = 1 - back; q = moved(q, f * heaves.hips * w, -heaves.sink * w);
      for (const i of [0, 1]) { const a = p.ankles[i], up = Math.max(0, -heaves.lean - .3) * .5 * w; [q.knees[i], q.ankles[i]] = bend(q.hips[i], { x: a.x + f * up * .06, y: a.y + up * .12 }, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = p.soles[i] - up; }
      if (doing === 'hold') this.holding = { x: p.pelvis.x + f * heaves.at.x, y: Math.min(p.ankles[0].y, p.ankles[1].y) - SIZE.foot.height + heaves.at.y };
    }
    this.reel = clamp(this.reel + (this.unsteady > .3 && doing === 'hurt' ? dt / .12 : -dt / .3), 0, 1); const reels = this.sways * (1 - smooth(this.fold)) * smooth(this.reel) * lerp(.6, 1, clamp(this.unsteady / 1.2, 0, 1)), wobble = Math.sin(this.unsteady * 11) * reels; if (reels) q = leaned(q, -.46 * reels + .12 * wobble, -.1 * reels); // over backwards, and catching himself
    // A punch to the body: down into the knees with it.
    if (s?.digs) { const w = Math.max(wound * .8, there) * (1 - back); q = leaned(q, .2 * w, 0); if (o.stands) q = moved(q, 0, -.13 * w); }
    // Hit there: he folds over it at once, hips back, then sinks a little further as it gets to him, and comes up slowly, short of breath.
    this.fold = clamp(this.fold + (this.gutted > 0 && !this.busy && doing !== 'dodge' && doing !== 'parry' ? dt / .08 : -dt / (this.busy || doing === 'dodge' ? .1 : .3)), 0, 1); if (this.gutted) this.deep = this.folds * (.78 + .22 * smooth(clamp(this.gutFor / .3, 0, 1))); const folded = smooth(this.fold) * this.deep; if (folded) { q = leaned(q, (.78 + .05 * Math.sin(this.gutFor * 16)) * folded, .22 * folded); if (o.stands) q = moved(q, -f * .17 * folded, -.1 * folded); }
    this.dazes = clamp(this.dazes + (this.dizzy > .06 && doing !== 'hurt' /* thrown about by the blow itself */ && doing !== 'dodge' && doing !== 'parry' ? dt / .08 : -dt / .16), 0, 1); if (this.dazes) { const w = smooth(this.dazes) * (1 - .6 * reels), roll = Math.sin(this.dizzy * 15); q = moved(leaned(q, -.05 * w + .08 * roll * w, (.12 + .2 * Math.sin(this.dizzy * 15 + 1)) * w), 0, -.025 * w); } // a little dizzy: his head rolls
    this.puffs = clamp(this.puffs + (this.winded > .25 && !this.flying && !this.busy && doing !== 'hurt' && doing !== 'dodge' && doing !== 'parry' ? dt / .25 : -dt / .2), 0, 1); const puffs = smooth(this.puffs) * (1 - .6 * c), heaving = Math.sin(this.winded * 9); if (puffs) q = leaned(q, (.36 + .06 * heaving) * puffs, .16 * puffs); // out of breath, bent over it
    const low = doing === 'guard' && o.stands && !!o.rival && o.rival.coming?.aim === 'shin' && Math.abs(o.rival.x - p.pelvis.x) < CHECKS.far; this.wary = low ? CHECKS.stays : this.wary - dt; this.checks = clamp(this.checks + (doing === 'guard' && o.stands && this.wary > 0 ? dt / CHECKS.up : -dt / CHECKS.down), 0, 1);
    if (this.checks) { // for his legs: the shin of the one in front comes up, and takes it
      const w = smooth(this.checks), i = (p.ankles[0].x - p.ankles[1].x) * f >= 0 ? 0 : 1, a = p.ankles[i], { at } = CHECKS; q = leaned(q, -.06 * w, 0);
      [q.knees[i], q.ankles[i]] = bend(q.hips[i], { x: lerp(a.x, q.hips[i].x + f * at.x, w), y: lerp(a.y, a.y + at.y, w) }, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = p.soles[i] - .35 * w;
    }
    if (doing === 'dodge') { // head and hips out of the way; the feet stay where they are
      const w = Math.sin(Math.PI * clamp(this.t / .36, 0, 1)) ** .7, { slip, form } = this, [lean, neck, dx, dy, up] = slip === 'back' ? [-.42, -.1, -.12, -.05, 0] : slip === 'in' ? this.passing ? [.85, -.35, 0, -.34, 0] : [.62, .1, .04, -.24, 0] : form === 'duck' ? [.7, -.3, -.1, -.3, 0] : form === 'sway' ? [-1, .1, -.24, -.14, 0] : [.2, -.1, -.04, .2, .42]; q = moved(leaned(q, lean * w, neck * w), f * dx * w, dy * w);
      if (o.stands) for (const i of [0, 1]) { [q.knees[i], q.ankles[i]] = bend(q.hips[i], { x: p.ankles[i].x - f * up * .2 * w, y: p.ankles[i].y + up * w }, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = p.soles[i]; }
    }
    if (doing === 'parry') { const w = Math.sin(Math.PI * clamp(this.t / .34, 0, 1)); q = leaned(q, (this.evaded ? .16 : .08) * w, .04 * w); } // into it with the shoulder
    if (s && !s.leg && !s.leaps && !s.grabs && o.stands) { // a punch comes from the back foot: weight on it first, then hips and weight over the front one, and the heel behind comes up
      const on = (big ? .2 : s.front ? .05 : .1) * there - (big ? .11 : .035) * wound, rear = (p.ankles[0].x - p.ankles[1].x) * f > 0 ? 1 : 0, heel = (s.front ? .35 : 1) * there; q = moved(q, f * (on - .11 * kept), -(big ? .09 + .05 * load : .02) * wound - .14 * kept - (big ? .07 : .03) * there);
      for (const i of [0, 1]) { const a = p.ankles[i], up = i === rear ? heel : 0, to = { x: a.x + f * .035 * up, y: a.y + .06 * up }; [q.knees[i], q.ankles[i]] = bend(q.hips[i], to, SIZE.thigh, SIZE.shin, 1, f); q.soles[i] = p.soles[i] - .55 * up; }
    }
    if (s?.leg && s.leaps) { // one knee comes up, he hops off the other foot, and that one kicks while the first goes down to land on
      const other = 1 - side, h0 = q.pelvis, w = cocks * (1 - goes); if (o.stands && goes < 1 && !back) q = moved(q, (p.ankles[side].x - h0.x) * .55 * w, -.07 * Math.sin(Math.PI * w));
      const a = q.hips[other], h = q.hips[side], knee = { x: a.x + f * .32, y: a.y - .24 }, under = { x: a.x + f * .1, y: a.y - LEG * .93 }, tuck = { x: h.x + f * .3, y: h.y - .26 };
      if (goes < .5) this.to = this.toward(h, f, s, o.rival, LEG * .985, 24, [0, 52]);
      const end = { x: h.x + this.to.x, y: h.y + this.to.y }, first = goes ? mix(knee, o.stands ? p.ankles[other] : under, smooth(goes)) : mix(p.ankles[other], knee, cocks), kick = back ? mix(end, p.ankles[side], smooth(back)) : goes ? goes < .4 ? mix(p.ankles[side], tuck, goes / .4) : mix(tuck, end, (goes - .4) / .6) : p.ankles[side];
      [q.knees[other], q.ankles[other]] = bend(a, back ? p.ankles[other] : first, SIZE.thigh, SIZE.shin, 1, f); [q.knees[side], q.ankles[side]] = bend(h, kick, SIZE.thigh, SIZE.shin, 1, f);
      for (const i of [0, 1]) { const shin = Math.atan2((q.ankles[i].x - q.knees[i].x) * f, q.knees[i].y - q.ankles[i].y); q.soles[i] = lerp(p.soles[i], shin * .85 + .1, i === side ? there : w); }
    } else if (s?.leg) {
      const stand = 1 - side; if (o.stands) { const a = p.ankles[stand], up = Math.max(0, a.y - o.floor(a.x) - .12) * .75; p = { ...p, ankles: p.ankles.map((v, i) => i === stand ? { x: v.x, y: v.y - up } : v) }; } // however far he lunges, that foot hardly leaves the ground
      const w = cocks * (1 - back), dx = o.stands ? (p.ankles[stand].x - q.pelvis.x) * (s.knee ? .3 : big ? .15 + .6 * there : s.front ? .35 : s.sweeps ? .15 : .75) * w + (s.knee ? f * .14 * there : 0) : 0; q = moved(q, dx - (s.sweeps ? f * .06 * w : 0) + (s.knee || s.sweeps || !o.stands ? 0 : f * (s.aim === 'shin' ? s.series ? .2 : .05 : .15) * there - f * .07 * wound) /* back first, then the hips go through with it */, s.sweeps && o.stands ? -.2 * w : o.stands && !s.knee ? -.16 * kept - (big ? .1 + .06 * load : .05) * wound + .02 * there : 0); if (o.stands && !s.knee && !s.sweeps) { const up = .07 * there, a = p.ankles[stand]; p = { ...p, ankles: p.ankles.map((v, i) => i === stand ? { x: a.x + f * .04 * there, y: a.y + up } : v), soles: p.soles.map((v, i) => i === stand ? v - .6 * there : v) }; } // up on the ball of that foot; his weight goes over the other foot
      if (o.stands) { q.ankles[stand] = { ...p.ankles[stand] }; q.soles[stand] = p.soles[stand]; const h = q.hips[stand], a = q.ankles[stand], over = Math.hypot(h.x - a.x, h.y - a.y) - LEG * .995; if (over > 0) q = { ...moved(q, 0, -over), ankles: q.ankles }; [q.knees[stand], q.ankles[stand]] = bend(q.hips[stand], p.ankles[stand], SIZE.thigh, SIZE.shin, 1, f); }
      const h = q.hips[side], home = p.ankles[side], begun = this.foot ? mix({ x: p.pelvis.x + this.foot.x, y: p.pelvis.y + this.foot.y }, home, cocks) : home, coiled = { x: Math.min(home.x * f, h.x * f - .3) * f - f * .06 * load, y: o.floor(h.x - f * .36) + SIZE.foot.height + .06 }, chamber = s.knee ? { x: h.x - f * .3, y: h.y - .64 } /* far behind him, and up through the middle */ : s.front ? { x: h.x + f * .36, y: h.y - .14 } /* the knee nearly at his chest */ : { x: h.x + f * (s.aim === 'shin' ? .2 : .26), y: h.y - (s.aim === 'shin' ? .55 : s.aim === 'belly' ? .18 : .34) };
      if (goes < .5) this.to = this.toward(h, f, s, o.rival, s.knee ? SIZE.thigh : LEG * .985, s.knee ? 40 : s.aim === 'shin' ? -52 : 4, s.knee ? [28, 62] : s.steep ? [54, 80] : s.aim === 'head' ? [0, 74] : [o.stands ? -64 : -50, 28]);
      const through = !s.sweeps && o.stands; if (through) this.spot = null; else this.stop_(h, f, .09); // a kick goes on through him, until the leg is straight
      const end = { x: h.x + this.to.x - (s.knee ? f * .13 : 0), y: h.y + this.to.y - (s.knee ? .4 : 0) }, at = back ? back < .5 ? mix(end, chamber, smooth(back * 2)) : mix(chamber, home, smooth(back * 2 - 1)) : big ? mix(mix(mix(begun, coiled, cocks), chamber, goes), mix(chamber, end, goes), goes) : mix(mix(begun, chamber, cocks), end, goes);
      [q.knees[side], q.ankles[side]] = bend(h, at, SIZE.thigh, SIZE.shin, 1, f); const shin = Math.atan2((q.ankles[side].x - q.knees[side].x) * f, q.knees[side].y - q.ankles[side].y); q.soles[side] = big ? lerp(p.soles[side], -.6, wound) + (shin * .85 + .1 - p.soles[side]) * there : lerp(p.soles[side], shin * .85 + .1, w);
    }
    // The shoulder behind the fist comes forward, the other one goes back.
    const turn = s && !s.leg && !s.both ? (-.5 * wound + there) * (s.path === 'round' ? .12 : big ? .13 : .075) : 0, ahead = s && !s.leg ? side : this.lead, twist = [0, 1].map(i => f * (i === ahead ? 1 : -1) * (turn || .025 * k)); q.shoulders = q.shoulders.map((v, i) => ({ x: v.x + twist[i], y: v.y })); q.elbows = q.elbows.map((v, i) => ({ x: v.x + twist[i], y: v.y }));
    const tool = this.wield.blade && this.wield.out > .3 ? this.wield.blade : null, main = o.arms[0] ? 0 : 1; if (tool) {
      const m = mix(q.shoulders[0], q.shoulders[1], .5), r = o.rival, aim = s?.cut && r && (r.x - m.x) * f > 0 && (r.x - m.x) * f < 3 ? r.down ? r.chest : r[s.aim] : null, t = this.t;
      this.wield.fight(dt, { cut: s?.cut ?? null, move: this.move, stage: s && doing !== 'rest' ? doing as 'wind' : null, u: doing === 'wind' ? cocks : doing === 'strike' ? goes : doing === 'recover' ? back : part, close: c, parry: doing === 'parry' ? smooth(clamp(t / .1, 0, 1)) * (1 - smooth(clamp((t - .2) / .14, 0, 1))) : 0, high: this.high, at: aim && { x: (aim.x - m.x) * f, y: aim.y - m.y }, sways: .012 * Math.sin(this.since * 7) - (.24 - .04 * heaving) * puffs, load });
    }
    for (const i of [0, 1] as const) {
      if (!o.arms[i]) continue; if (tool && !reels && (i === main || tool.second)) { q.hands[i] = p.hands[i]; q.elbows[i] = p.elbows[i]; continue; } /* his hands follow the blade */ const sh = q.shoulders[i], n = i === this.lead ? 0 : 1, sway = .012 * Math.sin(this.since * 7 + n * 2), behind = i === 0 ? this.ahead : 1 - this.ahead, g = mix(mix(GUARD[0], GUARD[1], behind), mix(CLOSE[0], CLOSE[1], behind), c), ready = this.balance(i, sh, f, { x: g.x, y: g.y + sway * (1 - c) - (.32 - .04 * heaving) * puffs }); let to = mix(p.hands[i], ready, k); if (reels) to = mix(to, { x: sh.x + f * (n ? -.4 : .46), y: sh.y + .1 + .16 * (n ? wobble : -wobble) }, reels); // both arms out, for his balance
      if (folded) to = mix(to, { x: q.spine[1].x + f * (.15 + .03 * n), y: q.spine[1].y + .02 - .07 * n }, Math.min(1, folded * 1.15) * (1 - .8 * c)); // both hands where it hurts
      if (s && (big || s.series) && !s.leg && side !== i) { if (this.other && doing === 'wind') to = mix({ x: sh.x + f * this.other.x, y: sh.y + this.other.y }, to, cocks); if (big) to = { x: to.x + f * .14 * wound, y: to.y - .02 * wound }; } // the other one points at him
      if (s?.knee && o.rival && !o.rival.down) { const c = { x: o.rival.head.x + f * .05, y: o.rival.head.y - .06 - n * .07 }; if ((c.x - sh.x) * f > .1 && Math.hypot(c.x - sh.x, c.y - sh.y) < ARM * 1.25) to = mix(to, c, cocks * (1 - smooth(back * 2 - 1))); } // both hands behind his head, down onto the knee
      if (doing === 'parry' && i === this.lead) { // from the inside out, right across where it comes; it stops short when there was nothing to meet
        const { t, high } = this, out = smooth(clamp(t / .1, 0, 1)) * (1 - smooth(clamp((t - .2) / .14, 0, 1))), more = this.evaded ? 1 : .7, a = { x: sh.x + f * .24, y: sh.y + (high ? -.06 : .12) }, b = { x: sh.x + f * .5 * more, y: sh.y + (high ? .3 : -.26) * more }; to = mix(to, mix(a, b, smooth(clamp(t / .12, 0, 1))), out);
      }
      if (s && !s.leg && (side === i || s.both)) {
        const up = s.path === 'rising', from = side === i ? { x: sh.x + f * this.from.x, y: sh.y + this.from.y } : ready, cocked = up ? { x: sh.x + f * .1, y: sh.y - .4 } : s.digs ? { x: sh.x - f * .06, y: sh.y - .36 } : big ? { x: sh.x - f * (.24 + .08 * load), y: sh.y - .1 + .012 * shakes } : { x: sh.x + f * .08, y: sh.y - .04 };
        if (goes < .5) this.to = this.toward(sh, f, s, o.rival, ARM * (s.leaps ? .985 : up ? .9 : s.path === 'round' ? .94 : .985), up ? 32 : 14, up ? [-20, 62] : [-55, 50]);
        if (side === i) this.stop_(sh, f, .02);
        const has = this.holding && this.gripped, end = has ? { x: has.x + f * (i ? .04 : -.04), y: has.y + (i ? .08 : -.03) } : s.grabs && swings ? { x: sh.x - f * .3, y: sh.y + .3 } : { x: sh.x + this.to.x, y: sh.y + this.to.y }, low = up ? { x: sh.x + f * .12, y: lerp(cocked.y, end.y, .45) }  : s.digs ? { x: sh.x + f * .2, y: Math.min(cocked.y, end.y) - .08 } : s.path === 'round' ? { x: sh.x + f * .16, y: Math.max(cocked.y, end.y) + .14 } : big ? { x: sh.x + f * .14, y: sh.y - .3 } /* past his ribs, not through the shoulder */ : mix(cocked, end, .5), a = mix(cocked, low, goes), b = mix(low, end, goes);
        to = back ? mix(end, ready, back) : goes ? mix(a, b, goes) : mix(from, cocked, cocks);
      }
      [q.elbows[i], q.hands[i]] = bend(sh, to, SIZE.upper, SIZE.fore, -1, f);
    }
    this.last = q.hands; this.feet = q.ankles; return q;
  }
  /** How far off his balance he looks, 0 to 1. */
  private reel = 0; /** How far folded over his belly, and how badly. */ private fold = 0; private deep = 0; /** How dizzy; */ private dazes = 0; /** and how far out of breath. */ private puffs = 0;
  /** Which hand is in front, from one to the other: they change places, not jump. */
  private ahead = 0;
  /** What the arms do in a kick: the one on that side swings down and back past the hip as the leg goes out, the other hand stays before the chin. Off the ground both go up first, and that other one reaches out in front. */
  private balance(i: number, sh: Vec, f: Facing, g: Vec): Vec {
    const w = this.swing[i], up = this.lifts[i], { x, y } = up ? { x: lerp(g.x, this.leaping ? g.x + .1 : .22, up), y: lerp(g.y, this.leaping ? .1 : .17, up) } : g; if (!w) return { x: sh.x + f * x, y: sh.y + y };
    // Round the shoulder, not straight through the chest.
    const a = lerp(Math.atan2(y, x), this.behind * RAD, w), far = lerp(Math.hypot(x, y), ARM * .9, Math.min(1, w * 1.4)); return { x: sh.x + f * Math.cos(a) * far, y: sh.y + Math.sin(a) * far };
  }
  /** How far each arm has swung back, and each hand gone up before his face: an arm takes its time, and follows through. */
  private swing = [0, 0]; private lifts = [0, 0]; private behind = -114; private leaping = false;
  private sway(dt: number, s: Blow | null, wound: number, there: number) {
    const kicks = !!s?.leg && !s.knee; if (kicks) { this.behind = s!.aim === 'head' ? -128 : s!.sweeps ? -140 : -114; this.leaping = !!s!.leaps || !this.stood; }
    for (const i of [0, 1]) { const mine = i === this.side, go = (v: number, to: number) => v + clamp((to - v) * 20 * dt, -SWINGS * dt, SWINGS * dt); this.swing[i] = go(this.swing[i], kicks && mine ? Math.min(1, .35 * wound + there * 1.02) : 0); this.lifts[i] = go(this.lifts[i], kicks && !mine ? Math.max(wound, there) : 0); if (this.swing[i] < .004) this.swing[i] = 0; if (this.lifts[i] < .004) this.lifts[i] = 0; }
  }
  private stood = true;
  private last: Vec[] | null = null; private feet: Vec[] | null = null; /** What is left of the coil he gathered in, 1 to 0. */ private coil = 0; /** Where the foot was, from the pelvis, and the other hand, from its shoulder, when a quick blow became a big one. */ private foot: Vec | null = null; private other: Vec | null = null;
  private stop_(root: Vec, f: Facing, short: number) { if (!this.spot) return; this.to = { x: this.spot.x - root.x - f * short, y: this.spot.y - root.y }; this.spot = null; }
  /** From shoulder or hip to where it should land: a little into him, as far as the limb goes. */
  private toward(root: Vec, f: Facing, s: Blow, rival: Rival | null, most: number, level: number, range: number[]): Vec {
    const to = rival && (rival.x - root.x) * f > 0 && Math.abs(rival.x - root.x) < 1.7 ? rival.down ? rival.chest : rival[s.aim] : null, a = to ? clamp(Math.atan2(to.y - root.y, Math.max(.05, (to.x - root.x) * f)) / RAD, range[0], rival!.flies ? 82 : range[1]) : s.steep ? 68 : level;
    const r = rotate(to ? clamp(Math.hypot(to.x - root.x, to.y - root.y) + .08, most * (s.leg && !s.knee && !s.sweeps ? .93 : .6), most) : most, 0, a * RAD); return { x: r.x * f, y: r.y };
  }
}
