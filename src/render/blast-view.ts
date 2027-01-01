import type { Toss } from '../domain/body/toss';
import type { Pose } from '../domain/pose';
import type { Vec } from '../domain/math';
import { COLOR } from './palette';
import { Line, put, type Shapes } from './shapes';

/** One, like an egg with its cap and lever. */
const nade = (S: Shapes, z: number) => S.inSquares(() => S.piece([{ hex: COLOR.ink, z: z - .003, a: { x: -.055, y: .012 }, b: { x: .055, y: .012 }, w: .01 }, { hex: COLOR.ink, z: z - .003, a: { x: -.05, y: -.025 }, b: { x: .05, y: -.025 }, w: .01 }, { hex: COLOR.steel, z: z - .002, a: { x: 0, y: .05 }, b: { x: 0, y: .1 }, w: .04 }, { hex: COLOR.steel, z: z - .002, a: { x: .01, y: .095 }, b: { x: .065, y: .035 }, w: .014 }], [{ at: { x: 0, y: 0 }, r: .064, z, hex: COLOR.olive }]));
/** What he has of them: in his hand, on his belt, and the way one would fly. */
export function tossView(S: Shapes) {
  const held = nade(S, .47), belt = [0, 1, 2].map(i => nade(S, 1.97 - i * .01)), dots = Array.from({ length: 42 }, () => S.circle(COLOR.ink, 1.6, .035)), spot = S.circle(COLOR.accent, 1.5, .13), middle = S.circle(COLOR.white, 1.45, .07);
  return { draw(p: Pose, t: Toss, up: boolean, whole: boolean, arc: ReturnType<Toss['path']> | null) {
    const f = p.facing, h = p.hands[t.hand], e = p.elbows[t.hand], on = up && t.held; held.setEnabled(on); if (on) { put(held, { x: h.x + (h.x - e.x) * .12, y: h.y + (h.y - e.y) * .12 }, Math.atan2(h.y - e.y, h.x - e.x) - Math.PI / 2); held.scaling.x = f; held.position.z = t.hand ? 2.9 : 0; }
    const [a, b] = p.spine, l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = (b.x - a.x) / l, y = (b.y - a.y) / l; belt.forEach((m, i) => { const there = whole && i < t.left - +t.held; m.setEnabled(there); if (there) { const o = (.085 - i * .075) * f; put(m, { x: a.x + x * .06 + y * o, y: a.y + y * .06 - x * o }, Math.atan2(y, x) - Math.PI / 2); m.scaling.set(f * .62, .62, 1); } });
    dots.forEach((d, i) => { const q = arc?.points[i]; d.setEnabled(!!q); if (q) put(d, q); }); for (const m of [spot, middle]) { m.setEnabled(!!arc?.end); if (arc?.end) put(m, arc.end); }
  } };
}
/** Grenades, blinking faster as the fuse runs out, and the ball and ring of an explosion. */
export function blastView(S: Shapes, most: number) {
  const nades = Array.from({ length: most }, () => ({ disc: nade(S, -.4), light: S.inSquares(() => S.circle(COLOR.accent, -.42, .028)) }));
  const booms = Array.from({ length: most }, () => ({ fire: S.circle(COLOR.info, -.38, 1), core: S.circle(COLOR.accent, -.39, 1), ring: new Line(S, 48, -.37, COLOR.accent) }));
  return {
    draw(grenades: { at: Vec; fuse: number; turn: number }[], blasts: { at: Vec; age: number; size: number }[]) {
      nades.forEach((m, i) => {
        const g = grenades[i]; m.disc.setEnabled(!!g); m.light.setEnabled(!!g && Math.sin(18 / (g.fuse + .25)) > 0);
        if (g) { put(m.disc, g.at, g.turn); put(m.light, g.at); }
      });
      booms.forEach((m, i) => {
        const b = blasts[i], on = !!b && b.age < .22; m.fire.setEnabled(on); m.core.setEnabled(on); m.ring.show(!!b);
        if (!b) return;
        const r = .9 * b.size * Math.sin(Math.PI * Math.min(1, b.age / .22)) + .02;
        put(m.fire, b.at); m.fire.scaling.set(r, r, 1); put(m.core, b.at); m.core.scaling.set(r * .6, r * .6, 1);
        m.ring.arc(b.at, .2 + 5 * (1 - Math.exp(-b.age * 7)), 0, 2 * Math.PI);
      });
    },
  };
}
