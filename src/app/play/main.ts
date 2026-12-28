/** Movement: play the character with a controller, the keyboard or the pad on screen. */
import { clamp } from '../../domain/math';
import { course, EDGE } from '../../domain/terrain';
import { Controls } from '../../input/controls';
import { buttonNames, GamepadSource } from '../../input/gamepad';
import { Keyboard } from '../../input/keyboard';
import { ScreenPad } from '../../input/screen-pad';
import { Puppet } from '../../physics/puppet';
import { characterView } from '../../render/character-view';
import { Shapes } from '../../render/shapes';
import { drawTerrain } from '../../render/terrain-view';
import { $, num } from '../shared/dom';
import { ViewWindow } from '../shared/view-window';

const STEP = 1 / 120;
const canvas = $<HTMLCanvasElement>('view'), shapes = new Shapes(canvas);
const puppet = new Puppet(course), { brain } = puppet;
drawTerrain(shapes, course);
const character = characterView(shapes), view = new ViewWindow(canvas, shapes, course, brain.x);

const gamepad = new GamepadSource(), screen = new ScreenPad($('stick'), $('knob'), { run: $('run'), crouch: $('crouch'), jump: $('jump') });
const controls = new Controls([gamepad, new Keyboard(), screen]);

// ---------- feel ----------
const SLIDERS = ['agility', 'runspeed', 'jumpheight', 'weight'];
function tune() {
  brain.agility = num('agility'); brain.runSpeed = num('runspeed'); brain.heavy = num('weight');
  brain.jumpHeight = num('jumpheight') / 100;
  $('o-agility').textContent = brain.agility.toFixed(1) + '×';
  $('o-runspeed').textContent = brain.runSpeed.toFixed(1) + ' m/s';
  $('o-jumpheight').textContent = num('jumpheight') + ' cm';
  $('o-weight').textContent = brain.heavy.toFixed(1) + '×';
}
SLIDERS.forEach(id => $(id).addEventListener('input', tune));
$('defaults').addEventListener('click', () => { SLIDERS.forEach(id => { const i = $<HTMLInputElement>(id); i.value = i.defaultValue; }); tune(); });
tune();

const put = (id: string, text: string) => { if ($(id).textContent !== text) $(id).textContent = text; };
function report() {
  const on = gamepad.status === 'connected', n = buttonNames(gamepad.id);
  put('device', on ? 'Controller connected.' : gamepad.status === 'blocked' ? 'This window does not let pages read a controller. Open the game file directly in your browser to use one.'
    : 'Got a controller? Connect it and press any of its buttons.');
  put('k-jump', on ? n.jump : 'Space'); put('k-crouch', on ? n.crouch : 'S'); put('k-run', on ? n.run : 'Shift');
  put('speed', Math.abs(brain.vx).toFixed(1));
}

// ---------- loop ----------
let bank = 0;
shapes.engine.runRenderLoop(() => {
  const real = Math.min(.05, shapes.engine.getDeltaTime() / 1000), want = controls.read();
  if (brain.x * want.move > 0 && Math.abs(brain.x) > EDGE - .6) want.move = 0;
  want.jump ||= brain.input.jump; // not used yet: a frame can pass without a tick
  Object.assign(brain.input, want);
  for (bank += real; bank >= STEP; bank -= STEP) puppet.step(STEP);
  // Look a little ahead when moving fast.
  view.follow(brain.x + clamp(brain.vx * .25, -.9, .9), false, real);
  character.draw(puppet.pose());
  screen.show(controls.held);
  report();
  shapes.scene.render();
});
