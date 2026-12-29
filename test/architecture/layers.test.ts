import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { expect, it } from 'vitest';

/** Each layer may use only these. Inner layers never know about outer ones. */
const ALLOWED: Record<string, { layers: string[]; packages: RegExp | null }> = {
  domain: { layers: ['domain'], packages: null },
  physics: { layers: ['domain', 'physics'], packages: /^planck$/ },
  render: { layers: ['domain', 'render'], packages: /^@babylonjs\// },
  input: { layers: ['domain', 'input'], packages: null },
  sound: { layers: ['domain', 'sound'], packages: null },
  app: { layers: ['domain', 'physics', 'render', 'input', 'sound', 'app'], packages: null },
};
const files = readdirSync('src', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => relative('src', join(f.parentPath, f.name)));

it.each(files)('%s only depends on what its layer may use', file => {
  const rule = ALLOWED[file.split('/')[0]];
  expect(rule, 'every file belongs to a layer').toBeDefined();
  for (const [, from] of readFileSync(join('src', file), 'utf8').matchAll(/(?:from|import)\s+'([^']+)'/g)) {
    if (from.startsWith('.')) expect(rule.layers).toContain(normalize(join(dirname(file), from)).split('/')[0]);
    else expect(rule.packages?.test(from) ?? false, `${file} may not use ${from}`).toBe(true);
  }
});
