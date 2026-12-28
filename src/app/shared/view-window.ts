import type { Vec } from '../../domain/math';
import type { Ground } from '../../domain/terrain';
import type { Shapes } from '../../render/shapes';

/** The part of the world on screen: follows the character and converts pointer positions. */
export class ViewWindow {
  private x: number; private y = 0; private w = 4; private h = 3; private zoom = 1;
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
  /** Go there at once. */
  show(x: number) { this.x = x; this.y = this.ground(x) + this.height / 2 - .45; }
  private get width() { return this.w * this.zoom; }
  private get height() { return this.h * this.zoom; }
  /** While something is dragged the view waits, so it does not run away from the pointer. */
  /** `lift` is how far the character is off the ground, `wide` how much more of the world to show. */
  follow(at: number, dragging: boolean, dt: number, lift = 0, ahead = 0, wide = 0) {
    const x = at + ahead, level = Math.abs(this.ground(x) - this.ground(at)) > 1 ? this.ground(at) : this.ground(x); // not up a wall in front
    const k = 1 - Math.exp(-dt * 4), dx = x - this.x, slack = dragging ? this.width * .32 : 0;
    if (Math.abs(dx) > slack) this.x += (dx - Math.sign(dx) * slack) * k;
    // Step back near a mountain so its shape can be seen.
    const near = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(d => this.ground(x + d)), relief = Math.max(...near) - Math.min(...near);
    this.zoom += (1 + .6 * Math.min(1, Math.max(0, relief - .7) / 2.5) + wide - this.zoom) * k * .35;
    const g = level + Math.max(0, lift - .35), off = g - Math.min(.15, g * .2) + this.height / 2 - .45 - (this.zoom - 1) * .9 - this.y;
    this.y += off * (1 - Math.exp(-dt * (2.4 + 6 * Math.abs(off))));
    this.shapes.look(this.x, this.y, this.width, this.height);
  }
  toWorld(clientX: number, clientY: number): Vec {
    const r = this.canvas.getBoundingClientRect();
    return { x: this.x + ((clientX - r.left) / r.width - .5) * this.width, y: this.y - ((clientY - r.top) / r.height - .5) * this.height };
  }
  /** Screen pixels to metres. */
  metres(px: number) { return px * this.height / this.canvas.clientHeight; }
}
