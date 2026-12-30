/** A way of fighting: its moves, and how one leads to the next. Bare hands are one; a sword or a spear would be another. */
export interface Blow {
  leg: boolean; /** With the hand or the foot in front. */ front: boolean;
  /** Straight at it, or up from below. */
  path: 'straight' | 'rising';
  /** Seconds to draw it back, to land it, that it stays, and to take it back. */
  times: readonly [number, number, number, number];
  /** N·s, how much of that goes upwards, and what it costs whoever is hit. */
  push: number; lifts: number; damage: number;
  aim: 'head' | 'belly' | 'shin';
  /** From how far away it lands, m between the two, and how fast fist or foot should be by then, m/s. */
  from: number; speed: number;
}
export type Press = 'punch' | 'kick';
/** Which move a button gives; `low` = when he crouches, if that is another one. */
export interface Ways { punch?: string; kick?: string; low?: { punch?: string; kick?: string } }
export interface Style {
  name: string; moves: Readonly<Record<string, Blow>>;
  /** Out of nothing. */
  start: Ways;
  /** After each move: the combinations. Where a button leads nowhere it starts afresh. */
  links: Readonly<Record<string, Ways>>;
}
export function follow(s: Style, after: string | null, press: Press, low: boolean): string {
  const of = (w: Ways | undefined) => (low && w?.low?.[press]) || w?.[press];
  return of(after ? s.links[after] : undefined) ?? of(s.start) ?? Object.keys(s.moves)[0];
}

export const FISTS: Style = {
  name: 'Fists',
  moves: {
    jab: { leg: false, front: true, path: 'straight', times: [.05, .08, .05, .16], push: 20, lifts: 0, damage: 4, aim: 'head', from: .74, speed: 6 },
    cross: { leg: false, front: false, path: 'straight', times: [.09, .09, .06, .22], push: 38, lifts: .05, damage: 7, aim: 'head', from: .76, speed: 7 },
    body: { leg: false, front: false, path: 'straight', times: [.09, .09, .06, .2], push: 34, lifts: 0, damage: 7, aim: 'belly', from: .72, speed: 7 },
    uppercut: { leg: false, front: true, path: 'rising', times: [.15, .11, .09, .3], push: 62, lifts: .75, damage: 12, aim: 'head', from: .6, speed: 7 },
    kick: { leg: true, front: false, path: 'straight', times: [.17, .11, .08, .32], push: 80, lifts: .1, damage: 11, aim: 'belly', from: .86, speed: 7 },
    low: { leg: true, front: false, path: 'straight', times: [.13, .1, .06, .26], push: 45, lifts: 0, damage: 6, aim: 'shin', from: .82, speed: 6 },
  },
  start: { punch: 'jab', kick: 'kick', low: { punch: 'body', kick: 'low' } },
  links: {
    jab: { punch: 'cross', kick: 'low', low: { punch: 'body' } },
    cross: { punch: 'uppercut', kick: 'kick', low: { punch: 'body', kick: 'low' } },
    body: { punch: 'uppercut', kick: 'kick', low: { kick: 'low' } },
    low: { punch: 'cross', kick: 'kick', low: { punch: 'body' } },
  },
};
