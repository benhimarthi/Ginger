/** Pushed so far it counts, and let back so far it is over; the second push has to come so soon after the first, s. */
const ON = .6, OFF = .4, SOON = .38;

/** How far the stick points up, for a `Flick`. Pushed sideways it is neither a push up nor the end of one. `up`: y upwards. */
export const upward = (x: number, up: number) => up > Math.abs(x) * 1.2 ? up : Math.min(up, .5);

/** Two quick pushes of the stick the same way, one right after the other. */
export class Flick {
  private way = 0; private last = 0; private at = -9;
  /** `move`: -1 to 1, `now` in seconds, once a frame. Gives the way it was flicked, only in that moment, or 0. */
  read(move: number, now: number): -1 | 0 | 1 {
    const was = this.way; if (Math.abs(move) >= ON) this.way = Math.sign(move); else if (Math.abs(move) < OFF) this.way = 0;
    if (!this.way || this.way === was) return 0; // nothing new
    const twice = this.way === this.last && now - this.at < SOON; this.last = twice ? 0 : this.way; this.at = now;
    return twice ? this.way as 1 | -1 : 0;
  }
}
