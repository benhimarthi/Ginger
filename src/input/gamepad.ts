import { crouches, NOTHING, reachesUp, pace, type Held, type Source } from './source';

/** The parts of a browser Gamepad that are used here. */
export interface Pad { id: string; axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }

/** Standard layout: 0 = A / cross, 1 = B / circle, 2 = X / square, 3 = Y / triangle, 4 and 5 = shoulder buttons, 6 and 7 = triggers, 8 = the small one left of the middle, 10 and 11 = left and right stick pressed, 12-15 = D-pad: up, down, left, right, the same four as on the screen. */
export function readPad(p: Pad): Held {
  const on = (i: number) => !!p.buttons[i]?.pressed, x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
  const stick = pace(x);
  const squeezed = (i: number) => on(i) || (p.buttons[i]?.value ?? 0) > .3;
  return {
    move: stick.move,
    run: stick.run,
    sprint: +on(10), crouch: on(13) || crouches(x, y), duck: on(13), jump: false, up: reachesUp(x, y), nade: on(15), flip: false, back: on(4), forth: on(5), hook: on(2), parry: false, hurl: on(12), burst: false, gun: false, aims: squeezed(6), pull: squeezed(7), punch: on(3), kick: on(1), main: on(0), side: on(11), swap: false, stow: on(8), blade: on(14), aim: Math.hypot(p.axes[2] ?? 0, p.axes[3] ?? 0) > .4 ? { x: p.axes[2], y: -p.axes[3] } : null,
  };
}

const SONY = /054c|dualsense|dualshock|playstation/i, NINTENDO = /057e|nintendo|joy-con|pro controller/i;
/** What the buttons are called on this controller. Browsers number them by position, not by letter. */
export function buttonNames(id: string) {
  const cross = { nade: 'D-pad right', crouch: 'D-pad down' };
  if (SONY.test(id)) return { ...cross, main: 'Cross', punch: 'Triangle', hook: 'Square', kick: 'Circle', gun: 'R2', aims: 'L2', side: 'R3', stow: 'Create', sprint: 'L3', back: 'L1', forth: 'R1' };
  if (NINTENDO.test(id)) return { ...cross, main: 'B', punch: 'X', hook: 'Y', kick: 'A', gun: 'ZR', aims: 'ZL', side: 'R stick', stow: 'Minus', sprint: 'L stick', back: 'L', forth: 'R' };
  return { ...cross, main: 'A', punch: 'Y', hook: 'X', kick: 'B', gun: 'RT', aims: 'LT', side: 'RS', stow: 'View', sprint: 'LS', back: 'LB', forth: 'RB' };
}

/** The first connected controller. A browser reveals it only after one of its buttons is pressed. */
export class GamepadSource implements Source {
  status: 'waiting' | 'connected' | 'blocked' = 'waiting';
  id = '';
  /** The controller as it was at the last read. */
  pad: Pad | null = null;
  /** One press of the left stick and he sprints, until it comes to rest or he takes aim. */ private hurries = false; private pressed = false;
  private current = -1;

  read(): Held {
    const pads = this.pads(), busy = pads.find(p => p.buttons.some(b => b.pressed));
    const p = busy ?? pads.find(q => q.index === this.current) ?? pads[0];
    if (this.status !== 'blocked') this.status = p ? 'connected' : 'waiting';
    this.pad = p ?? null; this.id = p?.id ?? ''; this.current = p?.index ?? -1;
    if (!p) return NOTHING; const h = readPad(p); if (h.sprint && !this.pressed) this.hurries = !this.hurries; this.pressed = !!h.sprint; if (!h.move || h.aims) this.hurries = false; h.sprint = +this.hurries; return h;
  }
  private pads(): Gamepad[] {
    const policy = (document as any).permissionsPolicy ?? (document as any).featurePolicy;
    try {
      if (!navigator.getGamepads || policy?.allowsFeature && policy.features?.().includes('gamepad') && !policy.allowsFeature('gamepad')) { this.status = 'blocked'; return []; }
      return [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected);
    } catch { this.status = 'blocked'; return []; } // the page around this one does not allow controllers
  }
}
