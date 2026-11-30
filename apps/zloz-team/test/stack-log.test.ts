import { expect, test } from 'bun:test';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { stackFailure } from './stack-log';

type Entry = Readonly<{
  kind?: string;
  level?: string;
  attributes?: Readonly<{ fqn: string }>;
  data: Readonly<{ stream?: string; text?: string; message?: string; index?: number }>;
}>;
const line = (entry: Entry) => JSON.stringify(entry);

test('a stack failure carries the failed worker’s own stderr, and no other worker’s', async () => {
  const log = join(await mkdtemp(join(tmpdir(), 'stack-log-')), 'stack.log');
  await writeFile(
    log,
    [
      line({
        kind: 'output',
        attributes: { fqn: 'Other' },
        data: { stream: 'stderr', text: 'noise' },
      }),
      line({
        kind: 'output',
        attributes: { fqn: 'ZlozTeamServer' },
        data: { stream: 'stderr', text: 'Address already in use' },
      }),
      line({
        level: 'error',
        attributes: { fqn: 'ZlozTeamServer' },
        data: { message: 'The compatibility flag nodejs_compat became the default' },
      }),
      ...Array.from({ length: 40 }, (_, index) => line({ level: 'info', data: { index } })),
    ].join('\n'),
  );
  const { message } = await stackFailure(log, 'did not become ready');
  expect(message).toStartWith('Local stack did not become ready.');
  expect(message).toContain('nodejs_compat');
  expect(message).toContain('Address already in use');
  expect(message).not.toContain('noise');
});

test('a missing log still reports why the stack failed', async () => {
  const { message } = await stackFailure(join(tmpdir(), 'no-such-stack.log'), 'exited');
  expect(message).toStartWith('Local stack exited.');
});
