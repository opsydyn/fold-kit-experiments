// Scopes a pull request's `check` to the projects it affects.
//
// CI otherwise runs every task of every project from an empty cache. On a pull
// request this asks moon which projects the change touches, adds every project
// that depends on one of them, and writes that list to MOON_SCOPE, which
// `ci:check` passes to `moon run`. A push to main sets nothing and runs it all,
// because the Zloz release train publishes only from a full, passing run.
//
// Projects, not tasks, are the unit. moon can also tell which tasks are
// affected, but only through the inputs and dependencies a task declares, and a
// project's typecheck or test that imports a workspace package's source declares
// neither. Selecting the dependent project runs all of its tasks, so nothing
// rests on that modelling. docs/adr/0133 has the measurements.
//
// Anything unclear runs everything: an unexpected checkout, a file that affects
// every task, or a query moon could not answer.
//
// The `check` is three jobs, and two of them split the projects between them:
// `--only` keeps the named projects of the scope and `--except` leaves them out,
// on a push as well as a pull request. A job left with no project sets
// MOON_SHARE=none, and the workflow skips its run (docs/adr/0134).
//
//   bun tools/ci-scope.ts [--only a,b | --except a,b]
//   (reads GITHUB_EVENT_NAME, appends to GITHUB_ENV)

import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

/** Everything the decision rests on, gathered from the checkout by `gather`. */
export interface Checkout {
  /** `pull_request`, `push`, or undefined outside GitHub Actions. */
  readonly event: string | undefined;
  /** Whether HEAD is a merge commit, as a pull request's checkout is. */
  readonly merge: boolean;
  /** Paths the pull request changes, or undefined when git could not say. */
  readonly changed: ReadonlyArray<string> | undefined;
  /** moon's affected projects with their dependents, or undefined when it could not say. */
  readonly affected: ReadonlyArray<string> | undefined;
}

export type Scope =
  | { readonly kind: 'all'; readonly reason: string }
  | { readonly kind: 'projects'; readonly projects: ReadonlyArray<string> };

/**
 * Files that affect every task without being an input of each one: the
 * workflow, moon's own configuration, and the root tools that tasks invoke.
 * The lockfile and the root manifest are inputs of every task already, and are
 * listed so the reason is stated here rather than inferred from moon.
 */
const AFFECTS_EVERY_TASK: ReadonlyArray<RegExp> = [
  /^\.github\/workflows\/ci\.yml$/,
  /^\.moon\//,
  /^tools\/[^/]+(?<!\.test)\.ts$/,
  /^bun\.lock$/,
  /^package\.json$/,
];

/** The root project holds the repo-wide checks, which every change runs. */
const ROOT = 'root';

export function scopeOf({ event, merge, changed, affected }: Checkout): Scope {
  if (event !== 'pull_request') return { kind: 'all', reason: 'this is not a pull request' };
  if (!merge) return { kind: 'all', reason: 'HEAD is not a merge commit, so the base is unknown' };
  if (changed === undefined) return { kind: 'all', reason: 'git could not list the changed files' };
  const wide = changed.find((path) => AFFECTS_EVERY_TASK.some((pattern) => pattern.test(path)));
  if (wide !== undefined) return { kind: 'all', reason: `${wide} affects every task` };
  if (affected === undefined)
    return { kind: 'all', reason: 'moon could not list the affected projects' };
  return { kind: 'projects', projects: [...new Set([ROOT, ...affected])].sort() };
}

/** The `moon run` argument for a scope: one word, so a shell passes it whole. */
export const argumentFor = (scope: Scope): string =>
  scope.kind === 'all' ? '' : `--query=project=[${scope.projects.join(',')}]`;

/** The part of a scope one job runs: all of it, the named projects, or the rest. */
export type Share =
  | { readonly kind: 'whole' }
  | { readonly kind: 'only'; readonly projects: ReadonlyArray<string> }
  | { readonly kind: 'except'; readonly projects: ReadonlyArray<string> };

/** What a job runs: a scope, or nothing when none of its projects is in scope. */
export type Run = Scope | { readonly kind: 'nothing' };

/**
 * A job's share of a scope. `every` is each project moon knows, which leaving
 * projects out of an unscoped run needs: moon's query has no "all but these".
 * Without it that job runs everything, the other job's projects included.
 */
export function shareOf(scope: Scope, share: Share, every: ReadonlyArray<string> | undefined): Run {
  if (share.kind === 'whole') return scope;
  if (share.kind === 'only') {
    const projects =
      scope.kind === 'all'
        ? [...share.projects].sort()
        : scope.projects.filter((id) => share.projects.includes(id));
    return projects.length === 0 ? { kind: 'nothing' } : { kind: 'projects', projects };
  }
  const from = scope.kind === 'all' ? every : scope.projects;
  if (from === undefined)
    return { kind: 'all', reason: 'moon could not list the projects to leave out' };
  const projects = from.filter((id) => !share.projects.includes(id)).sort();
  return projects.length === 0 ? { kind: 'nothing' } : { kind: 'projects', projects };
}

/** `--only a,b` or `--except a,b`; anything else is the whole scope. */
export function shareFrom(args: ReadonlyArray<string>): Share {
  const [flag, list] = args;
  const projects = (list ?? '').split(',').filter((id) => id !== '');
  if (projects.length === 0) return { kind: 'whole' };
  if (flag === '--only') return { kind: 'only', projects };
  if (flag === '--except') return { kind: 'except', projects };
  return { kind: 'whole' };
}

const git = (...args: ReadonlyArray<string>) =>
  spawnSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** A pull request is checked out as its merge commit, whose first parent is the base. */
const BASE = 'HEAD^1';

/** What `moon query projects --affected` prints. */
interface ByGraph {
  readonly projects?: ReadonlyArray<{ readonly id?: string }>;
}
/** What `moon query affected` prints: why each project and each task is affected. */
interface ByInput {
  readonly projects?: Readonly<Record<string, { readonly other?: boolean }>>;
  readonly tasks?: Readonly<Record<string, { readonly other?: boolean }>>;
}

/**
 * The environment a moon query runs in. `CI` is left out: with it set to anything,
 * moon 2.6 reports every task whose `runInCI` is `always` as affected, which here is
 * all of them, and the scope becomes the whole workspace. Without it moon answers
 * from the changed files alone, as it does in a local checkout.
 */
export function queryEnvironment(env: Readonly<Record<string, string | undefined>>) {
  const { CI: _ci, ...rest } = env;
  return { ...rest, MOON_BASE: BASE, MOON_HEAD: 'HEAD' };
}

/** Runs a moon query against the pull request's change, and returns what it printed. */
function query(...args: ReadonlyArray<string>): string | undefined {
  // stdin is closed: moon reads changed files from it when it is not a terminal.
  const answer = spawnSync('bun', ['moon', 'query', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    env: queryEnvironment(process.env),
    maxBuffer: 64 * 1024 * 1024,
  });
  return answer.status === 0 ? answer.stdout : undefined;
}

/**
 * moon answers "what is affected" twice, and each sees what the other misses.
 * By project, it follows the project graph: a package and everything that
 * depends on it. By task, it follows declared inputs and task dependencies: a
 * project whose task reads a file outside its own folder, such as every manifest
 * or the docs folder, and the tasks downstream of that one.
 */
function affectedProjects(): ReadonlyArray<string> | undefined {
  const graph = query('projects', '--affected', '--downstream', 'deep');
  const input = query('affected', '--downstream', 'deep');
  if (graph === undefined || input === undefined) return undefined;
  // oxlint-disable-next-line linteffect/no-try-catch -- A malformed answer runs everything.
  try {
    const byGraph: ByGraph = JSON.parse(graph);
    const byInput: ByInput = JSON.parse(input);
    if (byGraph.projects === undefined || byInput.projects === undefined) return undefined;
    return [
      ...byGraph.projects.flatMap(({ id }) => (id === undefined ? [] : [id])),
      ...Object.keys(byInput.projects),
      // A task is named `project:task`.
      ...Object.keys(byInput.tasks ?? {}).map((target) => target.slice(0, target.indexOf(':'))),
    ];
  } catch {
    return undefined;
  }
}

/** Every project moon knows, or undefined when it could not say. */
function everyProject(): ReadonlyArray<string> | undefined {
  const answer = query('projects');
  if (answer === undefined) return undefined;
  // oxlint-disable-next-line linteffect/no-try-catch -- A malformed answer runs everything.
  try {
    const { projects }: ByGraph = JSON.parse(answer);
    return projects?.flatMap(({ id }) => (id === undefined ? [] : [id]));
  } catch {
    return undefined;
  }
}

function gather(): Checkout {
  const event = process.env.GITHUB_EVENT_NAME;
  if (event !== 'pull_request') return { event, merge: false, changed: [], affected: [] };
  const merge = git('rev-parse', '--verify', '--quiet', 'HEAD^2').status === 0;
  const diff = merge ? git('diff', '--name-only', BASE, 'HEAD') : undefined;
  const changed =
    diff?.status === 0 ? diff.stdout.split('\n').filter((path) => path !== '') : undefined;
  return { event, merge, changed, affected: merge ? affectedProjects() : undefined };
}

if (import.meta.main) {
  const scope = scopeOf(gather());
  const share = shareFrom(process.argv.slice(2));
  // Only leaving projects out of an unscoped run needs the list of them all.
  const every = share.kind === 'except' && scope.kind === 'all' ? everyProject() : undefined;
  const run = shareOf(scope, share, every);
  const file = process.env.GITHUB_ENV;
  const set = (line: string) =>
    file === undefined ? console.log(`  ${line}`) : appendFileSync(file, `${line}\n`);
  if (scope.kind === 'all') console.log(`ci-scope: not scoped, because ${scope.reason}.`);
  if (run.kind === 'nothing') {
    console.log("ci-scope: none of this job's projects is in scope, so it runs nothing.");
    set('MOON_SHARE=none');
  } else if (run.kind === 'all') {
    console.log(
      `ci-scope: running every task${share.kind === 'whole' ? '' : `, because ${run.reason}`}.`,
    );
  } else {
    console.log(`ci-scope: running ${run.projects.length} projects and what they depend on:`);
    console.log(`  ${run.projects.join(' ')}`);
    set(`MOON_SCOPE=${argumentFor(run)}`);
  }
}
