import { expect, test } from 'bun:test';

import {
  argumentFor,
  queryEnvironment,
  scopeOf,
  shareFrom,
  shareOf,
  type Checkout,
  type Scope,
} from './ci-scope';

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

const everything: Scope = { kind: 'all', reason: 'this is not a pull request' };
const some: Scope = { kind: 'projects', projects: ['foldkit-viz', 'root', 'zloz-team'] };
const teams = { kind: 'only', projects: ['zloz-team'] } as const;
const rest = { kind: 'except', projects: ['zloz-team'] } as const;
const every = ['web', 'zloz-team', 'root'];

test('a job that takes the whole scope runs it unchanged', () => {
  expect(shareOf(everything, { kind: 'whole' }, undefined)).toBe(everything);
  expect(shareOf(some, { kind: 'whole' }, undefined)).toBe(some);
});

test('a job keeps its own projects, on a push as well as a pull request', () => {
  expect(shareOf(everything, teams, undefined)).toEqual({
    kind: 'projects',
    projects: ['zloz-team'],
  });
  expect(shareOf(some, teams, undefined)).toEqual({ kind: 'projects', projects: ['zloz-team'] });
  expect(shareOf(everything, rest, every)).toEqual({ kind: 'projects', projects: ['root', 'web'] });
  expect(shareOf(some, rest, undefined)).toEqual({
    kind: 'projects',
    projects: ['foldkit-viz', 'root'],
  });
});

test('a job with none of its projects in scope runs nothing', () => {
  const docs: Scope = { kind: 'projects', projects: ['docs', 'root'] };
  expect(shareOf(docs, teams, undefined)).toEqual({ kind: 'nothing' });
  expect(shareOf({ kind: 'projects', projects: ['zloz-team'] }, rest, undefined)).toEqual({
    kind: 'nothing',
  });
});

test('leaving projects out of an unscoped run needs the list of them all', () => {
  // Without it the job runs everything, the other job's projects included.
  expect(shareOf(everything, rest, undefined).kind).toBe('all');
});

test('the share is read from the command line', () => {
  expect(shareFrom([])).toEqual({ kind: 'whole' });
  expect(shareFrom(['--only', 'zloz-team'])).toEqual(teams);
  expect(shareFrom(['--except', 'zloz-team,web'])).toEqual({
    kind: 'except',
    projects: ['zloz-team', 'web'],
  });
  expect(shareFrom(['--only'])).toEqual({ kind: 'whole' });
  expect(shareFrom(['--other', 'zloz-team'])).toEqual({ kind: 'whole' });
});

test("moon is asked without CI set, and against the merge commit's first parent", () => {
  // With CI set to anything, moon 2.6 calls every `runInCI: always` task affected,
  // which is every task here: a one-file pull request was scoped to all 31 projects.
  const env = queryEnvironment({
    CI: 'true',
    GITHUB_ACTIONS: 'true',
    MOON_BASE: 'HEAD',
    MOON_CACHE: 'read-write',
  });
  expect(env).toEqual({
    GITHUB_ACTIONS: 'true',
    MOON_BASE: 'HEAD^1',
    MOON_CACHE: 'read-write',
    MOON_HEAD: 'HEAD',
  });
  expect(Object.keys(queryEnvironment({ CI: 'false' }))).not.toContain('CI');
});
