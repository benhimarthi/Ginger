import { ABOVE, railOf, RUNG, type LadderSpec } from '../domain/ladder';
import { COLOR } from './palette';
import { span, type Shapes } from './shapes';

/** Ladders, turned a little towards the viewer: two rails with the rungs between them. */
export function drawLadders(S: Shapes, ladders: readonly LadderSpec[]) {
  const HALF = .085;
  for (const l of ladders) {
    const x = railOf(l), end = l.top + ABOVE;
    for (let y = l.floor + RUNG; y < end - .05; y += RUNG) span(S.box(COLOR.rope, 4.6), { x: x - HALF, y }, { x: x + HALF, y }, .035);
    for (const s of [-1, 1]) span(S.box(COLOR.rope, 4.5), { x: x + s * HALF, y: l.floor }, { x: x + s * HALF, y: end }, .04);
  }
}
