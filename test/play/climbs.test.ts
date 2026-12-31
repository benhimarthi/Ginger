import { describe, expect, it } from 'vitest';
import type { Pose } from '../../src/domain/pose';
import { course, ROOFS, ROPES } from '../../src/domain/terrain';
import { Puppet } from '../../src/physics/puppet';

const DT = 1 / 120;
type P = Puppet;
interface Seen { t: number; q: Pose; /** Metres into the obstacle and above its top. */ u: (v: { x: number }) => number; h: (v: { y: number }) => number }
/** From the first moment of the climb on, until a while after it. */
function film(p: P, edge: number, top: number, way: number, each: (t: number) => void, after = .8) {
  const b = p.brain, seen: Seen[] = [], states = new Set<string>(); let into = 0, gap = 0, begun = -1, ended = -1;
  for (let t = 0; t < 8 && (ended < 0 || t - ended < after); t += DT) {
    each(t); p.step(DT); const q = p.pose(); states.add(p.state);
    if (b.climbing && begun < 0) begun = t; if (!b.climbing && begun >= 0 && ended < 0) ended = t; if (!b.climbing) continue;
    const u = (v: { x: number }) => (v.x - edge) * way, h = (v: { y: number }) => v.y - top; seen.push({ t: t - begun, q, u, h });
    for (const v of [q.head, q.pelvis, ...q.spine, ...q.knees, ...q.ankles, ...q.elbows]) into = Math.max(into, Math.min(u(v), -h(v)));
    gap = Math.max(gap, Math.hypot(q.pelvis.x - b.pose.pelvis.x, q.pelvis.y - b.pose.pelvis.y));
  }
  return { p, b, seen, states: [...states], into, gap, took: ended - begun, past: (b.x - edge) * way };
}
function wall(height: number, input: object, control: number, way = 1, { width = 30, stop = -1, heavy = 1 } = {}) {
  const fast = Object.keys(input).length, p = new Puppet(x => (x * way > 0 && x * way < width ? height : 0), (fast ? -8 : -2.5) * way), b = p.brain; b.agility = 1.6; b.control = control; b.heavy = heavy; Object.assign(b.input, { move: way, ...input });
  let asked = false, on = 0; return film(p, 0, height, way, () => { if (!asked && b.x * way > (fast ? -3.5 : -.9)) asked = b.input.jump = true; if (b.climbing) on += DT; if (stop >= 0 && on > stop) b.input.move = 0; });
}
function ledge(control: number, stop = false) {
  const p = new Puppet(course, ROOFS[2].to + 8.5), b = p.brain; b.agility = 1.6; b.control = control; b.place(b.x, -1, .9); Object.assign(b.input, { move: -1, run: 1 }); let asked = false;
  return film(p, ROOFS[3].from, ROOFS[3].y, -1, () => { if (!asked && b.x <= ROOFS[2].to + 1.26) asked = b.input.jump = true; if (stop && b.climbing) b.input.move = 0; });
}
/** The moments at which these happen, each looked for after the one before. */
const inOrder = (seen: Seen[], ...what: ((s: Seen) => boolean)[]) => { let k = 0; return what.map(w => { while (k < seen.length && !w(seen[k])) k++; return k < seen.length ? seen[k].t : -1; }); };
const onEdge = (s: Seen) => s.q.hands.every(v => Math.abs(s.h(v)) < .09 && s.u(v) > -.03 && s.u(v) < .16);
const onWall = (s: Seen, v: { x: number; y: number }) => s.u(v) > -.16 && s.u(v) < -.02 && s.h(v) < -.2;
const kicked = (s: Seen) => s.q.ankles.some(a => s.u(a) < -.6 && s.h(a) > -.15) && s.h(s.q.pelvis) > .1;
const onTop = (s: Seen, n: number) => s.q.ankles.filter(a => s.u(a) > 0 && s.h(a) > 0 && s.h(a) < .16).length >= n;

describe('climbs from the films', () => {
  for (const way of [1, -1]) for (const height of [1.6, 1.9, 2.4]) it(`standing: feet step up the wall, a leg kicks out behind, crouched on top (${height} m, ${way})`, () => {
    const r = wall(height, {}, .5, way), at = inOrder(r.seen, s => onEdge(s) && s.q.ankles.every(a => s.u(a) < -.1), s => onEdge(s) && s.q.ankles.filter(a => onWall(s, a)).length === 1, s => onEdge(s) && s.q.ankles.every(a => onWall(s, a)), kicked, s => onTop(s, 1), s => onTop(s, 2) && s.h(s.q.pelvis) < .6 && s.q.hands.every(v => s.h(v) < .1 && s.u(v) > .3));
    expect(at.every(t => t >= 0), String(at)).toBe(true); expect(r.states).toEqual(['up']); expect(r.into).toBeLessThan(.06); expect(r.gap).toBeLessThan(.1); expect(r.past).toBeGreaterThan(.3);
  });
  it('a beginner comes off the edge crawling, a skilled one stands up; without the room or the stick nobody crawls', () => {
    const crawled = (r: ReturnType<typeof wall>) => r.seen.filter(s => s.u(s.q.pelvis) > .7 && s.u(s.q.pelvis) < 1.4 && s.h(s.q.pelvis) < .6 && s.q.hands.some(v => s.h(v) < .08)).length;
    expect(crawled(wall(1.9, {}, 0))).toBeGreaterThan(20); expect(crawled(wall(1.9, {}, .5))).toBe(0); expect(crawled(ledge(0))).toBeGreaterThan(20);
    for (const r of [wall(1.9, {}, 0, 1, { width: 1.6 }), wall(1.9, {}, 0, 1, { stop: .8 })]) { expect(crawled(r)).toBe(0); expect(r.states).toEqual(['up']); expect(r.past).toBeGreaterThan(.1); }
    const still = wall(1.9, {}, 0, 1, { stop: .8 }); expect(still.past).toBeLessThan(.6); expect(Math.abs(still.b.vx)).toBeLessThan(.05);
  });
  for (const way of [1, -1]) for (const height of [1.6, 2.4, 3.2]) it(`sprinting: up the wall foot over foot without hanging, and on at a run (${height} m, ${way})`, () => {
    const r = wall(height, { sprint: 1 }, .5, way), at = inOrder(r.seen, s => s.q.ankles.some(a => onWall(s, a) && a.y > .6), s => onEdge(s), s => onTop(s, 1), s => s.h(s.q.pelvis) < .65 && s.u(s.q.pelvis) > .1);
    expect(at.every(t => t >= 0), String(at)).toBe(true); expect(r.states).toEqual(['up']); expect(r.took).toBeLessThan(1.8); expect(r.into).toBeLessThan(.08); expect(r.gap).toBeLessThan(.12);
    let steps = 0, was = false; for (const s of r.seen) { const now = [0, 1].map(i => onWall(s, s.q.ankles[i])); if (now[0] !== now[1] && !was) steps++; was = now[0] !== now[1]; } expect(steps).toBeGreaterThanOrEqual(height > 2 ? 2 : 1);
    expect(r.past).toBeGreaterThan(3); expect(r.b.vx * way).toBeGreaterThan(4);
  });
  it('sprinting is quicker up than running, running quicker than from a stand', () => { const [a, b, c] = [wall(2.4, { sprint: 1 }, .5), wall(2.4, { run: 1 }, .5), wall(2.4, {}, .5)].map(r => r.took); expect(a).toBeLessThan(b); expect(b).toBeLessThan(c); });
  it('is quick: a low wall in under a second, a tall one in about one and a half', () => { expect(wall(1.1, {}, .5).took).toBeLessThan(.9); for (const height of [1.9, 2.4]) { expect(wall(height, {}, 0).took).toBeLessThan(1.8); expect(wall(height, {}, .5).took).toBeLessThan(1.45); expect(wall(height, { run: 1 }, .5).took).toBeLessThan(1.3); } });
  it('caught by the edge: with skill both legs go up in front at once, without it foot by foot', () => {
    const both = (r: ReturnType<typeof wall>) => r.seen.filter(s => s.t > .35 && onEdge(s) && s.q.ankles.every(a => onWall(s, a) && s.h(a) > -.9) && Math.abs(s.q.ankles[0].y - s.q.ankles[1].y) < .15).length;
    const skilled = ledge(1), green = ledge(0); expect(both(skilled)).toBeGreaterThan(8); expect(both(green)).toBe(0);
    for (const r of [skilled, green]) { expect(inOrder(r.seen, onEdge, kicked, s => onTop(s, 1)).every(t => t >= 0)).toBe(true); expect(r.states).toEqual(['up']); expect(r.into).toBeLessThan(.07); expect(r.gap).toBeLessThan(.12); }
    for (const c of [0, 1]) { const r = ledge(c, true); expect(Math.abs(r.b.vx)).toBeLessThan(.05); expect(r.past).toBeLessThan(.7); }
  });
  it('at every weight, and never a jump in the movement', () => { for (const heavy of [.6, 1.8]) for (const input of [{}, { sprint: 1 }]) for (const control of [0, 1]) {
    const r = wall(2.2, input, control, 1, { heavy }); expect(r.states).toEqual(['up']); expect(r.into).toBeLessThan(.12); let most = 0; r.seen.forEach((s, i) => { if (i) most = Math.max(most, Math.hypot(s.q.pelvis.x - r.seen[i - 1].q.pelvis.x, s.q.pelvis.y - r.seen[i - 1].q.pelvis.y) / DT); }); expect(most).toBeLessThan(12);
  } });
});

describe('climbing the rope', () => {
  const FLOOR = 6.5;
  const hang = (control: number, seconds: number, each: (b: P['brain'], t: number) => void, x = ROPES[0].x) => {
    const p = new Puppet(course, x - .2, ROPES), b = p.brain; b.agility = 1.6; b.control = control; b.place(x - .2, 1, .95); const seen: { t: number; q: Pose; on: boolean }[] = [], states = new Set<string>(); let off = 0;
    for (let t = 0; t < seconds; t += DT) {
      if (Math.abs(t - .5) < DT / 2) b.input.jump = true; each(b, t); p.step(DT); const q = p.pose(), r = p.ropes.find(k => k.held); states.add(p.state); seen.push({ t, q, on: b.hanging });
      if (r && t > 2) for (const h of q.hands) off = Math.max(off, Math.min(...Array.from({ length: 120 }, (_, i) => r.at(i / 119 * r.spec.length)).map(k => Math.hypot(k.x - h.x, k.y - h.y))));
    }
    return { p, b, seen, states: [...states], off, at: (t: number) => seen[Math.round(t / DT)] };
  };
  it('a beginner draws the knees up and pushes, a skilled one goes hand over hand; mastery makes it quicker', () => {
    const got = [0, .3, .5, 1].map(c => { const r = hang(c, 5, (b, t) => { b.input.up = t > 2.5; }), knees = Math.max(...r.seen.filter(s => s.t > 2.8).map(s => s.q.knees[0].y - s.q.pelvis.y)); expect(r.off).toBeLessThan(.12); expect(r.states).toEqual(['up']); return { up: r.at(4.5).q.pelvis.y - r.at(2.4).q.pelvis.y, knees }; });
    expect(got[0].up).toBeGreaterThan(.5); got.slice(1).forEach((g, i) => expect(g.up).toBeGreaterThan(got[i].up)); expect(got[0].knees).toBeGreaterThan(.1); expect(got[2].knees).toBeLessThan(-.2);
  });
  it('stops below the top; the up key does not jump off, the jump button does', () => {
    const r = hang(1, 9, (b, t) => { b.input.up = t > 2; if (t > 2 && t < 2 + DT * 1.01 || Math.abs(t - 7) < DT / 2) b.input.jump = true; }); expect(r.at(6.9).on).toBe(true); expect(r.at(6.9).q.head.y).toBeLessThan(ROPES[0].y); expect(r.at(7.1).on).toBe(false); expect(r.p.state).toBe('up'); expect(r.b.grounded).toBe(true);
  });
  it('holding crouch slides down and stays on, a tap drops', () => {
    const r = hang(.5, 9, (b, t) => { b.input.up = t > 2 && t < 5; b.input.crouch = t > 5.5 && t < 7.5 || t > 8 && t < 8.1; }); expect(r.at(5.4).q.pelvis.y - r.at(7.4).q.pelvis.y).toBeGreaterThan(1); expect(r.at(7.9).on).toBe(true); expect(r.at(8.2).on).toBe(false); expect(r.b.pose.pelvis.y - FLOOR).toBeLessThan(1.1); expect(r.states).toEqual(['up']);
  });
  it('climbing while swinging does not wind it up', () => { const r = hang(.7, 14, (b, t) => { b.input.move = b.hanging ? Math.sign(b.vx) || 1 : 0; b.input.up = t > 5; }); const { x, y } = ROPES[0]; for (const s of r.seen) if (s.on) expect(Math.abs(Math.atan2(s.q.shoulders[0].x - x, y - s.q.shoulders[0].y))).toBeLessThan(1.5); expect(r.off).toBeLessThan(.1); expect(r.states).toEqual(['up']); });
});
