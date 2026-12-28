import { clamp, RAD, type Vec } from '../../domain/math';
import { solveFoot, solveLeg, springStep, type LegConfig } from '../../domain/ik';
import { Line, put, Shapes, span } from '../../render/shapes';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');
const S = new Shapes(canvas);

const INK = '#15171c', BLUE = '#1f3fd6', RED = '#e0401f', LEG = '#8e97a8', LEG_DARK = '#5d6678';
const ground = S.box('#e6e8ec', 3); ground.scaling.set(40, 4, 1); ground.position.y = -2;
const groundEdge = S.box(INK, 2.9); groundEdge.scaling.set(40, .006, 1);
const thighMesh = S.box(LEG, 1), shinMesh = S.box(LEG_DARK, 1.1);
const kneeMesh = S.circle(INK, .9, .05), hipMesh = S.circle(BLUE, .8, .075), ankleMesh = S.circle(INK, .9, .036);
const sole = S.box(INK, 1.2), toe = S.triangle(INK, 1.2);
const targetMesh = S.circle(RED, .5, .03);

const reachMax = new Line(S, 97, 2, '#a9b3e8'), reachMin = new Line(S, 97, 2, '#a9b3e8');
const sideD = new Line(S, 2, .4, RED), sideA = new Line(S, 2, .4, BLUE), sideB = new Line(S, 2, .4, BLUE);
const arcHip = new Line(S, 25, .4, BLUE), arcKnee = new Line(S, 25, .4, BLUE), ring = new Line(S, 33, .4, RED);
const debugLines = [reachMax, reachMin, sideD, sideA, sideB, arcHip, arcKnee];

// ---------- state ----------
const FOOT = { toe: .19, heel: .06, height: .08 };
const cfg: LegConfig = { thigh: .45, shin: .43, facing: 1, soft: .04, limits: true, hipBack: 30 * RAD, hipForward: 120 * RAD, kneeMax: 150 * RAD };
let hip: Vec, target: Vec, foot: Vec, vel: Vec;
const feel = { hz: 5, z: .8 };
function resetPose() {
  hip = { x: 0, y: .88 };
  target = { x: .12 * cfg.facing, y: FOOT.height };
  foot = { ...target };
  vel = { x: 0, y: 0 };
}
resetPose();

// ---------- controls ----------
const val = (id: string) => +$<HTMLInputElement>(id).value;
function readControls() {
  feel.hz = val('hz'); feel.z = val('z');
  cfg.soft = val('soft') / 100;
  cfg.thigh = val('thigh') / 100; cfg.shin = val('shin') / 100;
  cfg.limits = $<HTMLInputElement>('limits').checked;
  const debug = $<HTMLInputElement>('debug').checked;
  debugLines.forEach(l => l.show(debug));
  $('o-hz').textContent = feel.hz.toFixed(1) + ' Hz';
  $('o-z').textContent = feel.z.toFixed(2);
  $('o-soft').textContent = val('soft') + ' %';
  $('o-thigh').textContent = val('thigh') + ' cm';
  $('o-shin').textContent = val('shin') + ' cm';
  document.querySelectorAll<HTMLButtonElement>('#presets button').forEach(b =>
    b.setAttribute('aria-pressed', String(+b.dataset.hz! === feel.hz && +b.dataset.z! === feel.z)));
}
document.querySelectorAll('input').forEach(i => i.addEventListener('input', readControls));
document.querySelectorAll<HTMLButtonElement>('#presets button').forEach(b => b.addEventListener('click', () => {
  $<HTMLInputElement>('hz').value = b.dataset.hz!; $<HTMLInputElement>('z').value = b.dataset.z!;
  readControls();
}));
$('flip').addEventListener('click', () => {
  cfg.facing = cfg.facing === 1 ? -1 : 1;
  target.x = 2 * hip.x - target.x; foot.x = 2 * hip.x - foot.x; vel.x *= -1;
});
$('reset').addEventListener('click', () => {
  document.querySelectorAll('input').forEach(i => { i.value = i.defaultValue; i.checked = i.defaultChecked; });
  cfg.facing = 1; resetPose(); readControls();
});
readControls();

// ---------- view and dragging ----------
const view = { left: -1, top: 1, perPx: .002 };
function fit() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  S.engine.resize();
  const height = Math.max(1.75, 1.5 * h / w), width = height * w / h, bottom = -.2;
  S.look(0, bottom + height / 2, width, height);
  view.left = -width / 2; view.top = bottom + height; view.perPx = height / h;
}
new ResizeObserver(fit).observe(canvas);
fit();

const keepIn = (p: Vec, floor: number) => {
  p.x = clamp(p.x, view.left + .05, -view.left - .05);
  p.y = clamp(p.y, floor, view.top - .05);
};
const moveTarget = (p: Vec) => { target = { ...p }; keepIn(target, FOOT.height); };
const moveHip = (p: Vec) => { hip = { ...p }; keepIn(hip, .15); };

const at = (e: PointerEvent): Vec => {
  const r = canvas.getBoundingClientRect();
  return { x: view.left + (e.clientX - r.left) * view.perPx, y: view.top - (e.clientY - r.top) * view.perPx };
};
/** The closer handle within reach of the pointer. */
function pick(p: Vec, touch: boolean): 'hip' | 'foot' | null {
  const r = Math.max(.1, (touch ? 44 : 24) * view.perPx);
  const near = (q: Vec) => Math.hypot(p.x - q.x, p.y - q.y);
  const f = Math.min(near(target), near(foot)), h = near(hip);
  return Math.min(f, h) > r ? null : f <= h ? 'foot' : 'hip';
}
let drag: { what: 'hip' | 'foot'; dx: number; dy: number; id: number } | null = null;
canvas.addEventListener('pointerdown', e => {
  canvas.classList.remove('keys');
  const p = at(e), what = pick(p, e.pointerType === 'touch');
  if (!what || drag) return;
  const q = what === 'hip' ? hip : target;
  drag = { what, dx: q.x - p.x, dy: q.y - p.y, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  const p = at(e);
  if (drag?.id === e.pointerId) (drag.what === 'hip' ? moveHip : moveTarget)({ x: p.x + drag.dx, y: p.y + drag.dy });
  canvas.style.cursor = drag ? 'grabbing' : pick(p, false) ? 'grab' : 'default';
});
const drop = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null; };
canvas.addEventListener('pointerup', drop);
canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('focus', () => { if (!drag) canvas.classList.add('keys'); });
canvas.addEventListener('keydown', e => {
  canvas.classList.add('keys');
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, number[]>)[e.key];
  if (!d) return;
  e.preventDefault();
  const q = e.shiftKey ? hip : target;
  (e.shiftKey ? moveHip : moveTarget)({ x: q.x + d[0] * .03, y: q.y + d[1] * .03 });
});

// ---------- loop ----------
const deg = (r: number) => (r / RAD).toFixed(0) + '°';
const text = (id: string, s: string) => { const el = $(id); if (el.textContent !== s) el.textContent = s; };
const STEP = 1 / 240;
let bank = 0;

function frame() {
  bank += Math.min(.05, S.engine.getDeltaTime() / 1000);
  for (; bank >= STEP; bank -= STEP) {
    springStep(foot, vel, target, feel.hz, feel.z, STEP);
    if (foot.y < FOOT.height) { foot.y = FOOT.height; vel.y = Math.max(0, vel.y); }
  }
  const p = solveLeg(hip, foot, cfg);
  const f = cfg.facing;

  span(thighMesh, hip, p.knee, .1);
  span(shinMesh, p.knee, p.ankle, .075);
  put(hipMesh, hip); put(kneeMesh, p.knee); put(ankleMesh, p.ankle); put(targetMesh, target);

  // Foot: a box from heel to mid-foot and a triangle for the toes, turned about the ankle.
  const pitch = solveFoot(p.ankle.y, p.shinAngle, f, FOOT) * f;
  const local = (x: number, y: number): Vec => ({
    x: p.ankle.x + f * x * Math.cos(pitch) - y * Math.sin(pitch),
    y: p.ankle.y + f * x * Math.sin(pitch) + y * Math.cos(pitch),
  });
  put(sole, local((.09 - FOOT.heel) / 2, -.05)); sole.rotation.z = pitch; sole.scaling.set(.09 + FOOT.heel, .06, 1);
  // Unit triangle: tip at x = 1, back edge at x = -0.5, half height 0.866.
  put(toe, local(.09 + .1 / 3, -.05)); toe.rotation.z = pitch; toe.scaling.set(f * .2 / 3, .03 / .866, 1);

  const full = cfg.thigh + cfg.shin;
  const min = cfg.limits ? Math.sqrt(cfg.thigh ** 2 + cfg.shin ** 2 + 2 * cfg.thigh * cfg.shin * Math.cos(cfg.kneeMax)) : Math.abs(cfg.thigh - cfg.shin);
  reachMax.arc(hip, full, 0, 2 * Math.PI);
  reachMin.arc(hip, min, 0, 2 * Math.PI);
  const seg = (l: Line, a: Vec, b: Vec) => l.set([a, b]);
  seg(sideD, hip, p.ankle); seg(sideA, hip, p.knee); seg(sideB, p.knee, p.ankle);
  // Arcs are drawn from the final bones, so they stay correct when a limit is active.
  const between = (l: Line, c: Vec, a: Vec, b: Vec, r: number) => {
    const s = Math.atan2(a.y - c.y, a.x - c.x), e = Math.atan2(b.y - c.y, b.x - c.x);
    l.arc(c, r, s, s + Math.atan2(Math.sin(e - s), Math.cos(e - s)));
  };
  between(arcHip, hip, p.ankle, p.knee, .13);
  between(arcKnee, p.knee, hip, p.ankle, .1);
  ring.arc(target, .055, 0, 2 * Math.PI);

  text('m-d', `${(p.distance * 100).toFixed(1)} cm, used ${(p.used * 100).toFixed(1)} cm`);
  text('m-a', deg(p.hipCorner)); text('m-k', deg(p.kneeCorner));
  text('m-t', `${deg(p.aim)} ${f > 0 ? '+' : '−'} ${deg(p.hipCorner)}`);
  text('m-h', deg(p.hip) + (p.hip >= 0 ? ' forward' : ' back')); text('m-f', deg(p.kneeFlex));
  const miss = `The foot stops ${(p.miss * 100).toFixed(1)} cm short.`;
  const [msg, warn] = p.limited ? ['The hip is at its joint limit. ' + miss, true]
    : p.distance > full ? ['Too far: the leg is at full stretch. ' + miss, true]
    : p.distance < min ? ['Too close: the knee cannot fold more. ' + miss, true]
    : p.miss > .002 ? ['Easing into full stretch. ' + miss, false]
    : ['The foot is exactly where it was asked to be.', false];
  text('state', msg as string); $('state').className = warn ? 'warn' : '';
  S.scene.render();
}
S.engine.runRenderLoop(frame);
