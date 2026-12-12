import { Data } from 'effect';

class LocalOnlyStack extends Data.TaggedError('LocalOnlyStack') {}

/** The test stack runs under `alchemy dev` only: it can never deploy. */
export const requireLocalDevelopment = () => {
  if (process.env.ALCHEMY_DEV !== 'true') throw new LocalOnlyStack();
};
