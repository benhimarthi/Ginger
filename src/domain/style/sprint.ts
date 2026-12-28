import type { Style } from './style';

/** Measured from a drawn sprint: 12 poses per stride, near and far side averaged half a stride apart. */
export const SPRINT: Style = {
  cycle: .5, duty: .37,
  thigh: [43, 35, 20, -6, -32, -50, -46, -26, -6, 18, 44, 51],
  knee: [37, 36, 54, 33, 9, 10, 43, 95, 120, 128, 136, 96],
  upperArm: [-109, -98, -89, -72, -35, 6, 22, 6, -28, -63, -95, -112],
  elbow: [37, 51, 68, 87, 108, 114, 94, 70, 65, 69, 60, 41],
  lean: [33, 42, 51, 59, 75],
  low: .05,
};
