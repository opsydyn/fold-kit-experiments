import { expect, test } from 'bun:test';

import { argumentFor, scopeOf, type Checkout } from './ci-scope';

const pullRequest: Checkout = {
  event: 'pull_request',
  merge: true,
  changed: ['packages/foldkit-dash/src/cli.ts'],
  affected: ['foldkit-dash'],
};

test('a pull request runs the projects it affects, and always the root checks', () => {
  const scope = scopeOf({ ...pullRequest, affected: ['web', 'foldkit-viz', 'web'] });
  expect(scope).toEqual({ kind: 'projects', projects: ['foldkit-viz', 'root', 'web'] });
  // One word with no spaces, so `$MOON_SCOPE` reaches moon as a single argument.
  expect(argumentFor(scope)).toBe('--query=project=[foldkit-viz,root,web]');
  expect(scopeOf({ ...pullRequest, affected: [] })).toEqual({
    kind: 'projects',
    projects: ['root'],
  });
});

test('a push, or a run outside GitHub, is not scoped', () => {
  for (const event of ['push', 'workflow_dispatch', undefined]) {
    const scope = scopeOf({ ...pullRequest, event });
    expect(scope.kind).toBe('all');
    expect(argumentFor(scope)).toBe('');
  }
});

test.each([
  '.github/workflows/ci.yml',
  '.moon/workspace.yml',
  '.moon/tasks/all.yml',
  'tools/api-surface.ts',
  'tools/ci-scope.ts',
  'bun.lock',
  'package.json',
])('a change to %s runs everything', (path) => {
  const scope = scopeOf({ ...pullRequest, changed: ['apps/web/src/pages/index.astro', path] });
  expect(scope).toEqual({ kind: 'all', reason: `${path} affects every task` });
});

test.each([
  'tools/ci-scope.test.ts',
  'tools/mutant-cafe/bun_replay.py',
  'packages/foldkit-dash/package.json',
  '.github/workflows/deploy-cf.yml',
  'docs/adr/0133-scope-a-pull-request-to-the-projects-it-affects.md',
])('a change to %s alone does not', (path) => {
  expect(scopeOf({ ...pullRequest, changed: [path] }).kind).toBe('projects');
});

test('anything the checkout cannot answer runs everything', () => {
  expect(scopeOf({ ...pullRequest, merge: false }).kind).toBe('all');
  expect(scopeOf({ ...pullRequest, changed: undefined }).kind).toBe('all');
  expect(scopeOf({ ...pullRequest, affected: undefined }).kind).toBe('all');
});
