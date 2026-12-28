export type Tool = 'punch' | 'throw' | 'drag';
const TOOLS: Tool[] = ['punch', 'throw', 'drag'];
const HOW: Record<Tool, string> = {
  punch: 'Click a body part to punch it, or press on it and pull to choose the direction.',
  throw: 'Click where the ball should hit. It flies in from that side of the body.',
  drag: 'Drag any red handle. When the body is down, you can drag it around.',
};
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const num = (id: string) => +$<HTMLInputElement>(id).value;
const checked = (id: string) => $<HTMLInputElement>(id).checked;

/** The controls under the scene. Reads the page; knows nothing about the simulation. */
export class Panel {
  tool: Tool = 'punch';
  onChange = () => {};
  onReset = () => {};
  onLimp = () => {};
  onRelease = () => {};

  constructor() {
    document.querySelectorAll('input').forEach(i => i.addEventListener('input', () => this.changed()));
    for (const t of TOOLS) $(`t-${t}`).addEventListener('click', () => {
      this.tool = t;
      for (const o of TOOLS) $(`t-${o}`).setAttribute('aria-pressed', String(o === t));
      $('how').textContent = HOW[t];
    });
    $('b-limp').addEventListener('click', () => this.onLimp());
    $('keep').addEventListener('change', () => { if (!this.keep) this.onRelease(); });
    $('b-reset').addEventListener('click', () => {
      document.querySelectorAll<HTMLInputElement>('input[type=range]').forEach(i => { i.value = i.defaultValue; });
      this.onReset(); this.changed();
    });
  }
  get weight() { return num('heavy'); }
  get walkSpeed() { return num('walk'); }
  get force() { return num('force'); }
  get timeScale() { return num('time') / 100; }
  get keep() { return checked('keep'); }
  get colliders() { return checked('colliders'); }
  get bones() { return checked('bones'); }
  get randomHits() { return checked('random'); }

  changed() {
    $('o-heavy').textContent = this.weight.toFixed(1) + '×';
    $('o-walk').textContent = this.walkSpeed.toFixed(2) + ' m/s';
    $('o-force').textContent = this.force + ' N·s';
    $('o-time').textContent = num('time') + ' %';
    this.onChange();
  }
  say(line: string) { if ($('state').textContent !== line) $('state').textContent = line; }
}
