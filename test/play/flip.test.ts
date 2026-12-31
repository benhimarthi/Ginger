import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course } from '../../src/domain/terrain';

const DT = 1 / 120, FLAT = () => 0;
/** Walks or stands for a while, then presses flip. */
function flip(input: object, { ground = FLAT as (x: number) => number, x = 0, facing = 1 as 1 | -1, warm = 2.5, seconds = 2.5, control = .5, luck = 23 } = {}) {
  const p = new Puppet(ground, x), b = p.brain; b.agility = 1.6; b.control = control; b.luck = luck; if (b.facing !== facing) { b.input.move = facing * .3; for (let t = 0; t < .5; t += DT) p.step(DT); b.input.move = 0; }
  Object.assign(b.input, input); for (let t = 0; t < warm; t += DT) p.step(DT);
  const x0 = b.x, states = new Set<string>(); let turned = 0, tilt = p.pose().tilt, cut = 0, gap = 0, top = 0, arch = 0, flips = 0, was = false, end = x0; b.input.flip = true;
  for (let t = 0; t < seconds; t += DT) {
    p.step(DT); const q = p.pose(); states.add(p.state); if (b.flipping && !was) flips++; if (was && !b.flipping) end = b.x; was = b.flipping;
    turned += Math.atan2(Math.sin(q.tilt - tilt), Math.cos(q.tilt - tilt)); tilt = q.tilt; top = Math.max(top, q.pelvis.y - ground(q.pelvis.x));
    if (p.state === 'up') gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
    if (b.flipping) { for (const v of [q.head, ...q.hands, ...q.knees, ...q.ankles]) cut = Math.max(cut, ground(v.x) - v.y); if (Math.abs(q.pelvis.y - q.spine[3].y) < .2 && Math.hypot(q.ankles[0].x - q.hands[0].x, q.ankles[0].y - q.hands[0].y) > 1.5) arch++; }
  }
  return { b, p, turned, way: (end - x0) * b.facing, states: [...states], cut, gap, top, arch, flips };
}

describe('the flip button on open ground', () => {
  for (const facing of [1, -1] as const) {
    it(`standing: one backflip, travelling backwards, still facing the same way (${facing})`, () => {
      const r = flip({}, { facing }); expect(r.b.facing).toBe(facing); expect(r.flips).toBe(1); expect(r.states).toEqual(['up']); expect(r.turned).toBeLessThan(-5.6); expect(r.turned).toBeGreaterThan(-7);
      expect(r.way).toBeLessThan(-1.2); expect(r.way).toBeGreaterThan(-2.4); expect(r.arch).toBeGreaterThan(4); expect(r.top).toBeGreaterThan(1.5); expect(r.cut).toBeLessThan(.04); expect(r.gap).toBeLessThan(.12); expect(Math.abs(r.b.vx)).toBeLessThan(.1);
    });
    it(`walking backwards out of it, running it flies on, sprinting it turns forwards (${facing})`, () => {
      const walk = flip({ move: facing }, { facing }); expect(walk.turned).toBeLessThan(-5); expect(walk.way).toBeLessThan(-.5);
      const run = flip({ move: facing, run: 1 }, { facing }); expect(run.turned).toBeLessThan(-5); expect(run.way).toBeGreaterThan(3);
      const sprint = flip({ move: facing, sprint: 1 }, { facing }); expect(sprint.turned).toBeGreaterThan(5); expect(sprint.way).toBeGreaterThan(4);
      for (const r of [walk, run, sprint]) { expect(r.flips).toBe(1); expect(r.states).toEqual(['up']); expect(r.cut).toBeLessThan(.06); expect(r.gap).toBeLessThan(.12); }
    });
  }
  it('a beginner gets half way round and comes down badly; with more skill it works now and then, from 40% always', () => {
    const tries = (control: number, input: object, n = 12) => { let bad = 0; for (let k = 0; k < n; k++) { const r = flip(input, { control, luck: 100 + k * 7919, seconds: 8, warm: 1.6 }); expect(r.flips).toBe(1); expect(r.p.state).toBe('up'); const down = r.states.includes('down'); if (down) { bad++; expect(r.p.fell?.badly).toBe(true); expect(r.p.fell!.damage).toBeGreaterThan(4); expect(r.p.fell!.damage).toBeLessThan(45); expect(r.p.dead).toBe(false); } else expect(r.p.fell).toBeNull(); } return bad / n; };
    expect(tries(0, {})).toBe(1); const some = tries(.3, {}); expect(some).toBeGreaterThan(.4); expect(some).toBeLessThan(1); expect(tries(.4, {}, 4)).toBe(0);
    for (const input of [{ move: 1 }, { move: 1, run: 1 }, { move: 1, sprint: 1 }]) expect(tries(0, input, 4)).toBe(1);
  });
  it('an obstacle is still vaulted without the skill to flip over it', () => {
    const block = (x: number) => (x > 7.5 && x < 8.1 ? 1 : 0);
    for (const input of [{ move: 1, run: 1 }, { move: 1, sprint: 1 }]) for (const press of ['jump', 'flip'] as const) for (const [control, flips] of [[.35, 0], [.4, 1]]) {
      const p = new Puppet(block, 0), b = p.brain; b.agility = 1.6; b.control = control; Object.assign(b.input, input); let asked = false, n = 0, was = false, hands = false; const states = new Set<string>();
      for (let t = 0; t < 5; t += DT) { if (!asked && b.x > ('run' in input ? 4.9 : 3.6)) asked = b.input[press] = true; p.step(DT); states.add(p.state); if (b.flipping && !was) n++; was = b.flipping; hands ||= b.climbing; }
      expect([...states]).toEqual(['up']); expect(n).toBe(flips); expect(hands).toBe(!flips); expect(b.x).toBeGreaterThan(9);
    }
  });
  it('with a wall behind it turns more on the spot; too close it hits the wall and goes down', () => {
    const near = flip({}, { ground: x => (x < -1.9 ? 3 : 0) }); expect(near.flips).toBe(1); expect(near.states).toEqual(['up']); expect(near.way).toBeGreaterThan(-1);
    const none = flip({}, { ground: x => (x < -1 ? 3 : 0) }); expect(none.flips).toBe(1); expect(none.states).toContain('down');
  });
  it('not in the air or crouched', () => {
    expect(flip({ crouch: true }).flips).toBe(0);
    const p = new Puppet(FLAT, 0), b = p.brain; b.control = .5; for (let t = 0; t < 1; t += DT) p.step(DT); b.input.jump = true; for (let t = 0; t < .4; t += DT) p.step(DT); expect(b.grounded).toBe(false); b.input.flip = true; p.step(DT); expect(b.flipping).toBe(false);
  });
  describe('from anywhere, at its own risk', () => {
    /** Flips with an edge close behind it, this high. */
    const edge = (h: number, control = .5) => flip({}, { ground: x => (x < -.3 ? -h : 0), control, seconds: 6 });
    it('off an edge behind it: once from low down, more often from higher up, and it falls the rest of the way', () => {
      for (const [h, n] of [[1, 1], [3, 1], [7, 2], [16, 3]]) { const r = edge(h); expect(r.flips).toBe(1); expect(r.b.x).toBeLessThan(-1); if (h < 5) expect(Math.round(-r.turned / 2 / Math.PI)).toBe(n); }
      for (const [h, n] of [[7, 2], [16, 3]]) {
        const p = new Puppet(x => (x < -.3 ? -h : 0), 0), b = p.brain; b.agility = 1.6; b.control = .5; for (let t = 0; t < 1; t += DT) p.step(DT); b.input.flip = true;
        let turned = 0, tilt = p.pose().tilt, fell = 0; for (let t = 0; t < 6 && p.state === 'up' && (b.flipping || !fell || !b.grounded); t += DT) { p.step(DT); const q = p.pose(); turned += Math.atan2(Math.sin(q.tilt - tilt), Math.cos(q.tilt - tilt)); tilt = q.tilt; if (!b.grounded) fell += DT; }
        expect(Math.round(-turned / 2 / Math.PI)).toBe(n); expect(fell).toBeGreaterThan(.2);
      }
    });
    it('the fall hurts like any other: not from low down, more from higher up, and it can kill', () => {
      expect(edge(2).p.fell).toBeNull(); const mid = edge(7).p; expect(mid.fell!.damage).toBeGreaterThan(20); expect(mid.dead).toBe(false); expect(edge(16).p.dead).toBe(true);
    });
    it('running and sprinting off an edge too', () => {
      for (const input of [{ move: 1, run: 1 }, { move: 1, sprint: 1 }]) { const at = 'run' in input ? 9.5 : 14, r = flip(input, { ground: x => (x > at ? -5 : 0), warm: 2.3, seconds: 1.4 }); expect(r.flips).toBe(1); expect(r.b.x).toBeGreaterThan(at); expect(Math.abs(r.turned)).toBeGreaterThan(5); }
    });
    it('under a low roof it hits its head or feet, and comes down badly', () => {
      const p = new Puppet(FLAT, 0, [], [{ from: -4, to: 4, y: 2.4, thick: .3 }]), b = p.brain; b.control = .5; for (let t = 0; t < 1; t += DT) p.step(DT); b.input.flip = true;
      const seen = new Set<string>(); for (let t = 0; t < 7; t += DT) { p.step(DT); seen.add(p.state); } expect(seen).toContain('down'); expect(p.state).toBe('up');
    });
    it('on steps, slopes, narrow tops and between walls it always goes, and always ends on its feet or on the ground', () => {
      const places: ((x: number) => number)[] = [x => x, x => -x, x => .3 * Math.floor(x / .5), x => -.3 * Math.floor(x / .5), x => (Math.abs(x) > .6 ? -4 : 0), x => (Math.abs(x) > .7 ? 4 : 0), x => (x < -.6 && x > -2.6 ? -3 : 0), x => (x < -.6 ? 1 : 0), x => (x < -.9 ? .6 : 0)];
      places.forEach((ground, i) => { const r = flip({}, { ground, seconds: 9, warm: 1 }); if (i > 1) expect(r.flips, `place ${i}`).toBe(1); expect(r.p.state, `place ${i}`).toBe('up'); expect(r.gap, `place ${i}`).toBeLessThan(.6); for (const v of [r.p.pose().head, r.p.pose().pelvis]) expect(v.y).toBeGreaterThan(ground(v.x)); });
    });
  });
  it('running at a low block it goes over it like jump does', () => {
    const r = flip({ move: 1, run: 1 }, { ground: x => (x > 7.5 && x < 8.5 ? 1.1 : 0), warm: 1.6 }); expect(r.states).toEqual(['up']); expect(r.b.x).toBeGreaterThan(8.5);
  });
  it('crouch pressed as it lands does not start a roll on top of it', () => {
    for (let press = .9; press < 1.4; press += .05) {
      const p = new Puppet(FLAT, 0), b = p.brain; b.agility = 1.6; b.control = .5; Object.assign(b.input, { move: 1, run: 1 }); for (let t = 0; t < 2.5; t += DT) p.step(DT); b.input.flip = true;
      for (let t = 0; t < 3; t += DT) { b.input.crouch = t > press && t < press + .1; p.step(DT); expect(b.flipping && b.rolling).toBe(false); } expect(b.flipping).toBe(false); expect(p.state).toBe('up');
    }
  });
  it('a hit in the middle of it still knocks the character down', () => {
    const p = new Puppet(FLAT, 0), b = p.brain; b.control = .5; for (let t = 0; t < 1; t += DT) p.step(DT); b.input.flip = true; for (let t = 0; t < .9; t += DT) p.step(DT); expect(b.flipping).toBe(true);
    p.punch(3, { x: -220, y: 0 }, p.centre(3)); const seen = new Set<string>(); for (let t = 0; t < 5; t += DT) { p.step(DT); seen.add(p.state); } expect(seen).toContain('down'); expect(p.state).toBe('up');
  });
  it('mashed all over the course with everything else, it never breaks', { timeout: 30000 }, () => {
    let s = 9; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, 0), b = p.brain; b.agility = 1.6; b.control = .5;
    for (let k = 0; k < 60 / DT; k++) {
      if (R() < .008) Object.assign(b.input, { move: Math.floor(R() * 3) - 1, run: +(R() < .5), sprint: +(R() < .3), crouch: R() < .1, jump: R() < .2 }); if (R() < .012) b.input.flip = true; if (p.dead) p.mend(); p.step(DT);
      const q = p.pose(); for (const v of [q.head, q.pelvis, ...q.hands, ...q.ankles]) if (!Number.isFinite(v.x + v.y)) throw new Error('broken pose');
      if (b.flipping && q.pelvis.y < course(q.pelvis.x) + .1) throw new Error(`in the ground at ${b.x}`);
    }
  });
});
it('asked for by the stick it is a backflip at any speed', () => {
  for (const input of [{}, { move: 1 }, { move: 1, run: 1 }, { move: 1, sprint: 1 }]) { const p = new Puppet(FLAT, 0), b = p.brain; b.agility = 1.6; b.control = 1; Object.assign(b.input, input); for (let t = 0; t < 2.5; t += DT) p.step(DT);
    let turned = 0, tilt = p.pose().tilt, flips = 0, was = false; b.input.over = true; for (let t = 0; t < 2.5; t += DT) { p.step(DT); const q = p.pose().tilt; turned += Math.atan2(Math.sin(q - tilt), Math.cos(q - tilt)); tilt = q; flips += +(b.flipping && !was); was = b.flipping; expect(p.state).toBe('up'); }
    expect(flips).toBe(1); expect(turned).toBeLessThan(-5); }
});
