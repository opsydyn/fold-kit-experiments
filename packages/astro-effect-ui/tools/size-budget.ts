// Gzipped size budgets for the code this package sends to a browser: the island
// renderer and the `client:interaction` directive, which Astro inlines in every page
// that uses it. Effect and Effect UI are left out, as the app's bundle shares them.
//
// Run after a build. Sizes are compared with etc/bundle-budget.json; with --write the
// budgets are reset to each size plus 15% headroom, rounded up to 0.1 KB.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const entries = ['client', 'directive-interaction'] as const;
const external = ['astro', 'effect', '@effect/ui'].flatMap((name) => [name, `${name}/*`]);
const fileOf = (entry: string) => fileURLToPath(new URL(`../dist/${entry}.mjs`, import.meta.url));
const budgetFile = fileURLToPath(new URL('../etc/bundle-budget.json', import.meta.url));

const missing = entries.map(fileOf).filter((file) => !existsSync(file));
if (missing.length > 0) {
  console.error(`Build @opsydyn/astro-effect-ui first; missing ${missing.join(', ')}`);
  process.exit(1);
}

async function gzippedSize(file: string): Promise<number> {
  const built = await Bun.build({ entrypoints: [file], minify: true, external, target: 'browser' });
  if (!built.success) throw new AggregateError(built.logs, `could not bundle ${file}`);
  const code = (await Promise.all(built.outputs.map((output) => output.text()))).join('');
  return Bun.gzipSync(code).byteLength;
}

const sizes = new Map<string, number>();
for (const entry of entries) sizes.set(entry, await gzippedSize(fileOf(entry)));
const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

if (process.argv.includes('--write')) {
  const written = Object.fromEntries(
    [...sizes].map(([entry, size]) => [entry, Math.ceil((size * 1.15) / 100) * 100]),
  );
  mkdirSync(fileURLToPath(new URL('../etc', import.meta.url)), { recursive: true });
  writeFileSync(budgetFile, `${JSON.stringify(written, null, 2)}\n`);
  console.log(`@opsydyn/astro-effect-ui: wrote budgets for ${sizes.size} browser entries.`);
  process.exit(0);
}

const budgets: Readonly<Record<string, number>> = existsSync(budgetFile)
  ? JSON.parse(readFileSync(budgetFile, 'utf8'))
  : {};
const over = [...sizes].flatMap(([entry, size]) => {
  const budget = budgets[entry];
  if (budget === undefined) return [`${entry}: no budget`];
  return size > budget ? [`${entry}: ${kb(size)} gzipped, budget ${kb(budget)}`] : [];
});
if (over.length > 0) {
  console.error('@opsydyn/astro-effect-ui: browser size budgets not met.');
  for (const line of over) console.error(`  ${line}`);
  console.error(
    'Shrink the entry, or run `bun run size:write` for a deliberate change and review the diff.',
  );
  process.exit(1);
}
for (const [entry, size] of sizes) console.log(`${entry}: ${kb(size)} gzipped`);
