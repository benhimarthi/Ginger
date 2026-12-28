/** Hit reaction bench: connects the simulation, the drawing and the controls. */
import { clamp, type Vec } from '../../domain/math';
import { course, EDGE } from '../../domain/terrain';
import { Controls } from '../../input/controls';
import { GamepadSource } from '../../input/gamepad';
import { Keyboard } from '../../input/keyboard';
import { PART_OF, PARTS } from '../../physics/parts';
import { MAX_BALLS, Puppet } from '../../physics/puppet';
import { characterView } from '../../render/character-view';
import { colliderView } from '../../render/collider-view';
import { effectsView } from '../../render/effects-view';
import { handlesView } from '../../render/handles-view';
import { Shapes } from '../../render/shapes';
import { skeletonView } from '../../render/skeleton-view';
import { drawTerrain } from '../../render/terrain-view';
import { $ } from '../shared/dom';
import { MoveButtons } from './move-buttons';
import { Panel } from './panel';
import { handleAt, PointerTools } from './pointer-tools';
import { ViewWindow } from '../shared/view-window';

const STEP = 1 / 120;
const canvas = $<HTMLCanvasElement>('view');
const shapes = new Shapes(canvas);
/** Halfway skilled, like the movement bench starts. */
const fresh = () => { const p = new Puppet(course); p.brain.control = .5; return p; };
let puppet = fresh(), pose = puppet.pose();

// ---------- drawing ----------
drawTerrain(shapes, course);
const character = characterView(shapes), skeleton = skeletonView(shapes, course), effects = effectsView(shapes, MAX_BALLS);
const colliders = colliderView(shapes, PARTS.length + MAX_BALLS), handles = handlesView(shapes);

// ---------- controls ----------
const panel = new Panel(), view = new ViewWindow(canvas, shapes, course, puppet.brain.x);
const controls = new Controls([new Keyboard(), new MoveButtons(), new GamepadSource()]);
const tools = new PointerTools(canvas, view, panel, {
  pose: () => pose,
  partAt: (p, slack) => puppet.partAt(p, slack),
  centre: part => puppet.centre(part),
  punch: (part, dir) => punch(part, dir, panel.force),
  throwAt,
  release: h => { delete puppet.brain.targets[h]; },
});
panel.onChange = () => {
  const b = puppet.brain;
  b.heavy = panel.weight; b.walkSpeed = panel.walkSpeed; b.runSpeed = Math.max(3.6, panel.walkSpeed + 1.8);
};
panel.onReset = () => { tools.cancel(); puppet = fresh(); };
panel.onLimp = () => puppet.drop();
panel.onRelease = () => { puppet.brain.targets = {}; };
panel.changed();

function punch(part: number, dir: Vec, force: number) {
  const at = puppet.centre(part);
  puppet.punch(part, { x: dir.x * force, y: dir.y * force }, at);
  effects.flash(at);
}
/** Throw a ball so that it arrives at p. It comes from the side of the body you clicked on. */
function throwAt(p: Vec) {
  const s = p.x < pose.pelvis.x ? -1 : 1, x = clamp(p.x + s * 2, -EDGE + .3, EDGE - .3), y = Math.max(p.y + .1, course(x) + .5);
  const t = Math.max(.05, Math.abs(p.x - x) / 9);
  puppet.throwBall({ x, y }, { x: (p.x - x) / t, y: (p.y - y) / t + 5.25 * t }, clamp(panel.force / 11, .8, 20));
}

let nextHit = 1;
function randomHits(dt: number) {
  if (!panel.randomHits || (nextHit -= dt) > 0) return;
  nextHit = 1.4 + Math.random();
  const a = (Math.random() - .5) * .9 + (Math.random() < .5 ? 0 : Math.PI);
  punch(Math.floor(Math.random() * PARTS.length), { x: Math.cos(a), y: Math.sin(a) }, panel.force * (.5 + Math.random()));
}

/** Hand the player's wishes to the character. */
function command() {
  const { brain } = puppet, want = controls.read(), drag = tools.dragging;
  if (brain.x * want.move > EDGE - .6) want.move = 0;
  want.jump ||= brain.input.jump;
  Object.assign(brain.input, want);
  if (drag) {
    const { to } = drag;
    brain.targets[drag.handle] = { x: clamp(to.x, -EDGE + .3, EDGE - .3), y: Math.max(course(to.x) + .05, to.y) };
  } else if (want.move) brain.targets = {};
  puppet.tug = drag && puppet.state === 'down' ? { part: PART_OF[drag.handle], to: drag.to } : null;
}

const STATUS = { up: 'on its feet', down: 'down', rising: 'getting up' };
function report() {
  const l = puppet.last;
  return `Now ${STATUS[puppet.state]}.` + (l.result && l.impulse ? ` Last hit: ${PARTS[l.part].name}, ${l.impulse.toFixed(0)} N·s: ${l.result}.` : '');
}

// ---------- loop ----------
let bank = 0;
shapes.engine.runRenderLoop(() => {
  const real = Math.min(.05, shapes.engine.getDeltaTime() / 1000), dt = real * panel.timeScale;
  command();
  randomHits(dt);
  for (bank += dt; bank >= STEP; bank -= STEP) puppet.step(STEP);
  pose = puppet.pose();

  const { brain } = puppet, drag = tools.dragging;
  view.follow(brain.x, !!drag, real, brain.lift);
  character.draw(pose);
  character.fade(panel.colliders ? .55 : 1);
  skeleton.draw(pose, panel.bones);
  colliders.draw(panel.colliders ? puppet.colliders() : []);
  effects.drawBalls(puppet.thrown());
  effects.drawAim(tools.aiming, real);
  // Handles keep out of the way while the character travels.
  handles.draw(panel.tool === 'drag' && !brain.input.move && brain.grounded, h => brain.targets[h] ?? handleAt(pose, h), drag?.handle ?? tools.hover);
  panel.say(report());
  shapes.scene.render();
});
