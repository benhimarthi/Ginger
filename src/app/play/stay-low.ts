/** Makes the crouch button a switch: one press and he stays down, the next lets him up; held, he goes down on all fours to crawl until the next press. Pulling the stick down still crouches only for as long as it is held. */
import type { Body } from '../../domain/body/body';
import type { Commands } from '../../domain/pose';

/** Seconds. */
const HOLD = .4;

export class StayLow {
  /** Staying down by itself. */
  low = false;
  /** Down on all fours. */
  flat = false;
  /** Seconds the button has been held; and it was pressed to get up, which happens when it is let go. */
  private held = 0; private leaving = false;
  /** Frames in which a roll still counts as what the last press asked for. */
  private asked = 0;
  private pressed = false; private spent = false; private body: Body | null = null;

  /** `button` is held right now; `want` has crouch set by it or by the stick, and says whether to crouch afterwards. */
  apply(want: Commands, button: boolean, body: Body, up: boolean, dt = 1 / 60) {
    const press = button && !this.pressed, stick = want.crouch && !button; this.pressed = button;
    if (!button) this.spent = false;
    // On a ladder, a rope or a climb, and knocked over, the button is what it always was.
    const free = up && body === this.body && !body.riding && !body.climbing && !body.hanging && !body.wallRunning && !body.clinging && !body.swimming && !body.crawling && !body.missing[0] && !body.missing[1]; this.body = body;
    this.held = button ? this.held + dt : 0;
    if (!free) this.low = this.flat = this.leaving = false;
    else if (press && this.flat) { this.low = this.flat = false; this.spent = true; }
    else if (press && this.low) this.leaving = true;
    else if (press) { this.low = true; this.asked = this.low && !body.rolling && !body.tumbling ? 12 : 0; }
    // Pressed at a run it was meant as a roll: he comes out of it on his feet, unless the button is still held.
    if (this.asked && this.asked-- && (body.rolling || body.tumbling)) { this.low = false; this.asked = 0; }
    if (this.leaving && !button) this.low = this.leaving = false;
    if (this.low && this.held > HOLD) { this.flat = true; this.leaving = false; }
    // Anything that needs him on his feet gets him up.
    if (this.low && !press && (want.jump || want.flip || want.forth || want.back || want.hook || body.breaking)) { this.low = this.flat = this.leaving = false; this.spent = button; }
    want.crouch = this.low || stick || button && !this.spent; want.crawl = this.flat;
  }
}
