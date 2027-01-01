/** One combination shown by the game itself, to somebody who does not defend himself. Worked out once, a little at a time, and then only played back. */
import type { Blade } from '../../domain/combat/blades';
import { FISTS } from '../../domain/combat/style';
import { keysOf, type Combo } from '../../domain/combat/combos';
import type { Vec } from '../../domain/math';
import { IDLE, type Pose } from '../../domain/pose';
import { course, Decks, GAPS, SLABS, SPAR } from '../../domain/terrain';
import type { Held } from '../../render/clip-view';
import { Fight } from '../../physics/fight';
import { Puppet } from '../../physics/puppet';

const DT = 1 / 120, EACH = 3, STARTS = .7, STAYS = 1.1, LONGEST = 7;
/** Pictures a second. */
export const RATE = 1 / DT / EACH;
/** `nth`: how many buttons have been pressed; `hits`: where a blow has just landed. */
export interface Still { he: Pose; other: Pose; blade: Held | null; nth: number; hits: { at: Vec; age: number }[]; mid: number }

export class Demo {
  readonly stills: Still[] = []; done = false; /** What he really did. */ chain: string[] = []; /** And how each of it looked. */ moves: string[] = []; landed = 0;
  private p = new Puppet(course, SPAR.from, [], SLABS); private q = new Puppet(course, SPAR.from - .95, [], SLABS); private fight: Fight;
  private k = 0; private i = 0; private was = ''; private left = 0; private mid = SPAR.from - .5; private keys: string[]; private tool: Blade | null; readonly ground = course(SPAR.from);
  constructor(combo: Combo, blade: Blade | null) {
    const { p, q } = this, d = new Decks(course, SLABS, GAPS); this.keys = keysOf(combo); p.brain.control = q.brain.control = .75; p.brain.place(SPAR.from, -1, .95); q.brain.place(SPAR.from - .95, 1, .95); p.brain.take(this.tool = blade); p.brain.adapts = !!(blade?.style ?? FISTS).one?.includes(combo);
    this.fight = new Fight(v => d.inside(v), [p, q], [{ x: SPAR.from - .95, way: 1 }], [null]);
  }
  /** Works for so many milliseconds. */
  work(ms: number) { const until = performance.now() + ms; while (!this.done && performance.now() < until) this.step(); }
  private held(): Held | null { const b = this.p.blade(), { tool } = this; return b && tool && { hand: b.hand, to: b.to, tail: tool.tail - this.p.brain.fists.wield.slid, metal: tool.name === 'Spear' ? .2 : tool.long - .05 }; }
  private step() {
    const { p, q, fight, keys } = this, b = p.brain, f = b.fists, t = this.k * DT, key = keys[this.i], first = !this.i; Object.assign(b.input, IDLE); Object.assign(q.brain.input, IDLE); q.brain.fists.since = 0; b.fists.since = Math.min(f.since, 1); // both ready to fight, but the other one never covers himself
    const now = !!key && t >= STARTS && (first || f.doing === 'recover' && this.was !== 'recover'); this.was = f.doing;
    if (now) { b.input.strike = key.endsWith('P'); b.input.kick = key.endsWith('K'); b.input.crouch = key[0] === 'v'; this.i++; this.left = STAYS; }
    if (key?.[0] === '>' && first && t > STARTS - .1 || now && key[0] === '>') b.input.move = -.6;
    fight.look(); p.step(DT); fight.step(DT); if (this.i && f.chain.length > this.chain.length) { this.chain = [...f.chain]; this.moves.push(f.move!); }
    for (const h of fight.blows) if (!h.age && !h.by) { this.landed++; this.left = STAYS; }
    const mid = (p.centre(1).x + q.centre(1).x) / 2; this.mid += (mid - this.mid) * DT * 5;
    if (!(this.k++ % EACH)) this.stills.push({ he: p.pose(), other: q.pose(), blade: this.held(), nth: this.i, hits: fight.blows.filter(h => !h.by && h.age < .16).map(h => ({ at: { ...h.at }, age: h.age })), mid: this.mid });
    if (this.i >= keys.length) this.left -= DT; this.done = this.i >= keys.length && this.left <= 0 || t > LONGEST;
  }
}
