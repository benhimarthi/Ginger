/** Where he puts things on his guns: choose a gun, see it, and choose one thing for every slot. */
import { fitting, type Attachment, type Slot } from '../../domain/body/attachments';
import type { Firearm, Gun } from '../../domain/body/gun';
import { pictureOf } from '../../render/gun-looks';

const NAMES: Record<Slot, string> = { muzzle: 'Muzzle', sight: 'Sight', rail: 'Side rail', grip: 'Front', magazine: 'Magazine' };
/** What to tell about a gun: how much of it, and what is as much as it gets. */
const TELLS: [string, (k: Firearm) => number, number][] = [
  ['Force', k => k.power * (k.pellets?.count ?? 1), 4.2], ['Accuracy', k => 1 / (k.spread * (k.pellets ? 1 + k.pellets.cone * 14 : 1)), 4], ['Kick', k => k.kick, 1.9], ['Rounds', k => k.rounds, 45],
];
export class Workshop {
  private guns: readonly Gun[] = []; private at: Gun | null = null;
  constructor(private box: HTMLElement, private put: (g: Gun, a: Attachment) => void) {
    box.addEventListener('click', e => {
      const b = (e.target as Element).closest('button'); if (!b || !this.at) return; const { gun, slot, part } = b.dataset;
      if (gun !== undefined) this.at = this.guns[+gun]; else { const a = fitting(this.at.base.name).find(q => q.slot === slot)?.list.find(q => q.name === part), now = this.at.on.find(q => q.slot === slot); if (a ? a !== now : now) this.put(this.at, (a ?? now)!); }
      this.draw(b.id);
    });
  }
  show(guns: readonly Gun[], at: Gun) { this.guns = guns; this.at = at; this.draw(); }
  private draw(focus?: string) {
    const g = this.at!, { kind: k, base } = g, slots = fitting(base.name);
    this.box.innerHTML = `<div class="which" role="group" aria-label="Gun">${this.guns.map((q, i) => `<button id="w-${i}" data-gun="${i}" aria-pressed="${q === g}">${q.base.name}</button>`).join('')}</div><div class="two"><section>${pictureOf(k, g.on)}<dl>${TELLS.map(([name, of, most]) => { const now = of(k), was = of(base), d = Math.round((now / was - 1) * 100); return `<dt>${name}</dt><dd><i><b class="bar" style="width:${Math.min(100, now / most * 100)}%"></b></i></dd><dd>${name === 'Rounds' ? now : ''}${d ? ` ${d > 0 ? '+' : '−'}${Math.abs(d)}%` : ''}</dd>`; }).join('')}</dl></section><section>${slots.length ? slots.map(({ slot, list }) => { const on = g.on.find(a => a.slot === slot); return `<div class="slot"><h2>${NAMES[slot]}</h2><div role="group" aria-label="${NAMES[slot]}"><button id="p-${slot}" data-slot="${slot}" aria-pressed="${!on}">None</button>${list.map((a, i) => `<button id="p-${slot}-${i}" data-slot="${slot}" data-part="${a.name}" aria-pressed="${a === on}">${a.name}</button>`).join('')}</div>${on ? `<p>${on.says}.</p>` : ''}</div>`; }).join('') : '<p>Nothing fits on this one yet.</p>'}</section></div>`;
    if (focus) document.getElementById(focus)?.focus();
  }
}
