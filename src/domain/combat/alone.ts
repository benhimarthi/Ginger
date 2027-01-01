/** One button is enough: pressed again and again it goes through a whole combination, and how far away the other one is decides what each move is. */
export type Row = readonly (readonly [/** Nearer than that, m, */ near: number, move: string])[];
const FAR = Infinity;
/** With Punch fists and feet take turns; from too far for a fist even the first one is a kick. After that the combination ends the way it is written down. */
const PUNCH: readonly Row[] = [
  [[1.27, 'jab'], [1.45, 'kick'], [FAR, 'leap']],
  [[1.3, 'cross'], [FAR, 'kick']],
  [[.92, 'knee'], [1.25, 'high'], [FAR, 'leap']],
  [[1.12, 'liver'], [1.25, 'cross'], [FAR, 'kick']],
  [[.84, 'knee'], [1.02, 'kick'], [1.25, 'high'], [FAR, 'leap']],
  [[1.3, 'uppercut'], [FAR, 'high']],
];
/** With Kick nothing but feet and knees, heavier and heavier. */
const KICK: readonly Row[] = [
  [[.7, 'knee'], [1.45, 'kick'], [FAR, 'leap']],
  [[.85, 'knee'], [1.25, 'low'], [FAR, 'kick']],
  [[.75, 'knee'], [FAR, 'high']],
  [[FAR, 'ram']],
  [[FAR, 'leap']],
];
/** What the `n`th press of that button, and of no other, turns into at that distance; null: whatever the combination says. Further away than `reaches` no blow gets there anyway, m. */
export type Alone = (button: 'punch' | 'kick', n: number, gap: number) => string | null;
export const chooses = (punch: readonly Row[], kick: readonly Row[], reaches: number): Alone => (button, n, gap) => gap > reaches && !n ? null : (button === 'punch' ? punch : kick)[n]?.find(([near]) => gap < near)?.[1] ?? null;
export const alone = chooses(PUNCH, KICK, 1.7);
