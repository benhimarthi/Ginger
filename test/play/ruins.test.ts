import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { StayLow } from '../../src/app/play/stay-low';
import { IDLE } from '../../src/domain/pose';
import { RUINS as L } from '../../src/domain/zone/ruins';
import { Zone } from '../../src/domain/zone/zone';
import { Fight } from '../../src/physics/fight';
import { Puppet } from '../../src/physics/puppet';
import { Weightless } from '../../src/physics/weightless';

const DT = 1 / 120, { ground } = L, { airs, hall } = L.plan; type B = Puppet['brain']; type Want = Partial<typeof IDLE> & { low?: boolean };
function begin(x: number, control = .5) {
  const p = new Puppet(ground, x, L.ropes, L.slabs, L.ladders, L.gaps, L.panels, L.sills, L.pools, L.rings, L.coils, L.soft), b = p.brain, z = new Zone(L.plan), w = new Weightless(z, ground, L.slabs, L.gaps), f = new Fight(() => false, [p], [], []); z.reset(x, true); b.airs = z.airs; b.drifter = w.drifter; b.agility = 1.6; b.control = control; b.place(x, 1, .95);
  const stay = new StayLow(); return { p, b, z, w, step(each: Want) { const { low = false, ...rest } = each, want = { ...IDLE, ...rest, crouch: low || (rest.crouch ?? false) }; stay.apply(want, low, b, p.state === 'up'); f.look(); w.look(p); Object.assign(b.input, want); w.step(DT, p); p.step(DT); f.step(DT); } };
}
/** Every wall and every edge between two places. */
const walls = (from: number, to: number, up: boolean, least: number) => { const list: number[] = []; for (let x = from; x < to; x += .05) if ((ground(x + .05) - ground(x)) * (up ? 1 : -1) > least) list.push(x); return list; };
/** Plays one part as somebody who knows what to do: over the walls on land; without weight he looks ahead, pushes off what he lands on, and hooks when he `may`. */
function play(i: number, { control = .5, hooks = true, seconds = 90 } = {}) {
  const from = L.chapters[i].x, to = L.chapters[i + 1].x, g = begin(from, control), { b, p, z } = g, jumps = [...walls(from, to, true, .4).map(x => x - 1.5), ...airs.map(a => a.from - .9).filter(x => x > from && x < to), ...L.gaps.map(q => q.from - 99)], hall5 = i === 4; let n = 0, t = 0, wait = 0, most = 0; const log: string[] = [], seen = new Set<string>(); jumps.sort((q, r) => q - r);
  for (; t < seconds && !(b.x >= to + .5 && !b.drifting) && !p.dead; t += DT) {
    wait -= DT; const c = b.pose.pelvis, want: Want = { move: 1, run: 1 }, heart = z.hearts.find(h => !h.gone && Math.abs(h.at.x - c.x) < 7 && Math.abs(h.at.y - c.y) < 6), roller = z.rollers.find(r => !r.thing.gone && r.state !== 'idles' && Math.hypot(r.thing.at.x - c.x, r.thing.at.y - c.y) < 2)?.thing, foe = roller ?? heart;
    most = Math.max(most, [...z.rollers].filter(r => !r.thing.gone && r.state !== 'idles').length);
    if (b.drifting) {
      const air = airs.find(a => c.x > a.from && c.x < a.to)!, goal = heart?.at ?? { x: air.to + 2, y: L.level(air.to + 1) + 2.2 }, dx = goal.x - c.x, dy = goal.y - c.y, l = Math.hypot(dx, dy); want.move = Math.abs(dx) > .3 ? dx / l : 0; want.up = dy > .5; want.low = false; want.crouch = dy < -.8; want.run = 0;
      if (foe && Math.hypot(foe.at.x - c.x, foe.at.y - c.y) < 1.5) { if (wait < 0) { want.kick = true; wait = .45; } } else if (wait < 0 && b.landed_) { want.jump = true; wait = .7; seen.add('lands'); } else if (hooks && wait < 0 && !b.tether) { want.hook = true; want.aim = { x: dx / l, y: dy / l }; wait = 1.1; } if (b.tether?.holds) seen.add('hooks');
    } else if (foe && Math.abs(foe.at.x - b.x) < 6) { const d = foe.at.x - b.x; want.run = 0; if (Math.abs(d) > .95) { want.move = Math.sign(d); if (b.grounded && Math.abs(b.vx) < .3 && wait < 0) { want.jump = true; wait = 1.2; } } else { want.move = 0; if (d * b.facing < 0) want.move = Math.sign(d) * .4; else if (wait < 0) { want.strike = true; wait = .3; } } }
    else { while (jumps[n] < b.x - 3) n++; if (jumps[n] !== undefined && b.x > jumps[n]) { want.jump = b.grounded; n++; } if (b.grounded && Math.abs(b.vx) < .3 && wait < 0) { want.jump = true; wait = 1.2; }
      if (hall5) { const r = L.ropes.find(r => Math.abs(r.x - b.x) < 6); if (r && b.hanging) want.jump = b.vx > 1.5 && c.x > r.x + .8; want.low = L.gaps.some(q => b.x > q.from - 2.2 && b.x < q.to + .3); } }
    g.step(want); if (b.drifting) seen.add('drifts'); if (Math.round(t / DT) % 60 === 0) log.push(`${t.toFixed(1)}:${b.x.toFixed(1)},${c.y.toFixed(1)}${p.state === 'up' ? '' : p.state}${b.drifting ? 'D' : ''}${b.tether ? 'L' : ''}${b.hanging ? 'H' : ''}`);
  }
  const done = b.x >= to; if (process.env.OUT) writeFileSync(process.env.OUT, `${L.chapters[i].name} ${control} hooks ${hooks}: ${done ? 'OK' : 'NO'} t${t.toFixed(1)} hp${p.health.toFixed(0)} hearts ${z.beating} most ${most} ${[...seen]}\n${done ? '' : log.slice(-34).join(' ') + '\n'}`, { flag: 'a' });
  return { done, t, p, z, seen, most };
}
/** Fights the Colossus: out from under the fists, onto them when they lie there, and up to its heart when nothing has weight. */
export function battle(broken: number, seconds = 200) {
  const g = begin(hall.from + 7), { p, b, z } = g, B = z.boss; z.hearts.forEach((h, i) => { h.gone = i < broken; }); B.reset(z.beating); let t = 0, wait = 0, taps = 0, deaths = 0, jumped = false; const acts = new Set<string>();
  for (; t < seconds && !B.beaten; t += DT) {
    wait -= DT; taps -= DT; const c = b.pose.pelvis, w: Want = {}, hand = B.hands.filter(h => !h.gone).sort((q, r) => q.at.y - r.at.y)[0], go = (to: number, near: number) => { const d = to - c.x; if (Math.abs(d) > near) { w.move = Math.sign(d); w.run = 1; } else if (d * b.facing < 0) w.move = Math.sign(d) * .3; else if (taps < 0) { w.strike = true; taps = .28; } };
    if (p.dead) { deaths++; break; } acts.add(B.act);
    if (b.drifting) { const d = B.core.at.x - c.x, y = B.core.at.y - c.y, l = Math.hypot(d, y); if (l < 1.75) { if (taps < 0) { w.kick = true; taps = .45; } } else if (!b.tether && wait < 0) { w.hook = true; w.aim = { x: d / l, y: y / l }; wait = 1; } else { w.move = Math.sign(d); w.up = y > .5; w.crouch = y < -.5; } }
    else if (B.act === 'draws') jumped = false; else if (B.act === 'raises' || B.act === 'slams') { const e = c.x < (hall.from + hall.to) / 2 ? 1 : -1; w.move = B.t < .5 ? 0 : e; w.sprint = w.run = 1; }
    else if (B.act === 'sweeps') { const far = hand ? (c.x - hand.at.x) * Math.sign(hand.v.x) : 99; if (far > -1.6 && far < 6) { if (hand.at.y - hall.y < 1) { w.jump = b.grounded && !jumped; jumped = true; w.charge = far > 3.5; } else w.crouch = true; } }
    else if (B.act === 'lies') go(B.core.at.x, 1.15); else if (hand && hand.at.y < hall.y + 1.6) go(hand.at.x, 1.2); g.step(w);
  }
  if (process.env.OUT) writeFileSync(process.env.OUT, `battle, hearts broken ${broken}: ${B.beaten} t${t.toFixed(0)} deaths ${deaths} ${[...acts]}\n`, { flag: 'a' }); return { t, deaths, beaten: B.beaten, z, acts };
}

describe('the weightless ruins', () => {
  it('lie apart from everything else, and every part begins on firm ground', () => { for (const c of L.chapters) { expect(ground(c.x)).toBeCloseTo(c.y); expect(airs.some(a => c.x > a.from - .5 && c.x < a.to + .5)).toBe(false); } expect(L.span.to - L.span.from).toBeGreaterThan(380); });
  for (const i of [0, 1, 2, 3, 4, 5]) it(`${L.chapters[i].name}, with the hook`, () => { const r = play(i); expect(r.done).toBe(true); expect(r.p.health).toBeGreaterThan(25); expect(r.most).toBeLessThanOrEqual(3); expect(r.seen).toContain('drifts'); });
  for (const i of [0, 1, 3]) it(`${L.chapters[i].name}, a beginner without the hook`, () => { expect(play(i, { hooks: false, control: .2 }).done).toBe(true); });
  it('the Colossus falls, and sooner without its hearts', () => { const weak = battle(3); expect(weak.beaten).toBe(true); expect(weak.z.barred).toBe(false); for (const a of ['slams', 'sweeps', 'floats']) expect(weak.acts).toContain(a); });
  it('the Colossus with all its hearts takes much longer', () => { const r = battle(0, 90); expect(r.beaten).toBe(false); });
});
