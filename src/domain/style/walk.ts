import type { Style } from './style';

/** Read off a drawn walk cycle: stride and passing pose, 8 steps per stride, filled in between. */
export const WALK: Style = {
  cycle: 1.1, duty: .61,
  thigh: [24, 17, 5, -10, -25, -13, 20, 32],
  knee: [4, 12, 7, 4, 8, 50, 68, 30],
  upperArm: [-28, -21, -2, 17, 25, 18, -1, -20],
  elbow: [10, 12, 15, 17, 18, 17, 15, 12],
  lean: [2, 3, 4, 4, 3],
  low: 0,
};
