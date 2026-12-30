/** What the character and the grenades throw up: tells the dust and the sharp pieces what just happened. */
import { Dust } from '../../domain/dust';
import { Shards } from '../../domain/shards';
import type { Vehicle } from '../../domain/vehicle/vehicle';
import type { Puppet } from '../../physics/puppet';
import type { Shots } from '../../domain/shots';

/** Speed of a landing that raises as much dust as an ordinary grenade on the ground, m/s. */
const LIKE = 9.5;

export class Debris {
  readonly dust: Dust; readonly shards: Shards;
  constructor(private floor: (x: number, y: number) => number) { this.dust = new Dust(floor); this.shards = new Shards(floor); }
  private ends: { y: number; under: boolean }[] = []; private of: Puppet | null = null;
  /** Every part that goes through the surface of the water splashes: the trunk a lot, a hand or a foot a little. */
  private wet(dt: number, puppet: Puppet) {
    this.air(dt, puppet);
    const b = puppet.brain, q = puppet.pose(), parts = [q.pelvis, q.head, ...q.hands, ...q.ankles], fresh = this.of !== puppet; this.of = puppet;
    const w = b.waters.find(o => o.over(q.pelvis.x)); if (!w) { this.ends = []; return; }
    parts.forEach((p, i) => {
      const under = p.y < w.top(p.x), was = this.ends[i]; this.ends[i] = { y: p.y, under }; if (!was || fresh || i > 1 && puppet.gone(i - 2)) return;
      if (under !== was.under) { const v = (p.y - was.y) / dt; w.splash(p.x, Math.min(9, Math.abs(v)) * (i ? i === 1 ? .35 : .22 : v < 0 ? 1.15 : .5), b.vx); }
    });
    const v = Math.abs(b.vx); if (b.swimming && !b.submerged && v > .4) w.push(q.head.x + b.facing * .15, 1.4 * v * dt, .22); // a wave before the head
  }
  private puff = 0;
  /** Bubbles from the mouth: now and then a few, and a stream of them when the air is gone. */
  private air(dt: number, puppet: Puppet) {
    if (!puppet.under || puppet.dead) { this.puff = .5; return; }
    if ((this.puff -= dt) > 0) return; const h = puppet.pose().head, choking = puppet.breath <= 0; this.puff = choking ? .16 : 1.7;
    puppet.brain.waters.find(w => w.over(h.x))?.bubble({ x: h.x + puppet.brain.facing * .13, y: h.y }, choking ? 2 : 4);
  }
  private spun = 0;
  /** Wheels that come down hard, slide, or are given a lot of gas. */
  wheels(dt: number, all: readonly Vehicle[]) {
    this.spun -= dt; for (const q of all) {
      if (q.landed > 2.2) for (const w of q.wheels) if (w.down) this.dust.wheel(w.at.x, w.at.y, Math.min(1, q.landed / 13) * (q.spec.name === 'Bicycle' ? .5 : 1), 0);
      const v = Math.abs(q.speed), hard = q.spec.name === 'Bicycle' ? .1 : .25, slides = (q.locked || q.braking) && v > 3, digs = q.gas > .8 && v < 9 && q.spec.name !== 'Bicycle'; if (this.spun > 0 || !q.driver || q.flying || !slides && !digs) continue;
      const w = q.wheels[(q.way > 0) === !slides || q.locked ? 0 : 1], r = q.wheels[q.way > 0 ? 0 : 1], at = slides && !q.locked ? w : r; if (at.down) { this.dust.wheel(at.at.x, at.at.y, hard * (slides ? Math.min(1, v / 12) : .7), slides ? q.way * .5 : -q.way); this.spun = .07; }
    }
  }
  /** Bullets that have just gone into a wall or the ground. */
  hits(shots: Shots) { for (const m of shots.marks) if (!m.age && !m.flesh) { this.dust.land(m.at.x, m.at.y, 2.4); } }
  /** After each step of the character. */
  step(dt: number, puppet: Puppet) {
    const { dust, shards } = this, { brain: b, landed: l, struck: s } = puppet, up = puppet.state === 'up';
    this.wet(dt, puppet);
    dust.step(dt, up && !b.swimming && b.wading < .03 ? b.feet : [], b.vx, b.heavy); dust.drag(up ? b.dragging : null, b.vx, b.heavy); shards.step(dt);
    if (l.hit && !b.wading) dust.land(l.x, l.y, l.hit, l.vx, b.heavy);
    if (s) shards.strike(s.at, Math.abs(s.v), Math.sign(s.v), b.heavy);
    const at = puppet.ripped; if (at) { shards.strike(at, 7, -b.facing, 1); dust.land(at.x, at.y, 4.5); }
    for (const q of puppet.blasts) if (q.age <= dt) { // just now
      const w = b.waters.find(o => o.over(q.at.x) && q.at.y < o.pool.y); if (w) { for (const d of [-.25, 0, .25]) w.splash(q.at.x + d, 9 * Math.sqrt(q.size)); continue; }
      shards.burst(q.at, q.size); const high = q.at.y - this.floor(q.at.x, q.at.y + .1); dust.land(q.at.x, q.at.y + .1, LIKE * Math.sqrt(q.size) * Math.max(0, 1 - high / 3));
    }
  }
}
