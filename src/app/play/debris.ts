/** What the character and the grenades throw up: tells the dust and the sharp pieces what just happened. */
import { Dust } from '../../domain/dust';
import { Shards } from '../../domain/shards';
import type { Puppet } from '../../physics/puppet';

/** Speed of a landing that raises as much dust as an ordinary grenade on the ground, m/s. */
const LIKE = 9.5;

export class Debris {
  readonly dust: Dust; readonly shards: Shards;
  constructor(private floor: (x: number, y: number) => number) { this.dust = new Dust(floor); this.shards = new Shards(floor); }
  /** After each step of the character. */
  step(dt: number, puppet: Puppet) {
    const { dust, shards } = this, { brain: b, landed: l, struck: s } = puppet, up = puppet.state === 'up';
    dust.step(dt, up ? b.feet : [], b.vx, b.heavy); dust.drag(up ? b.dragging : null, b.vx, b.heavy); shards.step(dt);
    if (l.hit) dust.land(l.x, l.y, l.hit, l.vx, b.heavy);
    if (s) shards.strike(s.at, Math.abs(s.v), Math.sign(s.v), b.heavy);
    for (const q of puppet.blasts) if (q.age <= dt) { // just now
      shards.burst(q.at, q.size); const high = q.at.y - this.floor(q.at.x, q.at.y + .1); dust.land(q.at.x, q.at.y + .1, LIKE * Math.sqrt(q.size) * Math.max(0, 1 - high / 3));
    }
  }
}
