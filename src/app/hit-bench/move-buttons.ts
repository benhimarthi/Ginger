import type { Held, Source } from '../../input/source';
import { $ } from '../shared/dom';

/** The bench's buttons: hold Left / Right, switch Run / Crouch on and off, press Jump. */
export class MoveButtons implements Source {
  private held = { left: false, right: false };
  private toggled = { run: false, crouch: false };
  private jump = false;
  constructor() {
    for (const k of ['left', 'right'] as const) {
      const b = $(`b-${k}`), set = (on: boolean) => { this.held[k] = on; b.classList.toggle('on', on); };
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(true); });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) b.addEventListener(end, () => set(false));
      b.addEventListener('contextmenu', e => e.preventDefault());
      b.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') set(true); });
    }
    for (const k of ['run', 'crouch'] as const) $(`b-${k}`).addEventListener('click', () => {
      this.toggled[k] = !this.toggled[k]; $(`b-${k}`).setAttribute('aria-pressed', String(this.toggled[k]));
    });
    $('b-jump').addEventListener('click', () => { this.jump = true; });
  }
  read(): Held {
    const { left, right } = this.held, jump = this.jump;
    this.jump = false;
    return { move: +right - +left, run: +this.toggled.run, sprint: 0, crouch: this.toggled.crouch, jump };
  }
}
