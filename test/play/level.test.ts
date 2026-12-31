import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { StayLow } from '../../src/app/play/stay-low';
import { FIRST } from '../../src/domain/level/first';
import { IDLE } from '../../src/domain/pose';
import { Vehicle, BICYCLE, CAR, MOTORCYCLE, type Spec } from '../../src/domain/vehicle/vehicle';
import { Garage } from '../../src/physics/garage';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120, L = FIRST, { ground } = L; type B = Puppet['brain']; type Want = Partial<typeof IDLE> & { /** The crouch button. */ low?: boolean };
const part = (name: string) => { const i = L.chapters.findIndex(c => c.name === name); return { from: L.chapters[i].x, to: L.chapters[i + 1]?.x ?? L.goal.x }; };
/** Plays one part from its beginning to the beginning of the next, as somebody who knows what to do. */
function play(name: string, each: (b: B, t: number, p: Puppet) => Want, { seconds = 60, control = .5, at = null as number | null, to = null as number | null, spec = null as Spec | null } = {}) {
  const { from, to: end } = part(name), x = at ?? from, goal = to ?? end, p = new Puppet(ground, x, L.ropes, L.slabs, L.ladders, L.gaps, L.panels, L.sills, L.pools, L.rings, L.coils, L.soft), b = p.brain; b.agility = 1.6; b.control = control; b.place(x, 1, .95);
  const q = spec && new Vehicle(spec, x + .4, 1, ground(x + .4)), g = q && new Garage(ground, [q], L.slabs, L.gaps); if (q) b.rides = [q];
  let t = 0, lost = false; const stay = new StayLow(); const seen = new Set<string>(), log: string[] = [];
  for (; t < seconds && b.x < goal && !lost && !p.dead; t += DT) {
    { const { low = false, ...rest } = each(b, t, p), want = { ...IDLE, ...rest, crouch: low }; stay.apply(want, low, b, p.state === 'up'); Object.assign(b.input, want); } g?.step(DT, p.blasts); p.step(DT); if (Math.round(t / DT) % 60 === 0) log.push(`${t.toFixed(1)}:${b.x.toFixed(1)},${(b.pose.pelvis.y).toFixed(1)}${p.state === 'up' ? '' : p.state}${b.hanging ? 'H' : ''}${b.clinging ? 'C' : ''}${b.climbing ? 'c' : ''}${b.wallRunning ? 'W' : ''}${b.grounded ? '' : 'a'}${b.gliding ? 'G' : ''}${b.hook.state[0]}${b.creeping ? 'k' : ''}`);
    for (const [k, on] of Object.entries({ hang: b.hanging, cling: b.clinging, wall: b.wallRunning, glide: b.gliding, swim: b.swimming, roll: b.rolling, crawl: b.creeping, ladder: b.laddering, ride: b.riding, down: p.state !== 'up' })) if (on) seen.add(k);
    lost = L.voids.some(v => p.centre(0).x > v.from - .5 && p.centre(0).x < v.to + .5 && p.centre(0).y < v.y);
  }
  if (process.env.OUT) writeFileSync(process.env.OUT, `${name} ${control} ${spec?.name ?? ''}: ${b.x >= goal ? 'OK' : 'NO'} t${t.toFixed(1)} lost${lost} hp${p.health} ${[...seen]}\n${b.x >= goal ? '' : log.slice(-34).join(' ') + '\n'}`, { flag: 'a' });
  return { p, b, t, lost, seen, done: b.x >= goal };
}
/** Taps once as he passes each of these places. */
const taps = (...xs: number[]) => { let i = 0; return (b: B) => i < xs.length && b.x >= xs[i] ? (i++, true) : false; };
const angle = (b: B) => { const h = b.hook.rope, p = b.pose.hands[0]; return h ? Math.atan2(p.x - h.spec.x, h.spec.y - p.y) : 0; }, swing = (b: B) => Math.sign(b.vx) || 1;
/** Every wall in this part that is higher than a step, and every place where the ground is gone. */
const edges = (name: string, up: boolean, least = .5) => { const { from, to } = part(name), list: number[] = []; for (let x = from; x < to; x += .05) if ((ground(x + .05) - ground(x)) * (up ? 1 : -1) > least) list.push(x); return list; };
const ok = (r: ReturnType<typeof play>, ...did: string[]) => { expect(r.lost).toBe(false); expect(r.done).toBe(true); for (const d of did) expect([...r.seen]).toContain(d); expect(r.p.health).toBeGreaterThan(40); };

describe('the first level', () => {
  it('lies apart from the course, and every part begins on firm ground', () => {
    expect(L.span.from).toBeGreaterThan(950); for (const c of L.chapters) { expect(ground(c.x)).toBeCloseTo(c.y); expect(L.voids.some(v => c.x > v.from - 1 && c.x < v.to + 1)).toBe(false); } expect(L.span.to - L.span.from).toBeGreaterThan(1500);
  });
  it('the edge of the city: over every wall', () => { const j = taps(...edges('The edge of the city', true).map(x => x - 1.6)); ok(play('The edge of the city', b => ({ move: 1, run: 1, jump: j(b) }))); });
  it('the old mine: a roll, a crawl', () => {
    const mine = L.gaps.slice(0, 3), long = L.gaps[3]; const c = (b: B) => mine.some(g => b.x > g.from - 2.2 && b.x < g.to + .3) || b.x > long.from - 2 && b.x < long.from - .8;
    ok(play('The old mine', b => ({ move: 1, run: b.x < mine[2].to + 2 ? 1 : 0, low: c(b) }), { seconds: 90 }), 'crawl');
  });
  it('the mountain', () => { ok(play('The mountain', () => ({ move: 1, run: 1 }), { seconds: 90 })); });
  it('the lake', () => { const { to } = L.pools[0]; ok(play('The lake', (b, t) => ({ move: 1, run: 1, jump: b.x > to - 1.2 && b.x < to + .1 && t % .5 < DT }), { seconds: 90 }), 'swim'); });
  it('the jungle: from rope to rope', () => { const j = taps(...L.ropes.slice(0, 4).map(r => r.x - 4.4)); ok(play('The jungle', b => ({ move: 1, run: 1, jump: b.hanging ? b.vx > 1.5 && b.pose.pelvis.x > (L.ropes.find(r => Math.abs(r.x - b.x) < 4)?.x ?? 0) + 1 : j(b) })), 'hang'); });
  it('the roofs', () => { const j = taps(...edges('The roofs', false, 3).map(x => x - .5)); ok(play('The roofs', b => ({ move: 1, run: 1, sprint: b.grounded && b.x > part('The roofs').from + 34 ? 1 : 0, jump: j(b) }), { seconds: 90 }), 'ladder'); });
  it('the hanging platforms', () => {
    const s = L.slabs.slice(1, 8), j = taps(s[0].from - 1.8, s[1].from - .9, s[1].to - .45, s[3].from - .9, s[3].to - .45, s[4].to - .45, s[5].to - .45, s[6].to - .45);
    ok(play('The hanging platforms', b => ({ move: 1, run: 1, jump: j(b) }), { seconds: 90 }));
  });
  it('the long walls: along two of them, and hand over hand', () => {
    const [p, q] = L.panels, [s, u] = L.sills, j = taps(p.from - .6, p.from + 4.6, q.from - 1.2, q.from + 7.5, s.from + .1, s.to - .4); let hung = 0;
    ok(play('The long walls', b => { hung += b.clinging && b.x > u.to - 1.2 ? DT : 0; return { move: hung > .25 ? +(hung > .4 || !b.clinging) : 1, run: 1, sprint: b.x > p.to && b.x < q.to ? 1 : 0, jump: j(b), low: hung > .3 && hung < .4 }; }, { seconds: 90 }), 'wall', 'cling');
  });
  it('the gorge: seven rings without coming down', () => {
    const [a, ...more] = L.rings.slice(0, 8), go = [a.x - 6.2, more[0].x - 6.2]; let n = 0;
    ok(play('The gorge', b => { const hook = b.hook.state === 'in' && b.grounded && n < 2 && b.x > go[n] && (n++, true) || b.hook.state === 'held' && !!b.hook.aim && b.x > more[0].x - 3 && angle(b) > .25; return { move: 1, run: 1, hook, jump: b.hook.state === 'held' && (b.x < more[0].x - 6 || b.x > more[6].x) && angle(b) > .5 }; }, { seconds: 90 }), 'hang');
  });
  const climb = (walls: number[]) => { let n = 0, up = 0; return (b: B, t: number): Want => { const w = walls[n]; if (w !== undefined && b.x > w + .3 && b.grounded) { n++; return { move: 1 }; } if (w === undefined || b.x < w - 3) return { move: 1, run: 1 }; if (b.hook.state === 'in' && b.grounded && t - up > 1.5) { up = t; return { hook: true }; } return { up: b.hanging, move: b.hanging || b.clinging || b.climbing ? 1 : 0, jump: b.hanging && t - up > 5 && t % 1 < DT }; }; };
  it('the cliffs: up on the hook', () => { ok(play('The cliffs', climb(edges('The cliffs', true, 3)), { seconds: 120 })); });
  for (const control of [.3, .5, 1]) it(`the great tower and the long flight, mastery ${control}`, () => { let off = 0; ok(play('The great tower', (b, t) => { if (!off && b.x > L.top.x) off = t; return { move: off ? b.x > L.top.x + 74 ? .5 : 0 : 1, run: 1, jump: off > 0 && Math.abs(t - off - .5) < DT / 2 }; }, { seconds: 120, control }), 'ladder', 'glide'); });
  it('the outpost', () => { ok(play('The outpost', () => ({ move: 1, run: 1 }))); });
  it('the catapult: flung up the ramp, or by the ring', () => {
    const v = L.voids.find(v => v.from > L.chapters.find(c => c.name === 'The catapult')!.x)!, ring = L.rings[8]; expect(ring.x).toBeGreaterThan(v.from); let c = 0, a = 0, s = 0;
    ok(play('The catapult', b => ({ move: 1, run: 1, hook: b.hook.state === 'in' && b.grounded && b.x > ring.x - 6.2 && b.x < ring.x - 4, jump: b.hook.state === 'held' && angle(b) > .4 })), 'hang');
    ok(play('The catapult', (b, t) => { if (b.tension !== null) c ||= t; if (c && !b.grounded) a ||= t; return b.x > v.to && b.grounded ? { move: 1, run: 1 } : c ? { aiming: t > c + .1 && t < c + 1.2, hook: Math.abs(t - c - 1.2) < DT / 2, jump: a > 0 && Math.abs(t - a - .4) < DT / 2 } : b.x < ring.x - 16.4 ? { move: 1 } : (s ||= t, { aiming: t > s + .4 && t < s + 1, hook: Math.abs(t - s - 1) < DT / 2 }); }, { control: .9 }));
  });
  for (const [spec, x] of [[BICYCLE, L.parked.bicycle], [MOTORCYCLE, L.parked.motorcycle], [CAR, L.parked.car]] as const) it(`the road, by ${spec.name.toLowerCase()}`, () => { ok(play('The road', (b, t) => ({ stow: Math.abs(t - .5) < DT / 2, move: t < 1.6 ? 0 : b.x > L.road.to - 45 && b.vx > 5 ? -1 : 1, run: 1, sprint: spec === BICYCLE ? 1 : 0 }), { at: x - .4, spec, seconds: 120, to: L.road.to }), 'ride'); });
  it('the road, on foot', () => { const ring = L.rings.at(-1)!; ok(play('The road', b => ({ move: 1, run: 1, hook: b.hook.state === 'in' && b.grounded && b.x > ring.x - 6 && b.x < ring.x - 4, jump: b.hook.state === 'held' && angle(b) > .4 }), { at: L.leap - 30, seconds: 120 }), 'hang'); });
  it('the citadel', () => {
    const { from } = part('The citadel'), up = edges('The citadel', true, 2), hooks = [up[2], up[up.length - 1]], w = climb(hooks), rope = L.ropes[4], wall = L.panels[2], s = L.slabs.slice(8), j = taps(up[0] - 2, rope.x - 4.4, wall.from - .6, wall.from + 4.6, s[0].from - 1.8, s[1].from - .9);
    ok(play('The citadel', (b, t) => { const near = hooks.some(h => b.x > h - 3 && b.x < h + .3) && b.x > from + 15, base = w(b, t); if (near) return base; return { move: 1, run: 1, jump: b.hanging ? b.vx > 1.5 && b.x > rope.x + 1 : j(b) }; }, { seconds: 150 }), 'ladder', 'hang', 'wall');
  });
  it('the way to the flag', () => { ok(play('The guardian', () => ({ move: 1, run: 1 })), 'ladder'); });
});
