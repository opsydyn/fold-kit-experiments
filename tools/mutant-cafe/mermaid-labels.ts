import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { replay } from './bun-replay';

const output = process.argv[2];
if (!output) throw new Error('Supply an output directory for the Mermaid replay');
replay(
  {
    packageDir: resolve(import.meta.dir, '../../packages/foldkit-zloz-mermaid'),
    file: 'src/export-mermaid.ts',
    test: 'test/export.test.ts',
    fixtures: ['foldkit-zloz/test/fixtures/waypoints-v1.json'],
    select(listed) {
      const mutants = listed.filter((mutant) => mutant.functionName === 'label');
      const ids = mutants.map((mutant) => mutant.id).sort();
      if (
        !isDeepStrictEqual(ids, [
          '2fb829a8768dd7030195145e',
          '92a36c720f09a963c7f1a0e3',
          'dbd4a49342ed662734594e08',
        ])
      ) {
        throw new Error('Review the generated Mermaid label candidates');
      }
      return mutants;
    },
  },
  resolve(output),
);
