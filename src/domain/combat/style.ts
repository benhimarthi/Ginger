/** A way of fighting: its moves, and how one leads to the next. Bare hands are one; a sword or a spear would be another. */
export interface Blow {
  leg: boolean; /** With the hand or the foot in front. */ front: boolean;
  /** Straight at it, or up from below. */
  path: 'straight' | 'rising';
  /** Seconds to draw it back, to land it, that it stays, and to take it back. */
  times: readonly [number, number, number, number];
  /** N·s, how much of that goes upwards, and what it costs whoever is hit. */
  push: number; lifts: number; damage: number;
  aim: 'head' | 'chest' | 'belly' | 'shin';
  /** From how far away it lands, m between the two, and how fast fist or foot should be by then, m/s. */
  from: number; speed: number;
  /** With both hands. */
  both?: boolean; /** How much more than others it drives him back. */ drives?: number;
}
/** `shove`: the other one is too close. */
export type Press = 'punch' | 'kick' | 'shove';
/** Which move a button gives; `low` = when he crouches, if that is another one. */
export interface Ways { punch?: string; kick?: string; shove?: string; low?: { punch?: string; kick?: string } }
export interface Style {
  name: string; moves: Readonly<Record<string, Blow>>;
  /** Out of nothing. */
  start: Ways;
  /** After each move: the combinations. Where a button leads nowhere it starts afresh. */
  links: Readonly<Record<string, Ways>>;
}
export function follow(s: Style, after: string | null, press: Press, low: boolean): string {
  const of = (w: Ways | undefined) => (low && press !== 'shove' && w?.low?.[press]) || w?.[press];
  return of(after ? s.links[after] : undefined) ?? of(s.start) ?? Object.keys(s.moves)[0];
}

export const FISTS: Style = {
  name: 'Fists',
  moves: {
    jab: { leg: false, front: true, path: 'straight', times: [.04, .07, .05, .14], push: 26, lifts: 0, damage: 5, aim: 'head', from: .84, speed: 6, drives: 1.8 },
    cross: { leg: false, front: false, path: 'straight', times: [.07, .08, .06, .19], push: 48, lifts: .05, damage: 8, aim: 'head', from: .86, speed: 7, drives: 1.3 },
    body: { leg: false, front: false, path: 'straight', times: [.07, .08, .06, .18], push: 44, lifts: 0, damage: 8, aim: 'belly', from: .82, speed: 7 },
    uppercut: { leg: false, front: true, path: 'rising', times: [.12, .1, .08, .26], push: 74, lifts: .75, damage: 13, aim: 'head', from: .78, speed: 7 },
    kick: { leg: true, front: false, path: 'straight', times: [.1, .075, .07, .2], push: 110, lifts: .1, damage: 15, aim: 'belly', from: .95, speed: 7 },
    low: { leg: true, front: false, path: 'straight', times: [.075, .07, .05, .17], push: 60, lifts: 0, damage: 9, aim: 'shin', from: .9, speed: 6 },
    shove: { leg: false, front: true, path: 'straight', times: [.09, .09, .1, .2], push: 70, lifts: 0, damage: 0, aim: 'chest', from: .78, speed: 5, both: true, drives: 1.7 },
  },
  start: { punch: 'jab', kick: 'kick', shove: 'shove', low: { punch: 'body', kick: 'low' } },
  links: {
    jab: { punch: 'cross', kick: 'low', low: { punch: 'body' } },
    cross: { punch: 'uppercut', kick: 'kick', low: { punch: 'body', kick: 'low' } },
    body: { punch: 'uppercut', kick: 'kick', low: { kick: 'low' } },
    low: { punch: 'cross', kick: 'kick', low: { punch: 'body' } },
  },
};
