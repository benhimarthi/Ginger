/** All combinations, for whoever wants to learn them: name, buttons, and what comes of them. */
import { BLADES } from '../../domain/combat/blades';
import { ALONE, keysOf, type Combo } from '../../domain/combat/combos';
import { FISTS } from '../../domain/combat/style';
import { Clips } from './clips';

const TO: Record<string, string> = { '>': 'towards him + ', v: 'down + ', '^': 'up + ' };
/** What the punch button is called with that in his hand. */
export const STRIKE = { Sword: 'Slash', Spear: 'Thrust', Knife: 'Stab' } as const;
/** `PPKKK` as somebody would say it: Punch ×2, Kick ×3. */
export function spoken(c: Combo, strike = 'Punch'): string {
  const out: { key: string; n: number }[] = []; for (const k of keysOf(c)) { const last = out.at(-1); if (last?.key === k) last.n++; else out.push({ key: k, n: 1 }); }
  const text = out.map(({ key, n }) => `${TO[key[0]] ?? ''}${key.endsWith('P') ? strike : 'Kick'}${n > 1 ? ` ×${n}` : ''}`).join(', '); return text[0].toUpperCase() + text.slice(1);
}
export function listCombos(into: HTMLElement, called: Record<string, string>) {
  const el = (tag: string, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };
  const clips = new Clips();
  for (const [title, blade, combos] of [['One button', null, ALONE], ['Bare hands', null, FISTS.combos], ...BLADES.map(b => [b.name, b, b.style.combos] as const)] as const) {
    into.append(el('h3', title)); const list = el('ul');
    for (const c of combos) { const li = el('li'), keys = el('span', spoken(c, blade ? STRIKE[blade.name] : 'Punch')); keys.className = 'keyed'; const film = document.createElement('canvas'), said = el('small'), steps = c.moves.map(m => el('span', called[m] ?? m)); film.setAttribute('role', 'img'); film.setAttribute('aria-label', `${c.name}, as it looks`);
      steps.forEach((s, i) => said.append(i ? ', ' : '', s)); li.append(el('b', c.name), keys, film, said); list.append(li); clips.add(film, c, blade, steps); } into.append(list);
  }
  return clips;
}
