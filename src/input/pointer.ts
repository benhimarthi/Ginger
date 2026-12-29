import { NOTHING, type Held, type Source } from './source';

/** While the button of the hook is held, a mouse or a finger on the scene picks the target. */
export class Pointer implements Source {
  private at: { x: number; y: number } | null = null;
  /** `from` turns a place on the screen into the way from the character to it; `choosing`: is that button held? */
  constructor(scene: HTMLElement, private choosing: () => boolean, private from: (x: number, y: number) => Held['aim']) {
    addEventListener('pointermove', e => { if (choosing() && (e.pointerType === 'mouse' || e.target === scene)) this.set(e); });
    scene.addEventListener('pointerdown', e => { if (choosing()) this.set(e); });
  }
  private set(e: PointerEvent) { this.at = { x: e.clientX, y: e.clientY }; }
  read(): Held { if (!this.choosing()) this.at = null; return this.at ? { ...NOTHING, aim: this.from(this.at.x, this.at.y) } : NOTHING; }
}
