import { describe, expect, it } from 'vitest';
import { Foley } from '../../src/app/play/foley';
import { LADDERS } from '../../src/domain/ladder';
import { course, ROPES, TOWER } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, FLAT = () => 0;
/** Plays for a while and writes down every sound. */
function hear(p: Puppet, seconds: number, each: (t: number) => void = () => {}) {
  const heard: { t: number; name: string; gain: number }[] = [], most: Record<string, number> = {}; let t = 0;
  const f = new Foley({ play: (name, gain) => heard.push({ t, name, gain }), level: (name, gain) => { most[name] = Math.max(most[name] ?? 0, gain); } });
  for (; t < seconds; t += DT) { each(t); p.step(DT); f.step(DT, p); }
  const of = (name: string) => heard.filter(h => h.name === name); return { heard, most, of, names: new Set(heard.map(h => h.name)) };
}
const made = (ground: (x: number) => number = FLAT, x = 0, control = .5) => { const p = new Puppet(ground, x, ROPES, [], LADDERS); p.brain.agility = 1.6; p.brain.control = control; return p; };

describe('sounds', () => {
  it('standing still is silent', () => { const p = made(), r = hear(p, 3); expect(r.heard).toEqual([]); expect(r.most.wind).toBe(0); expect(r.most.slide).toBe(0); });
  it('every step is heard, evenly, louder and quicker the faster it goes', () => {
    const go = (input: object) => { const p = made(); Object.assign(p.brain.input, { move: 1 }, input); const s = hear(p, 5).of('step').filter(h => h.t > 2); const gaps = s.slice(1).map((h, i) => h.t - s[i].t); return { n: s.length, gain: s.reduce((a, h) => a + h.gain, 0) / s.length, odd: Math.max(...gaps) / Math.min(...gaps) }; };
    const walk = go({}), run = go({ run: 1 }), sprint = go({ sprint: 1 }); expect(walk.n).toBeGreaterThan(3); expect(run.n).toBeGreaterThan(walk.n); expect(run.gain).toBeGreaterThan(walk.gain * 1.3); expect(sprint.gain).toBeGreaterThan(run.gain); for (const r of [walk, run, sprint]) expect(r.odd).toBeLessThan(1.7);
  });
  it('a jump: off the ground, then down once', () => { const r = hear(made(), 3, t => {}); expect(r.heard.length).toBe(0); const p = made(), j = hear(p, 3, t => { if (Math.abs(t - .5) < DT / 2) p.brain.input.jump = true; }); expect(j.of('jump').length).toBe(1); expect(j.of('land').length).toBe(1); expect(j.of('land')[0].t).toBeGreaterThan(j.of('jump')[0].t + .3); });
  it('a whoosh for every turn of a flip, and wind in a long fall', () => {
    const flip = (h: number) => { const p = made(x => (x < -.3 ? -h : 0)); return hear(p, 5, t => { if (Math.abs(t - .5) < DT / 2) p.brain.input.flip = true; }); };
    const low = flip(0), high = flip(16); expect(low.of('spin').length).toBe(1); expect(low.of('land').length).toBe(1); expect(low.most.wind).toBe(0); expect(high.of('spin').length).toBe(3); expect(high.most.wind).toBeGreaterThan(.7); expect(high.names).toContain('body');
  });
  it('dash, roll, slide and grenade', () => {
    const p = made(); let r = hear(p, 2, t => { if (Math.abs(t - .5) < DT / 2) p.brain.input.forth = true; }); expect(r.of('dash').length).toBe(1); expect(r.most.slide).toBeGreaterThan(.2);
    const q = made(); q.brain.input.move = 1; q.brain.input.run = 1; r = hear(q, 4, t => { q.brain.input.crouch = t > 2 && t < 2.1; }); expect(r.of('roll').length).toBe(1);
    const g = made(FLAT, 0, 0); r = hear(g, 1.5, t => { if (Math.abs(t - .5) < DT / 2) g.blast({ x: .6, y: .1 }, 2); }); expect(r.of('boom').length).toBe(1); expect(r.names).toContain('snap'); expect(r.names).toContain('body');
    const far = made(); r = hear(far, 1, t => { if (Math.abs(t - .5) < DT / 2) far.blast({ x: 20, y: .1 }); }); expect(r.of('boom')[0].gain).toBeLessThan(.4);
  });
  it('knocks on the rungs of a ladder, hands on a wall, a creaking rope', () => {
    const p = made(course, TOWER.from - 2); Object.assign(p.brain.input, { move: 1, run: 1 }); expect(hear(p, 6).of('rung').length).toBeGreaterThan(8);
    const w = made(x => (x > 2 ? 2.2 : 0)); w.brain.input.move = 1; let r = hear(w, 6, t => { if (Math.abs(t - 1.5) < DT / 2) w.brain.input.jump = true; }); expect(w.brain.x).toBeGreaterThan(2); expect(r.of('hand').length).toBeGreaterThan(0);
    const s = made(course, ROPES[0].x - 4); s.brain.place(s.brain.x, 1, .95); s.brain.input.move = 1; s.brain.input.run = 1; let on = 0; r = hear(s, 9, () => { const b = s.brain; if (!on && b.x > ROPES[0].x - 1.8) { on = 1; b.input.jump = true; } if (b.hanging) b.input.move = Math.sign(b.vx) || 1; }); expect(r.of('rope').length).toBeGreaterThan(1);
  });
});
