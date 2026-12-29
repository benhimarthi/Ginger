import { expect, it } from 'vitest';
import { Dust, MOST } from '../../src/domain/dust';
import { course, SLABS, surface } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
/** Go along level ground and count the clouds and the steps. */
function go(run: number, sprint: number, way = 1, seconds = 5) {
  const x = way > 0 ? 40 : 66, p = new Puppet(course, x, [], SLABS), b = p.brain, d = new Dust((x, y) => surface(course, SLABS, x, y)); b.agility = 1.6; b.control = .5; b.place(x, way as 1 | -1, .95);
  const r = { clouds: 0, steps: 0, most: 0, big: 0, high: 0, far: 0, ahead: 0, below: 0, last: 0, d }; let was = 0, planted = [true, true];
  for (let t = 0; t < seconds; t += DT) {
    Object.assign(b.input, { move: way, run, sprint }); p.step(DT); d.step(DT, b.feet, b.vx, b.heavy);
    b.feet.forEach((q, i) => { const on = q.mode === 'plant'; if (on && !planted[i] && Math.abs(b.vx) > 2.2) r.steps++; planted[i] = on; });
    if (d.puffs.length > was) { r.clouds++; const c = d.puffs[d.puffs.length - 9]; r.far = Math.max(r.far, Math.min(...b.feet.map(q => Math.abs(q.ankle.x - c.at.x)))); } was = d.puffs.length;
    r.most = Math.max(r.most, was);
    for (const q of d.puffs) { r.big = Math.max(r.big, q.r); r.high = Math.max(r.high, q.at.y - 6.5); r.below = Math.min(r.below, q.at.y - 6.5); r.ahead = Math.max(r.ahead, (q.at.x - b.x) * way); }
  }
  return r;
}
it('walking raises none', () => { expect(go(0, 0).clouds).toBe(0); });
for (const way of [1, -1]) it(`running raises one at every step, under that foot, going ${way}`, () => {
  const r = go(1, 0, way); expect(r.steps).toBeGreaterThan(8); expect(r.clouds).toBe(r.steps); expect(r.far).toBeLessThan(.2);
  expect(r.high).toBeGreaterThan(.12); expect(r.high).toBeLessThan(.5); expect(r.below).toBeGreaterThan(-.01); expect(r.ahead).toBeLessThan(.7); expect(r.most).toBeLessThanOrEqual(MOST);
});
it('a sprint raises bigger ones', () => { expect(go(0, 1, 1, 4).big).toBeGreaterThan(go(1, 0, 1, 4).big * 1.15); });
it('it is gone soon after', () => { const { d } = go(1, 0); for (let t = 0; t < .8; t += DT) d.step(DT, [], 0); expect(d.puffs).toHaveLength(0); });

/** Come down in some way and measure the cloud. */
function fall(x: number, way: 1 | -1, seconds: number, each: (p: Puppet, t: number) => void, control = .5) {
  const p = new Puppet(course, x), b = p.brain, d = new Dust(course), r = { hits: [] as number[], high: 0, left: 0, right: 0, count: 0, buried: 0, end: 0 }; b.agility = 1.6; b.control = control; b.place(x, way, .95);
  for (let t = 0; t < seconds; t += DT) {
    each(p, t); p.step(DT); const l = p.landed; if (l.hit) { r.hits.push(l.hit); d.land(l.x, l.y, l.hit, l.vx); } d.step(DT, [], 0);
    r.count = Math.max(r.count, d.puffs.length);
    for (const q of d.puffs) { r.high = Math.max(r.high, q.at.y + q.r - course(p.brain.x)); r.buried = Math.max(r.buried, course(q.at.x) - q.at.y); r.left = Math.max(r.left, b.x - q.at.x); r.right = Math.max(r.right, q.at.x - b.x); }
  }
  r.end = d.puffs.length; return r;
}
const jump = (hold: number) => (p: Puppet, t: number) => { if (Math.abs(t - .5) < DT / 2) p.brain.input.jump = true; p.brain.input.charge = t > .49 && t < .5 + hold; };
it('a small hop raises no cloud, a full jump one on each side', () => {
  const hop = fall(45, 1, 3, jump(0)), full = fall(45, 1, 4, jump(1.1)); expect(hop.hits.length).toBe(1); expect(hop.count).toBe(0);
  expect(full.hits.length).toBe(1); expect(full.count).toBe(28); expect(full.left).toBeGreaterThan(.4); expect(full.right).toBeGreaterThan(.4); expect(full.end).toBe(0);
});
it('the harder it lands the bigger the cloud', () => {
  const full = fall(45, 1, 4, jump(1.1)), off = fall(-76.8, 1, 4, (p, t) => { p.brain.input.move = +(t < 1.6); });
  expect(Math.max(...off.hits)).toBeGreaterThan(9); expect(off.high).toBeGreaterThan(full.high * 1.4); expect(off.buried).toBeLessThan(.02);
});
it('a headlong dive raises one too, and so does a loose body that falls hard', () => {
  const dive = fall(40, 1, 4, (p, t) => { p.brain.input.move = p.brain.input.run = 1; if (Math.abs(t - 1.2) < DT / 2) p.brain.input.jump = true; p.brain.input.charge = t > 1.19 && t < 2; });
  expect(dive.count).toBeGreaterThan(0);
  const loose = fall(-76.8, 1, 4, (p, t) => { if (Math.abs(t - .3) < DT / 2) p.punch(3, { x: 260, y: 0 }, p.centre(3)); }); expect(loose.count).toBeGreaterThan(0);
});
it('against a wall or at an edge nothing hangs in the air or in the wall', () => {
  for (const x of [-75.8, -52.2]) { const d = new Dust(course); d.land(x, course(x) + .9, 11); let most = 0; for (let t = 0; t < 1.2; t += DT) { d.step(DT, [], 0); for (const q of d.puffs) if (q.low) most = Math.max(most, Math.abs(q.base - course(q.at.x))); } expect(most).toBeLessThan(.01); }
});
it('walking and running up and down stairs raises no landing cloud', () => { expect(fall(1, 1, 5, p => { p.brain.input.move = p.brain.input.run = 1; }).count).toBe(0); });

/** Dash or slide and look at the trail. */
function trail(x: number, seconds: number, each: (b: Puppet['brain'], t: number) => void, control = .5) {
  const p = new Puppet(course, x), b = p.brain, d = new Dust(course), r = { x: [] as number[], high: 0, buried: 0, most: 0, end: 0, tall: 0, hole: 0 }; b.agility = 1.6; b.control = control; b.place(x, 1, .95);
  for (let t = 0; t < seconds; t += DT) {
    each(b, t); p.step(DT); const n = d.puffs.length; d.drag(p.state === 'up' ? b.dragging : null, b.vx); r.x.push(...d.puffs.slice(n).filter(q => q.low).map(q => q.at.x)); d.step(DT, [], 0); r.most = Math.max(r.most, d.puffs.length);
    for (const q of d.puffs) if (q.low) { r.tall = Math.max(r.tall, q.at.y + q.r - course(q.at.x)); r.buried = Math.max(r.buried, Math.abs(q.base - course(q.at.x))); }
  }
  const s = [...r.x].sort((a, b) => a - b); r.hole = Math.max(...s.slice(1).map((q, i) => q - s[i])); r.end = d.puffs.length; return r;
}
for (const way of ['forth', 'back'] as const) it(`a dash ${way} leaves a low trail without holes`, () => {
  const r = trail(45, 3, (b, t) => { if (Math.abs(t - .5) < DT / 2) b.input[way] = true; });
  expect(Math.max(...r.x) - Math.min(...r.x)).toBeGreaterThan(1); expect(r.hole).toBeLessThan(.1); expect(r.tall).toBeGreaterThan(.08); expect(r.tall).toBeLessThan(.25); expect(r.end).toBe(0); expect(r.most).toBeLessThan(MOST);
});
it('sliding down the mountain leaves one all the way, on the slope', () => {
  const r = trail(21.3, 5, (b, t) => { b.input.move = +(t < 2); });
  expect(Math.max(...r.x) - Math.min(...r.x)).toBeGreaterThan(5); expect(r.hole).toBeLessThan(.1); expect(r.buried).toBeLessThan(.02); expect(r.most).toBeLessThan(MOST); expect(r.end).toBe(0);
});
it('walking and running leave no trail', () => { for (const run of [0, 1]) expect(trail(40, 3, b => { b.input.move = 1; b.input.run = run; }).x).toHaveLength(0); });
