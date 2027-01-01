/** An invented man: a film star who has bought half the town. */
import type { Skin } from '../skin-view';
import src from './tycoon.webp?inline';
export const TYCOON: Skin = {
  src, size: [1024, 512],
  thigh: { box: [190, 4, 133, 309], a: [64, 48], b: [46, 278], wide: .00138 }, shin: { box: [435, 4, 96, 272], a: [46, 40], b: [48, 262], wide: .00132 }, shoe: { box: [4, 356, 224, 84], a: [56, 20], b: [56, 84], wide: .00128 },
  upper: { box: [331, 4, 96, 285], a: [46, 50], b: [58, 240], wide: .00132 }, fore: { box: [539, 4, 90, 246], a: [42, 40], b: [62, 264], wide: .0012 }, fist: { box: [842, 4, 114, 142], a: [57, 74], b: [57, 142], wide: .00088 },
  head: { box: [637, 4, 197, 241], a: [98, 100], b: [98, 241], wide: .00132 },
  trunk: { box: [4, 4, 178, 344], rows: [285, 215, 138, 58], mid: 92, wide: .0016 },
};
