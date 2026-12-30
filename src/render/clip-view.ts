/** A fight drawn small, on an ordinary canvas of its own: for the menu, where the big picture stands still. */
import { SIZE } from '../domain/anatomy';
import type { Vec } from '../domain/math';
import type { Pose } from '../domain/pose';
import { COLOR } from './palette';

type Look = Pick<typeof COLOR, 'near' | 'far' | 'trunk' | 'skin'>;
/** From the hand to the point; `tail`: metres behind the hand, `metal`: metres of it that are not wood. */
export interface Held { hand: Vec; to: Vec; tail: number; metal: number }
export interface Picture { he: Pose; other: Pose; blade: Held | null; hits: { at: Vec; age: number }[]; mid: number }
/** Metres from top to bottom. */
const HIGH = 3, UNDER = .22;

export function drawClip(canvas: HTMLCanvasElement, ground: number, { he, other, blade, hits, mid }: Picture) {
  const c = canvas.getContext('2d')!, { width: w, height: h } = canvas, k = h / HIGH; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = COLOR.white; c.fillRect(0, 0, w, h);
  c.setTransform(k, 0, 0, -k, w / 2 - mid * k, h + (ground - UNDER) * k); const left = mid - w / k / 2 - .1, right = mid + w / k / 2 + .1;
  c.fillStyle = COLOR.earth; c.fillRect(left, ground - UNDER - .1, right - left, UNDER + .1); c.fillStyle = COLOR.mark; for (let x = Math.ceil(left); x < right; x++) c.fillRect(x, ground - .09, .02, .09); // so that one sees them move
  c.lineCap = c.lineJoin = 'round';
  const line = (hex: string, wide: number, ...p: Vec[]) => { c.strokeStyle = hex; c.lineWidth = wide; c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.stroke(); };
  const spot = (hex: string, at: Vec, r: number) => { c.fillStyle = hex; c.beginPath(); c.arc(at.x, at.y, r, 0, 7); c.fill(); };
  const arm = (p: Pose, i: number, hex: string, C: Look) => { line(hex, .085, p.shoulders[i], p.elbows[i], p.hands[i]); spot(C.skin, p.hands[i], .05); };
  const leg = (p: Pose, i: number, hex: string, C: Look) => {
    line(hex, .125, p.hips[i], p.knees[i]); line(hex, .1, p.knees[i], p.ankles[i]); const a = p.soles[i] * p.facing, k = p.ankles[i], at = (x: number): Vec => ({ x: k.x + p.facing * x * Math.cos(a) + .045 * Math.sin(a), y: k.y + p.facing * x * Math.sin(a) - .045 * Math.cos(a) }); line(C.skin, .065, at(-SIZE.foot.heel + .03), at(SIZE.foot.toe - .03));
  };
  const body = (p: Pose, C: Look, holds: typeof blade) => {
    arm(p, 1, C.far, C); leg(p, 1, C.far, C); line(C.trunk, .2, ...p.spine); line(C.far, .085, p.spine[3], p.head); leg(p, 0, C.near, C); spot(C.skin, p.head, SIZE.head);
    const s = Math.sin(p.headAngle), o = Math.cos(p.headAngle); spot(COLOR.white, { x: p.head.x + p.facing * (.062 * o + .025 * s), y: p.head.y - .062 * s + .025 * o }, .02);
    if (holds) { const { to, hand, tail, metal } = holds, l = Math.hypot(to.x - hand.x, to.y - hand.y) || 1, u = { x: (to.x - hand.x) / l, y: (to.y - hand.y) / l }, joint = { x: to.x - u.x * metal, y: to.y - u.y * metal }; line(COLOR.wood, .034, { x: hand.x - u.x * tail, y: hand.y - u.y * tail }, joint); line(COLOR.gun, .045, joint, to); }
    arm(p, 0, C.near, C);
  };
  body(other, COLOR.partner, null); body(he, COLOR, blade);
  for (const { at, age } of hits) for (let i = 0; i < 7; i++) { const a = i * .9 + .3, r = .1 + age * 1.6, out = r + .14 * (1 - age / .16); line(COLOR.ink, .022, { x: at.x + r * Math.cos(a), y: at.y + r * Math.sin(a) }, { x: at.x + out * Math.cos(a), y: at.y + out * Math.sin(a) }); }
}
