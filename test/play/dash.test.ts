import { describe, expect, it } from 'vitest';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, FLAT = () => 0;
type Way = 'forth' | 'back';
/** Presses a dash button at these moments and watches the real body. */
function dash(way: Way, presses: number[], { ground = FLAT as (x: number) => number, x = 0, facing = 1 as 1 | -1, control = .5, heavy = 1, input = {}, seconds = 3.5, each = (_: Puppet, __: number) => {} } = {}) {
  const p = new Puppet(ground, x), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = heavy; b.place(x, facing, .95); Object.assign(b.input, input);
  const r = { p, b, states: new Set<string>(), far: 0, time: 0, fast: 0, gap: 0, low: 9, springs: 0, shadows: 0, turned: 0 }; let x0 = x, was = false, tilt = 0, before = 0;
  for (let t = 0; t < seconds; t += DT) {
    if (presses.some(q => Math.abs(q - t) < DT / 2)) { if (Math.abs(presses[0] - t) < DT / 2) x0 = b.x; b.input[way] = true; }
    each(p, t); p.step(DT); r.states.add(p.state); const q = p.pose(), busy = b.dashing || b.flipping || b.rolling;
    if (t > presses[0] - DT) { r.gap = Math.max(r.gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y)); r.fast = Math.max(r.fast, Math.abs(q.pelvis.x - before) / DT); r.low = Math.min(r.low, ...[...q.knees, ...q.hands].map(v => v.y - ground(v.x))); }
    before = q.pelvis.x; if (busy) { r.time += DT; r.far = (b.x - x0) * facing; } if (b.flipping && !was) r.springs++; was = b.flipping; if (b.streaking) r.shadows++;
    r.turned += Math.atan2(Math.sin(q.tilt - tilt), Math.cos(q.tilt - tilt)); tilt = q.tilt;
  }
  return r;
}

describe('dash', () => {
  for (const facing of [1, -1] as const) {
    it(`forward: at once, far faster than a sprint, and it stops there (${facing})`, () => {
      const r = dash('forth', [1], { facing }); expect(r.far).toBeGreaterThan(1.9); expect(r.far).toBeLessThan(2.6); expect(r.time).toBeLessThan(.48); expect(r.fast).toBeGreaterThan(13); expect(r.shadows).toBe(0);
      expect([...r.states]).toEqual(['up']); expect(r.gap).toBeLessThan(.1); expect(r.low).toBeGreaterThan(.1); expect(Math.abs(r.b.vx)).toBeLessThan(.1); expect(r.b.facing).toBe(facing);
    });
    it(`forward twice: a slide and out of it a roll, which leaves shadows (${facing})`, () => {
      for (const second of [1.08, 1.17, 1.25, 1.34]) { let rolls = 0, was = false, slid = 0; const r = dash('forth', [1, second], { facing, each: p => { if (p.brain.rolling && !was) rolls++; was = p.brain.rolling; if (p.brain.dashing) slid++; } }); expect(rolls).toBe(1); expect(slid * DT).toBeGreaterThan(.15); expect(Math.abs(r.turned - 2 * Math.PI * 1)).toBeLessThan(.6); expect(r.far).toBeGreaterThan(3.5); expect(r.far).toBeLessThan(5.5); expect(r.time).toBeLessThan(1.15); expect(r.shadows).toBeGreaterThan(15); expect(r.fast).toBeGreaterThan(12); expect([...r.states]).toEqual(['up']); expect(r.gap).toBeLessThan(.16); }
    });
    it(`back: away from the front, still facing it (${facing})`, () => {
      const r = dash('back', [1], { facing }); expect(r.far).toBeLessThan(-1.4); expect(r.far).toBeGreaterThan(-2.1); expect(r.time).toBeLessThan(.36); expect(r.b.facing).toBe(facing); expect([...r.states]).toEqual(['up']); expect(r.springs).toBe(0); expect(r.shadows).toBe(0); expect(r.gap).toBeLessThan(.1);
    });
    it(`back twice: one quick back handspring (${facing})`, () => {
      for (const second of [1.08, 1.17, 1.25, 1.34]) { const r = dash('back', [1, second], { facing }); expect(r.springs).toBe(1); expect(r.far).toBeLessThan(-3); expect(r.time).toBeLessThan(.85); expect(Math.abs(r.turned + 2 * Math.PI)).toBeLessThan(.6); expect([...r.states]).toEqual(['up']); expect(r.b.facing).toBe(facing); expect(r.gap).toBeLessThan(.25); expect(r.low).toBeGreaterThan(-.06); }
    });
  }
  it('a moment of gathering, a burst, a long settling', () => {
    const go: number[] = []; let x0 = 0; dash('forth', [1], { each: p => { if (p.brain.dashing) go.push(p.brain.x); else if (!go.length) x0 = p.brain.x; } });
    const at = (t: number) => (go[Math.round(t / DT)] - x0) / (go[go.length - 1] - x0); expect(at(.07)).toBeLessThan(.1); expect(at(.2)).toBeGreaterThan(.55); expect(at(.27)).toBeGreaterThan(.78); expect(at(.36)).toBeLessThan(.985);
  });
  it('forward he slides: both feet on the ground all the way, a little crouched', () => {
    for (const presses of [[1], [1, 1.17]]) for (const input of [{}, { move: 1, run: 1 }]) { let up = 0, hip = 9, n = 0; dash('forth', presses, { input, each: p => { if (!p.brain.dashing) { n = 0; return; } if (++n < 10) return; const q = p.pose(); up = Math.max(up, ...q.ankles.map(a => a.y - .08)); hip = Math.min(hip, q.pelvis.y); } }); expect(up).toBeLessThan(.045); expect(hip).toBeGreaterThan(.5); expect(hip).toBeLessThan(.85); }
  });
  it('two slow presses, without the wait, are two single dashes', () => { const free = { each: (p: Puppet) => { p.brain.dashWait = 0; } }, r = dash('forth', [1, 1.6], free); expect(r.shadows).toBe(0); expect(r.far).toBeGreaterThan(3.8); const s = dash('back', [1, 1.6], free); expect(s.springs).toBe(0); expect(s.far).toBeLessThan(-2.8); });
  it('the quick handspring leaves shadows, and so does the recovery after a blast', () => {
    expect(dash('back', [1, 1.15]).shadows).toBeGreaterThan(30);
    const p = new Puppet(() => 0, 0), b = p.brain; b.control = 1; for (let i = 0; i < 60; i++) p.step(DT); expect(b.streaking).toBe(false); p.blast({ x: b.x + 2, y: .1 }); let n = 0;
    for (let i = 0; i < 600; i++) { p.step(DT); if (b.streaking) n++; } expect(n).toBeGreaterThan(100); expect(b.streaking).toBe(false);
  });
  it('the handspring takes 40% mastery and room; without them it is a longer dash', () => {
    const low = dash('back', [1, 1.15], { control: .35 }); expect(low.springs).toBe(0); expect(low.far).toBeLessThan(-2.4); expect(dash('back', [1, 1.15], { control: .4 }).springs).toBe(1);
    const wall = dash('back', [1, 1.15], { ground: x => (x < -3 ? 4 : 0) }); expect(wall.springs).toBe(0); expect([...wall.states]).toEqual(['up']); expect(wall.b.x).toBeGreaterThan(-2.8);
  });
  it('stops short of a wall and of an edge, twice as well, and does nothing right in front of one', () => {
    for (const presses of [[1], [1, 1.15]]) for (const far of [.7, 1.5, 3, 4.5]) for (const end of [4, -3]) { const r = dash('forth', presses, { ground: x => (x > far ? end : 0) }); expect([...r.states], `${far} ${end}`).toEqual(['up']); expect(r.b.x).toBeLessThan(far - .15); expect(r.b.pose.pelvis.y).toBeGreaterThan(.8); }
  });
  it('from a run and a sprint it runs on, and back out of a run it turns the speed around', () => {
    for (const input of [{ move: 1, run: 1 }, { move: 1, sprint: 1 }]) { const r = dash('forth', [2, 2.15], { input }); expect([...r.states]).toEqual(['up']); expect(r.b.vx).toBeGreaterThan(3); expect(r.gap).toBeLessThan(.15); const s = dash('back', [2], { input }); expect([...s.states]).toEqual(['up']); expect(s.far).toBeLessThan(-1.2); }
  });
  it('follows gentle ground up and down, at any weight', () => { for (const slope of [-.3, .3]) for (const heavy of [.6, 1.8]) for (const way of ['forth', 'back'] as const) { const r = dash(way, [1], { ground: x => x * slope, heavy }); expect([...r.states]).toEqual(['up']); expect(Math.abs(r.far)).toBeGreaterThan(1.2); expect(r.gap).toBeLessThan(.15); } });
  /** Seconds at which a move started: the step itself or the handspring. */
  const starts = (way: Way, presses: number[], o = {}) => { const at: number[] = []; let was = false; const r = dash(way, presses, { seconds: presses.at(-1)! + 1.5, ...o, each: (p, t) => { const on = p.brain.dashing || p.brain.flipping; if (on && !was) at.push(+t.toFixed(1)); was = on; } }); return { at, r }; };
  it('back: four times, then not before 10 seconds and the 3 of the first bar', () => { expect(starts('back', [1, 1.8, 2.6, 3.4, 5, 9, 16, 16.6, 20]).at).toEqual([1, 1.8, 2.6, 3.4, 16.6]); /* the only one he had: gone again */ });
  const level = (r: ReturnType<typeof dash>) => r.b.fists.spirit.level;
  it('forth: no waiting, one after the other, until the energy is gone; the last one takes what is left', () => {
    const dry = { each: (p: Puppet) => { p.brain.fists.spirit.keeps = 0; } }, many = [1, 1.6, 2.2, 2.8, 3.4, 4, 4.6];
    const go = (from: number, presses: number[]) => { const at: number[] = []; let was = false; const r = dash('forth', presses, { seconds: presses.at(-1)! + 1, each: (p, t) => { dry.each(p); if (t < DT / 2) p.brain.fists.spirit.level = from; if (p.brain.dashing && !was) at.push(+t.toFixed(1)); was = p.brain.dashing; } }); return { at, left: level(r) }; };
    expect(go(.6, many)).toEqual({ at: [1, 1.6, 2.2, 2.8], left: 0 }); expect(go(1, many).at).toHaveLength(7); expect(go(1, many).left).toBeLessThan(.01); expect(go(.2, many).at).toEqual([1, 1.6]); expect(go(0, many).at).toEqual([]);
  });
  it('by itself the energy comes back as far as 60%, and when it was all gone there must first be enough for a whole dash', () => {
    const at: number[] = []; let was = false, low = 1; const r = dash('forth', [1, 2, 3, 4.5, 14], { seconds: 27, each: (p, t) => { if (t < DT / 2) p.brain.fists.spirit.level = .05; if (p.brain.dashing && !was) at.push(+t.toFixed(1)); was = p.brain.dashing; if (t > 1) low = Math.min(low, p.brain.fists.spirit.level); } });
    expect(at).toEqual([1, 4.5, 14]); expect(low).toBe(0); expect(level(r)).toBeCloseTo(.6, 3);
  });
  it('the quick second press belongs to the same dash and costs nothing more', () => { const cost = (...at: number[]) => level(dash('forth', at, { seconds: at.at(-1)! + .2, each: p => { p.brain.fists.spirit.keeps = 0; } })); expect(cost(1)).toBeCloseTo(.45, 5); for (const second of [1.08, 1.2, 1.35]) expect(cost(1, second)).toBeCloseTo(.45, 5); });
  it('the two dashes do not share anything, and a press that does nothing costs nothing', () => {
    const back = dash('back', [1]); expect(level(back)).toBe(.6); expect(back.b.stepsBack).toBe(3); expect(dash('forth', [1]).b.stepsBack).toBe(4);
    expect(level(dash('forth', [1], { ground: u => (u > .5 ? 4 : 0) }))).toBe(.6);
    expect(level(dash('forth', [1.45], { each: (p, t) => { if (Math.abs(t - 1) < DT / 2) p.brain.input.jump = true; } }))).toBe(.6);
  });
  it('the energy comes back while he is knocked down too, and the recovery after a blast needs none', () => {
    const r = dash('forth', [1], { seconds: 2.2, each: (p, t) => { if (Math.abs(t - 1.2) < DT / 2) p.punch(3, { x: -260, y: 0 }, p.centre(3)); } }); expect(r.states.has('down')).toBe(true); expect(level(r)).toBeCloseTo(.45 + 1.2 * .06, 1);
    const p = new Puppet(() => 0, 0), b = p.brain; b.control = 1; b.waits.back = 10; p.blast({ x: b.x + 2, y: .1 }); let n = 0; for (let i = 0; i < 300; i++) { p.step(DT); if (b.streaking) n++; } expect(n).toBeGreaterThan(50);
  });
  it('not in the air', () => { const r = dash('forth', [1.45], { each: (p, t) => { if (Math.abs(t - 1) < DT / 2) p.brain.input.jump = true; } }); expect(r.time).toBe(0); });
  it('a heavy hit during it knocks the character down', () => { const r = dash('forth', [1, 1.1], { seconds: 6, each: (p, t) => { if (Math.abs(t - 1.2) < DT / 2) p.punch(3, { x: -260, y: 0 }, p.centre(3)); } }); expect(r.states.has('down')).toBe(true); expect(r.p.state).toBe('up'); });
  for (const seed of [4, 23]) it(`mashed with everything else it never breaks, seed ${seed}`, { timeout: 30000 }, () => {
    let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, seed > 9 ? -20 : 0), b = p.brain; b.agility = 1.6; b.control = .5; b.dashWait = 0;
    for (let k = 0; k < 60 / DT; k++) {
      b.fists.spirit.level = 1;
      if (R() < .008) Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), sprint: +(R() < .3), crouch: R() < .1 }); if (R() < .008) b.input.jump = true; if (R() < .004) b.input.flip = true; if (R() < .02) b.input[R() < .5 ? 'forth' : 'back'] = true;
      p.step(DT); const q = p.pose(); for (const v of [q.head, q.pelvis, ...q.hands, ...q.ankles]) if (!Number.isFinite(v.x + v.y)) throw new Error('broken pose');
      if ((b.dashing || b.flipping) && q.pelvis.y < course(q.pelvis.x) + .1) throw new Error(`in the ground at ${b.x}`);
    }
  });
});
