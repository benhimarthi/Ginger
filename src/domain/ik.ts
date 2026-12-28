/** Leg IK: pure maths, no rendering. Angles in radians, y up, metres. */
import { clamp, RAD, wrap, type Facing, type Vec } from './math';

export interface LegConfig {
  thigh: number;
  shin: number;
  /** +1 faces right, -1 faces left. The knee always points the way the leg faces. */
  facing: Facing;
  /** Fraction of the leg length over which it eases into full extension. 0 = hard stop. */
  soft: number;
  limits: boolean;
  hipBack: number;    // furthest the thigh swings behind vertical
  hipForward: number; // furthest it swings in front
  kneeMax: number;    // most the knee can fold (0 = straight)
}

export interface LegPose {
  knee: Vec;
  ankle: Vec;
  distance: number;     // hip to target, as asked
  used: number;         // hip to target, after the reach is limited
  aim: number;          // world angle of the hip-to-target line
  hipCorner: number;    // triangle corner at the hip
  kneeCorner: number;   // triangle corner at the knee
  hip: number;          // 0 = thigh hangs straight down, + = forward
  kneeFlex: number;     // 0 = straight leg, + = folded
  shinAngle: number;    // world angle of the shin
  limited: boolean;     // a joint limit changed the answer
  miss: number;         // how far the ankle ended from the target
}

/** Ease a distance into the maximum so the knee does not snap straight. */
export function softReach(d: number, max: number, soft: number): number {
  const zone = max * soft;
  const start = max - zone;
  if (d <= start) return d;
  if (zone < 1e-6) return Math.min(d, max);
  return start + zone * (1 - Math.exp(-(d - start) / zone));
}

export function solveLeg(hip: Vec, target: Vec, c: LegConfig): LegPose {
  const { thigh: a, shin: b, facing: f } = c;
  const dx = target.x - hip.x, dy = target.y - hip.y;
  const distance = Math.hypot(dx, dy);
  // Direction is undefined when the target sits on the hip, so point down.
  const aim = distance < 1e-6 ? -Math.PI / 2 : Math.atan2(dy, dx);

  // 1. Reach: the triangle only exists between fully folded and fully straight.
  const folded = c.limits ? c.kneeMax : Math.PI;
  const min = Math.max(1e-4, Math.sqrt(Math.max(0, a * a + b * b + 2 * a * b * Math.cos(folded))));
  const used = Math.max(min, softReach(distance, a + b, c.soft));

  // 2. Law of cosines: three known sides give the corners.
  const hipCorner = Math.acos(clamp((a * a + used * used - b * b) / (2 * a * used), -1, 1));
  const kneeCorner = Math.acos(clamp((a * a + b * b - used * used) / (2 * a * b), -1, 1));

  // 3. Rotate the thigh off the aim line, towards the front.
  let hipAngle = wrap(f * (aim + f * hipCorner + Math.PI / 2));
  let kneeFlex = Math.PI - kneeCorner;
  let limited = false;

  // 4. Joint limits. If the hip is stopped, the shin aims at the target by itself.
  if (c.limits) {
    // Outside the range, stop at whichever end is the shorter turn away.
    const past = (end: number) => Math.abs(wrap(hipAngle - end));
    const inside = hipAngle >= -c.hipBack && hipAngle <= c.hipForward;
    const h = inside ? hipAngle : past(-c.hipBack) < past(c.hipForward) ? -c.hipBack : c.hipForward;
    if (Math.abs(h - hipAngle) > 1e-6) {
      limited = true;
      hipAngle = h;
      const t = -Math.PI / 2 + f * h;
      const kx = hip.x + a * Math.cos(t), ky = hip.y + a * Math.sin(t);
      const want = wrap(f * (t - Math.atan2(target.y - ky, target.x - kx)));
      // Past straight, choose whichever end of the range is the shorter turn away.
      kneeFlex = want >= 0 ? Math.min(want, c.kneeMax)
        : -want <= 2 * Math.PI + want - c.kneeMax ? 0 : c.kneeMax;
    }
  }

  // 5. Forward kinematics: the bones are placed from the angles, so lengths never stretch.
  const thighAngle = -Math.PI / 2 + f * hipAngle;
  const shinAngle = thighAngle - f * kneeFlex;
  const knee = { x: hip.x + a * Math.cos(thighAngle), y: hip.y + a * Math.sin(thighAngle) };
  const ankle = { x: knee.x + b * Math.cos(shinAngle), y: knee.y + b * Math.sin(shinAngle) };
  return {
    knee, ankle, distance, used, aim, hipCorner, kneeCorner, hip: hipAngle, kneeFlex, shinAngle, limited,
    miss: Math.hypot(ankle.x - target.x, ankle.y - target.y),
  };
}

export interface FootShape { toe: number; heel: number; height: number }

/** World pitch of the sole (0 = flat, + = toes up), mirrored with facing. */
export function solveFoot(ankleAboveGround: number, shinAngle: number, facing: Facing, s: FootShape): number {
  const lift = Math.max(0, ankleAboveGround - s.height);
  const shinLean = wrap(facing * (shinAngle + Math.PI / 2)); // 0 = vertical shin
  const relaxed = shinLean - 15 * RAD;                       // toes hang a little
  const t = clamp(lift / 0.25, 0, 1);
  const pitch = relaxed * t * t * (3 - 2 * t);
  // Neither toe nor heel may go below the ground.
  return clamp(pitch, -Math.asin(clamp(lift / s.toe, 0, 1)), Math.asin(clamp(lift / s.heel, 0, 1)));
}

/** Damped spring that carries the foot to where you asked. This is the "feel". */
export function springStep(pos: Vec, vel: Vec, goal: Vec, hz: number, damping: number, dt: number) {
  const w = 2 * Math.PI * hz;
  vel.x += (w * w * (goal.x - pos.x) - 2 * damping * w * vel.x) * dt;
  vel.y += (w * w * (goal.y - pos.y) - 2 * damping * w * vel.y) * dt;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
}
