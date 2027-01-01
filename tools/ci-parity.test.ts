import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';

import { Glob } from 'bun';

import vitestConfig from '../vitest.config';

/**
 * CI, the git hooks and local runs share one definition of every check.
 *
 * - Every CI step prepares the machine or runs a root `ci:*` script, and those
 *   scripts run moon tasks that exist.
 * - Every project task runs its package script without the dependency builds
 *   the script starts with, and moon reaches each of those packages through
 *   `^:build`, so `bun run <script>` and the moon task check the same thing.
 * - Tasks that read the outside world, or the working tree, are never cached.
 */

const root = join(import.meta.dir, '..');

interface Step {
  readonly run?: string;
  readonly uses?: string;
  readonly if?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly with?: Readonly<Record<string, string | number | boolean>>;
}
interface Job {
  readonly if?: string;
  readonly needs?: ReadonlyArray<string>;
  readonly steps: ReadonlyArray<Step>;
}
interface Workflow {
  readonly env?: Readonly<Record<string, string>>;
  readonly jobs: Readonly<Record<string, Job>>;
}
interface MoonTask {
  readonly script?: string;
  readonly command?: string;
  readonly deps?: ReadonlyArray<string>;
  readonly outputs?: ReadonlyArray<string>;
  readonly inputs?: ReadonlyArray<string>;
  readonly options?: { readonly cache?: boolean; readonly mutex?: string };
}
interface MoonProject {
  readonly id?: string;
  readonly tags?: ReadonlyArray<string>;
  readonly dependsOn?: ReadonlyArray<string>;
  readonly tasks?: Readonly<Record<string, MoonTask>>;
}
interface TaggedInputs {
  readonly inheritedBy?: { readonly tags?: ReadonlyArray<string> };
  readonly implicitInputs?: ReadonlyArray<string>;
}
interface Manifest {
  readonly name: string;
  readonly version?: string;
  readonly scripts?: Readonly<Record<string, string>>;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly workspaces?: {
    readonly catalog?: Readonly<Record<string, string>>;
    readonly catalogs?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  };
}
interface MoonWorkspace {
  readonly hasher: {
    readonly walkStrategy: string;
    readonly ignorePatterns: ReadonlyArray<string>;
  };
  readonly pipeline: {
    readonly installDependencies: boolean;
    readonly syncProjects: boolean;
    readonly syncWorkspace: boolean;
  };
  readonly vcs: {
    readonly sync: boolean;
    readonly hooks: Readonly<Record<string, ReadonlyArray<string>>>;
  };
}
interface Toolchains {
  readonly bun: Readonly<Record<string, string>>;
  readonly javascript: Readonly<Record<string, string | boolean>>;
}
interface InheritedTasks {
  readonly implicitInputs: ReadonlyArray<string>;
  readonly taskOptions: { readonly runInCI: string };
}

const text = (path: string) => Bun.file(join(root, path)).text();
const yaml = async <A>(path: string): Promise<A> =>
  // SAFETY: these are the repository's own config files; the assertions below
  // fail on a missing or renamed field, which is the drift these tests catch.
  Bun.YAML.parse(await text(path)) as A;
const json = async <A>(path: string): Promise<A> =>
  // SAFETY: as above, for the repository's own manifests.
  JSON.parse(await text(path)) as A;

const ci = await yaml<Workflow>('.github/workflows/ci.yml');
const workspace = await yaml<MoonWorkspace>('.moon/workspace.yml');
const toolchains = await yaml<Toolchains>('.moon/toolchains.yml');
const inherited = await yaml<InheritedTasks>('.moon/tasks/all.yml');
const rootManifest = await json<Manifest>('package.json');

interface Project {
  readonly id: string;
  readonly dir: string;
  readonly tags: ReadonlyArray<string>;
  readonly dependsOn: ReadonlyArray<string>;
  readonly manifest: Manifest;
  readonly tasks: Readonly<Record<string, MoonTask>>;
}

const manifests = [...new Glob('{packages,apps,infra}/*/package.json').scanSync({ cwd: root })];
const projects: ReadonlyArray<Project> = await Promise.all(
  manifests.sort().map(async (path) => {
    const dir = dirname(path);
    const config = existsSync(join(root, dir, 'moon.yml'))
      ? await yaml<MoonProject>(join(dir, 'moon.yml'))
      : {};
    return {
      id: config.id ?? basename(dir),
      dir,
      tags: config.tags ?? [],
      dependsOn: config.dependsOn ?? [],
      manifest: await json<Manifest>(path),
      tasks: config.tasks ?? {},
    };
  }),
);
const rootTasks = (await yaml<MoonProject>('moon.yml')).tasks ?? {};
const byName = new Map(projects.map((project) => [project.manifest.name, project]));
const byId = new Map(projects.map((project) => [project.id, project]));

const workspaceDeps = (project: Project): ReadonlyArray<Project> =>
  Object.entries({ ...project.manifest.dependencies, ...project.manifest.devDependencies })
    .filter(([, version]) => version.startsWith('workspace:'))
    .flatMap(([name]) => byName.get(name) ?? []);

/** A `catalog:` entry's version, from the root catalogs; any other entry as written. */
function resolved(name: string, spec: string): string {
  if (!spec.startsWith('catalog:')) return spec;
  const catalog = spec.slice('catalog:'.length);
  const versions =
    catalog === ''
      ? rootManifest.workspaces?.catalog
      : rootManifest.workspaces?.catalogs?.[catalog];
  return versions?.[name] ?? spec;
}

/**
 * The workspace packages Bun links into a project: those it asks for by
 * `workspace:`, and those it asks for by a version the workspace's own satisfies,
 * as a published package does. An archive URL installs the published package.
 */
const linked = (project: Project): ReadonlyArray<Project> =>
  Object.entries({
    ...project.manifest.peerDependencies,
    ...project.manifest.optionalDependencies,
    ...project.manifest.dependencies,
    ...project.manifest.devDependencies,
  }).flatMap(([name, written]) => {
    const dep = byName.get(name);
    if (dep === undefined) return [];
    const spec = resolved(name, written);
    const version = dep.manifest.version;
    const local =
      spec.startsWith('workspace:') ||
      (version !== undefined && !spec.includes(':') && Bun.semver.satisfies(version, spec));
    return local ? [dep] : [];
  });

/** Every project whose source a project can read: what Bun links, followed all the way. */
function reach(project: Project, seen = new Set<string>()): ReadonlySet<string> {
  for (const dep of linked(project))
    if (!seen.has(dep.id)) {
      seen.add(dep.id);
      reach(dep, seen);
    }
  return seen;
}

/** Every workspace package a project reaches through its workspace dependencies. */
function closure(project: Project, seen = new Set<string>()): ReadonlySet<string> {
  for (const dep of workspaceDeps(project))
    if (!seen.has(dep.manifest.name)) {
      seen.add(dep.manifest.name);
      closure(dep, seen);
    }
  return seen;
}

/**
 * The build of a package with no build of its own. It records its hash as an
 * output, because moon leaves a dependency without outputs out of its
 * dependents' hashes.
 */
const PASS_THROUGH = 'mkdir -p dist && echo "$MOON_TASK_HASH" > dist/moon-pass-through';

/** The package script a moon task runs. */
const SCRIPT_OF: ReadonlyMap<string, string> = new Map([
  ['build', 'build'],
  ['typecheck', 'typecheck'],
  ['test', 'test'],
  ['lint', 'check'],
  ['api-check', 'api:check'],
  ['size-check', 'size:check'],
  ['schema-check', 'schema:check'],
  ['docs', 'docs'],
  ['pack-check', 'pack:check'],
  ['e2e', 'test:e2e'],
  ['e2e-zloz', 'test:e2e'],
  ['e2e-zloz-native', 'test:zloz:release'],
  ['e2e-svg', 'test:svg'],
  ['compat', 'compat:astro'],
]);
/**
 * The script a task runs in a project: `test` runs `test:unit` where a package
 * splits off tests that rebuild packages, which `integration` runs instead.
 */
function scriptOf(project: Project, task: string): string | undefined {
  const scripts = project.manifest.scripts ?? {};
  if (task === 'test' && scripts['test:unit'] !== undefined) return 'test:unit';
  if (task === 'integration')
    return ['test:integration', 'test:package'].find((name) => scripts[name] !== undefined);
  return SCRIPT_OF.get(task);
}

/** Arguments a CI step passed to a package script, now part of the task. */
const ARGUMENTS: ReadonlyMap<string, string> = new Map([
  ['e2e-zloz', ' e2e/zloz.spec.ts'],
  ['compat', ' 5 6 7'],
]);

interface Stripped {
  readonly command: string;
  readonly builds: ReadonlyArray<string>;
  readonly buildsItself: boolean;
}
const FILTER_BUILD = /^bun run --filter (@opsydyn\/[\w-]+) build && /;
const PREFIX_SCRIPT = /^bun run (prebuild-packages|predev) && /;
const SELF_BUILD = /^bun run build && /;

/** A package script without the dependency builds it starts with. */
function strip(script: string, scripts: Readonly<Record<string, string>>): Stripped {
  const filter = FILTER_BUILD.exec(script);
  const prefix = PREFIX_SCRIPT.exec(script);
  const self = SELF_BUILD.exec(script);
  if (filter?.[1] !== undefined) {
    const rest = strip(script.slice(filter[0].length), scripts);
    return { ...rest, builds: [filter[1], ...rest.builds] };
  }
  if (prefix?.[1] !== undefined) {
    const named = scripts[prefix[1]] ?? '';
    const rest = strip(script.slice(prefix[0].length), scripts);
    const builds = [...named.matchAll(/--filter (@opsydyn\/[\w-]+) build/g)].flatMap(
      (match) => match[1] ?? [],
    );
    return { ...rest, builds: [...builds, ...rest.builds] };
  }
  if (self !== null) return { ...strip(script.slice(self[0].length), scripts), buildsItself: true };
  return { command: script, builds: [], buildsItself: false };
}

test('the root Vitest runner includes every workspace whose dependencies it prepares', () => {
  const prepared = projects
    .filter(({ tags }) => tags.includes('foldkit-vitest'))
    .map(({ dir }) => `${dir}/vitest.config.ts`)
    .sort();
  expect(vitestConfig.test?.projects?.toSorted()).toEqual(prepared);
});

describe('CI runs root ci:* scripts of moon tasks', () => {
  const runs = Object.entries(ci.jobs).flatMap(([job, { steps }]) =>
    steps.flatMap(({ run }) => (run === undefined ? [] : [{ job, run: run.trim() }])),
  );
  const SETUP = [
    /^bun install --frozen-lockfile$/,
    /^bunx (?:--no-install )?playwright install /,
    /^bun tools\/ci-scope\.ts(?: --(?:only|except) [a-z,-]+)?$/,
  ];
  /** Set by tools/ci-scope.ts on a pull request, and empty everywhere else. */
  const SCOPE = '$MOON_SCOPE';
  /** The required check: it runs no task, and passes when the jobs it needs have. */
  const GATE = 'check';
  /** The gate's parts, and the script each runs. Teams runs the tasks of its one project. */
  const PARTS = new Map([
    ['tasks', 'ci:tasks'],
    ['teams', 'ci:tasks'],
    ['integration', 'ci:integration'],
  ]);
  const scriptOfJob = (job: string) => PARTS.get(job) ?? `ci:${job}`;
  const jobs = Object.keys(ci.jobs).filter((job) => job !== GATE);

  test('each job prepares the machine and runs its ci:* script', () => {
    const checks = runs.filter(
      ({ job, run }) => job !== GATE && !SETUP.some((pattern) => pattern.test(run)),
    );
    expect(checks).toEqual(jobs.map((job) => ({ job, run: `bun run ${scriptOfJob(job)}` })));
  });

  test('the required check passes only when every part of it has', () => {
    const gate = ci.jobs[GATE];
    expect([...(gate?.needs ?? [])].sort()).toEqual([...PARTS.keys()].sort());
    // A job that needs a failed job is skipped unless it always runs, and GitHub
    // counts a skipped required check as passed.
    expect(gate?.if).toBe('always()');
    expect(gate?.steps.map(({ run }) => run?.trim())).toEqual([
      `test "$RESULTS" = "${[...PARTS.keys()].map(() => 'success').join(' ')}"`,
    ]);
    expect(gate?.steps[0]?.env).toEqual({ RESULTS: "${{ join(needs.*.result, ' ') }}" });
    // Locally the same parts run in one checkout, the parallel tasks first.
    expect(rootManifest.scripts?.['ci:check']).toBe('bun run ci:tasks && bun run ci:integration');
  });

  test('each ci:* script runs moon tasks that exist', () => {
    const scripts = Object.entries(rootManifest.scripts ?? {}).filter(
      ([name]) => name.startsWith('ci:') && name !== 'ci:clean' && name !== 'ci:check',
    );
    expect(scripts.map(([name]) => name).sort()).toEqual(
      [...new Set(jobs.map(scriptOfJob))].sort(),
    );
    const missing = scripts.flatMap(([name, script]) =>
      script.split(' && ').flatMap((phase) => {
        const [moon, run, ...words] = phase.split(' ');
        if (moon !== 'moon' || run !== 'run') return [`${name} is not a moon run`];
        const targets = words.filter((word) => word !== SCOPE);
        return targets.flatMap((target) => {
          const [project = '', task = ''] = target.split(':');
          const exists =
            project === ''
              ? projects.some(({ tasks }) => task in tasks) || task in rootTasks
              : project === 'root'
                ? task in rootTasks
                : task in (byId.get(project)?.tasks ?? {});
          return exists ? [] : [`${name}: ${target}`];
        });
      }),
    );
    expect(missing).toEqual([]);
  });

  test('workspace tests run before package integrations', () => {
    const phases = (rootManifest.scripts?.test?.split(' && ') ?? []).map((phase) =>
      phase.replace(` ${SCOPE}`, ''),
    );
    expect(phases).toHaveLength(2);
    expect(phases[0]?.split(' ')).toContain(':test');
    expect(phases[0]).not.toContain(':integration');
    expect(phases[1]).toBe('moon run :integration');
    expect(rootManifest.scripts?.['ci:tasks']?.split(' ')).toContain(':test');
    expect(rootManifest.scripts?.['ci:tasks']).not.toContain(':integration');
    expect(rootManifest.scripts?.['ci:integration']).toBe(`moon run :integration ${SCOPE}`);
  });

  test("a pull request's check is scoped to the projects it affects", () => {
    // Each script takes the scope as its last word: bun expands an unset variable
    // to nothing, so a local run asks for every task.
    const scoped = ['ci:tasks', 'ci:integration'];
    for (const name of scoped) expect(rootManifest.scripts?.[name]?.split(' ').at(-1)).toBe(SCOPE);
    // Only `:task` selectors can be narrowed by project. A script that names its
    // targets runs them whatever the scope, so it must not pretend otherwise, and
    // a scoped script must name none: two jobs share `ci:tasks` between them.
    const others = Object.entries(rootManifest.scripts ?? {}).filter(
      ([name, script]) => !scoped.includes(name) && script.includes(SCOPE),
    );
    expect(others).toEqual([]);
    for (const name of scoped)
      expect(
        rootManifest.scripts?.[name]
          ?.split(' ')
          .slice(2, -1)
          .filter((target) => !target.startsWith(':')),
      ).toEqual([]);

    // moon fails a run that selects no task, and a scope may hold no package with an
    // integration task. The root is always in scope, so its no-op keeps that run valid.
    expect(rootTasks.integration?.script).toBe('true');
    expect(rootTasks.integration?.options?.cache).toBe(false);

    // The scope needs moon, so it follows the install, and must precede the run.
    // tools/ci-scope.ts reads the change from the merge commit's first parent.
    const share = [
      ['tasks', 'bun tools/ci-scope.ts --except zloz-team'],
      ['teams', 'bun tools/ci-scope.ts --only zloz-team'],
      ['integration', 'bun tools/ci-scope.ts'],
    ] as const;
    for (const [job, scope] of share) {
      const steps = ci.jobs[job]?.steps ?? [];
      const order = steps.flatMap(({ run }) => (run === undefined ? [] : [run.trim()]));
      expect(order.indexOf(scope)).toBeGreaterThan(order.indexOf('bun install --frozen-lockfile'));
      expect(order.indexOf(scope)).toBeLessThan(order.indexOf(`bun run ${scriptOfJob(job)}`));
      expect(steps.find(({ uses }) => uses?.startsWith('actions/checkout@'))?.with).toEqual({
        'fetch-depth': 2,
      });
    }
    // A job whose projects are all out of scope has nothing to select, so it skips
    // its run. Integration always has the root's no-op.
    for (const job of ['tasks', 'teams'])
      expect(ci.jobs[job]?.steps.find(({ run }) => run?.trim() === 'bun run ci:tasks')?.if).toBe(
        "env.MOON_SHARE != 'none'",
      );
  });

  test("a pull request reads main's cache, and main fills it without reading", () => {
    // main's run is the full one the release trains trust: it never reads a cache.
    expect(ci.env?.MOON_CACHE).toBe(
      "${{ github.event_name == 'pull_request' && 'read-write' || 'write' }}",
    );
    // Results and outputs are stored by content. `states` belongs to the checkout that
    // wrote it: restored into another, it made root:catalog hash every file.
    const path = '.moon/cache/blobs\n.moon/cache/manifests\n';
    for (const job of [...PARTS.keys()]) {
      const steps = ci.jobs[job]?.steps ?? [];
      const index = (action: string) =>
        steps.findIndex(({ uses }) => uses?.startsWith(`actions/cache/${action}@`));
      const run = steps.findIndex(({ run }) => run?.trim() === `bun run ${scriptOfJob(job)}`);
      const restore = steps[index('restore')];
      const save = steps[index('save')];
      expect(index('restore')).toBeGreaterThan(-1);
      expect(index('restore')).toBeLessThan(run);
      expect(index('save')).toBeGreaterThan(run);
      expect(restore?.if).toBe("github.event_name == 'pull_request'");
      expect(restore?.with).toEqual({
        path,
        key: `moon-${job}-\${{ github.sha }}`,
        'restore-keys': `moon-${job}-`,
      });
      // Only main saves, so a pull request can neither fill nor replace what others read.
      expect(save?.if).toBe("github.event_name == 'push'");
      expect(save?.with).toEqual({ path, key: `moon-${job}-\${{ github.sha }}` });
    }
  });

  test('CI qualifies every public API documentation build with declared outputs', () => {
    const documented = projects.filter(({ manifest }) => manifest.scripts?.docs !== undefined);
    expect(documented.map(({ id }) => id).sort()).toEqual(['foldkit-viz', 'foldkit-zloz']);
    expect(documented.filter(({ tasks }) => tasks.docs === undefined).map(({ id }) => id)).toEqual(
      [],
    );
    for (const project of documented) expect(project.tasks.docs?.outputs).toContain('docs/**/*');
    expect(rootManifest.scripts?.['ci:tasks']?.split(' ')).toContain(':docs');
  });

  test("moon compares against HEAD, as a pull request's shallow checkout has no main", () => {
    expect(ci.env?.MOON_BASE).toBe('HEAD');
    expect(inherited.taskOptions.runInCI).toBe('always');
  });
});

describe('project tasks are their package scripts', () => {
  const tasks = projects.flatMap((project) =>
    Object.entries(project.tasks).map(([task, config]) => ({ project, task, config })),
  );

  test('each task runs its script without its dependency builds', () => {
    const drift = tasks.flatMap(({ project, task, config }) => {
      if (config.script === PASS_THROUGH) return [];
      const scripts = project.manifest.scripts ?? {};
      const scriptName = scriptOf(project, task);
      const script = scriptName === undefined ? undefined : scripts[scriptName];
      if (script === undefined) return [`${project.id}:${task} has no package script`];
      const expected = strip(script, scripts).command + (ARGUMENTS.get(task) ?? '');
      return config.script === expected ? [] : [`${project.id}:${task}: ${expected}`];
    });
    expect(drift).toEqual([]);
  });

  test('moon builds what each script built first, through its dependencies', () => {
    const unreached = tasks.flatMap(({ project, task, config }) => {
      const scriptName = scriptOf(project, task);
      const script = scriptName === undefined ? undefined : project.manifest.scripts?.[scriptName];
      if (script === undefined) return [];
      const { builds, buildsItself } = strip(script, project.manifest.scripts ?? {});
      const deps = config.deps ?? [];
      const reachable = closure(project);
      return [
        ...builds
          .filter(
            (name) =>
              !(reachable.has(name) && deps.includes('^:build')) &&
              !deps.includes(`${byName.get(name)?.id}:build`),
          )
          .map((name) => `${project.id}:${task} no longer builds ${name}`),
        ...(buildsItself && !deps.includes('build')
          ? [`${project.id}:${task} skips its build`]
          : []),
      ];
    });
    expect(unreached).toEqual([]);
  });

  test('a dependency without a build of its own passes ^:build through', () => {
    const imported = new Set(projects.flatMap((project) => [...closure(project)]));
    const blocking = projects
      .filter(
        ({ manifest }) => imported.has(manifest.name) && manifest.scripts?.build === undefined,
      )
      .filter(
        ({ tasks: own }) =>
          own.build?.script !== PASS_THROUGH ||
          !own.build.deps?.includes('^:build') ||
          own.build.outputs?.[0] !== 'dist/moon-pass-through',
      )
      .map(({ id }) => id);
    expect(blocking).toEqual([]);
  });

  test('every build caches its deployable output and every task for a package script has one', () => {
    const builds = tasks.filter(
      ({ task, config }) => task === 'build' && config.script !== PASS_THROUGH,
    );
    for (const { project, config } of builds) {
      const output = project.id === 'web' ? '.cloudflare/output/v1/**/*' : 'dist/**/*';
      expect(config.outputs?.[0], project.id).toBe(output);
    }
    const missing = projects.flatMap((project) =>
      ['build', 'typecheck', 'test']
        .filter(
          (script) =>
            project.manifest.scripts?.[script] !== undefined && !(script in project.tasks),
        )
        .map((script) => `${project.id}:${script}`),
    );
    expect(missing).toEqual([]);
  });

  test('every root task names its inputs, which a root-level project does not default', () => {
    expect(
      Object.entries(rootTasks)
        .filter(([, task]) => task.options?.cache !== false && !task.inputs?.length)
        .map(([name]) => name),
    ).toEqual([]);
    expect(rootTasks.lint?.inputs).toEqual(['/**/*']);
    expect(rootTasks.format?.inputs).toEqual(['/**/*']);
  });

  test('the tests that rebuild packages run one at a time, invalidated by what they rebuild', () => {
    const integration = tasks.filter(({ task }) => task === 'integration');
    expect(integration.length).toBeGreaterThan(0);
    expect(
      integration
        .filter(
          ({ config }) => config.options?.mutex !== 'rebuilds-packages' || !config.inputs?.length,
        )
        .map(({ project }) => project.id),
    ).toEqual([]);
    const split = projects.filter(({ manifest }) =>
      ['test:integration', 'test:package'].some((name) => manifest.scripts?.[name] !== undefined),
    );
    expect(
      split.filter(({ tasks: own }) => own.integration === undefined).map(({ id }) => id),
    ).toEqual([]);
  });

  test('tasks that reach browsers, registries or the working tree are never cached', () => {
    const uncached = ['e2e', 'e2e-zloz', 'e2e-svg', 'pack-check', 'compat'];
    expect(
      tasks
        .filter(({ task, config }) => uncached.includes(task) && config.options?.cache !== false)
        .map(({ project, task }) => `${project.id}:${task}`),
    ).toEqual([]);
    expect(rootTasks['pre-commit']?.options?.cache).toBe(false);
    expect(rootTasks['pre-push']?.options?.cache).toBe(false);
  });
});

describe('moon leaves installs and files to the workspace', () => {
  test("no ignore pattern matches the checkout's own files", () => {
    // moon matches ignore patterns against paths from the workspace root, so where
    // the checkout lives cannot matter. A pattern that matched these would leave
    // tasks hashing nothing.
    const own = ['package.json', 'packages/foldkit-viz/src/plot/compile.ts'];
    const matching = workspace.hasher.ignorePatterns.filter((pattern) =>
      own.some((path) => new Glob(pattern).match(path)),
    );
    expect(matching).toEqual([]);
  });

  test('tasks are hashed from what git sees, plus the lockfile and catalog', async () => {
    expect(workspace.hasher.walkStrategy).toBe('vcs');
    // Explicit input globs do not consult git, so moon must ignore what git ignores.
    const listed = Bun.spawnSync(['git', 'ls-files', '--', '.gitignore', '**/.gitignore'], {
      cwd: root,
    });
    const files = new TextDecoder()
      .decode(listed.stdout)
      .split('\n')
      .filter((path) => path !== '');
    const ignored = (
      await Promise.all(
        files.map(async (file) => ({ base: dirname(file), lines: (await text(file)).split('\n') })),
      )
    ).flatMap(({ base, lines }) =>
      lines
        .map((line) => line.trim())
        .filter((line) => line !== '' && !line.startsWith('#'))
        .map((line) => {
          const name = line.replace(/\/$/, '');
          const prefix = base === '.' ? '' : `${base}/`;
          const glob = `**/${name.includes('/') ? prefix + name : prefix + '**/' + name}`.replace(
            '**/**/',
            '**/',
          );
          return line.endsWith('/') ? `${glob}/**` : glob;
        }),
    );
    expect(ignored.filter((pattern) => !workspace.hasher.ignorePatterns.includes(pattern))).toEqual(
      [],
    );
    expect(inherited.implicitInputs).toEqual(['/bun.lock', '/package.json', 'project://^']);
  });

  // Bun links a workspace package into a project that asks for it, and the
  // project's typecheck, lint and tests then read its source whether or not the
  // task depends on its build. `project://^` hashes the projects moon knows this
  // one depends on, one step out, so each project has to name them all. Without
  // that a cached result survives a change that breaks it, which is what kept the
  // cache out of CI (docs/adr/0133, docs/adr/0134).
  test('a project names every workspace package it can reach, however deep', () => {
    const missing = projects.flatMap((project) => {
      const named = new Set([...workspaceDeps(project).map(({ id }) => id), ...project.dependsOn]);
      return [...reach(project)]
        .filter((id) => !named.has(id))
        .map((id) => `${project.id} reaches ${id}`);
    });
    expect(missing).toEqual([]);
    // Every name is a project, so a typo cannot stand in for a dependency.
    expect(
      projects.flatMap(({ id, dependsOn }) =>
        dependsOn.filter((dep) => !byId.has(dep)).map((dep) => `${id}: ${dep}`),
      ),
    ).toEqual([]);
  });

  test('no installs, syncs or manifest rewrites on its own', () => {
    expect(workspace.pipeline).toEqual({
      installDependencies: false,
      syncProjects: false,
      syncWorkspace: false,
    });
    expect(toolchains.bun).toEqual({
      plugin: 'registry://ghcr.io/titon/bun_toolchain:1.0.5',
    });
    expect(toolchains.javascript).toEqual({
      plugin: 'registry://ghcr.io/titon/javascript_toolchain:1.3.2',
      packageManager: 'bun',
      inferTasksFromScripts: false,
      syncProjectWorkspaceDependencies: false,
      syncPackageManagerField: false,
      dedupeOnLockfileChange: false,
    });
  });
});

describe('git hooks', () => {
  test('are installed on purpose, and skip a checkout from before moon', () => {
    expect(workspace.vcs.sync).toBe(false);
    expect(workspace.vcs.hooks).toEqual({
      'pre-commit': ['[ ! -f moon.yml ] || bun moon run root:pre-commit'],
      'pre-push': ['[ ! -f moon.yml ] || bun moon run root:pre-push'],
    });
  });

  test('pre-push runs the CI check job in a fresh checkout', () => {
    expect(rootTasks['pre-commit']?.script).toBe('bun tools/pre-commit.ts');
    expect(rootTasks['pre-push']?.script).toBe('bun tools/ci-local.ts ci:check');
  });
});

// ── Files a project reads outside its own folder ──────────────────────────────

/** Inherited task files that add inputs to the projects carrying a tag. */
const taggedInputs = await Promise.all(
  [...new Glob('.moon/tasks/*.yml').scanSync({ cwd: root })].map((file) =>
    yaml<TaggedInputs>(file),
  ),
);

/** What every task of a project hashes besides its own folder, as workspace-relative globs. */
const extraInputs = (project: Project): ReadonlyArray<string> =>
  [
    ...inherited.implicitInputs,
    ...taggedInputs
      .filter(({ inheritedBy }) => inheritedBy?.tags?.some((tag) => project.tags.includes(tag)))
      .flatMap(({ implicitInputs }) => implicitInputs ?? []),
    ...Object.values(project.tasks).flatMap(({ inputs }) => inputs ?? []),
  ].map((glob) => glob.replace(/^\//, ''));

/** Code no moon task runs: browser evidence scripts and spikes. */
const NOT_RUN = /\/(evidence|spikes)\//;
const CODE = /\.(ts|tsx|mts|js|mjs|astro)$/;
const RELATIVE = /['"`](\.\.\/[^'"`$\s]*)/g;

/**
 * Relative paths in a project's code that are not reads of another folder, as
 * `file :: literal`, each with why.
 */
const NOT_READS: ReadonlyMap<string, string> = new Map([
  [
    'apps/web/playwright.zloz.config.ts :: ../../apps/zloz-demo/evidence/v3-completion/playwright-results.json',
    'the Playwright JSON reporter writes this generated output; no task reads it as an input',
  ],
  [
    'apps/web/playwright.zloz.config.ts :: ../../apps/zloz-demo/evidence/v3-completion/browser-artifacts',
    'Playwright writes screenshots and traces here; the uncached browser task does not read them as inputs',
  ],
  [
    'apps/promo/test/comparison-source.test.ts :: ../../',
    "the apps folder, as the source collector's base; it reads promo's files and apps/web/src (the reads-web-sources tag)",
  ],
  [
    'apps/promo/test/comparison-state.test.ts :: ../../secret',
    'a path outside the sources that the collector must refuse',
  ],
  [
    'apps/promo/test/source-lines.test.ts :: ../../secret',
    'a path outside the sources that the reader must refuse',
  ],
  [
    'infra/tech-radar/alchemy.run.ts :: ../../apps/tech-radar',
    'a path handed to Alchemy at deploy time; the only moon task, typecheck, does not read it',
  ],
  [
    'infra/zloz/alchemy.run.ts :: ../../apps/zloz-demo',
    'a path handed to Alchemy at deploy time; the only moon task, typecheck, does not read it',
  ],
  [
    'infra/zloz/alchemy.run.ts :: ../../packages/foldkit-zloz*/**',
    'a path handed to Alchemy at deploy time; the only moon task, typecheck, does not read it',
  ],
  [
    'infra/zloz/alchemy.run.ts :: ../../packages/astro-effect-ui/**',
    'a path handed to Alchemy at deploy time; the only moon task, typecheck, does not read it',
  ],
  [
    'infra/zloz/alchemy.run.ts :: ../../packages/foldkit-viz/**',
    'a path handed to Alchemy at deploy time; the only moon task, typecheck, does not read it',
  ],
  [
    'infra/zloz/alchemy.run.ts :: ../../docs/assets/zloz/final/*.svg',
    'a path handed to Alchemy at deploy time; the only moon task, typecheck, does not read it',
  ],
  [
    'packages/foldkit-zloz-cli/test/package.test.ts :: ../../..',
    'the repository root, as the working directory for packing; its integration inputs cover the packages',
  ],
  [
    'packages/foldkit-zloz/test/package.test.ts :: ../../..',
    'the repository root, as the working directory for packing; its integration inputs cover the packages',
  ],

  [
    'apps/docs/astro.config.ts :: ../../',
    'the repository root, for links to repository files; the site reads only docs/',
  ],
  [
    'apps/docs/test/repoDocs.test.ts :: ../../packages/effect-three/src/index.ts',
    'a link the test rewrites, not a file it reads',
  ],
  [
    'packages/effect-three/scripts/check-single-effect.ts :: ../../..',
    'the repository root, from which it reads every workspace manifest (the reads-workspace-manifests tag) and the install (bun.lock)',
  ],
  [
    'packages/foldkit-zloz-alchemy/test/package.test.ts :: ../../src/descriptor',
    'text the test expects in packed output, not a file it reads',
  ],
  [
    'packages/foldkit-zloz-force/test/package.test.ts :: ../../..',
    'the repository root, as the working directory for packing; its integration inputs cover the packages',
  ],
  [
    'packages/foldkit-zloz-mermaid/test/package.test.ts :: ../../..',
    'the repository root, as the working directory for packing; its integration inputs cover the packages',
  ],
]);

const tracked = (dir: string): ReadonlyArray<string> =>
  new TextDecoder()
    .decode(Bun.spawnSync(['git', 'ls-files', dir], { cwd: root }).stdout)
    .split('\n')
    .filter((file) => CODE.test(file) && !NOT_RUN.test(file));

/** Each relative path in a project's code that leaves its folder and its dependencies. */
function outsideReads(
  project: Project,
): ReadonlyArray<{ readonly key: string; readonly target: string }> {
  const dependencies = [...closure(project)].flatMap((name) => byName.get(name)?.dir ?? []);
  const within = (target: string, dir: string) => target === dir || target.startsWith(`${dir}/`);
  return tracked(project.dir).flatMap((file) =>
    [...readFileSync(join(root, file), 'utf8').matchAll(RELATIVE)].flatMap(([, literal = '']) => {
      // An import query such as ?raw names the same file; a glob reads under its prefix.
      const path = literal.replace(/\?.*$/, '').replace(/[*{].*$/, '');
      const target = normalize(join(dirname(file), path)).replace(/\/$/, '');
      if (target.startsWith('..') || within(target, project.dir)) return [];
      if (dependencies.some((dir) => within(target, dir))) return [];
      return [{ key: `${file} :: ${literal}`, target }];
    }),
  );
}

describe('files a project reads outside its folder', () => {
  const reads = projects.flatMap((project) =>
    outsideReads(project).map((read) => ({ project, ...read })),
  );

  test("are hashed into its tasks' inputs, or explained as not reads", () => {
    const unhashed = reads
      .filter(({ key }) => !NOT_READS.has(key))
      .filter(
        ({ project, target }) =>
          !extraInputs(project).some(
            (glob) => new Glob(glob).match(target) || new Glob(glob).match(`${target}/file`),
          ),
      )
      .map(({ key, target }) => `${key} (reads ${target})`);
    expect(unhashed).toEqual([]);
  });

  test('every explanation still matches a path in the code', () => {
    const found = new Set(reads.map(({ key }) => key));
    expect([...NOT_READS.keys()].filter((key) => !found.has(key))).toEqual([]);
  });
});

describe('the train prepare workflow', () => {
  test("runs for every package the train's script stages", async () => {
    interface Triggered {
      readonly on: { readonly pull_request: { readonly paths: ReadonlyArray<string> } };
    }
    const { paths } = (await yaml<Triggered>('.github/workflows/train-prepare.yml')).on
      .pull_request;
    const script = await text('.github/scripts/effect-ui-next.mjs');
    const listed = /const components = \[([^\]]+)\]/.exec(script)?.[1] ?? '';
    const components = [...listed.matchAll(/'([^']+)'/g)].map(([, name]) => name);
    expect(components.length).toBeGreaterThan(0);
    expect(components.filter((name) => !paths.includes(`packages/${name}/package.json`))).toEqual(
      [],
    );
    expect(paths).toContain('.github/scripts/effect-ui-next.mjs');
  });
});

test('held main commits skip direct deployments and the post-CI staging candidate', async () => {
  type Deployment = { jobs: Record<string, { if?: string; needs?: string }> };
  for (const file of ['deploy-cf', 'deploy-tech-radar', 'deploy-zloz', 'pages']) {
    const { jobs } = await yaml<Deployment>(`.github/workflows/${file}.yml`);
    const job = file === 'pages' ? jobs.build : jobs.deploy;
    expect(job.if).toContain(
      "github.event_name != 'push' || !contains(github.event.head_commit.message, '[hold deploy]')",
    );
    if (file === 'pages') expect(jobs.deploy.needs).toBe('build');
  }
  const { jobs } = await yaml<Deployment>('.github/workflows/deploy-teams-staging.yml');
  expect(jobs.candidate.if).toContain("github.event_name == 'workflow_dispatch' ||");
  expect(jobs.candidate.if).toContain(
    "!contains(github.event.workflow_run.head_commit.message, '[hold deploy]')",
  );
  expect(jobs.deploy.needs).toBe('candidate');
});
