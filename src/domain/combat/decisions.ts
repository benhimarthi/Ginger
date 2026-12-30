/** A decision tree: questions down to something to do. Asked anew whenever a decision is due. */
export type Tree<C, A> = { does: A } | { asks: (c: C) => boolean; yes: Tree<C, A>; no: Tree<C, A>; /** For reading along. */ name: string } | { /** By chance, each with its weight. */ picks: readonly (readonly [number, Tree<C, A>])[] };
export function decide<C, A>(tree: Tree<C, A>, c: C, any: () => number): A {
  if ('does' in tree) return tree.does; if ('asks' in tree) return decide(tree.asks(c) ? tree.yes : tree.no, c, any);
  let at = any() * tree.picks.reduce((s, [w]) => s + w, 0); for (const [w, t] of tree.picks) if ((at -= w) <= 0) return decide(t, c, any); return decide(tree.picks.at(-1)![1], c, any);
}
