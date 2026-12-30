/** Every colour in one place. */
export const COLOR = {
  ink: '#15171c', earth: '#e3e6ea', mark: '#b9bfc9', panel: '#f0f2f5', joint: '#d9dde4', white: '#ffffff',
  near: '#5276ff', far: '#182f9c', trunk: '#1f3fd6', skin: '#15171c',
  accent: '#e0401f', gun: '#5b6270', info: '#f2b705', flame: '#ef7d1a', cream: '#fff8de', glow: '#ffa51f', wing: '#f2b705', wingFar: '#c98a00', rope: '#9a6b2f', steel: '#3d434c', olive: '#5f6a3a', brass: '#c9962e', copper: '#a8512a', wood: '#6b372a', woodLight: '#a4602c', dust: '#dccfb6', dustDark: '#b5a283', soil: '#c9a582', soilDark: '#8f6b4a', sand: '#f3e3b0', sandDark: '#cfb468', water: '#2f8fd0', waterEdge: '#1f78bd',
  /** A limb from unhurt to nearly torn off: near and far side. */
  hurt: [['#5276ff', '#8a63d8', '#b4539a', '#d14862', '#e0401f'], ['#182f9c', '#47298a', '#6d2570', '#8c2350', '#a52a16']],
  /** The same for the trunk, and for the head and the feet. */
  hurtTrunk: ['#1f3fd6', '#5a35b8', '#8a2f8a', '#b0304f', '#cc3018'], hurtSkin: ['#15171c', '#3d1f2e', '#6a2434', '#982a2c', '#cc3018'],
  /** Somebody to practise on. */
  dummy: { near: '#98a1b3', far: '#5f6878', trunk: '#7a8395', skin: '#3a404c', hurt: [['#98a1b3', '#a98f9c', '#bd7a7c', '#cf5f51', '#e0401f'], ['#5f6878', '#6f5a66', '#814b4f', '#933b36', '#a52a16']], hurtTrunk: ['#7a8395', '#8d7480', '#a35f65', '#b84a42', '#cc3018'], hurtSkin: ['#3a404c', '#5a3a40', '#7c3236', '#a02c2a', '#cc3018'] },
  /** Somebody who fights back. */
  partner: { near: '#5f9a78', far: '#2f5c45', trunk: '#437a5e', skin: '#1d2f27', hurt: [['#5f9a78', '#86906b', '#ab7d59', '#c96247', '#e0401f'], ['#2f5c45', '#4c5540', '#6c4b38', '#8a3a2a', '#a52a16']], hurtTrunk: ['#437a5e', '#6b7354', '#90644a', '#b04c36', '#cc3018'], hurtSkin: ['#1d2f27', '#473129', '#73302a', '#a02c2a', '#cc3018'] },
  /** What is fast is drawn out in its own colour, near and nearly gone: the player, one to practise on, the partner. */
  drawn: [['#7d97ff', '#c9d3fb'], ['#aeb6c4', '#dde1e8'], ['#86b59b', '#d0e2d8']],
  /** Air shoved aside by the hardest blows: its rings, light on them, and the lines all around. */
  air: '#b4bfd2', airLight: '#eef2f8', rush: '#d3dae6',
  /** Left behind by a fast move, fresh to nearly gone. */
  shadows: ['#8e9ac4', '#a3add0', '#b8c0db', '#ccd2e6', '#dfe3ef', '#eff1f7'],
};
