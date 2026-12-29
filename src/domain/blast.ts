/** What an explosion does to the character. Numbers only: the body and the physics act on them. */
import type { Vec } from './math';
import type { Ground } from './terrain';

/** Metres at which nothing is felt any more, damage of a full-force blast, and the force anybody can take standing. */
const RANGE = 5, DAMAGE = 110, STAGGER = .2;

/** Force arriving at `body`, 1 = right on top of an ordinary grenade. A wall or hill in between keeps most of it off. */
export function blastForce(ground: Ground, at: Vec, body: Vec, size: number): number {
  const d = Math.hypot(body.x - at.x, body.y - at.y); let hidden = false;
  for (let k = 1; k < 20; k++) hidden ||= ground(at.x + (body.x - at.x) * k / 20) > at.y + .15 + (body.y - at.y) * k / 20;
  return size * Math.max(0, 1 - d / RANGE) * (hidden ? .15 : 1);
}
export interface Outcome { result: 'nothing' | 'stagger' | 'recover' | 'thrown'; damage: number; /** Damage the recovery took off. */ saved: number; /** What it tore off. */ lost?: 'leg' | 'arm' }
/** `mastery` 0 to 1 is how well it controls its movement: the more, the bigger the blast it can ride out, and the less it hurts. */
export function outcome(force: number, mastery: number, able: boolean): Outcome {
  if (force < .05) return { result: 'nothing', damage: 0, saved: 0 };
  const raw = Math.round(DAMAGE * force ** 1.5);
  if (force < STAGGER) return { result: 'stagger', damage: raw, saved: 0 };
  if (!able || force > STAGGER + .75 * mastery) return { result: 'thrown', damage: raw, saved: 0 };
  const saved = Math.round(raw * (.35 + .45 * mastery));
  return { result: 'recover', damage: raw - saved, saved };
}
