/** A way of fighting: its moves, and how one leads to the next. Bare hands are one; a sword or a spear would be another. */
export interface Blow {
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
  knee?: boolean; spins?: boolean; /** Takes hold of him and throws him over: no guard helps. */ grabs?: boolean;
  /** With both hands. */
  both?: boolean; /** How much more than others it drives him back. */ drives?: number;
}
/** `shove`: the other one is too close. */
/** `throw`: punch and kick together. */
export type Press = 'punch' | 'kick' | 'shove' | 'throw';
/** Which move a button gives; `low` = when he crouches, if that is another one. */
export interface Ways { punch?: string; kick?: string; shove?: string; throw?: string; low?: { punch?: string; kick?: string }; /** Close to him and pressing on towards him. */ into?: { punch?: string; kick?: string } }
export interface Style {
  name: string; moves: Readonly<Record<string, Blow>>;
  /** Out of nothing. */
  start: Ways;
  /** After each move: the combinations. Where a button leads nowhere it starts afresh. */
  links: Readonly<Record<string, Ways>>;
}
export function follow(s: Style, after: string | null, press: Press, low: boolean, into = false): string {
  const plain = press === 'punch' || press === 'kick' ? press : null, of = (w: Ways | undefined) => (plain && (low && w?.low?.[plain] || into && w?.into?.[plain])) || w?.[press];
  return of(after ? s.links[after] : undefined) ?? of(s.start) ?? Object.keys(s.moves)[0];
}

export const FISTS: Style = {
  name: 'Fists',
  moves: {
    jab: { leg: false, front: true, path: 'straight', times: [.04, .07, .05, .14], push: 26, lifts: 0, damage: 5, aim: 'head', from: .84, speed: 6, drives: 1.8 },
    cross: { leg: false, front: false, path: 'straight', times: [.07, .08, .06, .19], push: 48, lifts: .05, damage: 8, aim: 'head', from: .86, speed: 7, drives: 1.3 },
    body: { leg: false, front: false, path: 'straight', times: [.07, .08, .06, .18], push: 44, lifts: 0, damage: 8, aim: 'belly', from: .82, speed: 7 },
    hook: { leg: false, front: true, path: 'round', times: [.09, .085, .07, .2], push: 60, lifts: 0, damage: 10, aim: 'head', from: .8, speed: 7, drives: 1.1 },
    uppercut: { leg: false, front: true, path: 'rising', times: [.12, .1, .08, .26], push: 74, lifts: .75, damage: 13, aim: 'head', from: .78, speed: 7 },
    kick: { leg: true, front: false, path: 'straight', times: [.1, .075, .07, .2], push: 110, lifts: .1, damage: 15, aim: 'belly', from: .9, speed: 7 },
    low: { leg: true, front: false, path: 'straight', times: [.075, .07, .05, .17], push: 60, lifts: 0, damage: 9, aim: 'shin', from: .9, speed: 6 },
    knee: { leg: true, front: false, path: 'straight', knee: true, times: [.11, .09, .1, .2], push: 74, lifts: .3, damage: 12, aim: 'belly', from: .58, speed: 2.6 },
    spin: { leg: true, front: false, path: 'straight', spins: true, times: [.26, .1, .08, .28], push: 135, lifts: .15, damage: 21, aim: 'chest', from: .78, speed: 6, drives: 1.15 },
    throw: { leg: false, front: true, path: 'straight', grabs: true, both: true, times: [.12, .1, .5, .25], push: 30, lifts: 0, damage: 12, aim: 'chest', from: .66, speed: 4 },
    shove: { leg: false, front: true, path: 'straight', times: [.09, .09, .1, .2], push: 70, lifts: 0, damage: 0, aim: 'chest', from: .78, speed: 5, both: true, drives: 1.7 },
  },
  start: { punch: 'jab', kick: 'kick', shove: 'shove', throw: 'throw', low: { punch: 'body', kick: 'low' }, into: { punch: 'hook', kick: 'knee' } },
  links: {
    jab: { punch: 'cross', kick: 'low', low: { punch: 'body' }, into: { kick: 'knee' } },
    cross: { punch: 'hook', kick: 'kick', low: { punch: 'body', kick: 'low' }, into: { kick: 'knee' } },
    hook: { punch: 'uppercut', kick: 'kick', low: { punch: 'body', kick: 'low' }, into: { kick: 'knee' } },
    kick: { punch: 'cross', kick: 'spin', low: { kick: 'low' } },
    knee: { punch: 'uppercut', kick: 'spin' },
    body: { punch: 'uppercut', kick: 'kick', low: { kick: 'low' }, into: { kick: 'knee' } },
    low: { punch: 'cross', kick: 'kick', low: { punch: 'body' } },
  },
};
