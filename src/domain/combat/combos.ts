/** The combinations: six to nine moves, each with a last one that is meant to hurt. Which way of fighting knows which of them is written down there; here is only how they are read. */
import type { How, Press } from './style';

/** One of them. `keys`: P punch, K kick, with > towards him, v down or ^ up before it, in the order they are pressed; `moves`: what comes of each. */
export interface Combo { name: string; keys: string; moves: readonly string[] }
export const keysOf = (c: Combo) => c.keys.match(/[>v^]?[PK]/g) ?? [];
/** Written down shortly: `combo('One, two', 'PPK', 'jab cross low')`. */
export const combo = (name: string, keys: string, moves: string): Combo => ({ name, keys, moves: moves.split(' ') });

/** The same button all the way: what it turns into at arm's length, for the list. */
export const ALONE: readonly Combo[] = [combo('Only Punch', 'PPPPPPPPP', 'jab cross high hook kick uppercut low mid chin'), combo('Only Kick', 'KKKKKK', 'kick low high ram leap crown')];

const begins = (c: Combo, chain: readonly string[]) => c.moves.length > chain.length && chain.every((m, i) => c.moves[i] === m);
/** Where that button leads after these moves, or null. The direction only matters where there is a choice: whoever just presses the button gets on as well. */
export function leads(combos: readonly Combo[], chain: readonly string[], press: Press, how: How = {}): string | null {
  if (!chain.length || press !== 'punch' && press !== 'kick') return null; const b = press === 'punch' ? 'P' : 'K', on = combos.filter(c => begins(c, chain)).map(c => ({ key: keysOf(c)[chain.length], move: c.moves[chain.length] })).filter(q => q.key.at(-1) === b);
  const at = (d: string) => on.find(q => q.key === d + b)?.move; return (how.low && at('v') || how.up && at('^') || how.into && at('>')) || at('') || on[0]?.move || null;
}
/** The one that has just been done from the first move to the last, or null. */
export const done = (combos: readonly Combo[], chain: readonly string[]) => combos.find(c => c.moves.length === chain.length && c.moves.every((m, i) => chain[i] === m)) ?? null;
