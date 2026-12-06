/**
 * Each local test stack runs under a throwaway stage, and `alchemy dev` keeps a bundle per
 * stage and Worker, about 10 MB each. A test removes its own stage's bundles when it stops.
 */
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

export const removeStageBundles = async (root: string, stage: string) => {
  const directory = join(root, '.alchemy', 'bundles');
  const prefix = `zloz-identity-spike-test-${stage}-`;
  const names = await readdir(directory).catch(() => []);
  await Promise.all(
    names
      .filter((name) => name.startsWith(prefix))
      .map((name) => rm(join(directory, name), { recursive: true, force: true })),
  );
};
