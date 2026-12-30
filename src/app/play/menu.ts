/** The pause menu: opened with Start on a controller, Esc or P on a keyboard, or its button on the screen. The game stands still behind it. */
import type { Pad } from '../../input/gamepad';

/** What the controller can do in the menu, by button number: the D-pad, A to press, B and Start to leave. */
const UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, PRESS = 0, LEAVE = 1, START = 9;
/** Seconds before a held direction repeats, and between repeats. */
const WAIT = .38, AGAIN = .09;

export class Menu {
  private was = new Set<number>(); private held = 0;
  constructor(private box: HTMLDialogElement, opener: HTMLElement, private changed: (open: boolean) => void, /** Esc, P and Start open it. */ private main = true) {
    opener.addEventListener('click', () => this.show());
    // The dialog hands the focus back to the Menu button, and the next Space, a jump, would press it.
    box.addEventListener('close', () => { (document.activeElement as HTMLElement | null)?.blur(); this.changed(false); });
    box.addEventListener('click', e => { if (e.target === box) this.hide(); }); // beside it
    addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!this.main) return; if (!this.open && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); this.show(); } else if (this.open && e.code === 'KeyP') this.hide();
    });
  }
  get open() { return this.box.open; }
  show() { if (this.open) return; this.box.showModal(); this.box.scrollTop = 0; this.changed(true); }
  hide() { this.box.close(); }

  /** Once per frame, with the controller if there is one. */
  read(pad: Pad | null, dt: number) {
    const now = new Set((pad?.buttons ?? []).flatMap((b, i) => (b.pressed ? [i] : []))), y = pad?.axes[1] ?? 0, x = pad?.axes[0] ?? 0;
    if (Math.abs(y) > .6) now.add(y < 0 ? UP : DOWN); else if (Math.abs(x) > .6) now.add(x < 0 ? LEFT : RIGHT);
    const fresh = (i: number) => now.has(i) && !this.was.has(i), way = [UP, DOWN, LEFT, RIGHT].find(i => now.has(i));
    this.held = way === undefined || !this.was.has(way) ? 0 : this.held + dt;
    const again = this.held > WAIT; if (again) this.held -= AGAIN;
    if (fresh(START)) this.open ? this.hide() : this.main && this.show();
    else if (this.open) {
      if (fresh(LEAVE)) this.hide();
      else if (fresh(PRESS)) (document.activeElement as HTMLElement | null)?.click();
      else if (way !== undefined && (fresh(way) || again)) this.go(way);
    }
    this.was = now;
  }
  /** On a slider left and right change it; everywhere else the next thing in that direction gets the focus, and past the end of a part the next part. */
  private go(way: number) {
    const on = document.activeElement as HTMLElement, across = way === LEFT || way === RIGHT, sign = way === RIGHT || way === DOWN ? 1 : -1;
    if (across && on instanceof HTMLInputElement) { if (sign > 0) on.stepUp(); else on.stepDown(); on.dispatchEvent(new Event('input')); return; }
    const mid = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, a = mid(on), all = [...this.box.querySelectorAll<HTMLElement>('button, input, summary')], part = on.closest('section, header, details');
    let best: HTMLElement | undefined, least = Infinity;
    for (const e of all) {
      const b = mid(e), ahead = (across ? b.x - a.x : b.y - a.y) * sign, aside = Math.abs(across ? b.y - a.y : b.x - a.x);
      if (e === on || e.closest('section, header, details') !== part || ahead < 6 || across && aside > 30) continue;
      const far = ahead + aside * .5; if (far < least) { least = far; best = e; }
    }
    // Out of this part of the menu: on to the next, or back to the one before.
    if (!best && !across) { const from = all.indexOf(on); best = sign > 0 ? all.slice(from).find(e => e.closest('section, header, details') !== part) : all.slice(0, from).reverse().find(e => e.closest('section, header, details') !== part); }
    best?.focus(); best?.scrollIntoView({ block: 'nearest' });
  }
}
