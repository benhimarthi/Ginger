/** A way of fighting: its moves, and how one leads to the next. Bare hands are one; a sword or a spear would be another. */
import type { Cut } from './blades';
import { alone, type Alone } from './alone';
import { combo, leads, type Combo } from './combos';
export interface Blow {
  /** With what he has in his hands: the way that goes. */ cut?: Cut;
  leg: boolean; /** With the hand or the foot in front. */ front: boolean;
  /** Straight at it, up from below, or round from the side. */
  path: 'straight' | 'rising' | 'round';
  /** Seconds to draw it back, to land it, that it stays, and to take it back. */
  times: readonly [number, number, number, number];
  /** N·s, how much of that goes upwards, and what it costs whoever is hit. */
  push: number; lifts: number; damage: number;
  aim: 'head' | 'chest' | 'belly' | 'shin';
  /** From how far away it lands, m between the two, and how fast fist or foot should be by then, m/s. */
  from: number; speed: number;
  /** With the knee; or turning all the way round first. */
  knee?: boolean; /** Takes hold of him and throws him over: no guard helps. */ grabs?: boolean;
  /** He goes up with it; or sits down on the other leg for it, and it takes the feet away. */
  leaps?: boolean; sweeps?: boolean; /** The leg whips up in the middle of a backflip. */ flips?: boolean;
  /** So far it takes him forward, m; a foot that kicks comes down that much further on than it stood, or a step ahead of the other one. */ steps?: number;
  /** Nearly straight up, right after a low one. */ steep?: boolean;
  /** The big one at the end of a combination: when the blow before it got through as well, it sends him flying, so fast, m/s. */ hurls?: { x: number; y: number };
  /** One he has gathered strength for, the button held: what it does here is without any, and `full` with all of it. */ charges?: { push: number; damage: number };
  /** Part of a series that runs by itself; `same`: with the leg of the one before. */ series?: boolean; same?: boolean;
  /** With both hands. */
  both?: boolean; /** A punch to the body: he goes down into his knees for it, and the fist comes up from his own hip. */ digs?: boolean; /** How much more than others it drives him back. */ drives?: number;
}
/** `shove`: the other one is too close. */
/** `throw`: punch and kick together. */
export type Press = 'punch' | 'kick' | 'shove' | 'throw';
/** Which move a button gives; `low` = when he crouches, if that is another one. */
export interface Ways { punch?: string; kick?: string; shove?: string; throw?: string; low?: { punch?: string; kick?: string }; /** Close to him and pressing on towards him. */ into?: { punch?: string; kick?: string }; /** With the stick up; and off the ground. */ up?: { punch?: string; kick?: string }; air?: { punch?: string; kick?: string } }
export interface How { low?: boolean; into?: boolean; up?: boolean; air?: boolean }
export interface Style {
  name: string; moves: Readonly<Record<string, Blow>>;
  /** Which move one button, pressed again and again, gives at that distance. */ alone?: Alone; /** That, as it is at arm's length, for the list. */ one?: readonly Combo[];
  /** Out of nothing. */
  start: Ways;
  /** What leads on from there. Where a button leads nowhere it starts afresh. */
  combos: readonly Combo[];
  /** What a button gives that is held; and with all his strength in it, one after the other. `cramped`: instead of a last one that needs room behind him. */
  held?: { punch: string; kick: string }; series?: { punch: readonly string[]; kick: readonly string[]; cramped: string; /** The super move. */ super: readonly string[] };
}
export function follow(s: Style, chain: readonly string[], press: Press, how: How = {}): string {
  const plain = press === 'punch' || press === 'kick' ? press : null, w = s.start;
  if (how.air && plain && w.air?.[plain]) return w.air[plain]!;
  return leads(s.combos, chain, press, how) ?? ((plain && (how.low && w.low?.[plain] || how.up && w.up?.[plain] || how.into && w.into?.[plain])) || w[press]) ?? Object.keys(s.moves)[0];
}

export const FISTS: Style = {
  name: 'Fists', alone,
  one: [combo('Only Punch', 'PPPPPPPPP', 'jab cross high liver kick uppercut low mid chin'), combo('Only Kick', 'KKKKKK', 'kick low high ram leap crown')],
  moves: {
    jab: { leg: false, front: true, steps: 0.16, path: 'straight', times: [.04, .07, .05, .14], push: 26, lifts: 0, damage: 5, aim: 'head', from: .84, speed: 6, drives: 1.8 },
    again: { leg: false, front: true, steps: 0.26, path: 'straight', times: [.045, .09, .08, .12], push: 34, lifts: 0, damage: 6, aim: 'head', from: .72, speed: 6, drives: 1.2 },
    cross: { leg: false, front: false, steps: 0.22, path: 'straight', times: [.07, .08, .06, .19], push: 48, lifts: .05, damage: 8, aim: 'head', from: .86, speed: 7, drives: 1.3 },
    body: { leg: false, front: false, steps: 0.18, path: 'straight', times: [.07, .08, .06, .18], push: 44, lifts: 0, damage: 8, aim: 'belly', from: .82, speed: 7, digs: true },
    liver: { leg: false, front: true, steps: .18, path: 'round', times: [.09, .085, .08, .19], push: 62, lifts: .3, damage: 11, aim: 'belly', from: .84, speed: 6, drives: .6, digs: true },
    shovel: { leg: false, front: false, steps: .2, path: 'round', times: [.09, .09, .08, .2], push: 70, lifts: .5, damage: 12, aim: 'belly', from: .84, speed: 6, drives: .6, digs: true },
    hook: { leg: false, front: true, steps: 0.16, path: 'round', times: [.09, .085, .07, .2], push: 60, lifts: 0, damage: 10, aim: 'head', from: .8, speed: 7, drives: 1.1 },
    uppercut: { leg: false, front: true, steps: 0.3, path: 'rising', times: [.12, .1, .08, .26], push: 74, lifts: .75, damage: 13, aim: 'head', from: .78, speed: 7 },
    kick: { leg: true, front: true, steps: 0.3, path: 'straight', times: [.11, .07, .08, .22], push: 110, lifts: .1, damage: 15, aim: 'belly', from: .74, speed: 7 },
    leap: { leg: true, front: false, steps: 0.3, path: 'straight', leaps: true, times: [.17, .13, .16, .24], push: 116, lifts: .3, damage: 15, aim: 'chest', from: .84, speed: 5 },
    flip: { leg: true, front: true, path: 'straight', flips: true, times: [.385, .2, .05, .505], push: 120, lifts: .9, damage: 19, aim: 'head', from: .7, speed: 6 },
    low: { leg: true, front: false, steps: 0.2, path: 'straight', times: [.075, .07, .05, .17], push: 60, lifts: 0, damage: 9, aim: 'shin', from: .9, speed: 6 },
    high: { leg: true, front: false, steps: 0.3, path: 'straight', times: [.12, .09, .07, .22], push: 88, lifts: .25, damage: 14, aim: 'head', from: .74, speed: 6 },
    sweep: { leg: true, front: false, path: 'straight', sweeps: true, times: [.12, .1, .09, .24], push: 70, lifts: 0, damage: 10, aim: 'shin', from: .72, speed: 5 },
    fly: { leg: true, front: false, path: 'straight', times: [.07, .09, .42, .16], push: 120, lifts: .1, damage: 17, aim: 'chest', from: .8, speed: 4 },
    rise: { leg: false, front: true, path: 'rising', leaps: true, times: [.12, .13, .2, .26], push: 100, lifts: 1.2, damage: 17, aim: 'head', from: .56, speed: 5 },
    mid: { leg: true, front: false, same: true, steps: .2, path: 'straight', times: [.07, .07, .05, .18], push: 84, lifts: 0, damage: 11, aim: 'belly', from: .76, speed: 6 },
    chin: { leg: true, front: true, steps: .3, path: 'straight', times: [.15, .09, .1, .3], push: 135, lifts: .3, damage: 21, aim: 'head', from: .78, speed: 6, drives: 1.15, hurls: { x: 10, y: 5 } },
    rocket: { leg: false, front: true, steps: .16, path: 'rising', times: [.14, .1, .1, .32], push: 120, lifts: 1, damage: 19, aim: 'head', from: .78, speed: 7, hurls: { x: 4.5, y: 5.6 } },
    ram: { leg: true, front: false, steps: .35, path: 'straight', times: [.17, .1, .11, .25], push: 145, lifts: .1, damage: 20, aim: 'chest', from: .8, speed: 7, drives: .7 },
    knee: { leg: true, front: false, path: 'straight', knee: true, times: [.13, .1, .09, .2], push: 74, lifts: .3, damage: 12, aim: 'belly', from: .56, speed: 2.6, drives: .3 },
    crown: { leg: true, front: false, steps: 0.3, path: 'straight', times: [.22, .09, .1, .3], push: 135, lifts: .3, damage: 21, aim: 'head', from: .8, speed: 6, drives: 1.15, hurls: { x: 11, y: 4.6 } },
    soar: { leg: true, front: false, steps: .25, path: 'straight', steep: true, times: [.13, .09, .1, .26], push: 125, lifts: 1.2, damage: 18, aim: 'head', from: .6, speed: 6, drives: .5, hurls: { x: 2.4, y: 5.3 } },
    throw: { leg: false, front: true, path: 'straight', grabs: true, both: true, times: [.12, .1, 1, .42], push: 30, lifts: 0, damage: 12, aim: 'chest', from: .66, speed: 4 },
    haymaker: { leg: false, front: false, steps: .4, path: 'straight', times: [.2, .11, .13, .42], push: 60, lifts: .1, damage: 10, aim: 'head', from: .86, speed: 7, drives: 1.3, charges: { push: 145, damage: 26 } },
    smash: { leg: true, front: false, steps: .4, path: 'straight', times: [.24, .13, .15, .44], push: 112, lifts: .15, damage: 16, aim: 'chest', from: .8, speed: 7, charges: { push: 180, damage: 34 } },
    left: { leg: false, front: true, series: true, steps: .1, path: 'straight', times: [.035, .055, .03, .1], push: 40, lifts: 0, damage: 4, aim: 'head', from: .78, speed: 6, drives: .5 },
    right: { leg: false, front: false, series: true, steps: .1, path: 'straight', times: [.035, .055, .03, .1], push: 52, lifts: 0, damage: 5, aim: 'head', from: .78, speed: 6, drives: .5 },
    upper: { leg: false, front: true, series: true, steps: .1, path: 'rising', times: [.08, .09, .12, .34], push: 150, lifts: 1.2, damage: 16, aim: 'head', from: .76, speed: 7, drives: .5, hurls: { x: 4.5, y: 5.6 } },
    scythe: { leg: true, front: false, series: true, same: true, steps: .1, path: 'straight', times: [.05, .07, .035, .16], push: 70, lifts: 0, damage: 8, aim: 'shin', from: .66, speed: 6, drives: .4 },
    gut: { leg: true, front: false, series: true, same: true, steps: .15, path: 'straight', times: [.06, .07, .05, .2], push: 90, lifts: 0, damage: 12, aim: 'belly', from: .7, speed: 6, drives: .15 },
    somersault: { leg: true, front: true, series: true, path: 'straight', flips: true, times: [.265, .2, .05, .505], push: 170, lifts: .9, damage: 24, aim: 'head', from: .7, speed: 6, hurls: { x: 8, y: 6 } },
    shove: { leg: false, front: true, path: 'straight', times: [.09, .09, .1, .2], push: 70, lifts: 0, damage: 0, aim: 'chest', from: .78, speed: 5, both: true, drives: 1.7 },
  },
  held: { punch: 'haymaker', kick: 'smash' }, series: { punch: ['left', 'right', 'left', 'right', 'upper'], kick: ['scythe', 'gut', 'somersault'], cramped: 'crown', super: ['left', 'right', 'left', 'right', 'left', 'gut', 'somersault'] },
  start: { punch: 'jab', kick: 'kick', shove: 'shove', throw: 'throw', low: { punch: 'body', kick: 'sweep' }, into: { punch: 'hook', kick: 'knee' }, up: { punch: 'rise', kick: 'flip' }, air: { kick: 'fly' } },
  combos: [
    combo('The storm', 'PPPPPPKKK', 'jab cross again shovel uppercut body low mid chin'),
    combo('Four and three', 'PPPPKKK', 'jab cross again shovel low kick crown'),
    combo('Up and over', 'PPPKPPK', 'jab cross again low liver uppercut crown'),
    combo('From the ground up', 'PPKKPPP', 'jab cross low mid shovel hook rocket'),
    combo('The seesaw', 'PPKPPKK', 'jab cross low hook body kick crown'),
    combo('Left, right, legs', 'PKPPKK', 'jab low cross liver low soar'),
    combo('Quick feet', 'PKKPPP', 'jab low mid cross liver rocket'),
    combo('Door opener', 'KPPPKK', 'kick cross liver shovel low crown'),
    combo('Hand and foot', 'KPKPKK', 'kick cross low liver mid chin'),
    combo('Two and four', 'KKPPPK', 'kick low shovel hook uppercut crown'),
    combo('Rolling thunder', 'KKKPPPK', 'kick low mid cross hook body crown'),
    combo('All legs', 'KKKKKK', 'kick low mid high leap crown'),
    combo('Clinch', '>KKKPPK', 'knee knee knee hook uppercut crown'),
    combo('Inside fighter', '>PPPKKK', 'hook shovel uppercut low mid chin'),
    combo('Moon kick', 'vPPPKKK', 'body liver cross low mid flip'),
    combo('Body breaker', 'vPPPPPK', 'body liver cross shovel uppercut crown'),
  ],
};
