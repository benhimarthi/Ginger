/** What makes a blow feel as heavy as it is: time nearly stops for a moment where it lands, the picture jolts, and the foot leaves a swoosh behind it. */
import { clamp, lerp, type Vec } from '../../domain/math';
import type { Fight } from '../../physics/fight';
import type { Puppet } from '../../physics/puppet';

/** The push of a blow that is hardly felt, and of the hardest, N·s. */
const LIGHT = 20, HARD = 147;
/** How long time stands still for them, s, and how much of it goes on. */
const STOPS = [.02, .14], CREEPS = .04;
/** How far the hardest moves the picture, m; how fast it swings, and calms down. */
const JOLT = .1, SWINGS = 62, CALMS = 11;
/** The burst stays with the fist or foot for the first moment, then where that is, s. */
const STICKS = .05, SHOWS = .3;
/** How long the swoosh of a foot hangs in the air, s, and of how many places it is made. */
const HANGS = .13;
export const SWOOSH = 14;

export const weight = (push: number) => clamp((push - LIGHT) / (HARD - LIGHT), 0, 1);

/** A blow that has just landed, for the picture. */
export interface Mark { at: Vec; age: number; blocked: boolean; /** Which way it went, and how hard: 0 to 1. */ way: number; weight: number }

export class Impact {
  marks: (Mark & { by: Puppet; tip: Vec | null })[] = [];
  private stop = 0; private age = 9; private power = 0; private way = 1; private swept = new Map<Puppet, { knee: Vec; tip: Vec; age: number }[]>();
  /** A blow has landed. */
  feel(push: number, way: number, blocked = false) {
    const k = weight(push) * (blocked ? .75 : 1); if (k <= 0) return;
    this.stop = Math.max(this.stop, lerp(STOPS[0], STOPS[1], k)); this.power = Math.max(k, this.power * Math.exp(-CALMS * this.age)); this.age = 0; this.way = way;
  }
  /** Of so many seconds, how many go on in the game. */
  pass(real: number) { this.age += real; const held = Math.min(real, this.stop); this.stop -= held; return real - held * (1 - CREEPS); }
  /** Where the picture is off its place. */
  get jolt(): Vec { const a = this.power ** 2 * JOLT * Math.exp(-CALMS * this.age); return a < .001 ? { x: 0, y: 0 } : { x: this.way * a * Math.cos(this.age * SWINGS), y: -a * .5 * Math.sin(this.age * SWINGS * 1.3) }; }
  /** The fist or the sole that strikes. */
  private end(q: Puppet): Vec | null { const { fists } = q.brain, s = fists.blow; if (!s || s.sweeps || s.knee || s.grabs) return null; const p = q.pose(), e = (s.leg ? p.ankles : p.hands)[fists.side]; return { ...e }; }
  /** After each step of the game. */
  step(dt: number, fight: Fight) {
    for (const m of this.marks) { m.age += dt; const { fists } = m.by.brain, tip = m.age < STICKS && (fists.doing === 'strike' || fists.doing === 'hold') ? this.end(m.by) : null; if (tip && m.tip) { m.at.x += tip.x - m.tip.x; m.at.y += tip.y - m.tip.y; } m.tip = tip; }
    this.marks = this.marks.filter(m => m.age < SHOWS);
    for (const b of fight.blows) if (!b.age) { const by = fight.all[b.by], tip = this.end(by); this.marks.push({ at: { ...(tip ?? b.at) }, age: 0, blocked: b.blocked, way: Math.sign(b.at.x - by.centre(0).x) || 1, weight: weight(b.push), by, tip }); }
    for (const b of fight.blows) if (!b.age) this.feel(b.push, Math.sign(b.at.x - fight.all[b.by].centre(0).x) || 1, b.blocked);
    for (const q of fight.all) {
      const { fists } = q.brain, s = fists.blow, kicks = q.state === 'up' && !!s && !s.grabs && !s.both && (fists.doing === 'strike' || fists.doing === 'hold'), was = this.swept.get(q); if (!kicks && !was) continue;
      const list = (was ?? []).filter(p => (p.age += dt) < HANGS); if (kicks) { const p = q.pose(), i = fists.side; list.push(s!.leg ? { knee: { ...p.knees[i] }, tip: { ...p.ankles[i] }, age: 0 } : { knee: { ...p.elbows[i] }, tip: { ...p.hands[i] }, age: 0 }); }
      list.length ? this.swept.set(q, list) : this.swept.delete(q);
    }
  }
  /** The swoosh behind each striking foot or fist: a band that is widest at the foot and thins out behind it, given by turns outside and inside. */
  get swooshes(): Vec[][] {
    return [...this.swept.values()].filter(l => l.length > 2).map(l => Array.from({ length: SWOOSH }, (_, k) => {
      const at = k / (SWOOSH - 1) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(at)), t = at - i, a = l[i], b = l[i + 1], tip = { x: lerp(a.tip.x, b.tip.x, t), y: lerp(a.tip.y, b.tip.y, t) }, knee = { x: lerp(a.knee.x, b.knee.x, t), y: lerp(a.knee.y, b.knee.y, t) };
      const wide = .6 * (1 - lerp(a.age, b.age, t) / HANGS); return [tip, { x: lerp(tip.x, knee.x, wide), y: lerp(tip.y, knee.y, wide) }];
    }).flat());
  }
}
