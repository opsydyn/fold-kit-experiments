# moon 2.6 release notes

The workspace moves from moon `2.5.4` to `2.6.6` (`@moonrepo/cli`), the latest release on
29 November 2026. This note records what changed upstream that matters here, what changed
in this repository, and a review of the moon features we do not use.

Sources: moon's [changelog](https://github.com/moonrepo/moon/blob/master/CHANGELOG.md) and
the docs and blog sources in the same repository. `moonrepo.dev` itself could not be
reached from the session that did this review, so nothing here was read from the rendered
site.

## What changed upstream that matters here

- **Ignore patterns match paths from the workspace root** (2.6.4). Before, moon matched
  `hasher.ignorePatterns` against absolute paths, so `**/.worktrees/**` ignored every file
  of a checkout that itself lived in a `.worktrees` folder, and we left the pattern out.
- **Only `.moon/toolchains.*` and `.moon/extensions.*` are inputs of every task** (2.6.3).
  An edit to `.moon/workspace.yml` no longer changes every task's hash.
- **Hash manifests live in the content-addressed store** (2.6.0), not in
  `.moon/cache/hashes`. `moon hash <hash>` still prints one.
- **A faster job dispatcher** (2.6.0). Not measurable here: a fully cached run of 60 tasks
  took under a second on both versions.
- **New task options** `expectFailure` and `envOverride`, dependency `type`
  (`required`, `cleanup`, `wait`) and `--output-style`. None is used yet.

The 2.6 upgrade notes list six behaviour changes. None applies: no task is persistent,
nothing runs `moon check` or `moon mcp`, no dependency sets `env`, and no tool reads the
JSON keys that were renamed (`runInCi` to `runInCI`, `schema` to `$schema`, `typeOf` to
`type`).

One change the notes do not list did apply, and was found only on the first pull request
after the upgrade. With `CI` set to anything, `moon query affected` now reports every
task whose `runInCI` is `always` as affected, with `other: true`. Every task here is
`always`, so `tools/ci-scope.ts` scoped a one-file pull request to all 31 projects. On
`2.5.4` the same query in CI answered from the changed files, and pull requests were
scoped to two and to eight projects. The tool now runs its queries without `CI`.

## What changed here

- `@moonrepo/cli` is `2.6.6`. The task and project graphs are the same as on `2.5.4` apart
  from the narrower `.moon` input and the two new options at their defaults. Every task's
  hash changed once, so the first run after the upgrade starts from an empty cache.
- `.moon/workspace.yml` ignores `**/.worktrees/**`, and `tools/ci-parity.test.ts` no longer
  exempts it. Measured on `2.6.6`: with one worktree under `.worktrees/`, `root:format`
  hashed 8,676 files in the checkout holding it, the repository's 4,338 twice. In a
  checkout inside `.worktrees/` with the pattern set, it hashed 4,338. Both checkouts now
  hash the same files, so the shared worktree cache can serve one from the other.

## Review: what moon offers that we did not use

The first two were taken up in the same change, and
[ADR 0134](../adr/0134-run-the-check-in-three-jobs-with-mains-cache.md) records how.

1. **Keep the cache between CI runs.** It was blocked by
   [ADR 0133](../adr/0133-scope-a-pull-request-to-the-projects-it-affects.md)'s gap: some
   tasks read a workspace dependency's source without declaring it, so a kept cache could
   pass a project its dependency broke. moon has an input for this, `project://^`, every
   file of the projects this one depends on. It expands only for dependencies a manifest
   declares with `workspace:`, so the projects that reach a workspace package another way
   name it with `dependsOn`. With the gap closed, pull requests restore main's cache
   through `actions/cache`. moon's remote cache (`remote` in the workspace config) needs a
   `bazel-remote` server or Depot, and moon documents no backend on GitHub's own cache.
2. **Split the long job.** `moon run --job <index> --job-total <total>` shards a run
   across runners by task. The check was split by project instead, since one task is six
   of its thirteen minutes and a share that selects no task fails the run.
3. **Not worth adopting:**
   - `cacheStrategy: 'outputs'` on `^:build` dependencies, which reruns a dependent only
     when the dependency's built files change. Tried on `foldkit-zloz-elk:typecheck`: it
     kept the cached result after a test-only edit in `foldkit-zloz`, as intended, and
     also after a new exported type had changed `foldkit-zloz`'s `dist/`. The hasher
     ignores `**/dist/**`, which may be why. Unsafe as configured.
   - The daemon (`unstable_daemon`). It keeps the graphs warm between local runs and never
     runs in CI. Cached runs already take under a second.
   - `hasher.optimization: performance`, `moon docker`, the toolchain installer and
     `moonrepo/setup-toolchain`. Installs stay explicit here, and Bun comes from
     `package.json`.

Already on: `experiments.casOutputsCache`, `cache.unstable_sharedWorktreeCache` and
`hasher.walkStrategy: vcs`. Async graph building, async affected tracking and native file
hashing have been defaults since 2.5.
