import { describe, expect, it } from 'vitest';
import { course } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
type Part = [number, object];
/** Plays inputs one after the other; `each` sees every step. */
function play(parts: Part[], each: (p: Puppet, t: number) => void = () => {}, ground = (_: number) => 0, x = 0) {
  const p = new Puppet(ground, x), b = p.brain; b.agility = 1.6; let t = 0;
  for (const [d, input] of parts) for (let u = 0; u < d; u += DT, t += DT) { Object.assign(b.input, { move: 0, run: 0, sprint: 0, crouch: false }, input); p.step(DT); each(p, t); }
  return p;
}
const lean = (p: Puppet) => { const q = p.brain.pose, s = q.spine[3]; return Math.atan2((s.x - q.pelvis.x) * q.facing, s.y - q.pelvis.y) * 57.3; };
const LOW = { crouch: true };

describe('crouching', () => {
  it('goes down on the back knee, bent forward, a hand on the front knee', () => {
    const p = play([[.3, {}], [1.4, LOW]]), q = p.brain.pose, front = q.ankles[0].x > q.ankles[1].x ? 0 : 1, back = 1 - front;
    expect(q.pelvis.y).toBeLessThan(.55); expect(q.knees[back].y).toBeLessThan(.14); expect(q.knees[back].y).toBeGreaterThan(.03); expect(q.knees[front].y).toBeGreaterThan(.4);
    expect(q.soles[back]).toBeLessThan(-.8); expect(Math.abs(q.soles[front])).toBeLessThan(.1); expect(lean(p)).toBeGreaterThan(25); expect(p.state).toBe('up');
    expect(Math.hypot(q.hands[front].x - q.knees[front].x, q.hands[front].y - q.knees[front].y)).toBeLessThan(.16);
  });
  it('stands up again: the back foot comes forward once, and does not swing back', () => {
    let furthest = 9, was = 'plant', lifts = 0; const p = play([[.3, {}], [1.4, LOW], [1, {}]], (p, t) => { const f = p.brain.feet, b = f[0].ankle.x < f[1].ankle.x ? f[0] : f[1]; if (t < 1.72) return; const m = f.some(q => q.mode === 'swing') ? 'swing' : 'plant'; if (m === 'swing' && was !== 'swing') lifts++; was = m; if (t > 2.1) furthest = Math.min(furthest, b.ankle.x); });
    expect(p.brain.pose.pelvis.y).toBeGreaterThan(.92); expect(lifts).toBe(1); expect(furthest).toBeGreaterThan(-.3); expect(Math.abs(p.brain.pose.ankles[0].x - p.brain.pose.ankles[1].x)).toBeLessThan(.3);
  });
  for (const run of [0, 1]) it(run ? 'runs crouched: low and quick, a foot always down' : 'walks crouched: low, bent forward, the arms swinging', () => {
    let high = 0, bent = 99, air = 0, tilt = 99, back = 9, ahead = -9, knee = 9;
    const p = play([[1.2, LOW], [3, { ...LOW, move: 1, run }]], (p, t) => {
      if (t < 2.4) return; const q = p.brain.pose; high = Math.max(high, q.pelvis.y); tilt = Math.min(tilt, lean(p)); air += +p.brain.feet.every(f => f.mode === 'swing'); knee = Math.min(knee, ...q.knees.map(k => k.y));
      for (const i of [0, 1]) { const d = Math.hypot(q.hips[i].x - q.ankles[i].x, q.hips[i].y - q.ankles[i].y); bent = Math.min(bent, .88 - d); } const d = q.hands[0].x - q.shoulders[0].x; back = Math.min(back, d); ahead = Math.max(ahead, d);
    });
    expect(high).toBeLessThan(.75); expect(bent).toBeGreaterThan(.02); expect(tilt).toBeGreaterThan(28); expect(ahead - back).toBeGreaterThan(.25); expect(knee).toBeGreaterThan(.05); expect(air).toBeLessThan(12);
    if (run) { expect(p.brain.vx).toBeGreaterThan(2.3); expect(p.brain.vx).toBeLessThan(3); } else expect(p.brain.vx).toBeLessThan(1);
  });
  for (const [name, first] of [['kneeling', [1.2, LOW]], ['walking crouched', [2, { ...LOW, move: 1 }]]] as [string, Part][]) for (const held of [true, false]) it(`${name}: bursts into a sprint, ${held ? 'pressing sprint with crouch held' : 'letting go of crouch'}, leaning far forward and then coming up`, () => {
    let most = 0, burst = false, rolled = false, start = first[0];
    const p = play([first, [1.5, { crouch: held, move: 1, run: 1, sprint: 1 }]], (p, t) => { burst ||= p.brain.breaking; rolled ||= p.brain.rolling; if (t > start && t < start + .4) most = Math.max(most, lean(p)); });
    expect(burst).toBe(true); expect(rolled).toBe(false); expect(most).toBeGreaterThan(55); expect(p.brain.vx).toBeGreaterThan(5.8); expect(p.brain.pose.pelvis.y).toBeGreaterThan(.75); expect(p.state).toBe('up');
  });
  it('from standing there is no burst, and a crouch pressed again after one works', () => {
    let burst = false; play([[.5, {}], [1, { move: 1, sprint: 1, run: 1 }]], p => { burst ||= p.brain.breaking; }); expect(burst).toBe(false);
    const p = play([[1, LOW], [1, { ...LOW, move: 1, run: 1, sprint: 1 }], [1.5, {}], [1.2, LOW]]); expect(p.brain.kneeling).toBeGreaterThan(.9);
  });
  it('a roll that ends with crouch held goes on as a crouched run', () => { let rolls = 0, was = false; const p = play([[1.5, { move: 1, run: 1 }], [2.5, { ...LOW, move: 1, run: 1 }]], p => { if (p.brain.rolling && !was) rolls++; was = p.brain.rolling; }); expect(rolls).toBe(1); expect(p.brain.vx).toBeLessThan(3); expect(p.brain.pose.pelvis.y).toBeLessThan(.75); });
  it('on stairs, slopes, by walls and edges: nobody falls and nothing goes into the ground', { timeout: 60000 }, () => {
    for (const x of [-31, -11.5, -7, 0, 2, 3.2, 4, 7, 11.5, 13, 15, 69.5]) for (const move of [1, -1]) {
      let deep = 9; const p = play([[1.2, LOW], [1.5, { ...LOW, move }], [1, LOW], [1.5, { ...LOW, move: -move, run: 1 }], [1, LOW]], (p, t) => { if (t > .2 && p.brain.grounded && !p.brain.sliding) for (const k of p.brain.pose.knees) deep = Math.min(deep, k.y - Math.min(course(k.x), course(k.x - .15), course(k.x + .15))); /* a wall face beside the knee is no ground */ }, course, x);
      expect(p.state, `${x} ${move}`).toBe('up'); expect(deep, `${x} ${move}`).toBeGreaterThan(-.06);
    }
  });
});
