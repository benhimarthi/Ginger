import type { Vec } from '../../domain/math';
import type { Ground } from '../../domain/terrain';
import type { Shapes } from '../../render/shapes';

/** The part of the world on screen: follows the character and converts pointer positions. */
export class ViewWindow {
  private x: number; private y = 0; private w = 4; private h = 3;
  constructor(private canvas: HTMLCanvasElement, private shapes: Shapes, private ground: Ground, x: number) {
    this.x = x;
    new ResizeObserver(() => this.fit()).observe(canvas);
    this.fit();
    this.y = this.h / 2 - .45;
  }
  private fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.shapes.engine.resize();
    this.h = Math.max(3.2, 2.6 * h / w); this.w = this.h * w / h;
  }
  /** While something is dragged the view waits, so it does not run away from the pointer. */
  follow(x: number, dragging: boolean, dt: number) {
    const k = 1 - Math.exp(-dt * 4), dx = x - this.x, slack = dragging ? this.w * .32 : 0;
    if (Math.abs(dx) > slack) this.x += (dx - Math.sign(dx) * slack) * k;
    this.y += (this.ground(x) * .8 + this.h / 2 - .45 - this.y) * k * .6;
    this.shapes.look(this.x, this.y, this.w, this.h);
  }
  toWorld(clientX: number, clientY: number): Vec {
    const r = this.canvas.getBoundingClientRect();
    return { x: this.x + ((clientX - r.left) / r.width - .5) * this.w, y: this.y - ((clientY - r.top) / r.height - .5) * this.h };
  }
  /** Screen pixels to metres. */
  metres(px: number) { return px * this.h / this.canvas.clientHeight; }
}
