/** Arms and legs: two-bone IK with a cap on joint speed. */
import { SIZE } from '../anatomy';
import { solveLeg, type LegConfig } from '../ik';
import { clamp, RAD, type Facing, type Vec } from '../math';

const LEGS = { thigh: SIZE.thigh, shin: SIZE.shin, soft: .01, limits: true, hipBack: 45 * RAD, hipForward: 125 * RAD, kneeMax: 152 * RAD };
const ARMS = { thigh: SIZE.upper, shin: SIZE.fore, soft: .02, limits: true, hipBack: 178 * RAD, hipForward: 60 * RAD, kneeMax: 148 * RAD };

export class Limbs {
  private joints: number[][] = [];

  /** `lean` is how far the pelvis or chest tips forward: a leaning body lets the limb go further back. */
  leg(i: number, hip: Vec, ankle: Vec, f: Facing, lean: number, dt: number) { return this.solve(i, hip, ankle, { ...LEGS, hipBack: LEGS.hipBack + Math.max(0, lean), facing: f }, dt); }
  /** The elbow points backwards, so an arm is a leg that faces the other way. */
  arm(i: number, shoulder: Vec, hand: Vec, f: Facing, lean: number, dt: number) { return this.solve(2 + i, shoulder, hand, { ...ARMS, hipForward: ARMS.hipForward + Math.max(0, lean), facing: f === 1 ? -1 : 1 }, dt); }
  reset() { this.joints = []; }

  /** Joint speed is capped so crossing a joint limit swings instead of popping. */
  private solve(id: number, root: Vec, target: Vec, c: LegConfig, dt: number) {
    const s = solveLeg(root, target, c), old = this.joints[id], cap = 32 * dt;
    const j = old ? [clamp(s.hip, old[0] - cap, old[0] + cap), clamp(s.kneeFlex, old[1] - cap, old[1] + cap)] : [s.hip, s.kneeFlex];
    this.joints[id] = j;
    const a = -Math.PI / 2 + c.facing * j[0], b = a - c.facing * j[1];
    const mid = { x: root.x + c.thigh * Math.cos(a), y: root.y + c.thigh * Math.sin(a) };
    return { mid, end: { x: mid.x + c.shin * Math.cos(b), y: mid.y + c.shin * Math.sin(b) } };
  }
}
