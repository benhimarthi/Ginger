/** Always the same uneven number, 0 to 1, for the same two. */
export const uneven = (seed: number, i: number) => { const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return x - Math.floor(x); };
