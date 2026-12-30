/** What he has in his hands to fight with: where it is, how it lies, and where that wants his hands. The arms follow it. */
import type { Blade, Cut, Grip } from '../combat/blades';
import { clamp, lerp, mix, RAD, smooth, type Vec } from '../math';
import type { Pose } from '../pose';
import { SIZE } from '../anatomy';
import { bend } from './figure';

/** Seconds to draw it, and to put it away. */
const DRAWS = .3, STOWS = .16;
/** How far a point goes in, m. */
const IN = .1;
type Way = [number, number, number, number];
const all = (g: Grip): Way => [g[0], g[1], g[2], g[3] ?? 0], between = (a: Way, b: Way, t: number) => a.map((v, i) => lerp(v, b[i], t)) as Way;
export type Stage = 'wind' | 'charge' | 'strike' | 'hold' | 'recover' | null;

export class Wield {
  /** The one he has chosen, the one he carries, and how far that is out of where he wears it, 0 to 1. */
  wants: Blade | null = null; blade: Blade | null = null; out = 0;
  /** The hand that leads it; where its point looks, rad, 0 = ahead, as he faces; and how far it is pushed on through that hand, m. */
  one: 0 | 1 = 0; turn = 0; slid = 0;
  private now: Way = [.2, -.3, 50, 0]; private base: Way = this.now; private stage: Stage = null; private move: string | null = null;
  /** In his hand. */
  get held() { return this.out > .6 ? this.blade : null; }
  /** `free`: he can hold it now. */
  step(dt: number, free: boolean) {
    const { wants, blade } = this; this.single = false; this.way = -1; if (blade !== wants && this.out <= 0) { this.blade = wants; if (wants) this.now = this.base = all(wants.ready); }
    this.out = clamp(this.out + (free && this.blade && this.blade === wants ? dt / DRAWS : -dt / STOWS), 0, 1);
  }
  /** Where hand and blade are in this stage of a stroke; `u`: how far through it. */
  fight(dt: number, o: { cut: Cut | null; move: string | null; stage: Stage; u: number; close: number; parry: number; high: boolean; at: Vec | null; sways: number; load: number }) {
    const { blade } = this; if (!blade) return; const rest = between(all(blade.ready), all(blade.cover), o.close), stage = o.cut ? o.stage : null; rest[1] += o.sways;
    if (stage !== this.stage || o.move !== this.move) { this.base = this.now; this.stage = stage; this.move = o.move; }
    if (!o.cut || !stage) { const k = 1 - Math.exp(-dt / .045), to = o.parry > 0 ? between(rest, o.high ? [.46, .12, 112, 0] : [.44, -.36, -40, 0], o.parry) : rest; this.now = o.parry > 0 ? to : between(this.now, to, k); return; }
    const { cut, u } = o, aimed = (g: Way): Way => { if (!cut.thrust || !o.at) return g; const a = Math.atan2(o.at.y - g[1], Math.max(.2, o.at.x - g[0])) / RAD; const y = g[1] + clamp((o.at.y - g[1]) * .35, -.22, .2), over = Math.max(0, blade.long + g[3] - Math.hypot(o.at.x - g[0], o.at.y - y) - IN), back = blade.second && blade.tail > .5 ? Math.min(over, .75) : 0; // the point ends in him, not behind him
      return [Math.max(.08, g[0] - (over - back)), y, clamp(a, -58, 58), g[3] - back]; };
    if (stage === 'wind' || stage === 'charge') { const c = all(cut.cock); if (stage === 'charge') { c[0] -= .05 * o.load; c[2] += cut.thrust ? 0 : 8 * o.load; c[3] -= cut.thrust && blade.second ? .06 * o.load : 0; } this.now = between(this.base, c, stage === 'charge' ? 1 : u); if (stage === 'charge') this.now[2] += Math.sin(o.load * 60) * 1.4 * o.load; }
    else if (stage === 'strike') { const e = aimed(all(cut.end)), n = between(this.base, e, u); if (cut.via) { const a = mix({ x: this.base[0], y: this.base[1] }, { x: cut.via[0], y: cut.via[1] }, u), b = mix({ x: cut.via[0], y: cut.via[1] }, { x: e[0], y: e[1] }, u), c = mix(a, b, u); n[0] = c.x; n[1] = c.y; } this.now = n; }
    else if (stage === 'hold') this.now = between(this.base, all(cut.on ?? cut.end), cut.thrust ? 0 : smooth(u));
    else this.now = between(this.base, rest, smooth(u));
  }
  /** Exactly so, in one hand only: to throw it. */
  lay(g: Grip, way: 1 | -1 = -1) { this.now = this.base = all(g); this.single = true; this.way = way; this.stage = null; } private single = false; private way: 1 | -1 = -1;
  /** Where it is now. */ get grip(): Grip { return this.now; }
  /** Out of his hand. */ lose() { this.wants = this.blade = null; this.out = 0; this.single = false; }
  /** Lays it into the hands of that pose. `k`: how much of him is ready to fight; the rest just carries it. `one`: a free arm for each hand. */
  hold(p: Pose, k: number, arms: readonly boolean[], floor: (x: number) => number = () => -Infinity): Pose {
    const { blade } = this; if (!blade || this.out <= 0) return p; const one = this.one = arms[0] ? 0 : 1; if (!arms[one]) return p; const f = p.facing, q = { ...p, elbows: [...p.elbows], hands: [...p.hands] };
    const c = mix(p.shoulders[0], p.shoulders[1], .5), [x, y, deg, slid] = this.now, mine = { x: c.x + f * x, y: c.y + y }, put = (i: number, to: Vec) => { [q.elbows[i], q.hands[i]] = bend(q.shoulders[i], to, SIZE.upper, SIZE.fore, i === one ? this.way : -1, f); };
    if (k > 0) put(one, mix(p.hands[one], mine, k));
    if (this.out < 1) { const reach = Math.sin(Math.PI * this.out) ** .7; put(one, mix(q.hands[one], this.stowed(p).at, reach)); }
    const h = q.hands[one], e = q.elbows[one], arm = Math.atan2(h.y - e.y, (h.x - e.x) * f), swing = Math.atan2(Math.sin(arm + Math.PI / 2), Math.cos(arm + Math.PI / 2));
    const carried = blade.level !== undefined ? blade.level * RAD + .12 * swing : -Math.PI / 2 + swing + blade.hangs! * RAD; this.turn = lerp(carried, deg * RAD, k); this.slid = slid * k;
    const l = blade.long + this.slid, lowest = Math.max(floor(h.x), floor(h.x + f * Math.cos(this.turn) * l)) + .03, dips = (lowest - h.y) / l; if (Math.sin(this.turn) < dips) { const a = Math.asin(clamp(dips, -1, 1)); this.turn = Math.cos(this.turn) < 0 ? -Math.PI - a : a; } // not into the ground
    const two = 1 - one; if (blade.second && !this.single && arms[two] && k > 0) put(two, mix(p.hands[two], this.along(h, -(blade.second - this.slid * .75), f), k)); return q;
  }
  /** A place on it, so far ahead of that hand, m. */
  along(hand: Vec, d: number, f: number, turn = this.turn): Vec { return { x: hand.x + f * Math.cos(turn) * d, y: hand.y + Math.sin(turn) * d }; }
  /** Where he wears it. */
  stowed(p: Pose): { at: Vec; turn: number } {
    const f = p.facing, { worn } = this.blade!, angle = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, (b.x - a.x) * f);
    if (worn === 'thigh') return { at: mix(p.hips[1], p.knees[1], .25), turn: angle(p.hips[1], p.knees[1]) };
    const up = angle(p.spine[0], p.spine[3]); if (worn === 'back') return { at: { x: p.spine[2].x - f * .13 * Math.sin(up), y: p.spine[2].y + .13 * Math.cos(up) }, turn: up + .22 };
    return { at: { x: p.pelvis.x + f * .1 * Math.sin(up), y: p.pelvis.y + .07 }, turn: up + Math.PI * .72 };
  }
}
