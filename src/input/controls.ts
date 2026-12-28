import type { Commands } from '../domain/pose';
import { NOTHING, type Held, type Source } from './source';

/** Joins every device into one set of commands, so they can all be used at any time. */
export class Controls {
  /** What was held at the last read, for showing on screen. */
  held: Held = NOTHING;
  constructor(private sources: Source[]) {}

  read(): Commands {
    const was = this.held;
    this.held = this.sources.map(s => s.read()).reduce((a, b) => ({
      move: Math.abs(b.move) > Math.abs(a.move) ? b.move : a.move,
      run: Math.max(a.run, b.run), sprint: Math.max(a.sprint, b.sprint), crouch: a.crouch || b.crouch, jump: a.jump || b.jump, flip: a.flip || b.flip, forth: a.forth || b.forth, back: a.back || b.back,
    }), NOTHING);
    const { move, run, sprint, crouch, jump, flip, forth, back } = this.held;
    return { move, run, sprint, crouch, jump: jump && !was.jump, charge: jump, flip: flip && !was.flip, forth: forth && !was.forth, back: back && !was.back };
  }
}
