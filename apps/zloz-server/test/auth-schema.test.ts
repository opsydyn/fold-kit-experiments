import { expect, test } from 'bun:test';

import { createSchemaGuard } from '../src/auth-schema';

test('only a successful schema check is reused, scoped to one auth service', async () => {
  const verify = createSchemaGuard();
  let checks = 0;
  const check = async () => {
    checks++;
  };
  await verify(100, check);
  await verify(101, check);
  expect(checks).toBe(1);
  await createSchemaGuard()(101, check);
  expect(checks).toBe(2);
  await expect(
    verify(300100, async () => {
      throw new Error('schema drift');
    }),
  ).rejects.toThrow('schema drift');
  await expect(verify(300101, undefined)).rejects.toThrow();
  await verify(300102, check);
  await verify(10, check);
  expect(checks).toBe(4);
});
