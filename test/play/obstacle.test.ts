import { describe, expect, it } from 'vitest';
import { Puppet } from '../../src/physics/puppet';
import { course } from '../../src/domain/terrain';

const DT = 1 / 120;
/** Ground with a block from 0 to `width`, `height` high. Run at it from the left or, mirrored, the right. */
const block = (height: number, width = 1) => (x: number) => (x > 0 && x < width ? height : 0);
/** Jump is tapped `away` metres before the block. */
function at(input: object, away: number, { height = 1.1, width = 1, way = 1, hold = .05, seconds = 4, each = (_: Puppet) => {} } = {}) {
  const g = block(height, width), ground = (x: number) => g(way > 0 ? x : -x), p = new Puppet(ground, -8 * way), b = p.brain; b.agility = 1.6; b.control = .5; Object.assign(b.input, { move: way, ...input });
  const did = new Set<string>(), states = new Set<string>(); let since = -1, turned = 0, tilt = 0, gap = 0, cut = 0, hands = 9, slowest = 99, top = 0;
  for (let t = 0; since < seconds && t < 14; t += DT) {
    if (since < 0 && b.x * way > -away) { since = 0; b.input.jump = true; } if (since >= 0) { since += DT; b.input.charge = since < hold; }
    p.step(DT); each(p); const q = p.pose(), s = b.flipping ? 'flip' : b.climbing ? 'hands' : b.grounded ? '' : 'air'; if (since >= 0 && s) did.add(s); states.add(p.state);
    turned += Math.atan2(Math.sin(q.tilt - tilt), Math.cos(q.tilt - tilt)); tilt = q.tilt; top = Math.max(top, q.pelvis.y);
    gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
    if (b.flipping || b.climbing) { slowest = Math.min(slowest, Math.abs(b.vx)); hands = Math.min(hands, Math.max(...q.hands.map(h => Math.hypot(Math.max(0, .05 - h.x * way), h.y - height)))); for (const v of [q.head, q.pelvis, ...q.spine, ...q.ankles]) cut = Math.max(cut, ground(v.x) - v.y); }
  }
  return { p, b, did: [...did], states: [...states], turned, gap, cut, hands, slowest, top, x: b.x * way };
}

describe('jump at an obstacle', () => {
  for (const way of [1, -1]) {
    it(`walking: climbs over it with both hands (${way})`, () => {
      const r = at({}, .9, { way, seconds: 5 }); expect(r.did).toEqual(['hands', 'air']); expect(r.states).toEqual(['up']);
      expect(r.hands).toBeLessThan(.1); expect(r.cut).toBeLessThan(.08); expect(r.gap).toBeLessThan(.12); expect(r.x).toBeGreaterThan(1.5); expect(r.b.pose.pelvis.y).toBeLessThan(1);
    });
    for (const [name, input, away] of [['run', { run: 1 }, .7], ['run', { run: 1 }, 1.5], ['sprint', { sprint: 1 }, 1.2], ['sprint', { sprint: 1 }, 2.4]] as const) it(`${name}, ${away} m away: vaults without stopping (${way})`, () => {
      const r = at(input, away, { way, seconds: 1.5 }); expect(r.did).toEqual(['hands']); expect(r.states).toEqual(['up']);
      expect(r.hands).toBeLessThan(.1); expect(r.cut).toBeLessThan(.08); expect(r.gap).toBeLessThan(.12); expect(r.x).toBeGreaterThan(2.5); expect(r.b.vx * way).toBeGreaterThan(2.5);
    });
    for (const [name, input, away] of [['run', { run: 1 }, 2.1], ['run', { run: 1 }, 3.3], ['sprint', { sprint: 1 }, 3.2], ['sprint', { sprint: 1 }, 5]] as const) it(`${name}, ${away} m away: one ${name === 'run' ? 'backflip' : 'front flip'} over it, landing on the feet (${way})`, () => {
      const r = at(input, away, { way, seconds: 2 }); expect(r.did).toEqual(['flip']); expect(r.states).toEqual(['up']);
      const full = r.turned * (name === 'run' ? -1 : 1); expect(full).toBeGreaterThan(5.6); expect(full).toBeLessThan(7); expect(r.cut).toBeLessThan(.03); expect(r.gap).toBeLessThan(.12); expect(r.slowest).toBeGreaterThan(2); expect(r.top).toBeLessThan(3); expect(r.b.vx * way).toBeGreaterThan(2.5);
    });
  }
  describe('flips as in the pictures', () => {
    for (const way of [1, -1]) for (const [name, input, away] of [['backflip', { run: 1 }, 2.6], ['front flip', { sprint: 1 }, 4]] as const) it(`${name}: two feet off the ground, ${name === 'backflip' ? 'arched open, arms overhead' : 'tucked, hands on the shins'}, two feet down (${way})`, () => {
      const back = name === 'backflip', seen = { gather: 0, slip: 0, turning: 0, land: 0 }; let was: number[] | null = null, last: any = null, flying = false;
      const r = at(input, away, { way, seconds: 2, each: p => {
        if (!p.brain.flipping) { if (last && !seen.land) seen.land = Math.abs(last.ankles[0].x - last.ankles[1].x) < .2 && last.ankles.every((a: { y: number }) => a.y < .2) ? 1 : -1; return; }
        const q = last = p.pose(), len = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y), low = q.ankles.every(a => a.y < .13), X = (v: { x: number }) => v.x * way;
        if (!flying && low && Math.abs(q.ankles[0].x - q.ankles[1].x) < .16) { // both feet on one spot, arms back, then they stay there
          if (q.hands.every(h => X(h) < X(q.shoulders[0]) - .1)) seen.gather++;
          if (was) seen.slip = Math.max(seen.slip, Math.abs(q.ankles[0].x - was[0])); else was = [q.ankles[0].x];
        } else if (was && q.ankles.every(a => a.y > .4)) flying = true;
        if (!flying) return;
        const reach = Math.max(...q.ankles.map(a => len(a, q.hands[0])));
        if (back && reach > 1.5 && q.pelvis.y > 1.5 && Math.abs(q.pelvis.y - q.spine[3].y) < .25) seen.turning++; // lying back, long from hands to feet
        if (!back && q.hands.every((h, i) => len(h, { x: (q.knees[i].x + q.ankles[i].x) / 2, y: (q.knees[i].y + q.ankles[i].y) / 2 }) < .16) && q.head.y < q.pelvis.y) seen.turning++;
      } });
      expect(r.states).toEqual(['up']); expect(seen.gather).toBeGreaterThan(2); expect(seen.slip).toBeLessThan(.16); expect(seen.turning).toBeGreaterThan(5); expect(seen.land).toBe(1);
    });
  });
  it('works for other sizes too', () => { for (const height of [.6, .9, 1.2]) for (const width of [.3, 1.4]) for (const [away, did] of [[1, 'hands'], [2.6, 'flip']] as const) {
    const r = at({ run: 1 }, away, { height, width, seconds: 2 }); expect(r.did).toEqual([did]); expect(r.states).toEqual(['up']); expect(r.x).toBeGreaterThan(width + .5); expect(r.cut).toBeLessThan(.12);
  } });
  it('without the button it still just stops in front of it', () => { for (const input of [{}, { run: 1 }]) { const r = at(input, -9, { seconds: 1 }); expect(r.did).toEqual([]); expect(r.x).toBeLessThan(-.3); expect(r.x).toBeGreaterThan(-.8); } });
  it('from further away it is an ordinary jump', () => { expect(at({ run: 1 }, 5.5, { seconds: .5 }).did).toEqual(['air']); });
  it('a wide block has no far side to run on to: it is climbed', () => { const r = at({ run: 1 }, 1, { width: 30, seconds: 4 }); expect(r.did).toEqual(['hands']); expect(r.states).toEqual(['up']); expect(r.x).toBeGreaterThan(.3); });
  describe('vault as drawn', () => {
    const watch = (input: object, away: number, width: number, height = 1.1, way = 1) => {
      let best = { arm: 0, back: 0, feet: 0, on: 0 }, tuck = 9, sit = 0; const r = at(input, away, { width, height, way, each: p => {
        if (!p.brain.climbing) return; const q = p.pose(), S = q.shoulders[0], H = q.hands[0], x = q.pelvis.x * way, held = Math.abs(H.y - height) < .07 && H.x * way > 0 && H.x * way < width;
        tuck = Math.min(tuck, Math.hypot(q.knees[0].x - q.spine[3].x, q.knees[0].y - q.spine[3].y));
        if (held && x < .1 && Math.abs(S.x - H.x) < .15) best = { arm: Math.hypot(S.x - H.x, S.y - H.y) / .61, back: Math.atan2(Math.abs(q.spine[3].x - q.pelvis.x), q.spine[3].y - q.pelvis.y) * 57.3, feet: Math.max(...q.ankles.map(a => a.x * way)), on: 1 };
        if (x > width) sit = Math.max(sit, Math.min(...q.ankles.map(a => a.x * way - x)));
      } }); return { ...r, ...best, tuck, sit };
    };
    for (const way of [1, -1]) for (const [name, input, away] of [['run', { run: 1 }, 1.6], ['sprint', { sprint: 1 }, 2.4]] as const) it(`${name}: straight arm under the shoulders, back at a slant, legs still behind; then knees up, then legs out in front (${way})`, () => {
      const r = watch(input, away, 1, 1.1, way); expect(r.on).toBe(1); expect(r.arm).toBeGreaterThan(.88); expect(r.back).toBeGreaterThan(38); expect(r.back).toBeLessThan(75); expect(r.feet).toBeLessThan(.12);
      expect(r.tuck).toBeLessThan(.42); expect(r.sit).toBeGreaterThan(.25); expect(r.states).toEqual(['up']);
    });
    for (const width of [1.7, 2.2, 2.6, 2.85]) for (const [name, input, away] of [['run', { run: 1 }, 1.2], ['run', { run: 1 }, 3], ['sprint', { sprint: 1 }, 2], ['sprint', { sprint: 1 }, 4.5]] as const) it(`${name}, ${away} m away: hands on, then steps across a ${width} m box without gliding`, () => {
      const height = .9, steps: number[] = []; let float = 0, worst = 0, slip = 0, held: (number | null)[] = [null, null];
      const r = at(input, away, { width, height, each: p => {
        const q = p.pose(), x = q.pelvis.x; if (!p.brain.climbing || x < .4 || x > width) { float = 0; held = [null, null]; return; }
        const down = q.ankles.map(a => a.x > 0 && a.x < width && a.y < height + .1); float = down.some(d => d) ? 0 : float + DT; worst = Math.max(worst, float);
        down.forEach((d, i) => { if (!d) held[i] = null; else if (held[i] === null) { held[i] = q.ankles[i].x; if (!steps.some(s => Math.abs(s - q.ankles[i].x) < .3)) steps.push(q.ankles[i].x); } else slip = Math.max(slip, Math.abs(q.ankles[i].x - held[i]!)); });
      } });
      expect(r.did).toEqual(['hands']); expect(r.states).toEqual(['up']); expect(r.hands).toBeLessThan(.1); expect(steps.length).toBeGreaterThanOrEqual(2); expect(worst).toBeLessThan(.16); expect(slip).toBeLessThan(.13);
      expect(r.x).toBeGreaterThan(width + 1.4); expect(r.cut).toBeLessThan(.1); expect(r.gap).toBeLessThan(.12);
    });
  });
  for (const height of [3.4, 6]) it(`${height} m is a wall: no climbing, vaulting or flipping`, () => { for (const [input, away] of [[{}, .9], [{ run: 1 }, 1], [{ run: 1 }, 2.6], [{ sprint: 1 }, 3]] as const) {
    const r = at(input, away, { height, seconds: 3 }); expect(r.did).not.toContain('flip'); expect(r.did).not.toContain('hands'); expect(r.x).toBeLessThan(0);
  } });
  describe('taller than the character', () => {
    /** As `at`, and how far any joint gets into the wall. */
    const up = (input: object, away: number, height: number, way = 1, extra = {}) => {
      let into = 0, held = 0, foot = 0; const r = at(input, away, { height, way, width: 30, seconds: 3.6, ...extra, each: p => {
        if (!p.brain.climbing) return; const q = p.pose();
        for (const v of [q.head, ...q.knees, ...q.ankles, ...q.elbows, ...q.spine]) if (v.y < height - .05) into = Math.max(into, v.x * way);
        if (q.hands.every(h => Math.abs(h.y - height) < .1 && h.x * way > 0)) held += DT; if (q.ankles.some(a => a.x * way > -.14 && a.x * way < 0 && a.y > .4 && a.y < height - .4)) foot += DT;
      } }); return { ...r, into, held, foot };
    };
    for (const way of [1, -1]) for (const [name, input, away, heights] of [['walk', {}, .9, [1.6, 1.9, 2.4]], ['run', { run: 1 }, 2, [1.6, 1.9, 2.4, 2.8, 3.2]], ['sprint', { sprint: 1 }, 3.5, [1.9, 2.8, 3.2]]] as const) for (const height of heights)
      it(`${name}: up ${height} m by the edge (${way})`, () => {
        const r = up(input, away, height, way); expect(r.did).toEqual(['hands']); expect(r.states).toEqual(['up']); expect(r.x).toBeGreaterThan(.3); expect(r.b.pose.pelvis.y).toBeGreaterThan(height + .8);
        expect(r.held).toBeGreaterThan(.2); expect(r.foot).toBeGreaterThan(name === 'sprint' ? .08 : .12); expect(r.into).toBeLessThan(.09); expect(r.gap).toBeLessThan(.12);
      });
    for (const way of [1, -1]) for (const [name, input, away, height] of [['run', { run: 1 }, 2, 1.9], ['run', { run: 1 }, 2, 2.8]] as const) it(`${name}: the four drawn poses in order at ${height} m (${way})`, () => {
      const seen = [0, 0, 0, 0]; let t = 0, through = 0; at(input, away, { height, way, width: 30, seconds: 3.6, each: p => {
        t += DT; if (!p.brain.climbing) return; const q = p.pose(), X = (v: { x: number }) => v.x * way; for (const h of q.hands) if (h.y < height - .06) through = Math.max(through, X(h));
        const near = (v: { x: number }) => X(v) > -.15 && X(v) < .02, len = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
        const arm = q.hands.map((h, i) => len(h, q.shoulders[i]) / .61), leg = q.ankles.map((a, i) => len(a, q.hips[i]) / .88), against = q.hands.findIndex(h => near(h) && h.y < height - .4), mark = (i: number, ok: boolean) => { if (ok && !seen[i]) seen[i] = t; };
        // 1: a foot high on the wall with that knee up, the other leg long, a hand against the wall.
        mark(0, against >= 0 && [0, 1].some(i => near(q.ankles[i]) && q.ankles[i].y > .4 && q.knees[i].y > q.pelvis.y - .15 && leg[1 - i] > .8));
        // 2: one hand still pushing, the other above the head.
        mark(1, seen[0] > 0 && against >= 0 && q.hands[1 - against].y > q.head.y + .1);
        // 3: hanging from both hands, arms long, knees up at the chest, feet on the wall.
        mark(2, seen[1] > 0 && q.hands.every(h => Math.abs(h.y - height) < .06 && X(h) > -.03) && arm.every(a => a > .9) && q.knees.every(k => k.y > q.pelvis.y + .1) && q.ankles.every(near));
        // 4: propped on long arms above the edge, leaning over it, both legs hanging.
        mark(3, seen[2] > 0 && arm.every(a => a > .85) && q.shoulders[0].y > height + .4 && X(q.head) > X(q.pelvis) + .25 && q.ankles.every(a => a.y < height - .4) && leg.every(l => l > .9));
      } });
      expect(through).toBeLessThan(.09); expect(seen.every(s => s > 0), String(seen)).toBe(true); expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    });
    it('at a walk 2.8 m is out of reach', () => { const r = up({}, .9, 2.8); expect(r.did).not.toContain('hands'); expect(r.x).toBeLessThan(0); });
    it('pressed late or at rest in front of it works as well', () => { for (const away of [.6, 1, 3]) expect(up({ run: 1 }, away, 1.9).b.x).toBeGreaterThan(.3); });
    it('pulling back while hanging lets go and stands below', () => { let n = 0; const r = at({}, .9, { height: 1.9, width: 30, seconds: 4, each: p => { if (p.brain.climbing && ++n > 40) p.brain.input.move = -1; } }); expect(r.states).toEqual(['up']); expect(r.x).toBeLessThan(-1); });
    it('a hit while hanging makes it fall', () => { let n = 0; const r = at({ run: 1 }, 2, { height: 2.8, width: 30, seconds: 6, each: p => { if (p.brain.climbing && ++n === 90) p.punch(3, { x: -220, y: 0 }, p.centre(3)); } }); expect(r.states).toContain('down'); expect(r.p.state).toBe('up'); });
    it('the whole course to the far wall with the button', { timeout: 30000 }, () => {
      const p = new Puppet(course, -14), b = p.brain; b.agility = 1.6; b.control = .5;
      for (let k = 0; k < 50 / DT; k++) { Object.assign(b.input, { move: -1, run: 1 }); /* the stick is held all along */ if (k % 25 === 0 && [-20, -28, -38, -52].some(face => b.x > face && b.x - face < 2.4)) b.input.jump = true; p.step(DT); }
      expect(b.x).toBeLessThan(-71); expect(p.state).toBe('up');
    });
  });
  it('turning back early climbs down again', () => {
    const r = at({}, .9, { seconds: 5, each: p => { if (p.brain.climbing && p.brain.pose.pelvis.x > -.48) p.brain.input.move = -1; } }); expect(r.states).toEqual(['up']); expect(r.x).toBeLessThan(-1);
  });
  it('being hit on the way over still knocks the character down', () => {
    const r = at({ run: 1 }, 2.6, { seconds: 5, each: p => { if (p.brain.flipping && !p.last.impulse) p.punch(3, { x: -220, y: 0 }, p.centre(3)); } }); expect(r.states).toContain('down'); expect(r.p.state).toBe('up');
  });
  it('on the course: back and forth with the button, never stuck or fallen', { timeout: 60000 }, () => {
    let over = 0; for (const seed of [5, 6, 7, 8]) { // luck decides how often it gets a run-up: count them together
    let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647, p = new Puppet(course, -14), b = p.brain; b.agility = 1.6; b.control = .5; b.input.move = -1; let side = 1;
    for (let k = 0; k < 60 / DT; k++) {
      if (b.x < -25) b.input.move = 1; if (b.x > -15) b.input.move = -1; if (k % 200 === 0) Object.assign(b.input, { run: +(R() < .7), sprint: +(R() < .3) });
      const d = Math.abs(b.x + 20.5) - .5; if (d < 3 && R() < .03) b.input.jump = true; p.step(DT);
      if (p.state !== 'up') expect(p.last.result).toBe('hit a wall'); if (Math.sign(b.x + 20.5) !== side && d > .5) { side = -side; over++; }
    }
    } expect(over).toBeGreaterThan(24);
  });
});
