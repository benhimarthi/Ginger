/** What can be put on a firearm. Every one is a piece of its own: it goes into one slot, fits some of the guns, and changes how such a gun behaves, whatever else is on it. */
import type { Firearm } from './gun';

export const SLOTS = ['muzzle', 'sight', 'rail', 'grip', 'magazine'] as const;
export type Slot = typeof SLOTS[number];
export interface Attachment {
  name: string; slot: Slot;
  /** In a few words, for him who chooses. */
  says: string;
  /** The names of the firearms it fits. */
  fits: readonly string[];
  /** The gun with it on. */
  on(k: Firearm): Firearm;
}
const longer = (k: Firearm, by: number) => ({ ...k.muzzle, out: k.muzzle.out + by });
export const SILENCER: Attachment = { name: 'Silencer', slot: 'muzzle', says: 'Hardly any sound or flash, a little less force', fits: ['Pistol', 'Carbine', 'AK-47'], on: k => ({ ...k, quiet: true, power: k.power * .88, muzzle: longer(k, .17) }) };
export const BRAKE: Attachment = { name: 'Muzzle brake', slot: 'muzzle', says: 'Kicks a third less', fits: ['Pistol', 'Carbine', 'AK-47'], on: k => ({ ...k, kick: k.kick * .66, muzzle: longer(k, .07) }) };
export const CHOKE: Attachment = { name: 'Choke', slot: 'muzzle', says: 'Keeps the pellets together, so it hits further away', fits: ['Shotgun'], on: k => ({ ...k, pellets: k.pellets && { ...k.pellets, cone: k.pellets.cone * .5, fades: k.pellets.fades * 1.6 }, muzzle: longer(k, .06) }) };
export const LASER: Attachment = { name: 'Laser', slot: 'rail', says: 'A red dot where the shot will go', fits: ['Pistol', 'Shotgun', 'AK-47'], on: k => ({ ...k, laser: true }) };
export const SCOPE: Attachment = { name: 'Scope', slot: 'sight', says: 'The picture opens up to what he aims at, 24 m far', fits: ['Carbine', 'AK-47'], on: k => ({ ...k, scope: 24, draw: k.draw * 1.1 }) };
export const FOREGRIP: Attachment = { name: 'Front grip', slot: 'grip', says: 'Steadier in his hands', fits: ['AK-47'], on: k => ({ ...k, spread: k.spread * .6, kick: k.kick * .85, fore: { out: .235, down: .045 } }) };
export const BIG: Attachment = { name: 'Big magazine', slot: 'magazine', says: 'Half as many rounds again, slower to change', fits: ['Pistol', 'AK-47'], on: k => ({ ...k, rounds: Math.round(k.rounds * 1.5), big: true, loads: [k.loads[0] * 1.2, k.loads[1] * 1.2] }) };
export const ATTACHMENTS: readonly Attachment[] = [SILENCER, BRAKE, CHOKE, SCOPE, LASER, FOREGRIP, BIG];
/** All that fit this one, by slot. */
export const fitting = (name: string) => SLOTS.map(slot => ({ slot, list: ATTACHMENTS.filter(a => a.slot === slot && a.fits.includes(name)) })).filter(q => q.list.length);
export const fitted = (base: Firearm, on: readonly Attachment[]) => on.reduce((k, a) => a.on(k), base);
