/** Sword, spear and knife: what they are, how they are held, and the way of fighting that belongs to each. */
import { FISTS, type Blow, type Style } from './style';
import { chooses } from './alone';
import { combo } from './combos';

export type BladeName = 'Sword' | 'Spear' | 'Knife';
export interface Blade {
  name: BladeName; style: Style;
  /** From the hand in front to the point, how far it sticks out behind that hand, and from where on it is sharp, m. */
  long: number; tail: number; edge: number;
  /** Where the other hand holds it, so far behind the first, m; or not at all. */
  second?: number;
  /** Ready, and before him as a guard. */
  ready: Grip; cover: Grip;
  /** Just carried: how it lies in the hand, degrees from the forearm; or level, whatever the arm does. */
  hangs?: number; level?: number;
  worn: 'hip' | 'back' | 'thigh';
  /** So much further than with a fist he gets with it, m. */ reach: number;
}
/** Where the hand is, from between the shoulders, m, and where the point looks: degrees, 0 = ahead, 90 = up, on past that behind him. `slid`: the shaft pushed forward through that hand, m. */
export type Grip = readonly [x: number, y: number, turn: number, slid?: number];
/** One stroke: drawn back to there, through to there, and on to there once it is over. */
export interface Cut { cock: Grip; end: Grip; on?: Grip; /** On its way the hand passes here. */ via?: readonly [number, number]; /** The point goes straight at him. */ thrust?: boolean; /** Not with the blade, but with what he holds it by. */ haft?: boolean }

const cut = (o: Partial<Blow> & Pick<Blow, 'times' | 'push' | 'damage' | 'aim' | 'from'> & { cut: Cut }): Blow => ({ leg: false, front: true, path: 'straight', lifts: 0, speed: 7, steps: .16, ...o });
const { kick, low, sweep, high, shove, fly, leap } = FISTS.moves;
const FAR = Infinity;
/** His feet stay what they are, whatever he has in his hands. */
const FEET = { kick, low, sweep, high, fly, leap };
const push = (from: number, hold: Grip, out: Grip): Blow => ({ ...shove, from, cut: { cock: hold, end: out, haft: true } });

/** Down from the shoulder, up from below, straight ahead, and overhead: the old school of the long sword. */
export const SWORD: Blade = {
  name: 'Sword', long: .88, tail: .2, edge: .1, second: .14, ready: [.22, -.28, 52], cover: [.34, -.16, 98], hangs: 58, worn: 'hip', reach: .42,
  style: {
    name: 'Sword',
    one: [combo('Only Slash', 'PPPPPP', 'down rising down legs point cleaver'),
      combo('Only Kick', 'KKKKKKK', 'kick low high down kick point cleaver')],
    alone: chooses([[[.8, 'kick'], [1.7, 'down'], [FAR, 'point']], [[1.45, 'rising'], [FAR, 'point']], [[.95, 'kick'], [1.45, 'down'], [FAR, 'point']], [[1.35, 'legs'], [FAR, 'point']], [[.95, 'high'], [FAR, 'point']]],
      [[[1.45, 'kick'], [FAR, 'leap']], [[1.25, 'low'], [FAR, 'kick']], [[1.3, 'high'], [FAR, 'point']]], 2),
    moves: {
      ...FEET, shove: push(.8, [.16, -.2, 86], [.5, -.12, 92]),
      down: cut({ times: [.1, .1, .07, .2], push: 62, damage: 11, aim: 'head', from: 1.12, drives: 1.1, cut: { cock: [.02, .2, 142], via: [.36, .26], end: [.46, -.2, -22], on: [.3, -.44, -58] } }),
      rising: cut({ front: false, times: [.09, .1, .07, .2], push: 60, lifts: .4, damage: 11, aim: 'belly', from: 1.1, cut: { cock: [.06, -.44, -128], via: [.34, -.4], end: [.46, .06, 34], on: [.3, .2, 100] } }),
      point: cut({ front: false, steps: .34, times: [.12, .09, .09, .24], push: 78, damage: 14, aim: 'chest', from: 1.3, speed: 6, drives: 1.2, cut: { cock: [-.02, -.2, 8], end: [.52, -.06, 0], thrust: true } }),
      legs: cut({ times: [.12, .1, .07, .22], push: 58, damage: 12, aim: 'shin', from: 1.02, cut: { cock: [.04, .06, 128], via: [.42, -.05], end: [.42, -.42, -62], on: [.2, -.46, -100] } }),
      cleaver: cut({ front: false, steps: .3, times: [.19, .11, .12, .34], push: 132, damage: 24, aim: 'head', from: 1.08, speed: 8, drives: 1.2, hurls: { x: 8, y: 4.2 }, cut: { cock: [-.02, .4, 160], via: [.3, .42], end: [.46, -.22, -30], on: [.3, -.46, -64] } }),
      split: cut({ front: false, steps: .4, times: [.2, .12, .13, .42], push: 80, damage: 18, aim: 'head', from: 1.1, speed: 8, drives: 1.2, charges: { push: 165, damage: 40 }, cut: { cock: [-.1, .36, 168], via: [.3, .44], end: [.46, -.22, -30], on: [.3, -.46, -64] } }),
      one: cut({ series: true, steps: .1, times: [.05, .075, .03, .1], push: 54, damage: 7, aim: 'head', from: 1.05, drives: .5, cut: { cock: [.04, .16, 128], via: [.36, .22], end: [.46, -.18, -22] } }),
      two: cut({ series: true, front: false, steps: .1, times: [.05, .075, .03, .1], push: 54, damage: 7, aim: 'belly', from: 1.05, drives: .5, cut: { cock: [.12, -.42, -110], via: [.36, -.36], end: [.46, .08, 40] } }),
      three: cut({ series: true, front: false, steps: .15, times: [.07, .07, .05, .12], push: 70, damage: 10, aim: 'chest', from: 1.18, speed: 6, drives: .4, cut: { cock: [.02, -.18, 6], end: [.52, -.06, 0], thrust: true } }),
      last: cut({ series: true, front: false, steps: .2, times: [.13, .1, .14, .4], push: 170, lifts: .3, damage: 24, aim: 'head', from: 1.05, speed: 8, drives: .5, hurls: { x: 9, y: 5 }, cut: { cock: [-.06, .4, 165], via: [.3, .44], end: [.46, -.22, -30], on: [.3, -.46, -64] } }),
    },
    held: { punch: 'split', kick: 'kick' }, series: { punch: ['one', 'two', 'one', 'three', 'last'], kick: [], cramped: 'last', super: ['one', 'two', 'one', 'three', 'one', 'last'] },
    start: { punch: 'down', kick: 'kick', shove: 'shove', low: { punch: 'legs', kick: 'sweep' }, up: { punch: 'rising' }, into: { punch: 'point' }, air: { punch: 'cleaver', kick: 'fly' } },
    combos: [
      combo('Six cuts', 'PPPPPP', 'down rising down legs point cleaver'), combo('Cut, kick, cut', 'PPPKPPP', 'down rising down kick rising point cleaver'), combo('Low guard', 'PPKPPP', 'down rising low rising point cleaver'),
      combo('Boot and blade', 'PKPPPP', 'down kick rising down point cleaver'), combo('Kick the door', 'KPPPPP', 'kick rising down legs point cleaver'), combo('The executioner', 'KKPPKPP', 'kick low rising down kick point cleaver'),
    ],
  },
};
/** Keeps others away: the back hand drives the shaft through the front one. The shaft sweeps legs, the other end hits whoever has come too close. */
export const SPEAR: Blade = {
  name: 'Spear', long: 1.05, tail: .85, edge: .12, second: .46, ready: [.3, -.24, 7], cover: [.36, -.1, 64], level: 9, worn: 'back', reach: .95,
  style: {
    name: 'Spear',
    one: [combo('Only Thrust', 'PPPPPP', 'jabs face jabs low_ swing lunge'),
      combo('Only Kick', 'KKKKKKK', 'kick low high face reap jabs lunge')],
    alone: chooses([[[1, 'butt']], [[1, 'kick'], [1.35, 'swing']], [[1, 'butt'], [1.35, 'reap']], [[1, 'kick']], [[1, 'butt'], [1.6, 'swing'], [FAR, 'face']]],
      [[[1.45, 'kick'], [FAR, 'reap']], [[1.25, 'low'], [FAR, 'reap']], [[1.25, 'high'], [FAR, 'swing']]], 2.1),
    moves: {
      ...FEET, shove: push(.8, [.2, -.18, 78], [.52, -.08, 84]),
      jabs: cut({ times: [.08, .08, .05, .18], push: 46, damage: 10, aim: 'chest', from: 1.62, speed: 6, drives: 1.6, cut: { cock: [.22, -.22, 5, -.18], end: [.46, -.12, 0, .3], thrust: true } }),
      face: cut({ front: false, steps: .2, times: [.09, .08, .06, .2], push: 52, damage: 12, aim: 'head', from: 1.62, speed: 6, drives: 1.4, cut: { cock: [.2, -.18, 8, -.2], end: [.48, .02, 8, .32], thrust: true } }),
      low_: cut({ times: [.1, .08, .06, .2], push: 48, damage: 10, aim: 'shin', from: 1.55, speed: 6, cut: { cock: [.2, -.14, -14, -.18], end: [.46, -.26, -32, .3], thrust: true } }),
      swing: cut({ front: false, steps: .2, times: [.17, .12, .1, .28], push: 105, damage: 15, aim: 'head', from: 1.35, speed: 9, drives: 1.3, cut: { cock: [.04, .16, 138], via: [.34, .24], end: [.44, -.12, -16], on: [.34, -.3, -40] } }),
      reap: cut({ sweeps: false, front: false, steps: .1, times: [.17, .12, .1, .3], push: 70, damage: 11, aim: 'shin', from: 1.3, speed: 8, cut: { cock: [.1, .1, 120], via: [.4, .02], end: [.4, -.34, -48], on: [.26, -.4, -82] } }),
      butt: cut({ front: false, steps: .14, times: [.09, .09, .07, .2], push: 72, lifts: .4, damage: 11, aim: 'head', from: .78, speed: 4, cut: { cock: [.12, -.3, 20], end: [.5, .14, 118], haft: true } }),
      lunge: cut({ front: false, steps: .55, times: [.16, .1, .12, .34], push: 130, damage: 22, aim: 'chest', from: 1.78, speed: 7, drives: 1.4, hurls: { x: 9.5, y: 3.2 }, cut: { cock: [.1, -.22, 4, -.3], end: [.54, -.1, 0, .46], thrust: true } }),
      drive: cut({ front: false, steps: .6, times: [.2, .11, .14, .42], push: 80, damage: 17, aim: 'chest', from: 1.78, speed: 7, drives: 1.4, charges: { push: 170, damage: 36 }, cut: { cock: [.02, -.22, 4, -.36], end: [.54, -.1, 0, .46], thrust: true } }),
      stab: cut({ series: true, steps: .06, times: [.045, .06, .03, .1], push: 44, damage: 6, aim: 'belly', from: 1.5, speed: 6, drives: .3, cut: { cock: [.22, -.24, 4, -.14], end: [.46, -.14, 0, .28], thrust: true } }),
      stab2: cut({ series: true, front: false, steps: .06, times: [.045, .06, .03, .1], push: 44, damage: 6, aim: 'chest', from: 1.5, speed: 6, drives: .3, cut: { cock: [.22, -.18, 6, -.14], end: [.47, -.06, 4, .28], thrust: true } }),
      haul: cut({ series: true, front: false, steps: .1, times: [.09, .1, .05, .16], push: 70, damage: 9, aim: 'shin', from: 1.3, speed: 8, drives: .3, cut: { cock: [.1, .1, 112], via: [.4, .02], end: [.4, -.34, -46] } }),
      hurl: cut({ series: true, front: false, steps: .1, path: 'straight', times: [.12, .12, .16, .4], push: 165, lifts: 1, damage: 22, aim: 'chest', from: 1.25, speed: 8, drives: .4, hurls: { x: 6.5, y: 6.4 }, cut: { cock: [.14, -.44, -92], via: [.42, -.4], end: [.46, .02, 38], on: [.3, .16, 96] } }),
    },
    held: { punch: 'drive', kick: 'kick' }, series: { punch: ['stab', 'stab2', 'stab', 'haul', 'hurl'], kick: [], cramped: 'hurl', super: ['stab', 'stab2', 'stab', 'haul', 'stab', 'stab2', 'stab', 'hurl'] },
    start: { punch: 'jabs', kick: 'kick', shove: 'shove', low: { punch: 'low_', kick: 'sweep' }, up: { punch: 'swing' }, into: { punch: 'butt' }, air: { punch: 'swing', kick: 'fly' } },
    combos: [
      combo('Six points', 'PPPPPP', 'jabs face jabs low_ swing lunge'), combo('Hold him off', 'PPPKPPP', 'jabs face jabs reap face swing lunge'), combo('Reaper', 'PPKPPP', 'jabs face reap jabs swing lunge'),
      combo('Long arm', 'PKPPPP', 'jabs reap face jabs swing lunge'), combo('Kick and pin', 'KPPPPP', 'kick jabs face low_ swing lunge'), combo('The hunter', 'KKPPKPP', 'kick low jabs face reap jabs lunge'),
    ],
  },
};
/** Hardly longer than his arm, so he has to be close; but nothing is quicker. */
export const KNIFE: Blade = {
  name: 'Knife', long: .27, tail: .07, edge: .03, ready: [.38, -.1, 34], cover: [.3, .02, 74], hangs: 78, worn: 'thigh', reach: .1,
  style: {
    name: 'Knife',
    one: [combo('Only Stab', 'PPPPPPPP', 'kick kick stick low stick gash back under'),
      combo('Only Kick', 'KKKKKKK', 'kick low high back flick stick under')],
    alone: chooses([[[1.08, 'flick'], [1.45, 'kick'], [FAR, 'leap']], [[1.08, 'back'], [FAR, 'kick']], [[.95, 'stick'], [1.25, 'flick'], [FAR, 'leap']], [[1.2, 'low'], [FAR, 'kick']], [[1.25, 'stick'], [FAR, 'leap']], [[1.1, 'gash'], [FAR, 'kick']], [[1.25, 'back'], [FAR, 'kick']]],
      [[[1.45, 'kick'], [FAR, 'leap']], [[1.25, 'low'], [FAR, 'kick']], [[1.25, 'high'], [FAR, 'leap']]], 1.7),
    moves: {
      ...FEET, shove: push(.8, [.2, -.1, 80], [.52, -.04, 88]),
      flick: cut({ steps: .22, times: [.035, .06, .03, .1], push: 24, damage: 7, aim: 'head', from: .86, speed: 6, drives: 1.2, cut: { cock: [.2, .16, 100], via: [.42, .16], end: [.5, -.1, -28] } }),
      back: cut({ steps: .26, times: [.035, .06, .03, .1], push: 26, damage: 7, aim: 'chest', from: .86, speed: 6, cut: { cock: [.24, -.26, -70], via: [.42, -.22], end: [.5, .08, 48] } }),
      stick: cut({ steps: .36, times: [.06, .06, .05, .15], push: 48, damage: 12, aim: 'belly', from: .9, speed: 6, cut: { cock: [.04, -.26, 4], end: [.57, -.16, 0], thrust: true } }),
      gash: cut({ times: [.06, .07, .05, .15], push: 34, damage: 9, aim: 'shin', from: .84, speed: 5, cut: { cock: [.2, .02, 70], via: [.46, -.08], end: [.46, -.4, -60] } }),
      under: cut({ steps: .2, path: 'straight', times: [.08, .08, .07, .22], push: 84, lifts: 1, damage: 18, aim: 'chest', from: .82, speed: 6, hurls: { x: 5, y: 4.8 }, cut: { cock: [.12, -.46, 10], via: [.4, -.4], end: [.5, .1, 66] } }),
      plunge: cut({ steps: .5, times: [.16, .1, .12, .36], push: 60, damage: 16, aim: 'chest', from: .92, speed: 7, drives: 1.1, charges: { push: 125, damage: 36 }, cut: { cock: [-.18, -.12, 6], end: [.59, -.04, 0], thrust: true } }),
      nick: cut({ series: true, steps: .08, times: [.03, .05, .02, .07], push: 26, damage: 5, aim: 'head', from: .82, speed: 5, drives: .4, cut: { cock: [.26, .14, 90], via: [.44, .14], end: [.52, -.08, -24] } }),
      nick2: cut({ series: true, steps: .08, times: [.03, .05, .02, .07], push: 26, damage: 5, aim: 'chest', from: .82, speed: 5, drives: .4, cut: { cock: [.28, -.24, -60], via: [.44, -.2], end: [.52, .06, 46] } }),
      finish: cut({ series: true, steps: .16, times: [.1, .07, .12, .36], push: 140, lifts: .5, damage: 22, aim: 'chest', from: .84, speed: 6, drives: .5, hurls: { x: 8, y: 4.4 }, cut: { cock: [-.1, -.2, 6], end: [.59, -.06, 0], thrust: true } }),
    },
    held: { punch: 'plunge', kick: 'kick' }, series: { punch: ['nick', 'nick2', 'nick', 'nick2', 'nick', 'finish'], kick: [], cramped: 'finish', super: ['nick', 'nick2', 'nick', 'nick2', 'nick', 'nick', 'nick2', 'nick', 'nick2', 'finish'] },
    start: { punch: 'flick', kick: 'kick', shove: 'shove', low: { punch: 'gash', kick: 'sweep' }, up: { punch: 'under' }, into: { punch: 'stick' }, air: { punch: 'flick', kick: 'fly' } },
    combos: [
      combo('Eight cuts', 'PPPPPPPP', 'flick back flick back stick gash back under'), combo('Shin and heart', 'PPPKPPP', 'flick back flick low back stick under'), combo('Quick hands', 'PPKPPPP', 'flick back low flick back stick under'),
      combo('Snake', 'PKPPPP', 'flick low back flick stick under'), combo('Kick and carve', 'KPPPPPP', 'kick back flick back gash stick under'), combo('Two feet, five cuts', 'KKPPPPP', 'kick low flick back flick stick under'),
    ],
  },
};
export const BLADES: readonly Blade[] = [SWORD, SPEAR, KNIFE];
