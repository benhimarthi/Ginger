/** Movement: play the character with a controller, the keyboard or the pad on screen. */
import { SILENCER, type Attachment } from '../../domain/body/attachments';
import type { Gun } from '../../domain/body/gun';
import { Sparring } from '../../domain/combat/sparring';
import { BEGINS, duel, ENDS } from '../shared/duel';
import { BLADES } from '../../domain/combat/blades';
import { BITES, DEEP } from '../../domain/body/hurl';
import { Workshop } from './workshop';
import { Flashes } from '../../domain/flash';
import { Litter } from '../../domain/litter';
import { litterView } from '../../render/litter-view';
import { flashView } from '../../render/flash-view';
import { airAt } from '../../domain/zone/thing';
import { clamp, mix } from '../../domain/math';
import { PARKED, TRACK, CHASMS, CLIFF, RAMP, RANGE, SPAR, Decks, SOFT, GAPS, HOOK_PITS, POOLS, SILLS, ROOFS, ROPES, SLABS, surface, TUNNEL } from '../../domain/terrain';
import { LADDERS } from '../../domain/ladder';
import { COURSE } from '../../domain/level/course';
import { FIRST } from '../../domain/level/first';
import { RUINS } from '../../domain/zone/ruins';
import { Zone } from '../../domain/zone/zone';
import { Weightless } from '../../physics/weightless';
import { drawIslands, ruinsView } from '../../render/ruins-view';
import { clock, Journey } from '../../domain/level/journey';
import type { Land } from '../../domain/level/land';
import { flagView } from '../../render/flag-view';
import { horizonView } from '../../render/horizon-view';
import { byFacing, Controls } from '../../input/controls';
import { Flick, upward } from '../../input/flick';
import { buttonNames, GamepadSource } from '../../input/gamepad';
import { Keyboard } from '../../input/keyboard';
import { Pointer } from '../../input/pointer';
import { ScreenPad } from '../../input/screen-pad';
import { MAX_GRENADES, Puppet } from '../../physics/puppet';
import { PARTS } from '../../physics/parts';
import { BARREL } from '../../domain/body/gun';
import { STEPS_BACK } from '../../domain/body/body';
import { Heavy } from '../../domain/body/heavy';
import { Fight } from '../../physics/fight';
import { Garage } from '../../physics/garage';
import { SPECS, Vehicle, type VehicleName } from '../../domain/vehicle/vehicle';
import { vehicleView } from '../../render/vehicle-view';
import { gunView, heavyView, rocketView, shotsView, strapView } from '../../render/gun-view';
import { bladeView, flightView } from '../../render/blade-view';
import { characterView } from '../../render/character-view';
import { alarmView } from '../../render/alarm-view';
import { barView } from '../../render/bar-view';
import { guardView } from '../../render/guard-view';
import { stepsView } from '../../render/steps-view';
import { coilView } from '../../render/coil-view';
import { drawSoft } from '../../render/soft-view';
import { skyView, wingView } from '../../render/wing-view';
import { blastView, tossView } from '../../render/blast-view';
import { impactView } from '../../render/impact-view';
import { ALONG, Impact } from './impact';
import { shardView } from '../../render/shard-view';
import { dustView } from '../../render/dust-view';
import { drawLadders } from '../../render/ladder-view';
import { COLOR } from '../../render/palette';
import { waterView } from '../../render/water-view';
import { grappleView } from '../../render/grapple-view';
import { ropeView } from '../../render/rope-view';
import { shadowView } from '../../render/shadow-view';
import { Shapes } from '../../render/shapes';
import { drawTerrain } from '../../render/terrain-view';
import { StayLow } from './stay-low';
import { Debris } from './debris';
import { wardrobe } from './dressed';
import { skinView } from '../../render/skin-view';
import { MASK } from '../../render/skins/mask';
import { TYCOON } from '../../render/skins/tycoon';
import { Menu } from './menu';
import { Foley } from './foley';
import { Player } from '../../sound/player';
import { $, num } from '../shared/dom';
import { ViewWindow } from '../shared/view-window';
import { listCombos, STRIKE } from './combo-list';

const STEP = 1 / 120;
const canvas = $<HTMLCanvasElement>('view'), shapes = new Shapes(canvas), theirs = wardrobe(), mine = wardrobe();
const luck = () => 1 + Math.floor(Math.random() * 2e9);
/** The level he plays, unless he practises. */
const levels = [RUINS, FIRST].map(at => ({ at, journey: new Journey(at) })); let level = levels[0], { journey } = level;
/** Somebody new, at x. */
const born = (l: Land, x: number) => new Puppet(l.ground, x, l.ropes, l.slabs, l.ladders, l.gaps, l.panels, l.sills, l.pools, l.rings, l.coils, l.soft);
/** Everything that belongs to one land, and how it is drawn. Made when he first goes there. */
function settle(land: Land, puppet: Puppet) {
  const { ground, slabs, gaps } = land, q = land.parked, { at, fighter, way } = land.foes, spots = fighter === null ? [...at] : [...at, fighter];
  /** The machine gun stays wherever he leaves it. */
  const mounts = land.gun ? [new Heavy(land.gun.x, land.gun.way, surface(ground, slabs, land.gun.x, 99))] : [];
  /** What he can ride, where it stands or where he left it. */
  const vehicles = !q ? [] : ([['Bicycle', q.bicycle], ['Motorcycle', q.motorcycle], ['Car', q.car]] as [VehicleName, number][]).map(([n, x]) => new Vehicle(SPECS[n], x, 1, ground(x))), garage = new Garage(ground, vehicles, slabs, gaps);
  /** Somebody to practise on: they stand on the range, get up again, and are whole again after a while. The last one fights. */
  const foes = spots.map((x, i) => { const p = new Puppet(ground, x, [], slabs); p.wounds.seed = luck(); p.brain.luck = luck(); p.brain.control = [.75, .5, .2, .5][i]; p.brain.fists.spirit.keeps = 0; p.brain.fists.spirit.empty(); /* they have to earn it */ p.brain.place(x, way, .9); return p; });
  const inside = new Decks(ground, slabs, gaps), fight = new Fight(p => inside.inside(p), [puppet, ...foes], spots.map(x => ({ x, way })), [null, null, null, new Sparring(.5, luck())]);
  const zone = land.plan ? new Zone(land.plan) : null, weightless = zone && new Weightless(zone, ground, slabs, gaps); if (weightless) fight.others = { met: (a, b) => { const m = weightless.met(a, b); return m && { t: m.t, hit: (at, dir, power) => weightless.shot(m.thing, at, dir, power) }; } };
  const still = shapes.still(() => { if (land.islands) drawIslands(shapes, ground, land.islands, slabs, gaps); else drawTerrain(shapes, ground, slabs, gaps, land.panels, land.sills, land.road); drawLadders(shapes, land.ladders); drawSoft(shapes, land.soft); });
  return {
    zone, weightless, float: zone && ruinsView(shapes, zone.things, { from: land.islands![0].from, to: land.islands!.at(-1)!.to }, ground(land.islands![0].from + 1)),
    land, mounts, vehicles, garage, foes, fight, still, ropes: ropeView(shapes, puppet.ropes, ground), grapple: grappleView(shapes, land.rings, land.beams, ground, true), waters: waterView(shapes, puppet.brain.waters, ground), coils: coilView(shapes, land.coils.length),
    lines: foes.map(q => ({ q, view: null as ReturnType<typeof grappleView> | null, on: false })), dummies: foes.map((_, i) => theirs.dressed(characterView(shapes, null, i < at.length ? COLOR.dummy : COLOR.partner, 3.3 + i * .4), i < at.length ? null : () => skinView(shapes, TYCOON, 3.3 + i * .4))), heavies: mounts.map(() => shapes.inSquares(() => heavyView(shapes))), sound: mounts.map(() => barView(shapes, COLOR.accent, .34)),
    blades: [shapes.inSquares(() => bladeView(shapes)), ...foes.map((_, i) => bladeView(shapes, 3.3 + i * .4))], machines: vehicles.map(v => vehicleView(shapes, v.spec.name, v.spec.r)), settled: foes.map(() => false) /* drawn once lying or standing still */,
  };
}
let land: Land = RUINS, puppet = born(land, RUINS.start.x), { brain } = puppet;
const settled_ = new Map<Land, ReturnType<typeof settle>>([[land, settle(land, puppet)]]);
let { mounts, vehicles, garage, foes, fight, ropes, grapple, waters, coils, lines, dummies, heavies, sound, blades, machines, settled, zone, weightless, float } = settled_.get(land)!;
puppet.wounds.seed = luck(); brain.luck = luck(); brain.mounts = mounts; brain.rides = vehicles;
/** What he has to know where there is no weight. */
function loosen(fresh = false) { shapes.dark = !!zone; $('stage').classList.toggle('dark', !!zone); if (!zone || !weightless) return; brain.airs = zone.airs; brain.drifter = weightless.drifter; weightless.drifter.on = false; zone.reset(brain.x, fresh); }
loosen(true);
/** Over to another land. */
function enter(to: Land) {
  if (to === land) return; settled_.get(land)!.still(false); float?.draw(false, 0, view.seen, { x: 0, y: 0 }, null, null); land = to; if (!settled_.has(to)) settled_.set(to, settle(to, born(to, to.foes.fighter ?? to.plan?.airs[0].from ?? 0)));
  const s = settled_.get(to)!; s.still(true); ({ mounts, vehicles, garage, foes, fight, ropes, grapple, waters, coils, lines, dummies, heavies, sound, blades, machines, settled, zone, weightless, float } = s);
}
const partner = barView(shapes, COLOR.accent, .35), shields = [guardView(shapes, .53), guardView(shapes, .44)], spirits = [barView(shapes, COLOR.info, .62), barView(shapes, COLOR.info, .53)], alarm = alarmView(shapes), escapes = stepsView(shapes, STEPS_BACK);
/** Where the bars over somebody's head count from: a tall mask lifts them. */
const above = (w: Puppet) => { const { head, headAngle } = w.pose(); return w === puppet && mine.worn ? { x: head.x, y: head.y + Math.max(0, .5 * Math.cos(headAngle) - .15) } : head; };
const power = barView(shapes), health = barView(shapes, COLOR.accent, .35), breath = barView(shapes, COLOR.waterEdge, .44), blasts = blastView(shapes, MAX_GRENADES), tosses = shapes.inSquares(() => tossView(shapes)), shadows = shadowView(shapes);
const wings = wingView(shapes), sky = skyView(shapes), flags = levels.map(({ at }) => flagView(shapes, at.chapters.map(c => ({ x: c.x - .9, y: c.y })), at.goal)), horizon = horizonView(shapes, FIRST.span);
const debris = new Debris((x, y) => surface(land.ground, land.slabs, x, y)), dusts = dustView(shapes), shards = shardView(shapes);
const firearms = shapes.inSquares(() => brain.guns.map(g => gunView(shapes, g.kind))), bullets = shotsView(shapes), rockets = rocketView(shapes), strap = shapes.inSquares(() => strapView(shapes)), flashes = new Flashes(), fires = flashView(shapes), litter = new Litter((x, y) => surface(land.ground, land.slabs, x, y)), lying = shapes.inSquares(() => litterView(shapes));
const flying = shapes.inSquares(() => flightView(shapes));
const character = mine.dressed(characterView(shapes), () => skinView(shapes, MASK, 0)), view = new ViewWindow(canvas, shapes, x => (land.level ?? land.ground)(x), brain.x, () => $('deck').offsetHeight * (innerWidth > innerHeight ? .45 : 1) /* lying down the buttons leave the middle free */);

const player = new Player(), foley = new Foley(player);
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, () => menu.open || player.wake(), { passive: true });
document.addEventListener('visibilitychange', () => (document.hidden || menu.open ? player.sleep() : player.wake()));

const gamepad = new GamepadSource(), screen = new ScreenPad($('stick'), $('knob'), { aims: $('aims'), pull: $('pull'), crouch: $('crouch'), main: $('jump'), punch: $('punch'), kick: $('kick'), side: $('side'), forth: $('forth'), back: $('back'), hook: $('hook'), burst: $('burst'), gun: $('gun'), stow: $('stow'), blade: $('blade'), nade: $('grenade'), hurl: $('hurl') });
const menu = new Menu($<HTMLDialogElement>('menu'), $('open'), open => (open ? player.sleep() : player.wake())); $('resume').addEventListener('click', () => menu.hide());
const shop: Menu = new Menu($<HTMLDialogElement>('shop'), $('parts'), open => { if (open) { workshop.show(brain.guns, brain.gun === brain.post ? brain.guns[0] : brain.gun); player.wake(); } else report(); }, false), workshop = new Workshop($('shopping'), (g, a) => fit(g, a)); $('fitted').addEventListener('click', () => shop.hide());
const pointer = new Pointer(canvas, () => controls.held.hook || (controls.held.gun || controls.held.pull || controls.held.aims) && !bare() || controls.held.nade || controls.held.hurl, (x, y) => { const p = view.toWorld(x, y), s = mix(brain.pose.shoulders[0], brain.pose.shoulders[1], .5); return { x: p.x - s.x, y: p.y - s.y - (controls.held.hook ? 0 : controls.held.gun || controls.held.aims || controls.held.pull ? BARREL : 0) }; });
const controls: Controls = new Controls([gamepad, new Keyboard(), screen, pointer]), stay = new StayLow();

// ---------- feel ----------
const SLIDERS = ['agility', 'runspeed', 'sprintspeed', 'style', 'jumpheight', 'control', 'blast', 'weight', 'sound'];
function tune() { brain.adapts = true;
  brain.agility = num('agility'); brain.runSpeed = num('runspeed'); brain.heavy = num('weight');
  brain.sprintSpeed = num('sprintspeed'); brain.style = num('style') / 100;
  $('o-sprintspeed').textContent = brain.sprintSpeed.toFixed(1) + ' m/s';
  $('o-style').textContent = num('style') + '%';
  brain.jumpHeight = num('jumpheight') / 100;
  brain.control = num('control') / 100; $('o-control').textContent = num('control') + '%';
  $('o-blast').textContent = num('blast') + '%';
  $('o-agility').textContent = brain.agility.toFixed(1) + '×';
  $('o-runspeed').textContent = brain.runSpeed.toFixed(1) + ' m/s';
  $('o-jumpheight').textContent = num('jumpheight') + ' cm';
  player.volume = num('sound') / 100; $('o-sound').textContent = num('sound') ? num('sound') + '%' : 'off';
  $('o-weight').textContent = brain.heavy.toFixed(1) + '×';
}
SLIDERS.forEach(id => $(id).addEventListener('input', tune));
$('defaults').addEventListener('click', () => { SLIDERS.forEach(id => { const i = $<HTMLInputElement>(id); i.value = i.defaultValue; }); tune(); });
tune();

// A clicked button must not keep the focus: the next press of Space would click it again.
addEventListener('click', e => { if (e.detail && e.target instanceof Element) e.target.closest('button')?.blur(); });


// ---------- places ----------
/** Where the menu can take him. */
const PLACES = {
  road: { x: PARKED.bicycle - 2.5, way: 1 }, jumps: { x: TRACK.jump.from - 60, way: 1 }, range: { x: RANGE.from, way: -1 }, spar: { x: SPAR.from, way: -1 }, crawl: { x: TUNNEL[0][1] + 3, way: -1 }, begin: { x: 0, way: 1 }, place: { x: ROOFS[0].from - 2, way: -1 }, slab: { x: SLABS[0].from - 3, way: 1 }, gaps: { x: GAPS[0].from - 5, way: 1 }, ropes: { x: ROPES[0].x - 4, way: 1 },
  ladder: { x: LADDERS[0].wall + 3, way: LADDERS[0].way }, tower: { x: LADDERS[1].wall - 3, way: LADDERS[1].way }, along: { x: CHASMS[0].from - 5, way: 1 }, sill: { x: SILLS[0].from - 2, way: 1 }, water: { x: POOLS[0].from - 4, way: 1 }, rings: { x: HOOK_PITS[0].from - 5, way: 1 }, wings: { x: CLIFF.to - 3, way: 1 }, ramp: { x: RAMP.from - 4, way: 1 }, soft: { x: SOFT[0].to + 3.5, way: -1 },
} as const;
type Place = keyof typeof PLACES;
/** He is there at once, whole again, with what he had in his hands. */
function appear(to: Land, x: number, way: 1 | -1, fresh = false) {
  brain.letGoOfGun(); brain.letGoOfRope(); for (const q of vehicles) q.driver = null; enter(to);
  const { blade } = brain, uses = brain.guns.indexOf(brain.gun), had = brain.guns;
  puppet = born(land, x); brain = puppet.brain; brain.guns.forEach((g, i) => g.like(had[i])); brain.gun = brain.guns[uses]; brain.take(blade); brain.mounts = mounts; brain.rides = vehicles; fight.all[0] = puppet; fight.flights.clear(0); puppet.wounds.seed = luck(); brain.luck = luck(); tune();
  brain.place(brain.x, way, .9); loosen(fresh); versus = watched = null; view.show(brain.x);
}
const mark = (id: string) => { for (const b of document.querySelectorAll('#places button, #level button')) if (b.id === id) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current'); };
for (const id of Object.keys(PLACES) as Place[]) $(id).addEventListener('click', () => {
  const to = PLACES[id]; appear(COURSE, to.x, to.way); if (id === 'road') garage.tidy(); else if (id === 'jumps') vehicles.forEach((q, i) => garage.put(q, TRACK.jump.from - 57 + i * 5, 1));
  if (id === 'range') { const [m] = mounts; if (m.broken || m.health < 100) m.mend(); else if (Math.abs(m.at.x - RANGE.heavy) > 30) m.put(RANGE.heavy, surface(land.ground, land.slabs, RANGE.heavy, 99)); } // carried off, it is back on the range
  mark(id); tell(); menu.hide();
});

// ---------- the level ----------
/** The name of this part and what to do in it stand there for so long, s. */
const READ = 9; let told = 0;
/** Says where he is. */
function tell() { const on = land === level.at, { chapter: c, part } = journey, { at } = level; $('won').hidden = !on || !journey.done; told = on && !journey.done ? READ : 0; if (on) { $('part').textContent = c.name; $('todo').textContent = c.tip; $('count').textContent = `${part + 1} / ${at.chapters.length}`; mark((at === RUINS ? 'zone' : 'part') + part); } }
/** To the beginning of a part. The vehicles and the machine gun are back where they belong. */
function resume(fresh = false) { const { x } = journey.chapter; appear(level.at, x, 1, fresh); garage.tidy(); const [m] = mounts, { gun } = land; if (m && gun) { if (m.broken || m.health < 100) m.mend(); if (Math.abs(m.at.x - gun.x) > 5) m.put(gun.x, surface(land.ground, land.slabs, gun.x, 99)); } tell(); }
for (const q of levels) q.at.chapters.forEach((c, i) => { const b = document.createElement('button'); b.id = (q.at === RUINS ? 'zone' : 'part') + i; b.textContent = `${i + 1}. ${c.name}`; b.addEventListener('click', () => { level = q; ({ journey } = q); journey.begin(i); resume(i === 0); menu.hide(); }); $(q.at === RUINS ? 'zone' : 'level').append(b); });
$('again').addEventListener('click', () => { journey.begin(); resume(true); });
/** Once a frame: has he got further, or is he lost? */
function travel(dt: number) {
  told = Math.max(0, told - dt); $('sign').classList.toggle('on', told > 0); if (land !== level.at) return; journey.barred = !!zone?.barred;
  const news = journey.step(dt, puppet.state === 'up' ? brain.pose.pelvis : puppet.centre(0), puppet.state === 'up' && (brain.grounded || brain.riding), puppet.dead);
  if (news === 'back') { resume(); told = Math.min(told, 4); } else if (news) tell();
  if (news === 'won') { $('took').textContent = clock(journey.time); $('fell').textContent = journey.falls === 0 ? 'and never fell' : `and fell ${journey.falls} time${journey.falls === 1 ? '' : 's'}`; }
}

// ---------- what he can change on his gun ----------
const mayChange = () => brain.gun !== brain.post && !menu.open && !shop.open, change = () => { const { gun } = brain; if (!mayChange() || !gun.kind.auto) return; gun.change(); foley.turns(); report(); };
/** Puts it on the gun he has in his hands, or takes it off. */
const fit = (g: Gun, a: Attachment) => { g.attach(a); foley.turns(); report(); };
$('mode').addEventListener('click', change);
addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyM') change(); else if (e.code === 'KeyN' && mayChange()) fit(brain.gun, SILENCER); else if (e.code === 'KeyB') { if (shop.open) shop.hide(); else if (mayChange()) shop.show(); } });

$('mend').addEventListener('click', () => { puppet.mend(); menu.hide(); });

// ---------- grenades ----------
/** One drops in front of the character. */
const drop = () => puppet.throwGrenade({ x: brain.x + brain.facing * 2.9, y: land.ground(brain.x) + 2.4 }, { x: -brain.facing, y: 0 }, num('blast') / 100);
$('drop').addEventListener('click', () => { drop(); menu.hide(); });

const put = (id: string, text: string) => { if ($(id).textContent !== text) $(id).textContent = text; };
/** What the buttons are called: on his controller, on the screen, which is laid out like one, or on the keyboard. */
const touch = matchMedia('(pointer: coarse)'), KEYS: ReturnType<typeof buttonNames> = { main: 'Space', punch: 'J', kick: 'K', side: 'F', hook: 'H', gun: 'J', aims: 'I', stow: 'L', nade: 'G', crouch: 'S', sprint: 'E', back: 'Q', forth: 'R' };
const names = () => gamepad.status === 'connected' || touch.matches ? buttonNames(gamepad.id) : KEYS, cross = () => gamepad.status === 'connected' || touch.matches; // the four of the D-pad say it by where they are
/** The button that dashes forward now, or back: the right one or the left one, by the way he faces. */
const shoulder = (k: 'forth' | 'back') => brain.facing < 0 ? k === 'forth' ? 'back' : 'forth' : k;
/** Back counts down the seconds until it works again; forward works as long as he has energy. */
const dash = (k: 'forth' | 'back', left = '') => { const wait = k === 'back' ? brain.waits.back : 0, none = k === 'forth' && !brain.fists.spirit.dashes, id = shoulder(k); put('k-' + id, none ? 'empty' : wait ? Math.ceil(wait) + ' s' : names()[id] + left); $(id).classList.toggle('wait', none || wait > 0);
  if (k === 'back') for (const side of ['forth', 'back'] as const) { const on = side === id, box = $('p-' + side); box.hidden = !on; if (on) [...box.children].forEach((e, i) => { const ready = i < brain.stepsBack, full = ready ? 1 : i === brain.stepsBack ? brain.stepNext : 0; (e as HTMLElement).style.setProperty('--full', full.toFixed(2)); e.classList.toggle('full', ready); }); } // his steps back, one bar each
  };
const DOES = { rest: 'at rest', ready: 'ready', guard: 'guard up', wind: 'drawing back', charge: 'gathering strength', strike: 'striking', hold: 'striking', recover: 'coming back', dodge: 'dodging', parry: 'parrying', hurt: 'hit' }, MOVES: Record<string, string> = { again: 'jab', mid: 'kick in the belly', chin: 'high kick on the chin', rocket: 'big uppercut', body: 'body blow', low: 'low kick', kick: 'front kick', leap: 'jumping kick', ram: 'hard kick in the chest', flip: 'flip kick', soar: 'very high kick', crown: 'heavy high kick', shove: 'push', haymaker: 'charged punch', smash: 'charged kick', left: 'left', right: 'right', upper: 'uppercut', down: 'cut from above', rising: 'cut from below', point: 'thrust', legs: 'cut at the legs', cleaver: 'heavy cut from above', split: 'charged cut', one: 'cut', two: 'cut', three: 'thrust', last: 'heavy cut from above', jabs: 'thrust', face: 'thrust at the head', low_: 'low thrust', swing: 'swing', reap: 'sweep with the shaft', butt: 'other end', lunge: 'long thrust', drive: 'charged thrust', stab: 'thrust', stab2: 'thrust', haul: 'sweep with the shaft', hurl: 'lift with the shaft', flick: 'slash', back: 'slash from below', stick: 'stab', gash: 'slash at the legs', under: 'stab from below', plunge: 'charged stab', nick: 'slash', nick2: 'slash', finish: 'deep stab', scythe: 'low kick', gut: 'kick in the gut', somersault: 'backflip kick', high: 'high kick', fly: 'flying kick', rise: 'leaping uppercut' };
const clips = listCombos($('combos').querySelector('div')!, MOVES);
/** The combination he has just finished, and until when it is to be read, ms. */
let did = { name: '', until: 0 };
function report() {
  const on = gamepad.status === 'connected', n = names();
  put('device', on ? 'Controller connected. Start opens and closes this menu.' : gamepad.status === 'blocked' ? 'This window does not let pages read a controller. Open the game file directly in your browser to use one.'
    : 'Got a controller? Connect it and press any of its buttons. Start opens this menu.');
  { const keys = !cross(), b = bare(); put('k-jump', keys && combat() ? 'C' : n.main); put('k-side', keys && !b ? 'K' : n.side); put('k-punch', n.punch); put('k-kick', keys && !b ? '' : n.kick); put('k-crouch', keys ? n.crouch : ''); } { const wait = brain.duels ? brain.waits.hook : 0; put('k-hook', wait ? Math.ceil(wait) + ' s' : n.hook); $('hook').classList.toggle('wait', wait > 0); } put('k-blade', cross() ? '' : 'V'); put('k-burst', brain.fists.spirit.waits > 0 ? Math.ceil(brain.fists.spirit.waits) + ' s' : on ? `${n.main} + ${n.punch}` : touch.matches ? '' : 'X'); { const { gun } = brain; put('k-gun', gun.loading !== null ? 'loading' : `${n.gun} · ${gun.rounds}`); put('ammo', `${gun.kind.name} · ${gun.stuck !== null ? 'jammed, he clears it' : gun.loading !== null && !gun.kind.works ? 'loading' : `${gun.loading !== null ? 'loading, ' : ''}${gun.rounds} of ${gun.kind.rounds} rounds${gun.kind.heats && gun.heat > .55 ? ' · hot, it may jam' : ''}`}`); { const free = gun !== brain.post; $('mode').hidden = !free || !gun.kind.auto; $('parts').hidden = !free; put('mode', { auto: 'Automatic', burst: '3 shots', single: '1 shot' }[gun.mode]); } put('k-stow', n.stow); put('k-nade', `${cross() ? '' : 'G · '}${brain.toss.left}`); const { post } = brain; put('stows', post ? post.hauled ? 'Set down' : 'Let go' : brain.ride ? 'Get off' : brain.rideNear ? 'Ride' : brain.mountNear ? 'Grab' : brain.armed ? 'Holster' : 'Draw'); if (!bare()) put('sides', post ? post.hauled ? 'Set down' : 'Pick up' : 'Switch'); if (post && brain.gun === post && (post.overheated || post.heat > .45)) put('ammo', `${gun.kind.name} · ${gun.rounds} rounds · ${post.overheated ? 'too hot, let it cool' : 'getting hot'}`); } dash('forth'); dash('back'); put('k-aims', n.aims);
  { const b = bare(), { fists } = brain, n = names(); { const s = brain.ride ? 'Turn' : brain.fighting ? 'Dodge' : 'Flip', j = brain.ride ? brain.ride.on.spec.hop ? 'Hop' : 'Brake' : combat() ? foes.at(-1)?.brain.fists.alarm === 3 && !foes.at(-1)!.brain.fists.opens?.leg || brain.incoming !== null ? 'Parry' : 'Block' : 'Jump', c = brain.ride ? 'Duck' : 'Crouch'; if ($('jumps_').textContent !== j) put('jumps_', j); if ($('crouches').textContent !== c) put('crouches', c); if (b) put('sides', s); { const foe = foes.at(-1), his = foe?.brain.fists, near = brain.duels && his?.alarm === 3 && foe?.state === 'up' ? his.opens : null; $('jump').classList.toggle('call', combat() && (brain.incoming !== null || !!near && !near.leg)); $('side').classList.toggle('call', !!near && near.leg || foe?.brain.hurl.alarm === 3 && foe.state === 'up' || brain.incoming !== null && fight.flights.list.some(q => q.by && q.state === 'flies')); $('burst').classList.toggle('off', !b || !brain.duels || fists.spirit.level < 1); $('burst').classList.toggle('wait', !fists.spirit.full); } $('gun').classList.toggle('off', b); } { const { blade } = brain; put('punches', blade ? STRIKE[blade.name] : 'Punch'); put('k-pull', n.gun); put('blades', blade?.name ?? 'Blade'); } if (b) { const puffed = fists.winded > .05 && !fists.flying, rest = Math.ceil(fists.winded) + ' s'; if (puffed) { put('k-punch', rest); put('k-kick', rest); } $(shoulder('back')).classList.toggle('call', fists.caught && !brain.waits.back); $(shoulder('forth')).classList.toggle('call', fists.links); if (fists.links) { put('k-' + shoulder('forth'), n[shoulder('forth')]); $(shoulder('forth')).classList.remove('wait'); } $('punch').classList.toggle('call', fists.gathers && fists.full && !fists.blow!.leg); $('kick').classList.toggle('call', fists.gathers && fists.full && fists.blow!.leg); $('punch').classList.toggle('wait', puffed); $('kick').classList.toggle('wait', puffed); put('ammo', `${fists.style.name} · ${fists.broken > 0 && !fists.busy ? 'guard broken' : fists.caught ? 'caught in a combo' : fists.winded > .05 && !fists.flying && !fists.busy ? 'catching his breath' : fists.unleashed ? 'super move!' : fists.gathers ? fists.full ? 'full strength, let go!' : `gathering strength, ${Math.round(fists.load * 100)}%` : fists.dizzy > 0 && !fists.busy && fists.doing !== 'dodge' && fists.doing !== 'parry' ? 'dizzy' : DOES[fists.doing]}${fists.chain.length ? ' · ' + fists.played.map(m => MOVES[m] ?? m).join(', ') : ''}`); $('mode').hidden = $('parts').hidden = true; } else { $(shoulder('back')).classList.remove('call'); $(shoulder('forth')).classList.remove('call'); for (const id of ['punch', 'kick']) $(id).classList.remove('wait', 'call'); } }
  boss(); throwing(cross() ? '' : 'T');
  put('hurt', news()); { const { hits, damage } = fight.tally(puppet), box = $('combo'), n = box.dataset.hits ?? '0'; if (hits > 1) { { const { fists } = brain; if (fists.ends && fists.met) did = { name: fists.ends.name, until: performance.now() + 1600 }; } put('hits', `${hits} hits`); put('sum', `${did.until > performance.now() ? did.name + ' · ' : ''}${damage} damage`); if (n !== String(hits)) { box.dataset.hits = String(hits); if (!calm.matches) box.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }); } } else if (n !== '0') box.dataset.hits = '0'; box.classList.toggle('on', hits > 1); }
  put('speed', Math.abs(brain.vx).toFixed(1)); put('high', brain.ride ? ` · ${Math.round(Math.abs(brain.vx) * 3.6)} km/h` : brain.gliding ? ` · ${Math.max(0, brain.lift).toFixed(0)} m up` : '');
  const { line } = brain, left = line.broken ? 0 : Math.max(1, Math.round(line.left * 100)); put('rope', `Rope ${line.broken ? 'snapped' : left + '%'} · ${line.spares || 'no'} spare${line.spares === 1 ? '' : 's'}`);
  const m = $('worn'), w = `${line.broken ? Math.round(line.tied * 100) : left}%`; if (m.style.width !== w) m.style.width = w; m.classList.toggle('low', !line.broken && left < 25);
}

const LOST: Record<string, string> = { belly: 'He was torn off at the hips.', waist: 'He was cut in two at the belly.', chest: 'He was cut in two below the chest.', head: 'He lost his head.', thigh: 'He lost a leg.', shin: 'He lost a leg from the knee down.', foot: 'He lost a foot.', 'upper arm': 'He lost an arm.', forearm: 'He lost a forearm.' };
/** What the last blast or fall did. */
function news() {
  const { blasted: b, fell, dead } = puppet, part = b?.lost ?? fell?.lost, lost = part ? ` ${LOST[part.replace(/^(near|far) /, '')] ?? ''}` : '', end = dead ? ' He is dead. The menu can mend him.' : '';
  if (brain.line.broken && !dead) return brain.line.wanted ? brain.line.tied ? 'Tying on another rope.' : 'Stand still for a moment to tie on another rope.' : brain.line.spares ? `The rope snapped. Tap Hook (${names().hook}) to tie on a spare one.` : 'The rope snapped and he has no spare. Look for a coil of rope.';
  if (puppet.drowned) return `He drowned.${end}`;
  if (puppet.slammed) return `Pulled into it at ${puppet.slammed.speed.toFixed(0)} m/s: ${puppet.slammed.damage} damage.${end}`;
  if (puppet.tore) return `${puppet.tore.soft ? 'The ground was too weak' : 'Pulled too hard'}: the hook tore out.${puppet.tore.damage ? ` ${puppet.tore.damage} damage.` : ''}${end}`;
  if (puppet.scraped?.why === 'fast') return `Came in too fast and skidded ${puppet.scraped.far.toFixed(1)} m: ${Math.round(puppet.scraped.damage)} damage.${end}`;
  if (puppet.scraped?.why === 'crumbled') return `The ground was too weak: the hook tore out and he skidded ${puppet.scraped.far.toFixed(1)} m: ${Math.round(puppet.scraped.damage)} damage.${end}`;
  if (puppet.scraped) return `Tripped on the line and was dragged ${puppet.scraped.far.toFixed(1)} m: ${Math.round(puppet.scraped.damage)} damage.${end}`;
  if (fell) return `Landed ${fell.badly ? 'badly ' : ''}at ${fell.speed.toFixed(0)} m/s: ${fell.damage} damage.${lost}${end}`;
  const hit = fight.last; if (!b && hit && hit.age < 4) return `${hit.part < 0 ? 'Blown up' : `Hit the ${PARTS[hit.part].name.replace(/^(near|far) /, '')}`}: ${hit.blocked ? 'blocked, ' : hit.counter ? 'counter-hit! ' : ''}${hit.damage} damage.${hit.dead ? ' Down for good. Back in a moment.' : hit.down ? ' Knocked down.' : ''}`;
  if (!b && wrecked > 0 && wrecked < 5) return 'The machine gun is destroyed. Another one comes in a moment.';
  if (puppet.unseated) { const u = puppet.unseated; return u.leapt ? 'Jumped off at full speed.' + end : `Thrown off: ${u.damage} damage.${end}`; }
  if (!b && brain.rideNear) return `A ${brain.rideNear.spec.name.toLowerCase()}: press Ride (${names().stow}).`;
  if (!b) return brain.mountNear ? `A machine gun: press Grab (${names().stow}).` : '';
  if (puppet.health <= 0) return `The blast did ${b.damage} damage.${lost}${end}`;
  return `Blast: ${b.damage} damage` + (b.result === 'recover' ? `. The handsprings took off ${b.saved}.` : lost ? `.${lost}` : b.result === 'thrown' ? ', thrown.' : '.');
}

// ---------- loop ----------
/** Where the picture looks as well as at him: where his grenade would land, what he has thrown or fired, and for a moment the place where it went off. */
/** Whom he fights: somebody who is after him, or whom he has just hit. The picture then keeps to the two of them. */
let versus: Puppet | null = null, over = 0;
function fights(dt: number): number | null {
  const at = puppet.centre(0), d = (q: Puppet) => q.centre(0).x - at.x, near = (q: Puppet, far: number) => Math.abs(d(q)) < far && Math.abs(q.centre(0).y - at.y) < 4, busy = brain.ride || brain.gliding || brain.swimming || brain.hanging || brain.clinging || brain.gun.drawn || brain.armed || brain.toss.busy || brain.hook.state === 'held' || fight.shots.list.some(q => q.rocket && !q.by) || puppet.grenadeList().some(g => g.own);
  if (busy || puppet.dead) { versus = null; return null; }
  if (versus && (versus.dead ? (over += dt) > 1.6 : (over = 0, false) || !near(versus, ENDS))) versus = null;
  versus ??= foes.filter((q, i) => !q.dead && near(q, BEGINS) && (i === foes.length - 1 || brain.fists.engaged)).sort((a, b) => Math.abs(d(a)) - Math.abs(d(b)))[0] ?? null; return versus && d(versus);
}
let watched: { x: number; t: number; /** How high above the ground, m. */ high?: number } | null = null;
function watch(dt: number, end: { x: number } | null) {
  const nade = puppet.grenadeList().filter(g => g.own).at(-1), rocket = fight.shots.list.find(q => q.rocket && !q.by), flight = fight.flights.list.find(q => !q.by && q.state === 'flies'), up = foes.find(q => q.flung && q.flung.t < 1.6)?.centre(0), to = end ?? rocket?.at ?? nade?.at ?? flight?.at ?? up;
  if (to && !end && watched && (watched.x - to.x) * (to.x - brain.x) > 0) watched.t = 0; // it is still on its way there
  else if (to) watched = { x: to.x, t: 0, high: to === up ? up.y - land.ground(up.x) : 0 }; else if (watched && (watched.t += dt) > (fight.last && fight.last.part < 0 && fight.last.age < 2 ? 1.5 : .9)) watched = null;
}
/** Nothing in his hands: the buttons punch and kick. */
/** Somebody is after him, close by: the main button is his guard. It stays so for a moment, or it would change under the thumb. */
const CLOSE = 3.5; let fierce = -1e9;
function combat() { return !brain.ride && bare() && performance.now() < fierce; }
function bare() { return !brain.armed && !brain.gun.drawn && !brain.post && !brain.toss.busy && !brain.swimming; }
/** Throwing: which button says what. */
function throwing(name: string) {
  const { hurl, blade, within, away } = brain, takes = !blade && !!within, none = !blade && !within && away.size === BLADES.length, b = $('hurl');
  put('hurls', takes ? 'Take' : 'Throw'); put('k-hurl', hurl.gathers ? `${Math.floor(hurl.load * 100)}%` : takes ? within!.name : name); b.classList.toggle('call', takes || hurl.gathers && hurl.load >= BITES); b.classList.toggle('wait', none);
  if (hurl.gathers) put('ammo', `${hurl.blade!.name} · ${hurl.load >= 1 ? 'deadly, let go!' : hurl.load >= DEEP ? 'deep, it can kill' : hurl.load >= BITES ? 'enough to wound' : 'not enough yet, hold on'}`);
}
/** One step of all that has no weight, and what is seen and heard of it. */
function floats(w: Weightless) {
  w.look(puppet); w.step(STEP, puppet); const { events } = w.zone; foley.zone(events, w.hits, w.drifter.did, brain.x);
  for (const h of w.hits) impact.struck(h.at, h.push, Math.sign(h.dir.x) || 1, puppet, true);
  for (const { what, at, hard } of events) { if (what === 'slam') { impact.feel(120 * hard, 1); for (const d of [-.9, 0, .9]) debris.dust.land(at.x + d, at.y, 4 + 4 * hard); } else if (what === 'heart' || what === 'breaks' || what === 'bursts') { impact.feel(what === 'bursts' ? 160 : 90, 1); impact.struck(at, 120, 1, puppet, true); } else if (what === 'lift' || what === 'drop') for (let i = -8; i <= 8; i++) debris.dust.land(at.x + i * 1.6, at.y, 3); }
  if (w.zone.boss.beaten && w.zone.boss.t < 1.5) puppet.health = Math.max(puppet.health, 40); // he does not die any more once it has fallen
}
/** The boss: its strength, and the hearts that still beat for it. */
function boss() {
  const b = zone?.boss, on = !!b && b.fights && !b.beaten; $('boss').hidden = !on; if (on) { $('strength').style.width = `${Math.round(b.strength * 100)}%`; put('open_', b.act === 'lies' ? 'Its heart lies open. Strike!' : b.act === 'floats' ? 'No weight! Fly to its heart: Hook, then Punch and Kick.' : b.act === 'raises' ? 'Get away from under the fist!' : b.act === 'draws' ? b.low ? 'A low sweep: jump!' : 'A high sweep: crouch!' : ''); }
  const h = $('hearts'); h.hidden = !zone; if (zone) put('beats', `${zone.hearts.length - zone.beating} of ${zone.hearts.length}`);
}
const impact = new Impact(), impacts = impactView(shapes, ALONG), calm = matchMedia('(prefers-reduced-motion: reduce)');
{ // which version of the blows: remembered for the next time, where the browser allows it
  const KEY = 'impact', choose = (simple: boolean) => { impact.choose(simple); for (const [id, on] of [['blows-full', !simple], ['blows-simple', simple]] as const) { const b = $(id); b.setAttribute('aria-pressed', String(on)); } };
  for (const [key, name, closet] of [['look', 'look', theirs], ['mine', 'mine', mine]] as const) { const put_ = (real: boolean) => { closet.wear(real); if (closet === mine) shapes.pixels = real; settled.fill(false); for (const [id, on] of [[name + '-real', real], [name + '-plain', !real]] as const) $(id).setAttribute('aria-pressed', String(on)); }; let worn: string | null = null; try { worn = localStorage.getItem(key); } catch { /* not allowed here */ } put_(worn !== 'plain'); for (const v of ['real', 'plain']) $(name + '-' + v).addEventListener('click', () => { put_(v === 'real'); try { localStorage.setItem(key, v); } catch { /* then only for now */ } }); }
  let kept: string | null = null; try { kept = localStorage.getItem(KEY); } catch { /* not allowed here */ } choose(kept === 'simple');
  for (const v of ['full', 'simple']) $('blows-' + v).addEventListener('click', () => { choose(v === 'simple'); try { localStorage.setItem(KEY, v); } catch { /* then only for now */ } });
}
let smokes = 0, sight = 0, bank = 0, wrecked = 0, frames = 0;
const flick = new Flick(), rise = new Flick(); view.show(brain.x); tell();
shapes.engine.runRenderLoop(() => {
  const began = performance.now(), real = Math.min(.05, shapes.engine.getDeltaTime() / 1000), want = (brain.duels && Math.abs(brain.prey!.at.x - brain.x) < CLOSE || brain.incoming !== null && brain.upright ? fierce = performance.now() + 400 : 0, byFacing(controls.read(bare(), combat()), brain.facing)); shop.open ? shop.read(gamepad.pad, real) : menu.read(gamepad.pad, real);
  if (menu.open || shop.open) { if (menu.open) clips.play(performance.now()); report(); shapes.scene.render(); return; }
  want.jump ||= brain.input.jump; want.flip ||= brain.input.flip; want.over ||= brain.input.over; want.parry ||= brain.input.parry; want.burst ||= brain.input.burst; want.forth ||= brain.input.forth; want.back ||= brain.input.back; want.swap ||= brain.input.swap; want.stow ||= brain.input.stow; want.blade ||= brain.input.blade; want.strike ||= brain.input.strike; want.kick ||= brain.input.kick; if (brain.input.nade && !want.nade) { want.nade = true; want.aim = brain.input.aim; } if (brain.input.hook && !want.hook) { want.hook = true; want.aim = brain.input.aim; } if (brain.input.shoot && !want.shoot) { want.shoot = true; want.aim = brain.input.aim; } want.unarm ||= brain.input.unarm; // not used yet: a frame can pass without a tick
  { const way = screen.twice() || flick.read(screen.touched ? 0 : want.move, performance.now() / 1000); if (way && !brain.ride) want[way === brain.facing ? 'forth' : 'back'] = true; } // two quick pushes: the same as R or Q
  { const [x, y] = screen.touched ? [0, 0] : gamepad.pad?.axes ?? [0, 0], up = rise.read(upward(x, -y), performance.now() / 1000) > 0; if ((screen.twiceUp() || up) && !brain.ride) want.over = true; } // and twice up: a backflip
  stay.apply(want, controls.held.duck, brain, puppet.state === 'up', real);
  Object.assign(brain.input, want); wrecked = mounts.some(m => m.broken) ? wrecked + real : 0;
  for (bank += impact.pass(real); bank >= STEP; bank -= STEP) { fight.look(); garage.step(STEP, puppet.blasts); if (weightless) floats(weightless); puppet.step(STEP); fight.step(STEP); for (const { q, dv } of fight.slowed) garage.slow(q, dv); impact.step(STEP, fight, (x, y) => surface(land.ground, land.slabs, x, y), (x, y, hard) => debris.dust.land(x, y, 2.4 + 2.6 * hard)); for (const q of fight.all) { const { gun, vx } = q.brain; if (gun.fired && q.state === 'up') flashes.add(gun.kind.quiet ? 'Silenced' : gun.kind.name, gun.fired.from, gun.fired.dir, { x: vx, y: 0 }, () => gun.muzzle(q.brain.facing)); } for (const m of fight.shots.marks) if (!m.age && m.out) flashes.strike(m.at, m.out, m.dir!, m.power!); if (puppet.state === 'up') litter.watch(brain.gun, brain.post?.way ?? brain.facing, brain.vx, brain.gun === brain.post ? brain.post.pivot : undefined); litter.marks(fight.shots); litter.step(STEP);
    { const { gun } = brain; if ((smokes -= STEP) < 0 && gun.kind.heats && gun.drawn && gun.heat > .45 && gun.since > .12 && puppet.state === 'up') { smokes = .16 - .08 * gun.heat; flashes.wisp(gun.muzzle(brain.facing), 1 + gun.heat); } }
    flashes.step(STEP); debris.step(STEP, puppet); debris.hits(fight.shots); foley.step(STEP, puppet); foley.guns(fight, litter); foley.drives(STEP, puppet, vehicles); debris.wheels(STEP, vehicles); }
  travel(real);
  if (!calm.matches) view.jolt = impact.jolt;
  // Look a little ahead when moving fast.
  const up = puppet.state === 'up';
  const shown = puppet.pose(), limp = puppet.centre(0), adrift = brain.waters.some(w => w.over(limp.x)) ? Math.max(0, limp.y - .95 - land.ground(limp.x)) : 0; // limp in the water he floats up
  const arc = up ? brain.arc : null, target = brain.hook.sight ?? (brain.tension === null ? null : brain.hook.head); watch(real, arc?.end ?? null);
  const aims = up && brain.gun.drawn && (controls.held.gun || controls.held.aims || brain.gun.raised && brain.gun.carried < .5) ? brain.gun.dir(brain.post?.way ?? brain.facing) : null;
  // How far his gun would shoot, for the beam, the scope and the dots; with a scope the picture goes along to what he sees in it.
  const { gun: held } = brain, { scope, laser } = held.kind, far = aims && (controls.held.gun || controls.held.aims || laser) ? fight.reach(held.muzzle(brain.post?.way ?? brain.facing), aims, scope ?? (laser ? 25 : 12)) : null;
  sight += ((far !== null && scope && held.out >= 1 ? far : 0) - sight) * (1 - Math.exp(-real * 3.5));
  const ring = brain.hook.aim && !brain.hook.aim.corner && !brain.hook.aim.surface && !brain.hook.aim.floor ? brain.hook.aim : null;
  const drifts = brain.drifting || !up && !!zone && !!airAt(zone.airs, limp.x), beast = zone && zone.boss.fights && !zone.boss.beaten ? zone.boss : null, lifted = (up ? brain.pose.pelvis.y : limp.y) - .95 - (land.level ?? land.ground)(up ? brain.x : limp.x);
  const against = fights(real), both = against === null ? null : duel(against, view.usual);
  if (beast || drifts) { const me = up ? brain.x : limp.x, q = beast ? clamp(beast.core.at.x - me, -8, 8) : 0; view.follow(me, false, real, drifts ? lifted < 0 ? lifted - .5 : lifted : brain.raised, beast ? q * .45 : clamp(brain.vx * .35, -2, 2), 0, beast ? clamp(Math.max(8.6 / view.tall, (Math.abs(q) + 6) / view.usual), 1.2, 2.6) : clamp(6 / view.tall, 1.35, 2)); }
  else if (both && !(controls.held.hook && ring && ring.y - puppet.centre(3).y > 1.5) /* he means to swing out of it */) view.follow(up ? brain.x : puppet.centre(0).x, false, real, up ? (brain.lift + brain.raised) * .8 : adrift, both.ahead, 0, both.size);
  else if (watched && !target) { const me = up ? brain.x : puppet.centre(0).x, d = clamp(watched.x - me, -30, 30); view.follow(me, false, real, (up ? brain.lift + brain.raised : adrift) + Math.max(0, (watched.high ?? 0) - 1.3) * .9, d * .5, view.fits(Math.max(Math.abs(d) * .85 + 7, ((watched.high ?? 0) + 1) * 3))); }
  else view.follow(up ? brain.x : puppet.centre(0).x, false, real, up ? brain.lift + brain.raised : adrift, up ? target ? clamp((target.x - brain.x) * .5, -4, 4) : aims ? aims.x * Math.max(2.9, sight * .5) : brain.riding ? clamp(brain.vx * .3, -7, 7) : brain.gliding ? clamp(brain.vx * .36, -9, 9) : brain.hanging || brain.clinging ? 0 : ring ? clamp((ring.x - brain.x) * .4, -2.6, 2.6) : clamp(brain.vx * .25, -.9, .9) : 0, !up ? 0 : brain.riding ? .4 + Math.min(1.2, Math.abs(brain.vx) * .055) : brain.gliding ? 1.9 : brain.hook.state === 'held' && brain.tension === null ? 1.15 : ring || brain.hook.marks.length || target ? 1.45 : aims ? Math.max(.9, sight > 3 ? view.fits(Math.abs(aims.x) * sight + 5) : 0) : brain.hanging ? .7 : brain.clinging || brain.swimming ? .3 : brain.raised ? .45 : 0);
  power.draw(up ? brain.hurl.gathers ? brain.hurl.load : brain.tension ?? brain.strength ?? brain.charge : 0, above(puppet), undefined, up ? brain.loosening : 0);
  const over = brain.swimming ? { x: shown.head.x, y: Math.max(shown.head.y, shown.pelvis.y + .05, ...shown.ankles.map(a => a.y)) } : above(puppet); // above all of him, head down too
  breath.draw(puppet.breath, over, puppet.breath < 1 && !puppet.dead);
  health.draw(puppet.health / 100, over, puppet.health < 100 && !puppet.dead);
  blasts.draw(puppet.grenadeList(), puppet.blasts); tosses.draw(shown, brain.toss, up, !puppet.gone(1), arc);
  const hook = brain.hook, hands = shown.hands, one = brain.missing[2] ? 1 : 0; grapple.draw(hook.line(hook.state === 'held' && brain.arms > 1 && up && !brain.gliding ? hands : [hands[one]]), up ? hook.aim : null, hook.last ? [hook.last.spec, hands[1 - one]] : null, up ? hook.marks : [], up && hook.sight ? [shown.shoulders[one], hook.sight] : null, brain.line.left, brain.line.ends, brain.aimedFirm ?? 1); coils.draw(brain.line.coils);
  for (const l of lines) { const { hook } = l.q.brain, p = l.q.pose(), points = l.q.state === 'up' ? hook.line([p.hands[0]]) : [], on = points.length > 0; if (on || l.on) (l.view ??= grappleView(shapes, [], [], land.ground)).draw(points, null, null, [], null); l.on = on; }
  ropes.draw(puppet.ropes); waters.draw(brain.waters); dusts.draw(debris.dust.puffs); shards.draw(debris.shards.list);
  wings.draw(shown, up ? brain.wings : 0, Math.hypot(brain.vx, 0), real); sky.draw(shown.pelvis, brain.gliding || brain.x < -152 || land === FIRST && brain.lift > 9, land.ground);
  shadows.draw(puppet.pose(), up && brain.streaking, brain.flipping, real, brain.towed || brain.gliding);
  machines.forEach((m, i) => m.draw(vehicles[i], Math.abs(vehicles[i].at.x - view.middle) < view.half + 3));
  character.draw(shown, puppet.wounds.of); character.pale(impact.pale(puppet)); character.squeeze(impact.squeeze(puppet));
  foes.forEach((q, i) => { const near = fight.awake(q); dummies[i].show(near); if (near && !(fight.resting(q) && settled[i])) dummies[i].draw(q.pose(), q.wounds.of); if (near) { dummies[i].pale(impact.pale(q)); dummies[i].squeeze(impact.squeeze(q)); } settled[i] = near && fight.resting(q); });
  { const q = foes.at(-1) ?? null, o = { x: 0, y: 0 }; if (!q) { partner.draw(0, o, false); shields[1].draw(0, null, o, false, 0, true); spirits[1].draw(0, o, false); escapes.draw(0, o, false, 0, true); alarm.draw(0, o, real, calm.matches); } else { escapes.draw(q.brain.stepsBack, q.pose().head, fight.awake(q) && !q.dead, real, calm.matches); partner.draw(q.health / 100, q.pose().head, fight.awake(q) && q.health < 100 && !q.dead); alarm.draw(q.state === 'up' && fight.awake(q) ? q.brain.alarm : 0, q.pose().head, real, calm.matches); }
    (q ? [puppet, q] : [puppet]).forEach((w, i) => { const { shield, regains } = w.brain.fists; shields[i].draw(shield, regains, above(w), !w.dead && fight.awake(w) && (shield < .995 || brain.duels) /* as long as they fight, also when he lies there */, real, calm.matches); const { level, keeps } = w.brain.fists.spirit; spirits[i].draw(level, above(w), w.state === 'up' && (level < keeps - .005 || level > .01 && w.brain.duels && fight.awake(w))); }); }
  { const { gun } = brain, one = brain.missing[2] ? 1 : 0; brain.guns.forEach((g, i) => firearms[i].draw(shown, g, one, !up, g === gun && up ? far : null, g !== gun || brain.arms > 0, real)); } mounts.forEach((m, i) => sound[i].draw(m.health / 100, m.pivot, !m.broken && (m.health < 100 || Math.abs(m.pivot.x - brain.x) < 2.5))); mounts.forEach((m, i) => heavies[i].draw(m, x => surface(land.ground, land.slabs, x, m.at.y + .4), m === brain.gun && up && !m.hauled ? far : null, real, Math.abs(m.at.x - brain.x) < 40)); bullets.draw(fight.shots); fires.draw(flashes); lying.draw(litter); strap.draw(shown, !puppet.gone(1) && !puppet.gone(2) && !puppet.gone(3) && brain.guns.some(g => g.kind.worn === 'back' && !g.drawn)); rockets.draw(fight.shots.list, brain.gun, brain.facing, up, real);
  fight.all.forEach((q, i) => blades[i].draw(q.pose(), q.brain.fists.wield, q.state !== 'up', fight.awake(q)));
  flying.draw(fight.flights.list); { const i = levels.findIndex(q => q.at === land); if (i >= 0) flags[i].draw(levels[i].journey.part, levels[i].journey.done); } horizon.draw(land === FIRST, { x: view.middle, y: view.level }, FIRST.start.y);
  { const { tether, sighted } = brain; float?.draw(true, real, view.seen, shown.head, tether && { from: shown.hands[brain.missing[2] ? 1 : 0], to: tether.thing.world(tether.spot), out: tether.out }, sighted); }
  if (impact.simple) impacts.simple(impact.signs); else impacts.draw(impact.marks, impact.strokes, impact.chips, impact.dashes, impact.slams, calm.matches);
  screen.show({ ...controls.held, crouch: controls.held.crouch && !controls.held.duck || stay.low }, bare()); $('stow').classList.toggle('call', !!brain.rideNear || !!brain.mountNear);
  if (++frames % 5 === 0) report(); // the words can wait a moment
  shapes.scene.render();
  shapes.ease(performance.now() - began);
});
