/** Listens to what the body does and says how it sounds: feet and hands that come down, whooshes, falls and blasts. Like the dust it only watches. */
import { clamp, lerp, type Vec } from '../../domain/math';
import type { Puppet } from '../../physics/puppet';
import type { Event } from '../../domain/zone/zone';
import type { Litter } from '../../domain/litter';
import type { Fight } from '../../physics/fight';
import type { Vehicle } from '../../domain/vehicle/vehicle';
import type { Speaker } from '../../sound/player';

/** A hand or a foot that was faster than the first and is slower than the second has come to rest, m/s. */
const SWINGS = 1.1, RESTS = .4;
/** The whoosh comes this far into every turn of a flip. */
const WHOOSH = .2;
/** Falling faster than this the wind is heard, and from the other on as loud as it gets, m/s. */
const WIND = [6, 17];

export class Foley {
  private was = { up: true, grounded: true, flipping: false, rolling: false, dashing: false, hanging: false, broken: 0, rising: false, breaking: false, tumbling: false, turns: 0 };
  private down = [true, true]; private ends: { at: Vec; swung: boolean }[] = []; private tilt = 0; private turned = 0; private hips = 0; private swing = 0; private hook = 'in'; private quiet = 0; private seed = 7;
  private body: Puppet | null = null;
  constructor(private out: Speaker) {}
  /** Not two steps sound the same. */
  private about(x: number, by = .07) { this.seed = this.seed * 16807 % 2147483647; return x * (1 - by + 2 * by * this.seed / 2147483647); }
  private hit(name: string, gain: number, rate = 1, pan = 0) { this.out.play(name, clamp(this.about(gain, .12), 0, 1), this.about(rate), pan); }

  private wing = false; private loop = false; private loose = false; private cut = false; private knot = false; private spares = 9; private soaked = false; private strokes = 0;
  private loads = 0; private gun: unknown = null; private bolt = 0; private rounds = 0; private low = new Set<Puppet>();
  /** He turns a switch or a screw on his gun. */
  turns() { this.hit('mag', .4, 1.7); }
  /** What happens in a zone. */
  zone(events: readonly Event[], hits: readonly { at: Vec; push: number }[], did: string | null, x: number) {
    const pan = (at: Vec) => clamp((at.x - x) / 10, -.7, .7), far = (at: Vec) => 1 / (1 + Math.abs(at.x - x) / 12);
    for (const { what, at, hard } of events) { const g = (.35 + .65 * hard) * far(at), p = pan(at); switch (what) {
      case 'slam': this.hit('boom', .55 * g, 1.25, p); this.hit('land', g, .6, p); break; case 'swish': this.hit('dash', g, .55 + .3 * (1 - hard), p); break; case 'crack': this.hit('wall', .8 * g, 1.25, p); break; case 'clang': this.hit('clang', .5 * g, .7, p); break;
      case 'breaks': case 'heart': this.hit('snap', g, .7, p); this.hit('wall', g, .8, p); if (what === 'heart') this.hit('boom', .5 * g, 1.7, p); break; case 'pops': this.hit('snap', .7 * g, 1.3, p); this.hit('body', .5 * g, 1.3, p); break; case 'bump': this.hit('land', .8 * g, .9, p); break;
      case 'roars': this.hit('surge', g, .5, p); this.hit('boom', .4 * g, .5, p); break; case 'lift': this.hit('surge', g, 1.1, p); break; case 'drop': this.hit('surge', .8 * g, .6, p); break; case 'dies': this.hit('surge', 1, .4, p); this.hit('wall', 1, .6, p); break; case 'bursts': this.hit('boom', 1, .7, p); break; } }
    for (const h of hits) this.hit('body', clamp(.3 + h.push / 160, .3, 1), .85, pan(h.at));
    if (did === 'off') this.hit('jump', .7); else if (did === 'puff') this.hit('dash', .3, 1.5); else if (did === 'hook') this.hit('spin', .5, 1.4); else if (did === 'caught') this.hit('rung', .7, 1.2);
  }
  private alarms = new Map<Puppet, number>(); private bursts = new Set<Puppet>();
  private racks = 0; private ticks = 0; private threw = false;
  /** Engines, tyres, and what a bicycle does when he does not pedal. */
  drives(dt: number, me: Puppet, all: readonly Vehicle[]) {
    const x = me.centre(0).x, on = me.state === 'up' ? me.brain.ride?.on ?? null : null, far = (q: Vehicle) => 1 / (1 + Math.abs(q.at.x - x) / 10);
    for (const [name, kind] of [['motor', 'Motorcycle'], ['engine', 'Car']] as const) {
      const q = all.find(o => o.spec.name === kind), runs = !!q && q === on, k = q ? Math.abs(q.speed) / q.spec.speeds[2] : 0, gear = Math.min(3, Math.floor(k * 4)), pulls = q?.flying ? .5 + .5 * q.gas : (k * 4 - gear) * .75 + gear * .08; // four gears: it climbs, drops back and climbs again
      this.out.level(name, runs ? .16 + .34 * q!.gas + .1 * k : 0, name === 'motor' ? lerp(.55, 1.45, clamp(pulls, 0, 1)) : lerp(.6, 1.35, clamp(pulls, 0, 1)));
    }
    const slips = all.reduce((m, q) => { const v = Math.abs(q.speed), down = q.wheels.some(w => w.down); return Math.max(m, down && !q.flying && v > 2.5 && q.driver && (q.locked || q.braking && q.strength > q.spec.brakes * .7) ? clamp(v / 14, .15, .7) * (q.spec.name === 'Bicycle' ? .4 : 1) * far(q) : 0); }, 0); this.out.level('skid', slips, on?.spec.name === 'Car' ? .85 : 1.1);
    for (const q of all) {
      if (q.landed > 1.6) { this.hit('land', clamp(q.landed / 10, .15, 1) * far(q), q.spec.two ? .95 : .7); if (q.landed > 5) this.hit('wall', clamp(q.landed / 14, 0, .8) * far(q), q.spec.two ? 1.3 : .8); }
      if (q.spec.crank && q.gas < .15 && !q.braking && Math.abs(q.speed) > 1) { this.ticks += Math.abs(q.speed) * dt * 3.2; if (this.ticks > 1) { this.ticks %= 1; this.hit('rack', .07 * far(q), 2.6); } } // the freewheel
    }
    const off = !!me.unseated && !me.unseated.leapt && me.unseated.age < .05; if (off && !this.threw) { this.hit('wall', .9, .85); this.hit('rung', .7, .7); } this.threw = off;
  }
  /** Shots, what they hit, the magazine, and those who fall. */
  guns(fight: Fight, litter?: Litter) {
    const [me, ...others] = fight.all, x = me.centre(0).x, { gun } = me.brain, pan = (at: number) => clamp((at - x) / 10, -.7, .7), far = (at: number) => 1 / (1 + Math.abs(at - x) / 14);
    for (const q of fight.all) if (q.brain.gun.fired && q.state === 'up') { const { kind } = q.brain.gun, silenced = kind.quiet, force = kind.power * (kind.pellets?.count ?? 1); this.hit('shot', (silenced ? .16 : .75) * Math.min(1.3, Math.sqrt(force)) * far(q.centre(0).x), (silenced ? 1.9 : 1) / Math.sqrt(force), pan(q.centre(0).x)); }
    for (const q of fight.all) { const a = q.state === 'up' && fight.awake(q) ? q.brain.alarm : 0, was = this.alarms.get(q) ?? 0; if (q !== me && a > was && a !== 1) this.hit('alert', (a === 3 ? 1 : .3) * far(q.centre(0).x), a === 3 ? 1 : .7, pan(q.centre(0).x)); this.alarms.set(q, a); const { unleashed } = q.brain.fists; if (unleashed && !this.bursts.has(q)) { this.bursts.add(q); this.hit('surge', .9 * far(q.centre(0).x), 1, pan(q.centre(0).x)); } else if (!unleashed) this.bursts.delete(q); }
    for (const q of fight.all) if (q.brain.fists.swung) this.hit('dash', (q.brain.fists.kicks ? .55 : .18) * far(q.centre(0).x), q.brain.fists.kicks ? 1.05 : 2, pan(q.centre(0).x));
    for (const k of fight.flights.knocks) k.what === 'thrown' ? this.hit('spin', .8, 1.25) : k.what === 'taken' ? this.hit('slash', .4, 1.3) : this.hit(k.what === 'planted' ? 'hand' : 'rung', .8 * far(k.at.x), k.what === 'planted' ? .8 : 1.4, pan(k.at.x));
    for (const b of fight.blows) if (!b.age && b.steel) this.hit(b.steel === 'rings' ? 'clang' : 'slash', clamp(b.push / 110, .35, .9) * far(b.at.x), b.steel === 'rings' ? 1 : lerp(1.3, .95, clamp(b.push / 120, 0, 1)), pan(b.at.x));
    for (const b of fight.blows) if (!b.age && b.push > 95) this.hit('land', clamp(b.push / 150, .5, 1) * (b.blocked ? .8 : 1) * far(b.at.x), lerp(.95, .7, clamp((b.push - 95) / 55, 0, 1)), pan(b.at.x)); // a hard kick thuds
    for (const b of fight.blows) if (!b.age) this.hit('body', clamp(b.push / 90, .2, .9) * (b.blocked ? .6 : 1) * far(b.at.x), b.blocked ? 1.9 : lerp(1.6, 1, clamp(b.push / 80, 0, 1)), pan(b.at.x));
    for (const c of litter?.clinks ?? []) c.magazine ? this.hit('mag', clamp(c.v / 6, .15, .6) * far(c.at.x), .75, pan(c.at.x)) : this.hit('rung', clamp(c.v / 30, .03, .13) * far(c.at.x), 2.6, pan(c.at.x)); // brass on the ground
    if (gun.clicked) this.hit('mag', .4, 1.5); if (gun !== this.gun) { if (this.gun) this.hit('rack', .4, 1.2); this.gun = gun; }
    if (this.racks < .5 && gun.racks >= .5) this.hit('rack', .7, 1.05); this.racks = gun.racks;
    const w = gun.working ?? 0; if (this.bolt < .2 && w >= .2 || this.bolt < .7 && w >= .7) this.hit('rack', .7, w < .6 ? .85 : .95); this.bolt = w; if (gun.kind.works && gun === this.gun && gun.rounds > this.rounds) this.hit('mag', .5, 1.5); this.rounds = gun.rounds;
    const l = gun.kind.works ? 0 : gun.loading ?? 0; if (this.loads < .5 && l >= .5) this.hit('mag', .8); if (this.loads < .84 && l >= .84) this.hit('rack', .6); this.loads = l;
    const met = fight.shots.marks.filter(m => !m.age), first = [met.find(m => m.flesh), met.find(m => !m.flesh)]; for (const m of first) if (m) m.flesh ? this.hit('body', .5 * far(m.at.x), 1.5, pan(m.at.x)) : this.hit('wall', .3 * far(m.at.x), 1.6, pan(m.at.x));
    for (const q of others) { const down = q.state === 'down', { hit } = q.landed; if (down && hit > 3) this.hit('land', clamp(hit / 7, .4, 1) * far(q.centre(0).x), .72, pan(q.centre(0).x)); if (down && !this.low.has(q) && q.last.result !== 'thrown') this.hit('body', .7 * far(q.centre(0).x), .9, pan(q.centre(0).x)); down ? this.low.add(q) : this.low.delete(q); }
  }
  /** The pin, the throw, and where it strikes the ground. */
  private nades(p: Puppet) { const { toss } = p.brain, x = p.centre(0).x; for (const m of p.brain.mounts) if (m.smashed) { this.hit('wall', .9, .8, clamp((m.at.x - x) / 10, -.7, .7)); this.hit('rack', .9, .6); this.hit('rung', .7, .7); } if (toss.clicked) this.hit('mag', .5, 1.8); if (toss.thrown) this.hit('dash', .35, 1.5); for (const c of p.clinks) this.hit('rung', clamp(c.v / 14, .08, .5) / (1 + Math.abs(c.at.x - x) / 14), 1.7, clamp((c.at.x - x) / 10, -.7, .7)); }
  /** After each step of the character. */
  step(dt: number, puppet: Puppet) {
    const { brain: b, state } = puppet, up = state === 'up', q = puppet.pose(), low = 1 / b.heavy ** .3, fresh = this.body !== puppet, { was } = this;
    const now = { up, grounded: b.grounded, flipping: up && b.flipping, rolling: up && b.rolling, dashing: up && b.dashing, hanging: up && b.hanging, broken: puppet.broken.size, rising: state === 'rising', breaking: up && b.breaking, tumbling: up && b.tumbling, turns: up ? b.turnsUnder : 0 };
    const vy = (q.pelvis.y - this.hips) / dt, ends = [...q.hands, ...q.ankles]; this.hips = q.pelvis.y;
    if (fresh) { this.body = puppet; this.ends = ends.map(at => ({ at: { ...at }, swung: false })); this.was = now; this.tilt = q.tilt; this.down = [true, true]; return; }
    this.quiet = Math.max(0, this.quiet - dt); this.nades(puppet);

    // Coming down: on the feet, or the whole body.
    const { landed: l, struck: s } = puppet, done = was.flipping && !now.flipping && up && b.grounded;
    if (l.hit > .8 || done) {
      const hit = Math.max(l.hit, done ? 4.5 : 0), k = clamp(hit / 9, 0, 1);
      if (!up || puppet.fell && hit > 9) this.hit('body', lerp(.25, 1, k), low * lerp(1.1, .9, k)); if (up) this.hit('land', lerp(.12, .95, k), low * lerp(1.12, .88, k));
      this.quiet = .09;
    } else if (was.up && state === 'down') { this.hit('body', .35, low); this.quiet = .09; }
    if (s) this.hit('wall', clamp(Math.abs(s.v) / 6, .25, 1), low);
    if (now.broken > was.broken) this.hit('snap', .9);

    // Water: the trunk going in, and every stroke of the arms.
    const pool = b.waters.find(w => w.over(q.pelvis.x)), soaked = !!pool && q.pelvis.y < pool.top(q.pelvis.x);
    if (soaked && !this.soaked) vy < -1.2 ? this.hit('splash', clamp(-vy / 7, .25, 1), low * lerp(1.15, .9, clamp(-vy / 9, 0, 1))) : this.hit('paddle', .35, low); this.soaked = soaked;
    if (up && b.strokes > this.strokes) this.hit('paddle', b.submerged ? .16 : .5, b.submerged ? .7 : 1); this.strokes = b.strokes;

    // Off the ground, and the big moves.
    if (up && was.grounded && !b.grounded && vy > 1.2) this.hit('jump', clamp(vy / 6, .3, .9), low);
    if (now.rolling && !was.rolling) this.hit('roll', .7, low);
    if (now.rising && !was.rising) this.hit('roll', .25, .85 * low);
    if (now.dashing && !was.dashing) this.hit('dash', .7);
    if (now.turns > was.turns) this.hit('roll', .6, 1.05 * low);
    if (now.breaking && !was.breaking) this.hit('dash', .4);
    const turn = Math.atan2(Math.sin(q.tilt - this.tilt), Math.cos(q.tilt - this.tilt)) / (2 * Math.PI); this.tilt = q.tilt;
    if (now.flipping) { const from = this.turned; this.turned += turn; if (Math.floor(Math.abs(this.turned) - WHOOSH) > Math.floor(Math.abs(from) - WHOOSH) && Math.abs(this.turned) > WHOOSH) this.hit('spin', .75); } else this.turned = 0;

    // Feet that step.
    const speed = Math.abs(b.vx), steps = up && !b.riding && !b.climbing && !b.hanging && !b.clinging && !b.swimming && !now.flipping && !now.dashing && !now.rolling && !now.tumbling && !b.sliding && !b.creeping;
    b.feet.forEach((foot, i) => {
      const down = foot.mode === 'plant' || foot.mode === 'slide';
      if (down && !this.down[i] && steps && (b.grounded || b.wallRunning) && !this.quiet && speed > .15) b.wading > .05 ? this.hit('paddle', lerp(.18, .5, clamp(speed / 3, 0, 1)), 1.15) : this.hit('step', lerp(.24, .85, clamp(speed / 6, 0, 1)) * (1 - .5 * b.ducked) /* crouched it treads softly */, low * lerp(.94, 1.1, clamp(speed / 6, 0, 1)));
      this.down[i] = down;
    });
    // Hands and feet that find a hold: on a ladder, a wall, a ledge, a rope, or the ground in a handspring.
    const holds = up && (b.climbing || b.clinging || b.recovering || b.creeping);
    this.ends.forEach((e, i) => {
      const at = ends[i], v = Math.hypot(at.x - e.at.x, at.y - e.at.y) / dt; e.at = { ...at }; if (puppet.gone(i)) return;
      if (v > SWINGS) e.swung = true; else if (v < RESTS && e.swung) { e.swung = false; if (holds) b.laddering ? this.hit('rung', i > 1 ? .5 : .22, i > 1 ? low : 1.15) : i > 1 ? this.hit('step', .4, low) : this.hit('hand', .45); }
    });
    // The grappling hook: off with a whoosh, and iron on iron when it catches.
    if (b.looping !== this.loop) { this.loop = b.looping; if (up && b.looping) this.hit('dash', .6, .7); }
    if (b.gliding !== this.wing) { this.wing = b.gliding; if (up) this.hit('dash', b.gliding ? .7 : .35, b.gliding ? .85 : 1.2); }
    // The rope: it snaps, he works at the knot, and he picks one up.
    const { line } = b, tying = line.tied > 0; if (line.broken && !this.cut) { this.hit('snap', .9, 1.35); this.hit('rope', .8, 1.3); } this.cut = line.broken; if (tying && !this.knot) this.hit('rope', .4, 1.2); this.knot = tying; if (line.spares > this.spares) this.hit('hand', .6, .9); this.spares = line.spares;
    if (puppet.ripped) { this.hit('snap', .5, 1.2); this.hit('wall', .5, 1.2); } const loose = up && b.loosening > 0; if (loose && !this.loose) this.hit('rope', .8, .9); this.loose = loose; // it creaks before it goes
    if (b.hook.state !== this.hook) { if (b.hook.state === 'out') this.hit('spin', .5, 1.35); if (b.hook.state === 'held') this.hit('rung', .8, .8); this.hook = b.hook.state; }
    // A rope creaks at the end of every swing.
    if (now.hanging) { if (!was.hanging) this.hit('hand', .6); const way = Math.sign(Math.abs(b.vx) < .3 ? 0 : b.vx); if (way && this.swing && way !== this.swing) this.hit('rope', .55); this.swing = way || this.swing; } else this.swing = 0;

    // What goes on: feet that slide, and the wind.
    this.out.level('slide', puppet.dragged ? clamp(Math.abs(puppet.parts[3].getLinearVelocity().x) / 6, 0, .9) : up && b.dragging ? clamp(speed / 6, .15, .9) : up && b.flat > .5 ? clamp(speed * .3, 0, .2) : 0, lerp(.8, 1.25, clamp(speed / 7, 0, 1)));
    this.out.level('wind', up && b.gliding ? clamp(Math.hypot(b.vx, vy) / 24, .12, 1) * b.wings : (b.grounded && up) || soaked || vy > 0 ? 0 : clamp((-vy - WIND[0]) / (WIND[1] - WIND[0]), 0, 1) ** 1.3, lerp(.8, 1.25, clamp(-vy / WIND[1], 0, 1)));
    for (const g of puppet.blasts) if (g.age <= dt) { const d = g.at.x - q.pelvis.x; this.hit('boom', clamp(.95 * Math.sqrt(g.size) / (1 + Math.abs(d) / 12), 0, 1), g.size ** -.25, clamp(d / 8, -.7, .7)); }
    this.was = now;
  }
}
