import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/domain/math';
import { IDLE } from '../../src/domain/pose';
import { course, GAPS, POOLS, RINGS, ROPES, SLABS, type LowGap } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, FLAT = () => 0; type B = Puppet['brain']; type Want = Partial<typeof IDLE>;
const at = (t: number, when: number) => Math.abs(t - when) < DT / 2;
/** Points at a spot `far` metres ahead (or that way), from half a second to one second, then throws. */
function play(seconds: number, aim: Vec, more: (t: number, b: B, p: Puppet) => Want = () => ({}), { ground = FLAT as (x: number) => number, x = 0, way = 1 as 1 | -1, control = .5, heavy = 1, luck = 23, waits = false, gaps = [] as LowGap[] } = {}) {
  const p = new Puppet(ground, x, [], ground === course ? SLABS : [], [], gaps), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = heavy; b.luck = luck; b.place(x, way, .95);
  const r = { p, b, states: new Set<string>(), top: 0, time: 0, deep: 0, lag: 0, high: 0, fast: 0, aim: null as Vec | null, jerk: 0, where: '' }; let towing = 0; let last: Vec[] | null = null, speeds: number[] = [];
  for (let k = 0; k * DT < seconds; k++) {
    const t = k * DT; Object.assign(b.input, IDLE, { aiming: t > .5 && t < 1, aim, hook: at(t, 1), ...more(t, b, p) }); if (!waits && b.tension !== null) b.input.hook = true; /* off at once */ p.step(DT); r.states.add(p.state); if (at(t, .95)) r.aim = b.hook.aim; r.high = Math.max(r.high, b.pose.pelvis.y);
    const q = b.pose, all = [q.pelvis, q.head, ...q.knees, ...q.ankles, ...q.hands];
    if (b.towed) { r.time += DT; r.top = Math.max(r.top, Math.abs(b.vx)); r.fast += +b.streaking * DT; r.lag = Math.max(r.lag, Math.hypot(p.pose().pelvis.x - q.pelvis.x, p.pose().pelvis.y - q.pelvis.y)); for (const v of all) r.deep = Math.max(r.deep, ground(v.x) - v.y); }
    if (b.towed || towing) towing++;
    const now = last && all.map((v, i) => Math.hypot(v.x - last![i].x, v.y - last![i].y) / DT); if (now && speeds.length && towing > (b.facing === way ? 2 : 8) && /* turning round is instant */ towing < 40 + r.time / DT) now.forEach((v, i) => { const d = Math.abs(v - speeds[i]); if (d > r.jerk) { r.jerk = d; r.where = `joint ${i} at ${t.toFixed(2)}`; } }); if (now) speeds = now; last = all.map(v => ({ ...v }));
  }
  return r;
}
const spot = (far: number): Vec => ({ x: far, y: -1.4 });

/** Jumps, and points down ahead from the way up on; `free` adds what else he does. */
const leap = (t: number, b: B): Want => ({ jump: at(t, .5), aiming: t > .6 && t < .85, hook: at(t, .85), aim: { x: b.facing * 5, y: -2 } });
describe('the hook on the ground, from the air', () => {
  for (const way of [1, -1] as const) for (const control of [.5, 1]) it(`out of a jump it pulls him down and into the slide (${way}, mastery ${control})`, () => {
    let swoop = 0, slid = 0, hips = 9; const r = play(5, { x: way, y: 0 }, (t, b) => { if (b.towed) { if (b.grounded) { slid += DT; hips = Math.min(hips, b.pose.pelvis.y); } else swoop += DT; } return leap(t, b); }, { way, control });
    expect(swoop).toBeGreaterThan(.05); expect(slid).toBeGreaterThan(.2); expect(hips).toBeGreaterThan(.4); expect(r.b.x * way).toBeGreaterThan(3); expect(r.deep).toBeLessThan(.05); expect(r.lag).toBeLessThan(.15); expect([...r.states]).toEqual(['up']); expect(r.p.health).toBe(100); expect(r.jerk, r.where).toBeLessThan(10);
  });
  it('from the edge of a roof down to the street, and at any weight', () => { for (const heavy of [.6, 1.8]) { let swoop = false; const r = play(5, { x: 1, y: 0 }, (t, b) => { swoop ||= b.towed && !b.grounded; return { move: t < 1.2 ? 1 : 0, run: 1, aiming: !b.grounded && t < 1.15, hook: at(t, 1.15), aim: { x: 1, y: -.9 } }; }, { ground: x => (x < 0 ? 4 : 0), x: -2, heavy }); expect(swoop).toBe(true); expect(r.b.x).toBeGreaterThan(3); expect(r.deep).toBeLessThan(.05); expect(r.p.state).toBe('up'); } });
  it('does not save him from a long fall he is already in', () => { const r = play(4, { x: 1, y: -1 }, (t, b) => ({ move: t < .8 ? 1 : 0, run: 1, aiming: t > .6 && t < 2.1, hook: at(t, 2.1), aim: { x: 1, y: -1.2 } }), { ground: x => (x < 0 ? 16 : 0), x: -1.2, control: 0 }); expect(r.states.has('down')).toBe(true); });
  it('jump lets go on the way down', () => { const r = play(4, { x: 1, y: 0 }, (t, b) => ({ ...leap(t, b), ...(b.towed && !b.grounded ? { jump: true } : {}) })); expect([...r.states]).toEqual(['up']); expect(r.b.x).toBeLessThan(3); });
});
describe('the hook on the ground', () => {
  for (const far of [2.5, 5, 8]) for (const way of [1, -1]) it(`drags him to a spot ${far * way} m away, on his feet`, () => {
    const r = play(5, spot(far * way)); expect(r.aim).toMatchObject({ floor: true }); expect(Math.abs(r.aim!.x - far * way)).toBeLessThan(.6); expect(Math.abs(r.b.x - r.aim!.x)).toBeLessThan(.45); expect(r.b.facing).toBe(way);
    expect([...r.states]).toEqual(['up']); expect(r.deep).toBeLessThan(.05); expect(r.lag).toBeLessThan(.12); expect(r.b.hook.state).toBe('in'); expect(r.p.health).toBe(100); expect(r.jerk, r.where).toBeLessThan(9);
  });
  it('is much faster than a sprint, more so the better he is', () => { const [a, b] = [.5, 1].map(control => play(5, spot(8.5), undefined, { control })); expect(a.top).toBeGreaterThan(7.5); expect(b.top).toBeGreaterThan(a.top + 1.5); expect(b.time).toBeLessThan(1.35); expect(b.fast).toBeGreaterThan(.3); });
  it('pointing about level goes as far as it reaches', () => { const r = play(5, { x: 1, y: 0 }); expect(r.b.x).toBeGreaterThan(8); expect(r.b.x).toBeLessThan(9.6); });
  it('with the stick held he runs on out of it', () => { const r = play(3.5, spot(6), t => ({ move: t > 1.3 ? 1 : 0, run: 1 })); expect(r.b.x).toBeGreaterThan(9); expect([...r.states]).toEqual(['up']); });
  it('jump lets go and leaps with the speed', () => { let from = 0; const r = play(4, spot(8), (t, b) => { const go = b.towed && b.x > 3 && !from; if (go) from = b.x; return { jump: go, run: 1, move: 1 }; }); expect(from).toBeGreaterThan(2.9); expect(r.high).toBeGreaterThan(1.3); expect([...r.states]).toEqual(['up']); });
  it('he can throw it again while he slides, and go on', () => { const r = play(6, spot(8), (t, b) => ({ aiming: t > .5 && t < 1 || t > 1.4 && t < 1.75, hook: at(t, 1) || at(t, 1.75) })); expect(r.b.x).toBeGreaterThan(9); expect(r.time).toBeGreaterThan(1.1); expect([...r.states]).toEqual(['up']); expect(r.deep).toBeLessThan(.05); });
  it('a hole, a step, a low gap or a wall in the way: it goes for the last spot in front of it', () => {
    for (const ground of [(x: number) => (x > 3 && x < 4 ? -3 : 0), (x: number) => (x > 3 ? .5 : 0)]) { const r = play(5, spot(7), undefined, { ground }); expect(r.b.x).toBeGreaterThan(2); expect(r.b.x).toBeLessThan(2.75); expect([...r.states]).toEqual(['up']); }
    const low = play(5, spot(7), undefined, { gaps: [{ from: 3, to: 4, under: 1, top: 5 }] }); expect(low.b.x).toBeGreaterThan(2); expect(low.b.x).toBeLessThan(2.75);
    const r = play(5, spot(5.9), undefined, { ground: x => (x > 6 ? 4 : 0) }); expect(r.b.x).toBeGreaterThan(5); expect(r.b.x).toBeLessThan(5.7); expect([...r.states]).toEqual(['up']);
  });
  it('too close it does not take', () => { expect(play(3, spot(1)).b.x).toBeCloseTo(0, 1); });
  it('up and down the hills, at any weight', () => { for (const heavy of [.6, 1.8]) for (const way of [1, -1]) { const r = play(5, { x: way, y: -.18 }, undefined, { ground: course, x: way > 0 ? -11 : -3, heavy }); expect(r.time).toBeGreaterThan(.2); expect(r.deep).toBeLessThan(.06); expect([...r.states]).toEqual(['up']); } });
  it('a blast on the way tears him off the line', () => { const r = play(8, spot(8), (t, b, p) => { if (b.towed && b.x > 3 && p.state === 'up' && t < 3) p.blast({ x: b.x + 1, y: .2 }, 1); return {}; }); expect(r.states.has('down')).toBe(true); expect(r.b.hook.state).toBe('in'); });
  it('a tap never picks the ground', () => { const r = play(3, spot(5), t => ({ aiming: false, hook: at(t, 1) })); expect(r.time).toBe(0); expect(r.b.x).toBeCloseTo(0, 1); });
});
describe('the hook on the ground without the skill', () => {
  const go = (control: number, far: number, n = 8, seconds = 3) => Array.from({ length: n }, (_, k) => play(seconds, spot(far), undefined, { control, luck: 1e8 + k * 2.4e8 })), fell = (rs: ReturnType<typeof go>) => rs.filter(r => r.states.has('down')).length;
  it('the less he has, the more often he trips; from half on never', { timeout: 30000 }, () => { const [none, some, most, sure] = [0, .2, .4, .5].map(c => fell(go(c, 8.5))); expect(none).toBe(8); expect(some).toBeGreaterThan(most); expect(most).toBeGreaterThan(0); expect(most).toBeLessThan(6); expect(sure).toBe(0); });
  it('a short slide is within his powers', () => { expect(fell(go(.2, 2.5))).toBe(0); });
  it('dragged along he is hurt, by the metre, and gets up again', { timeout: 30000 }, () => {
    for (const way of [1, -1]) { const rs = go(.05, 8.5 * way, 4, 10); for (const r of rs) { const s = r.p.scraped!; expect(s.far).toBeGreaterThan(1.5); expect(s.far).toBeLessThan(9); expect(s.damage).toBeGreaterThan(3); expect(s.damage).toBeLessThan(35); expect(r.p.broken.size).toBe(0); expect(r.p.state).toBe('up'); expect(r.p.dragged).toBe(false); expect(r.b.hook.state).toBe('in'); expect(Math.abs(r.b.x)).toBeLessThan(11.5); } }
  });
});
describe('the hook on the ground, whatever is pressed', () => {
  for (const [part, xs] of [[33, 84, 100], [114, 70, 233], [250, 284, 310]].entries()) it(`all over the course, ${part + 1} of 3`, { timeout: 60000 }, () => {
    let pulls = 0;
    for (const x of xs) for (const seed of [7919, 7920, 7921]) {
      const p = new Puppet(course, x, ROPES, SLABS, [], GAPS, [], [], POOLS, RINGS), b = p.brain; b.agility = 1.6; b.control = part ? .6 : .2; b.place(x, 1, .95);
      let s = x * seed, want: Want = {}, on = false; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
      for (let k = 0; k < 20 / DT; k++) {
        if (R() < .01) want = { move: R() < .15 ? 0 : R() < .6 ? 1 : -1, run: +(R() < .6), aim: { x: R() * 2 - 1, y: -R() * .8 }, aiming: R() < .7 };
        Object.assign(b.input, IDLE, want, { jump: R() < .012, hook: R() < .02, crouch: false }); p.step(DT); const q = b.pose;
        expect(Number.isFinite(q.pelvis.x + q.head.y + q.hands[0].y), `x ${x} at ${k * DT}`).toBe(true);
        if (b.towed && !on) pulls++; on = b.towed; if (b.towed && p.state === 'up') for (const v of [q.pelvis, q.head]) expect(course(v.x) - v.y, `x ${x} at ${(k * DT).toFixed(2)}, ${v.x.toFixed(2)} ${v.y.toFixed(2)}`).toBeLessThan(.05);
      }
    }
    expect(pulls).toBeGreaterThan(15);
  });
});
describe('the hook on steep ground', () => {
  const up = (x: number, aim: Vec, more = {}, o: { control?: number; heavy?: number } = {}) => { let hung = 0, far = 0, y = 0; const r = play(9, aim, (t, b) => { if (b.strength !== null) hung += DT; if (b.towed) { y = Math.max(y, b.pose.pelvis.y); for (const a of b.pose.ankles) far = Math.max(far, course(a.x) - a.y); } return more; }, { ground: course, x, control: .6, ...o }); return { ...r, hung, far, y }; };
  it('up the 53 degree slope and the 70 degree cliff, feet against it, and there he hangs until his arms are tired', () => {
    for (const [x, aim, high] of [[31.5, { x: 1, y: .45 }, 1.9], [32.6, { x: 1, y: 1.05 }, 3.5]] as const) { const r = up(x, aim); expect(r.y).toBeGreaterThan(high); expect(r.hung).toBeGreaterThan(2.5); expect(r.hung).toBeLessThan(5); expect(r.far).toBeLessThan(.05); expect(r.deep).toBeLessThan(.05); expect(r.lag).toBeLessThan(.15); expect([...r.states]).toEqual(['up']); expect(r.p.health).toBe(100); }
  });
  it('crouch lets go there, and the better he is the longer he hangs', () => { const [a, b] = [.5, 1].map(control => up(32.6, { x: 1, y: 1.05 }, {}, { control }).hung); expect(b).toBeGreaterThan(a + 1); let hung = 0; play(6, { x: 1, y: 1.05 }, (t, b) => { if (b.strength !== null) hung += DT; return { crouch: hung > .3 }; }, { ground: course, x: 32.6, control: .6 }); expect(hung).toBeLessThan(.6); });
  it('thrown again from there he gets over the top of a cliff nobody can climb', () => {
    let next = 0; const r = play(9, { x: 1, y: 1.05 }, (t, b) => { if (b.strength !== null && !next) next = t + .3; return next && t > next ? { aiming: t < next + .4, hook: at(t, next + .4), aim: { x: 36.2 - b.pose.shoulders[0].x, y: 5.95 - b.pose.shoulders[0].y } } : {}; }, { ground: course, x: 32.6, control: 1 }); expect(r.b.pose.pelvis.y).toBeGreaterThan(5); expect([...r.states]).toEqual(['up']);
  });
  it('up the mountain and down its far side he ends on his feet', () => { for (const [x, aim] of [[12, { x: 1, y: .35 }], [20.5, { x: 1, y: -.85 }]] as const) for (const heavy of [.6, 1.8]) { const r = up(x, aim, {}, { heavy }); expect(r.time).toBeGreaterThan(.4); expect(r.far).toBeLessThan(.05); expect(r.deep).toBeLessThan(.05); expect([...r.states]).toEqual(['up']); } });
});
describe('taking aim', () => {
  const stance = (aim: Vec | null, way: 1 | -1 = 1) => { let q: B['pose'] | null = null, f = 0; const r = play(3, { x: 1, y: 0 }, (t, b) => { if (at(t, 1.1)) { q = b.pose; f = b.facing; } return { aiming: t > .5 && t < 1.2, hook: false, aim }; }, { way }); return { q: q! as B['pose'], f, r }; };
  it('one foot forward, one back, knees bent, both hands together towards the target; then he stands again', () => {
    const { q, r } = stance({ x: 1, y: .4 }); expect(Math.abs(q.ankles[0].x - q.ankles[1].x)).toBeGreaterThan(.55); expect(q.pelvis.y).toBeLessThan(.88); expect(q.pelvis.y).toBeGreaterThan(.7); expect(Math.hypot(q.hands[0].x - q.hands[1].x, q.hands[0].y - q.hands[1].y)).toBeLessThan(.12);
    expect(Math.atan2(q.hands[0].y - q.shoulders[0].y, q.hands[0].x - q.shoulders[0].x)).toBeCloseTo(Math.atan2(.4, 1), 0); expect(r.b.pose.pelvis.y).toBeGreaterThan(.93); expect(Math.abs(r.b.pose.ankles[0].x - r.b.pose.ankles[1].x)).toBeLessThan(.3); expect(Math.abs(r.b.x)).toBeLessThan(.05);
  });
  it('he turns to where he points', () => { expect(stance({ x: -1, y: .2 }).f).toBe(-1); expect(stance({ x: 1, y: .2 }, -1).f).toBe(1); });
  it('held without pointing, and with nothing else to catch, it goes for the ground ahead', () => { const r = play(5, null as unknown as Vec); expect(r.aim).toMatchObject({ floor: true }); expect(r.b.x).toBeGreaterThan(6); });
});
describe('tension on the line before he goes', () => {
  /** Aims, waits for the hook to hold, presses again for `hold` seconds a little later, and lets go. */
  const pull = (hold: number, aim: Vec, o: Parameters<typeof play>[3] = {}, seconds = 8) => {
    let caught = 0, off = 0, most = 0, low = 9, back = 9, top = 0; const x0 = o.x ?? 0, r = play(seconds, aim, (t, b, p) => {
      if (b.tension !== null) { caught ||= t; most = Math.max(most, b.tension); low = Math.min(low, b.pose.pelvis.y); back = Math.min(back, (b.pose.shoulders[0].x - x0) * (aim.x > 0 ? 1 : -1)); } else if (caught && !off) off = t;
      top = Math.max(top, Math.abs(b.vx)); const u = caught ? t - caught : -1; return u > .4 ? { aiming: u < .4 + hold, hook: Math.abs(u - .4 - hold) < DT / 2 } : {};
    }, { waits: true, ...o }); return { ...r, caught, off, most, low, back, wait: off - caught };
  };
  it('left alone he waits braced for five seconds, then it pulls him', () => { const r = play(10, spot(7), undefined, { waits: true }); let n = 0; const q = play(10, spot(7), (_, b) => { if (b.tension !== null) n += DT; return {}; }, { waits: true }); expect(n).toBeGreaterThan(4.8); expect(n).toBeLessThan(5.2); expect(r.b.x).toBeGreaterThan(5.5); expect([...q.states]).toEqual(['up']); });
  it('a tap goes at once, and the longer it is held the faster he goes', () => {
    const [tap, half, full] = [.05, .5, 1.6].map(h => pull(h, spot(8.5), { control: .9 })); expect(tap.wait).toBeLessThan(.6); expect(tap.most).toBeLessThan(.12); expect(half.top).toBeGreaterThan(tap.top + 2); expect(full.top).toBeGreaterThan(half.top + 2); expect(full.most).toBe(1); expect(full.time).toBeLessThan(tap.time);
    for (const r of [tap, half, full]) { expect([...r.states]).toEqual(['up']); expect(Math.abs(r.b.x - r.aim!.x)).toBeLessThan(.6); expect(r.deep).toBeLessThan(.05); expect(r.lag).toBeLessThan(.4); }
  });
  it('he leans back and sinks the more he pulls, with his feet in place', () => { const [a, b] = [.05, 1.6].map(h => pull(h, spot(7), { control: .9 })); expect(b.back).toBeLessThan(a.back - .15); expect(b.low).toBeLessThan(a.low); });
  it('crouch or a jump lets go of it', () => { for (const no of [{ crouch: true }, { jump: true }]) { let n = 0; const r = play(4, spot(7), (_, b) => { if (b.tension !== null) n++; return n > 30 && n < 40 ? no : {}; }, { waits: true }); expect(r.time).toBe(0); expect(r.b.hook.state).toBe('in'); expect(Math.abs(r.b.x)).toBeLessThan(.6); } });
  it('running he does not wait', () => { let n = 0; const r = play(3, spot(7), (_, b) => { if (b.tension !== null) n++; return { move: 1, run: 1 }; }, { waits: true }); expect(n).toBe(0); expect(r.time).toBeGreaterThan(.1); });
  it('more tension than he has mastered: over the ground he trips more often', { timeout: 30000 }, () => { const falls = (control: number, hold: number) => Array.from({ length: 6 }, (_, k) => pull(hold, spot(8.5), { control, luck: 1e8 + k * 3e8 }, 5)).filter(r => r.states.has('down')).length; expect(falls(.55, .05)).toBe(0); expect(falls(.55, 1.6)).toBeGreaterThan(0); expect(falls(.8, 1.6)).toBe(0); expect(falls(.1, 1.6)).toBe(6); });
  it('and against a wall he is pulled right into it, which hurts', { timeout: 30000 }, () => {
    const wall = (x: number) => (x > 5 ? 9 : 0), go = (control: number, hold: number) => pull(hold, { x: 5, y: 2.5 }, { control, ground: wall }, 7);
    const no = go(0, 1.6), calm = go(0, .05), good = go(.9, 1.6); expect(no.p.slammed!.damage).toBeGreaterThan(8); expect(no.p.slammed!.damage).toBeLessThan(45); expect(no.states.has('down')).toBe(true); expect(no.p.dead).toBe(false); expect(calm.p.slammed).toBeNull(); expect(good.p.slammed).toBeNull(); expect([...good.states]).toEqual(['up']);
  });
});
describe('pulling too hard', () => {
  const tear = (control: number, luck = 23, ground = (_: number) => 0, aim: Vec = spot(7)) => {
    let full = 0, gone = 0, n = 0, at: Vec | null = null, back = 0, pull = 0; const r = play(8, aim, (t, b, p) => { if (b.tension === 1) full ||= t; pull = Math.max(pull, b.loosening); if (p.ripped) { n++; gone ||= t; at = p.ripped; } if (gone) back = Math.min(back, p.centre(0).x); return b.tension !== null ? { aiming: true } : {}; }, { waits: true, control, luck, ground });
    return { ...r, held: gone - full, n, at: at as Vec | null, back, pull };
  };
  it('the hook tears out, once, and he does not go anywhere', () => { for (const [g, aim] of [[(_: number) => 0, spot(7)], [(x: number) => (x > 5 ? 9 : 0), { x: 5, y: 2.5 }]] as const) for (const c of [.2, .8]) { const r = tear(c, 23, g, aim); expect(r.n).toBe(1); expect(r.pull).toBeGreaterThan(.9); expect(r.time).toBe(0); expect(r.b.hook.state).toBe('in'); expect(r.b.tension).toBeNull(); expect(r.at!.x).toBeGreaterThan(4.5); expect(Math.abs(r.b.x)).toBeLessThan(1.5); } });
  it('skilled he staggers back on his feet, a beginner lands on his back', () => { const good = tear(.8), bad = tear(.2); expect([...good.states]).toEqual(['up']); expect(good.back).toBeLessThan(-.25); expect(good.p.health).toBe(100); expect(good.lag).toBeLessThan(.3); expect(bad.states.has('down')).toBe(true); expect(bad.p.tore!.damage).toBe(4); expect(bad.p.health).toBeGreaterThan(90); expect(bad.p.state).toBe('up'); });
  it('it takes a different while each time, and longer the better he is', () => { const all = (c: number) => [0, 1, 2, 3].map(k => tear(c, 1e8 + k * 4e8).held), low = all(0), high = all(1); for (const h of [...low, ...high]) { expect(h).toBeGreaterThan(.35); expect(h).toBeLessThan(1.55); } expect(Math.max(...low)).toBeLessThan(Math.min(...high)); expect(new Set(low.map(h => h.toFixed(2))).size).toBeGreaterThan(1); });
});
