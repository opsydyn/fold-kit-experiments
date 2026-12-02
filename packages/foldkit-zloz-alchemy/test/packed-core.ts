import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import core from '../../foldkit-zloz/package.json';
import manifest from '../package.json';

const exec = promisify(execFile);
const coreWorkspace = fileURLToPath(new URL('../../foldkit-zloz', import.meta.url));

/**
 * Packs the workspace's core, which the adapter is built against. The published core is
 * the build for the separate `@effect/ui` package until the next release, so it cannot
 * stand in for this one.
 */
export async function packCore(directory: string): Promise<string> {
  if (core.version !== manifest.peerDependencies['@opsydyn/foldkit-zloz']) {
    throw new Error('The adapter peers on a core version the workspace does not have.');
  }
  await exec('bun', ['pm', 'pack', '--destination', directory], { cwd: coreWorkspace });
  return join(directory, `opsydyn-foldkit-zloz-${core.version}.tgz`);
}
