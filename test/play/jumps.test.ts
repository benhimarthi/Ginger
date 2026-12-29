import { describe, expect, it } from 'vitest';
import type { Pose } from '../../src/domain/pose';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
interface Shot { t: number; q: Pose; flying: boolean }
/** Press jump once x passes `at`, hold it for `hold` seconds, and film the real body from take-off on. `at` null = never. */
function film(input: object, at: number | null, hold: number, { drop = 0, control = .5, x = -6, stop = false, way = 1 } = {}) {
  const ground = (u: number) => (u * way < 0 ? drop : 0), p = new Puppet(ground, x * way), b = p.brain; b.agility = 1.6; b.control = control; b.place(b.x, way as 1, .93); Object.assign(b.input, input, { move: way });
  const shots: Shot[] = [], states = new Set<string>(); let press = -1, off = -1, down = -1, whip = 0, cut = 0, hips = 0, dived = false, rolled = false, was = p.pose(), hand = 9, slow = 9;
  for (let t = 0; t < 9 && (down < 0 || t < down + 1.5); t += DT) {
    if (at !== null && press < 0 && b.x * way > at) { press = t; b.input.jump = true; } b.input.charge = press >= 0 && t < press + hold; if (stop && down >= 0) b.input.move = 0;
    p.step(DT); const q = p.pose(), flying = !b.grounded || b.flipping; states.add(p.state); dived ||= b.flipping; rolled ||= b.rolling;
    if (flying && off < 0) off = t; if (!flying && off >= 0 && down < 0) down = t;
    if (off >= 0) { shots.push({ t: t - off, q, flying }); for (const v of [q.head, q.pelvis, ...q.knees, ...q.hands, ...q.ankles]) cut = Math.max(cut, ground(v.x) - v.y); hips = Math.max(hips, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y)); }
    if (down >= 0) { slow = Math.min(slow, Math.abs(b.vx)); hand = Math.min(hand, Math.max(...q.hands.map(h => h.y))); if (t < down + .3) for (const i of [0, 1]) whip = Math.max(whip, -way * (q.ankles[i].x - was.ankles[i].x) / DT); }
    was = q;
  }
  const air = down - off;
  return { p, b, air, whip, cut, hips, dived, rolled, hand, slow, states: [...states], shots, at: (s: number) => shots.reduce((a, z) => (Math.abs(z.t - s * air) < Math.abs(a.t - s * air) ? z : a)).q };
}
const RUN = { run: 1 }, SPRINT = { sprint: 1 };
const fore = (q: Pose, a: { x: number }) => (a.x - q.pelvis.x) * q.facing, lean = (q: Pose) => Math.atan2(fore(q, q.spine[3]), q.spine[3].y - q.pelvis.y) * 180 / Math.PI;
const sound = (r: ReturnType<typeof film>) => { expect(r.states).toEqual(['up']); expect(r.cut).toBeLessThan(.04); expect(r.hips).toBeLessThan(.12); };

describe('jumps after the reference videos', () => {
  for (const way of [1, -1]) for (const input of [RUN, SPRINT]) it(`a tap at a ${input === RUN ? 'run' : 'sprint'} hurdles, going ${way > 0 ? 'right' : 'left'}: front leg out, the other folded under, then steps through`, () => {
    const r = film(input, -1, 0, { way }); sound(r); expect(r.dived || r.rolled).toBe(false);
    const up = r.at(.35), ankles = up.ankles.map(a => fore(up, a)).sort((a, b) => a - b); expect(ankles[1]).toBeGreaterThan(.55); expect(ankles[0]).toBeLessThan(0);
    const late = r.at(.95), first = late.ankles[0].y < late.ankles[1].y ? 0 : 1; expect(fore(late, late.knees[1 - first])).toBeGreaterThan(.2); expect(late.ankles[1 - first].y).toBeGreaterThan(late.ankles[first].y + .1);
    expect(r.slow).toBeGreaterThan(input === RUN ? 3.4 : 5.7);
  });
  it('charged a little: feet first, leaning back more with mastery, down on one foot and on', () => {
    const back = [0, .5, 1].map(control => {
      const r = film(RUN, -1, .4, { control }); sound(r); expect(r.dived).toBe(false);
      const mid = r.at(.6); for (const a of mid.ankles) { expect(fore(mid, a)).toBeGreaterThan(.5); expect(mid.pelvis.y - a.y).toBeLessThan(.4); } expect(r.slow).toBeGreaterThan(3); return -lean(r.at(.75));
    });
    expect(back[0]).toBeGreaterThan(5); expect(back[1]).toBeGreaterThan(back[0]); expect(back[2]).toBeGreaterThan(back[1]); expect(back[2]).toBeGreaterThan(30);
  });
  for (const [name, input] of [['run', RUN], ['sprint', SPRINT]] as const) it(`charged for long at a ${name}: headlong onto the hands, over the back and on, with mastery`, () => {
    const r = film(input, -5, .85, { x: -8 }); sound(r); expect(r.dived).toBe(true);
    const flat = r.at(.2); expect(lean(flat)).toBeGreaterThan(60); expect(Math.min(...flat.ankles.map(a => fore(flat, a)))).toBeLessThan(-.6);
    const hands = r.shots.find(s => Math.min(...s.q.hands.map(h => h.y)) < .06)!.q; expect(hands.pelvis.y).toBeGreaterThan(1); expect(hands.head.y).toBeLessThan(hands.pelvis.y); expect(Math.min(...hands.ankles.map(a => a.y))).toBeGreaterThan(hands.pelvis.y);
    expect(Math.min(...r.shots.filter(s => s.flying).map(s => s.q.pelvis.y))).toBeLessThan(.3); expect(Math.abs(r.b.vx)).toBeGreaterThan(input === RUN ? 3.3 : 5);
    const novice = film(input, -5, .85, { x: -8, control: .3 }); sound(novice); expect(novice.dived).toBe(false); expect(novice.rolled).toBe(true);
  });
  it('stepping off a height: one foot out first, both down together, arms in front', () => {
    const r = film({}, null, 0, { drop: 1.1, x: -2, stop: true }); sound(r);
    const early = r.at(.35), ankles = early.ankles.map(a => fore(early, a)).sort((a, b) => a - b); expect(ankles[1] - ankles[0]).toBeGreaterThan(.35);
    const land = r.at(1); expect(Math.abs(land.ankles[0].x - land.ankles[1].x)).toBeLessThan(.2); expect(Math.abs(land.ankles[0].y - land.ankles[1].y)).toBeLessThan(.08);
    const deep = r.shots.reduce((a, z) => (z.q.pelvis.y < a.q.pelvis.y ? z : a)).q; expect(deep.pelvis.y).toBeLessThan(.65); for (const h of deep.hands) { expect(fore(deep, h)).toBeGreaterThan(.45); expect(h.y).toBeGreaterThan(.5); }
  });
  for (const [drop, control] of [[1.1, .5], [2.3, 0], [2.3, 1], [4, .5]]) it(`walking on over an edge ${drop} m high, mastery ${control}: falls, takes it up on the spot with both feet, then walks on`, () => {
    const r = film({}, null, 0, { drop, control, x: -2 }); sound(r); expect(r.dived || r.rolled).toBe(false);
    if (drop > 1.5) { // a long fall: arms up, shins trailing, and the legs pass each other
      expect(Math.max(...r.shots.filter(s => s.flying).map(s => Math.min(...s.q.hands.map((h, i) => h.y - s.q.shoulders[i].y))))).toBeGreaterThan(.3);
      const front = new Set(r.shots.filter(s => s.flying && Math.abs(s.q.ankles[0].x - s.q.ankles[1].x) > .06).map(s => s.q.ankles[0].x > s.q.ankles[1].x)); expect(front.size).toBe(2);
    }
    const down = r.shots.filter(s => s.t > r.air + .12 && s.t < r.air + .5), low = Math.min(...down.map(s => s.q.pelvis.y)); expect(low).toBeLessThan(.65); expect(low).toBeGreaterThan(.3);
    for (const { q } of down) { for (const i of [0, 1]) { expect(q.ankles[i].y).toBeLessThan(.12); expect(fore(q, q.knees[i])).toBeGreaterThan(fore(q, q.ankles[i])); expect(q.knees[i].y).toBeGreaterThan(.2); } expect(Math.abs(q.ankles[0].x - down[0].q.ankles[0].x)).toBeLessThan(.05); }
    expect(r.b.vx).toBeGreaterThan(1.2); expect(r.shots.at(-1)!.q.pelvis.y).toBeGreaterThan(.8);
  });
  it('a jump asked for in the squat still charges and goes', () => {
    const p = new Puppet((x: number) => (x < 0 ? 2.3 : 0), -1.5), b = p.brain; b.agility = 1.6; b.control = .5; b.input.move = 1; let since = -1, up = false;
    for (let t = 0; t < 6; t += DT) { p.step(DT); if (since < 0 && b.grounded && b.x > 0 && b.pose.pelvis.y < .7) { since = t; b.input.jump = true; } if (since >= 0 && t < since + .6) up ||= !b.grounded; }
    expect(up).toBe(true); expect(p.state).toBe('up');
  });
  for (const drop of [1.2, 2]) it(`jumping down ${drop} m: stretched with the arms up, then deep with both hands on the ground`, () => {
    const r = film({}, -.7, .1, { drop, x: -2, stop: true }); sound(r);
    const mid = r.at(.5); for (const h of mid.hands) expect(h.y).toBeGreaterThan(mid.head.y); for (const a of mid.ankles) expect(fore(mid, a)).toBeLessThan(.05);
    expect(r.hand).toBeLessThan(.12); const end = r.shots.at(-1)!.q; expect(end.pelvis.y).toBeGreaterThan(.75);
  });
  it('jumping on level ground from a walk is as before', () => { const r = film({}, -1, 0, { x: -3 }); sound(r); const mid = r.at(.6); for (const a of mid.ankles) expect(mid.pelvis.y - a.y).toBeLessThan(.7); for (const k of mid.knees) expect(fore(mid, k)).toBeGreaterThan(.2); });
  it('no dive without room: at a wall, or over an edge', () => {
    for (const ground of [(x: number) => (x > 3 ? 3 : 0), (x: number) => (x > 3 ? -9 : 0)]) {
      const p = new Puppet(ground, -6), b = p.brain; b.agility = 1.6; b.control = .5; Object.assign(b.input, { move: 1, run: 1 }); let dived = false;
      for (let t = 0; t < 4; t += DT) { if (Math.abs(t - .6) < DT / 2) b.input.jump = true; b.input.charge = t > .59 && t < 1.5; p.step(DT); dived ||= b.flipping; } expect(dived).toBe(false);
    }
  });
  it('a hit in the middle of the dive still knocks it down, and it gets up again', () => {
    const p = new Puppet(() => 0, -6), b = p.brain; b.agility = 1.6; b.control = .5; Object.assign(b.input, { move: 1, run: 1 }); let hit = false; const states = new Set<string>();
    for (let t = 0; t < 9; t += DT) { if (Math.abs(t - .6) < DT / 2) b.input.jump = true; b.input.charge = t > .59 && t < 1.5; if (hit) b.input.move = 0; p.step(DT); if (b.flipping && !hit && t > 1.9) { hit = true; p.punch(3, { x: -260, y: 0 }, p.centre(3)); } states.add(p.state); }
    expect(hit).toBe(true); expect(states).toContain('down'); expect(p.state).toBe('up');
  });
  for (const [seed, control] of [[5, 0], [11, .5], [23, 1]]) it(`mashed over level ground and drops, it falls only at a wall or, unskilled, out of a flip, and never sinks in, mastery ${control}`, { timeout: 30000 }, () => {
    let s = seed; const R = () => (s = s * 16807 % 2147483647) / 2147483647, ground = (x: number) => [1.8, 0, 1.2, .6][((Math.floor(x / 7) % 4) + 4) % 4], p = new Puppet(ground, 3), b = p.brain; b.agility = 1.6; b.control = control; let hold = 0;
    for (let k = 0; k < 50 / DT; k++) {
      if (R() < .008) Object.assign(b.input, { move: R() < .15 ? 0 : Math.abs(b.x) > 30 ? -Math.sign(b.x) : R() < .5 ? 1 : -1, run: +(R() < .6), sprint: +(R() < .3) });
      if (R() < .02) { b.input.jump = true; hold = R() * 1.1; } hold -= DT; b.input.charge = hold > 0; p.step(DT); const q = p.pose();
      if (p.state !== 'up') expect(['hit a wall', ...(control < 1 ? ['came down in the middle of a flip'] : [])]).toContain(p.last.result); else for (const v of [q.head, q.pelvis]) expect(v.y).toBeGreaterThan(Math.min(...[-.15, 0, .15].map(d => ground(v.x + d))) - .05);
    }
  });
});
