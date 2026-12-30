/** The little films in the list of combinations: those one can see at the moment play, one after the other they are worked out. */
import type { Blade } from '../../domain/combat/blades';
import type { Combo } from '../../domain/combat/combos';
import { drawClip } from '../../render/clip-view';
import { Demo, RATE } from './demo';

/** Milliseconds of every frame for working out the next one. */
const SHARE = 14;
/** So many below the last one in sight are got ready as well. */
const AHEAD = 4;
interface Clip { canvas: HTMLCanvasElement; combo: Combo; blade: Blade | null; demo: Demo | null; began: number; shown: boolean; steps: HTMLElement[]; at: number }

export class Clips {
  private all: Clip[] = [];
  /** `steps`: one mark for every move, lit as it is played. */
  add(canvas: HTMLCanvasElement, combo: Combo, blade: Blade | null, steps: HTMLElement[]) { this.all.push({ canvas, combo, blade, steps, demo: null, began: 0, shown: false, at: -1 }); }
  /** Once a frame while the menu is open; `now` in milliseconds. */
  play(now: number) {
    const open = !!this.all[0]?.canvas.closest('details')?.open; for (const c of this.all) { const r = c.canvas.getBoundingClientRect(), shown = open /* folded away they still have a size */ && r.height > 0 && r.bottom > 0 && r.top < innerHeight; if (shown && !c.shown) c.began = 0; c.shown = shown; } // from the beginning whenever it comes into view
    const seen = this.all.filter(c => c.shown), last = this.all.indexOf(seen[seen.length - 1]), next = seen.find(c => !c.demo?.done) ?? (seen.length ? this.all.slice(last + 1, last + 1 + AHEAD).find(c => !c.demo?.done) : undefined); if (next) (next.demo ??= new Demo(next.combo, next.blade)).work(SHARE);
    for (const c of seen) {
      const { demo } = c; if (!demo?.stills.length) continue; if (!c.began && demo.done) c.began = now;
      const n = c.began ? Math.floor((now - c.began) / 1000 * RATE) % demo.stills.length : 0, sharp = Math.min(2, devicePixelRatio || 1), w = Math.round(c.canvas.clientWidth * sharp), h = Math.round(c.canvas.clientHeight * sharp); if (!w) continue;
      if (c.canvas.width !== w || c.canvas.height !== h) { c.canvas.width = w; c.canvas.height = h; } const still = demo.stills[n]; drawClip(c.canvas, demo.ground, still); c.canvas.dataset.on = c.began ? '1' : '';
      if (c.at !== still.nth) { c.at = still.nth; c.steps.forEach((s, i) => s.classList.toggle('on', i < still.nth)); }
    }
  }
}
