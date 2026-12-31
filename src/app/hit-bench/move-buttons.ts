import type { Held, Source } from '../../input/source';
import { $ } from '../shared/dom';

/** The bench's buttons: hold Left / Right, switch Run / Crouch on and off, hold Jump to charge it. */
export class MoveButtons implements Source {
  private held = { left: false, right: false, jump: false };
  /** A press shorter than a frame still counts. */
  private toggled = { run: false, crouch: false };
  private tapped = false;
  constructor() {
    for (const k of ['left', 'right', 'jump'] as const) {
      const b = $(`b-${k}`), set = (on: boolean) => { this.held[k] = on; if (on && k === 'jump') this.tapped = true; b.classList.toggle('on', on); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(true); });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) b.addEventListener(end, () => set(false));
      b.addEventListener('contextmenu', e => e.preventDefault());
      b.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') set(true); });
    }
    for (const k of ['run', 'crouch'] as const) $(`b-${k}`).addEventListener('click', () => {
      this.toggled[k] = !this.toggled[k]; $(`b-${k}`).setAttribute('aria-pressed', String(this.toggled[k]));
    });
  }
  read(): Held {
    const { left, right } = this.held, jump = this.held.jump || this.tapped;
    this.tapped = false;
    return { move: +right - +left, run: +this.toggled.run, sprint: 0, crouch: this.toggled.crouch, duck: false, jump, flip: false, up: false, forth: false, back: false, hook: false, parry: false, burst: false, gun: false, aims: false, pull: false, swap: false, stow: false, blade: false, nade: false, hurl: false, aim: null };
  }
}
