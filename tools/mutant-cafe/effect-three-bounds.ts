import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { replay } from './bun-replay';

const output = process.argv[2];
if (!output) throw new Error('Supply an output directory for the Effect Three bounds replay');

replay(
  {
    packageDir: resolve(import.meta.dir, '../../packages/effect-three'),
    file: 'src/kernel/orbit.ts',
    test: 'test/bounds.test.ts',
    fixtures: [],
    tsconfig: resolve(import.meta.dir, 'tsconfig.effect-three.json'),
    select(listed) {
      const mutants = listed.filter(
        ({ functionName }) => functionName === 'fitCamera' || functionName === 'clipCamera',
      );
      const ids = mutants.map(({ id }) => id).sort();
      if (
        !isDeepStrictEqual(ids, [
          '2c8f2607321325384232b54a',
          'caba15f2281144bb01acec53',
          'e4b7528ecb3cfbfc658d7b97',
          'f4098cef419525ebffc20871',
          'f4ab018a3b3c5a5d66ee8e50',
          'fe21ccb298b8678ac1a3ecab',
        ])
      )
        throw new Error('Review the generated camera bounds candidates');
      return mutants;
    },
  },
  resolve(output),
);
