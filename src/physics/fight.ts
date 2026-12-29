/** Everybody who can shoot or be shot, and the bullets between them. Each body has its own world of rigidbodies; the bullets go through all of them. */
import type { Vec } from '../domain/math';
import { Shots, type Met } from '../domain/shots';
import type { Puppet } from './puppet';

/** Dummies further away than this wait, m; and seconds until a dead one is whole again. */
const NEAR = 45, BACK = 5;
/** Left alone and still for this long, s, a dummy costs nothing until something happens to it. */
const RESTS = 1;

export class Fight {
  /** The last hit by the player. */
  last: { who: Puppet; part: number; damage: number; down: boolean; dead: boolean; age: number } | null = null;
  readonly shots: Shots; private dead = new Map<Puppet, number>(); private calm = new Map<Puppet, number>();
  constructor(private solid: (p: Vec) => boolean, /** The player first. */ public all: Puppet[], private homes: readonly { x: number; way: 1 | -1 }[] = []) { this.shots = new Shots(solid); }
  /** Close enough to matter. */
  awake(p: Puppet) { return Math.abs(p.centre(0).x - this.all[0].centre(0).x) < NEAR; }
  /** Standing or lying where it belongs, with nothing left to work out. */
  resting(q: Puppet) { return (this.calm.get(q) ?? 0) > RESTS; }
  /** Before the player's own step: tells him what there is to aim at. */
  look() { const me = this.all[0]; me.brain.foes = this.all.slice(1).filter(q => !q.dead && this.awake(q)).map(q => q.centre(3)); }
  /** After the player's own step: the others, and the bullets. */
  step(dt: number) {
    const [me, ...others] = this.all; if (this.last) this.last.age += dt;
    for (const [n, q] of others.entries()) {
      if (!this.awake(q)) continue;
      for (const b of me.blasts) if (b.age <= dt) this.calm.delete(q);
      if (!this.resting(q)) { q.step(dt); this.calm.set(q, q.still && (q.dead || !q.brain.input.move) ? (this.calm.get(q) ?? 0) + dt : 0); }
      for (const b of me.blasts) if (b.age <= dt) q.blast(b.at, b.size);
      if (!q.dead) { this.dead.delete(q); const home = this.homes[n]; if (home && q.state === 'up' && q.brain.grounded) this.goHome(q, home); continue; }
      const t = (this.dead.get(q) ?? 0) + dt; this.dead.set(q, t); if (t > BACK) { this.dead.delete(q); this.calm.delete(q); q.mend(); }
    }
    this.all.forEach((q, i) => { if (i && !this.awake(q)) return; const s = q.brain.gun.fired; if (s && q.state === 'up') this.shots.add(s, i); });
    this.shots.step(dt, (a, b, by) => {
      let first: Met | null = null;
      this.all.forEach((q, i) => { if (i === by || !this.awake(q)) return; const m = q.between(a, b); if (m && (!first || m.t < first.t)) first = { t: m.t, then: (at, dir, power) => { this.calm.delete(q); const damage = q.shot(m.part, at, dir, power); if (!by && damage) { const same = this.last && this.last.who === q && this.last.age < .06 ? this.last.damage : 0; /* pellets of one shot */ this.last = { who: q, part: m.part, damage: damage + same, down: q.state === 'down', dead: q.dead, age: 0 }; } } }; });
      return first;
    });
  }
  /** How far a shot of the player would go from there, m. */
  reach(from: Vec, dir: Vec) {
    for (let d = 0; d < 12; d += .3) {
      const a = { x: from.x + dir.x * d, y: from.y + dir.y * d }, b = { x: a.x + dir.x * .3, y: a.y + dir.y * .3 }; if (this.solid(a)) return d;
      for (const q of this.all.slice(1)) { const m = this.awake(q) && q.between(a, b); if (m) return d + m.t * .3; }
    }
    return 12;
  }
  /** Knocked away it walks back to its place, and turns to where it looked. */
  private goHome(q: Puppet, home: { x: number; way: 1 | -1 }) {
    const { brain: b } = q, d = home.x - b.x; b.input.move = Math.abs(d) > .5 && b.stun < .2 ? Math.sign(d) * .7 : 0;
    if (!b.input.move && b.facing !== home.way && Math.abs(b.vx) < .2) b.input.move = home.way * .25;
  }
}
