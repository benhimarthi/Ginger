/** A way of fighting: its moves, and how one leads to the next. Bare hands are one; a sword or a spear would be another. */
import type { Cut } from './blades';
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
  both?: boolean; /** How much more than others it drives him back. */ drives?: number;
}
/** `shove`: the other one is too close. */
/** `throw`: punch and kick together. */
export type Press = 'punch' | 'kick' | 'shove' | 'throw';
/** Which move a button gives; `low` = when he crouches, if that is another one. */
export interface Ways { punch?: string; kick?: string; shove?: string; throw?: string; low?: { punch?: string; kick?: string }; /** Close to him and pressing on towards him. */ into?: { punch?: string; kick?: string }; /** With the stick up; and off the ground. */ up?: { punch?: string; kick?: string }; air?: { punch?: string; kick?: string } }
export interface How { low?: boolean; into?: boolean; up?: boolean; air?: boolean }
export interface Style {
  name: string; moves: Readonly<Record<string, Blow>>;
  /** Out of nothing. */
  start: Ways;
  /** After each move: the combinations. Where a button leads nowhere it starts afresh. */
  links: Readonly<Record<string, Ways>>;
  /** What a button gives that is held; and with all his strength in it, one after the other. `cramped`: instead of a last one that needs room behind him. */
  held?: { punch: string; kick: string }; series?: { punch: readonly string[]; kick: readonly string[]; cramped: string; /** The super move. */ super: readonly string[] };
}
export function follow(s: Style, after: string | null, press: Press, how: How = {}): string {
  const plain = press === 'punch' || press === 'kick' ? press : null, of = (w: Ways | undefined) => (plain && (how.low && w?.low?.[plain] || how.up && w?.up?.[plain] || how.into && w?.into?.[plain])) || w?.[press];
  if (how.air && plain && s.start.air?.[plain]) return s.start.air[plain]!;
  return of(after ? s.links[after] : undefined) ?? of(s.start) ?? Object.keys(s.moves)[0];
}

export const FISTS: Style = {
  name: 'Fists',
  moves: {
    jab: { leg: false, front: true, steps: 0.16, path: 'straight', times: [.04, .07, .05, .14], push: 26, lifts: 0, damage: 5, aim: 'head', from: .84, speed: 6, drives: 1.8 },
    cross: { leg: false, front: false, steps: 0.22, path: 'straight', times: [.07, .08, .06, .19], push: 48, lifts: .05, damage: 8, aim: 'head', from: .86, speed: 7, drives: 1.3 },
    body: { leg: false, front: false, steps: 0.18, path: 'straight', times: [.07, .08, .06, .18], push: 44, lifts: 0, damage: 8, aim: 'belly', from: .82, speed: 7 },
    hook: { leg: false, front: true, steps: 0.16, path: 'round', times: [.09, .085, .07, .2], push: 60, lifts: 0, damage: 10, aim: 'head', from: .8, speed: 7, drives: 1.1 },
    uppercut: { leg: false, front: true, steps: 0.16, path: 'rising', times: [.12, .1, .08, .26], push: 74, lifts: .75, damage: 13, aim: 'head', from: .78, speed: 7 },
    kick: { leg: true, front: true, steps: 0.3, path: 'straight', times: [.11, .07, .08, .22], push: 110, lifts: .1, damage: 15, aim: 'belly', from: .74, speed: 7 },
    leap: { leg: true, front: false, steps: 0.3, path: 'straight', leaps: true, times: [.17, .13, .16, .24], push: 116, lifts: .3, damage: 15, aim: 'chest', from: .84, speed: 5 },
    flip: { leg: true, front: true, path: 'straight', flips: true, times: [.385, .2, .05, .505], push: 120, lifts: .9, damage: 19, aim: 'head', from: .7, speed: 6 },
    low: { leg: true, front: false, steps: 0.2, path: 'straight', times: [.075, .07, .05, .17], push: 60, lifts: 0, damage: 9, aim: 'shin', from: .9, speed: 6 },
    high: { leg: true, front: false, steps: 0.3, path: 'straight', times: [.12, .09, .07, .22], push: 88, lifts: .25, damage: 14, aim: 'head', from: .74, speed: 6 },
    sweep: { leg: true, front: false, path: 'straight', sweeps: true, times: [.12, .1, .09, .24], push: 70, lifts: 0, damage: 10, aim: 'shin', from: .72, speed: 5 },
    fly: { leg: true, front: false, path: 'straight', times: [.07, .09, .42, .16], push: 120, lifts: .1, damage: 17, aim: 'chest', from: .8, speed: 4 },
    rise: { leg: false, front: true, path: 'rising', leaps: true, times: [.12, .13, .2, .26], push: 100, lifts: 1.2, damage: 17, aim: 'head', from: .56, speed: 5 },
    knee: { leg: true, front: false, path: 'straight', knee: true, times: [.13, .1, .09, .2], push: 74, lifts: .3, damage: 12, aim: 'belly', from: .56, speed: 2.6, drives: .3 },
    crown: { leg: true, front: false, steps: 0.3, path: 'straight', times: [.22, .09, .1, .3], push: 135, lifts: .3, damage: 21, aim: 'head', from: .8, speed: 6, drives: 1.15, hurls: { x: 11, y: 4.6 } },
    soar: { leg: true, front: false, steps: .25, path: 'straight', steep: true, times: [.13, .09, .1, .26], push: 125, lifts: 1.2, damage: 16, aim: 'head', from: .6, speed: 6, drives: .5, hurls: { x: 2.4, y: 5.3 } },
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
  links: {
    jab: { punch: 'cross', kick: 'low', low: { punch: 'body' }, into: { kick: 'knee' } },
    cross: { punch: 'hook', kick: 'high', low: { punch: 'body', kick: 'sweep' }, into: { kick: 'knee' } },
    hook: { punch: 'uppercut', kick: 'high', low: { punch: 'body', kick: 'sweep' }, into: { kick: 'knee' } },
    kick: { punch: 'cross', kick: 'leap', low: { kick: 'sweep' } },
    leap: { punch: 'cross', kick: 'crown', low: { kick: 'sweep' } },
    knee: { punch: 'uppercut', kick: 'knee' },
    body: { punch: 'uppercut', kick: 'kick', low: { punch: 'rise', kick: 'sweep' }, into: { kick: 'knee' } },
    low: { punch: 'cross', kick: 'soar', low: { punch: 'body' } },
    sweep: { punch: 'rise', kick: 'soar', low: { punch: 'body', kick: 'soar' } },
  },
};
