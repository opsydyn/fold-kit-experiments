import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

interface Mutant {
  id: string;
  functionName: string;
  description: string;
  replacement: { startOffset: number; endOffset: number; text: string };
}

interface Listing {
  idEpoch: number;
  toolVersion: string;
  typescriptVersion: string;
  mutants: Mutant[];
}

interface Replay {
  packageDir: string;
  file: string;
  test: string;
  fixtures: readonly string[];
  tsconfig?: string;
  select: (listed: Mutant[]) => Mutant[];
}

function children(node: Bun.XML.Node, name: string) {
  return node.children.filter(
    (child): child is Bun.XML.Node =>
      typeof child === 'object' && 'name' in child && child.name === name,
  );
}

function runSuite(cwd: string, test: string, report: string) {
  const run = spawnSync(
    process.execPath,
    ['test', './' + test, '--reporter=junit', '--reporter-outfile=' + report],
    {
      cwd,
      stdio: 'inherit',
      timeout: 120_000,
    },
  );
  if (run.error) throw run.error;
  const root = Bun.XML.parse(readFileSync(report, 'utf8'), { compact: false });
  const cases = children(root, 'testsuite').flatMap((suite) => children(suite, 'testcase'));
  const failed = cases
    .filter((item) => children(item, 'failure').length > 0)
    .map((item) => item.attributes.name)
    .sort();
  if (
    root.name !== 'testsuites' ||
    cases.length === 0 ||
    String(cases.length) !== root.attributes.tests ||
    cases.some(
      (item) =>
        !item.attributes.name ||
        item.attributes.file !== test ||
        children(item, 'skipped').length ||
        children(item, 'error').length,
    ) ||
    String(failed.length) !== root.attributes.failures ||
    run.status !== Number(failed.length > 0)
  ) {
    throw new Error('Incomplete Bun test run: ' + report);
  }
  return { names: cases.map((item) => item.attributes.name).sort(), failed };
}

export function replay(
  { packageDir, file, test, fixtures, tsconfig, select }: Replay,
  output: string,
) {
  const tool = join(import.meta.dir, 'node_modules/.bin/mutant-cafe');
  const args = ['--list', '--format', 'json', '--file', file];
  if (tsconfig) args.push('--tsconfig', tsconfig);
  const listing: Listing = JSON.parse(
    execFileSync(tool, args, {
      cwd: packageDir,
      encoding: 'utf8',
    }),
  );
  const mutants = select(listing.mutants);
  const source = readFileSync(join(packageDir, file), 'utf8');
  mkdirSync(output, { recursive: true });
  using temporary = mkdtempDisposableSync(join(tmpdir(), 'bun-mutation-'));
  const directory = temporary.path;
  const scratch = join(directory, basename(packageDir));
  for (const fixture of fixtures) {
    const dest = join(directory, fixture);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(dirname(packageDir), fixture), dest);
  }
  cpSync(join(packageDir, 'src'), join(scratch, 'src'), { recursive: true });
  mkdirSync(dirname(join(scratch, test)), { recursive: true });
  copyFileSync(join(packageDir, test), join(scratch, test));
  symlinkSync(join(packageDir, 'node_modules'), join(scratch, 'node_modules'), 'dir');
  const baseline = runSuite(scratch, test, join(output, 'control.xml'));
  if (baseline.failed.length) throw new Error('Unmodified test suite failed');
  const results = mutants.map((mutant) => {
    const { startOffset, endOffset, text } = mutant.replacement;
    writeFileSync(
      join(scratch, file),
      source.slice(0, startOffset) + text + source.slice(endOffset),
    );
    const { names, failed } = runSuite(scratch, test, join(output, mutant.id + '.xml'));
    if (!isDeepStrictEqual(names, baseline.names)) throw new Error('Test selection changed');
    const outcome = failed.length ? 'caught' : 'missed';
    console.log(mutant.description, outcome);
    return { mutant, outcome, failingTests: failed };
  });
  const { idEpoch, toolVersion, typescriptVersion } = listing;
  const report = {
    schemaVersion: 2,
    idEpoch,
    toolVersion,
    typescriptVersion,
    root: packageDir,
    selected: results.length,
    budgetSkipped: 0,
    results,
  };
  writeFileSync(join(output, 'outcomes.json'), JSON.stringify(report, null, 2) + '\n');
}
