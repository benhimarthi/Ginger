import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course } from '../../src/domain/terrain';

const DT = 1 / 120;
/** The low wall stands from -20 to -21 and is 1.1 m high, the tall one starts at -60. */
function go(x: number, input: object, press: number, hold: number, seconds: number, each: (p: Puppet, t: number) => void = () => {}, control = 0) {
  const p = new Puppet(course, x), b = p.brain; b.agility = 1.6; b.control = control; let hit = 0, result = '';
  for (let t = 0; t < seconds; t += DT) {
    if (!hit) Object.assign(b.input, input); else b.input.move = 0;
    if (Math.abs(t - press) < DT / 2) b.input.jump = true; b.input.charge = t > press - .01 && t < press + hold;
    p.step(DT); if (p.state === 'down' && !hit) { hit = t; result = p.last.result; } each(p, t);
  }
  return { p, hit, result };
}

describe('walls', () => {
  for (const [name, input] of [['walk', {}], ['run', { run: 1 }], ['sprint', { sprint: 1 }]] as const) for (const x of [-15, -55]) it(`${name} from ${x}: stops in front of a wall without a crash`, () => {
    const { p, hit } = go(x, { move: -1, ...input }, 99, 0, 7); const face = x === -15 ? -20 : -60;
    expect(hit).toBe(0); expect(p.brain.x).toBeGreaterThan(face + .3); expect(p.brain.x).toBeLessThan(face + .75); expect(Math.abs(p.brain.vx)).toBeLessThan(.1);
    for (const h of p.pose().ankles) expect(h.y).toBeLessThan(.2);
  });
  for (const [name, x, input, press] of [['run', -52, { run: 1 }, .8], ['sprint', -48, { sprint: 1 }, .6]] as const) it(`${name}: jumping into the tall wall goes limp at once, bounces back, and gets up again`, () => {
    let near = 9, back = 0, speed = 0, deep = 0; const r = go(x, { move: -1, ...input }, press, 1.1, 9, (p, t) => {
      const c = p.centre(3); if (p.state === 'down') { near = Math.min(near, c.x + 60); back = Math.max(back, c.x + 60); speed = Math.max(speed, p.probe()[3].v); }
      if (t > .1) for (const q of p.probe()) deep = Math.max(deep, -60 - q.at.x);
    });
    expect(r.hit).toBeGreaterThan(press + 1); expect(r.result).toBe('hit a wall'); expect(near).toBeGreaterThan(0); expect(back - near).toBeGreaterThan(.4);
    expect(deep).toBeLessThan(.15); expect(r.p.state).toBe('up'); expect(r.p.pose().head.y).toBeGreaterThan(1.4);
  });
  it('a charged leap clears the low wall', () => {
    const { p, hit } = go(-12, { move: -1, run: 1 }, 1.2, .75, 5); expect(hit).toBe(0); expect(p.brain.x).toBeLessThan(-22);
  });
  it('a leap that is too short crashes into the low wall', () => { const r = go(-12, { move: -1, run: 1 }, .6, .6, 4); expect(r.result).toBe('hit a wall'); });
  for (const x of [-20.8, -20.65, -20.5, -20.35]) for (const move of [1, -1]) for (const pace of [{}, { run: 1 }, { sprint: 1 }]) it(`goes off the low wall from ${x} to ${move > 0 ? 'the right' : 'the left'} (${Object.keys(pace)[0] ?? 'walk'}), falls and lands on its feet`, () => {
    let air = 0, gap = 0; const { p, hit } = go(x, { move, ...pace }, 99, 0, 2.5, q => { if (!q.brain.grounded) air++; gap = Math.max(gap, Math.abs(q.brain.pose.pelvis.y - q.pose().pelvis.y)); });
    expect(air).toBeGreaterThan(20); expect(hit).toBe(0); expect(gap).toBeLessThan(.12); expect(p.brain.x * move).toBeGreaterThan(move > 0 ? -19 : 22); expect(p.pose().pelvis.y - course(p.brain.x)).toBeLessThan(1);
  });
  it('flying into the 70 degree wall is a crash too', () => { const r = go(29.8, { move: 1, sprint: 1 }, .05, .55, 9); expect(r.hit).toBeGreaterThan(0); expect(r.p.state).toBe('up'); });
  describe('jump control', () => {
    /** One full leap at the tall wall. */
    const leap = (sprint: boolean, control: number, kick = false) => {
      let held = 0, feet = 9, hand = 9, still = 9, off = 0, up = 0;
      const r = go(sprint ? -48 : -52, { move: -1, run: 1, sprint: +sprint }, sprint ? .6 : .8, 1.1, 7, (p, t) => {
        const b = p.brain, q = p.pose();
        if (b.perched) {
          held += DT; if (held > .3 && held < .45) { feet = Math.min(feet, Math.max(...q.ankles.map(a => Math.abs(a.x + 60)))); hand = Math.min(hand, Math.max(...q.hands.map(h => Math.abs(h.x + 60)))); still = Math.min(still, Math.abs(b.vx)); }
          if (kick && held > .4) b.input.jump = true;
        } else if (held && !b.grounded) off = Math.max(off, b.x + 60);
        // From the wall down to standing, no arm is thrown up.
        if (held > .1) for (const h of q.hands) up = Math.max(up, h.y - q.shoulders[0].y);
        for (const a of [...q.knees, ...q.hands, q.head]) expect(a.x).toBeGreaterThan(-60.12);
      }, control);
      return { ...r, held, feet, hand, still, off, up };
    };
    it('decides between a crash and a landing, by speed', () => {
      expect([0, .2, .5, 1].map(k => leap(false, k).result)).toEqual(['hit a wall', 'hit a wall', '', '']);
      expect([0, .5, 1].map(k => leap(true, k).result)).toEqual(['hit a wall', 'hit a wall', '']);
    });
    it('lands with both feet and both hands on the wall, holds, then slides down and stands', () => {
      const r = leap(false, 1); expect(r.feet).toBeLessThan(.13); expect(r.hand).toBeLessThan(.1); expect(r.up).toBeLessThan(.4); expect(r.still).toBeLessThan(.5); expect(r.held).toBeGreaterThan(1);
      expect(r.p.state).toBe('up'); expect(r.p.brain.grounded).toBe(true); expect(r.p.pose().pelvis.y).toBeGreaterThan(.85); expect(r.p.pose().pelvis.y).toBeLessThan(1);
    });
    it('jump kicks off the wall, away from it', () => { const r = leap(false, 1, true); expect(r.off).toBeGreaterThan(2); expect(r.p.state).toBe('up'); });
  });
});
