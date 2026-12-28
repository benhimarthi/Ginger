import type { Style } from './style';

/** Read off a drawn run cycle: contact, passing, passing, stride, suspended, and the same again for the other leg. */
export const RUN: Style = {
  cycle: .64, duty: .3,
  thigh: [20, 25, 10, -44, -50, -14, 2, 35, 52, 38],
  knee: [16, 50, 50, 8, 42, 108, 120, 122, 105, 16],
  upperArm: [-48, -25, -2, 8, 5, -6, -24, -60, -88, -82],
  elbow: [62, 64, 85, 95, 90, 68, 62, 68, 66, 62],
  lean: [12, 15, 18, 20, 12],
  low: .02,
};
