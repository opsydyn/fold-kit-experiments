# ADR 0133 — Scope a pull request's check job to the projects it affects

Accepted on 2026-11-28 for CI. [ADR 0134](0134-run-the-check-in-three-jobs-with-mains-cache.md)
replaces decision 9 and takes up three of the items under "Not done": the tasks declare
what they read, pull requests read main's cache, and the check is three jobs.

## Context

Every pull request ran every task. On a green run of `main` (`53e15881`) the `check`
job took 12m26s:

| Part                                | Time      |
| ----------------------------------- | --------- |
| Setup: checkout, install, browser   | about 45s |
| First moon run, 100 tasks           | 8m42s     |
| Second moon run, `:integration`, 16 | 2m52s     |

`zloz-team:test` took 5m55s of the first run and was the only task running for its
last 4m21s. Of its 333 seconds of tests, 45 browser tests in `runtime.test.ts` took
217 and one in `questmancer.test.ts` took 86; the other 23 files took under 15. The
eight integration tasks ran one after another. The other four jobs finish in under
three and a half minutes, so `check` is the wait.

Nothing was skipped or reused. `.moon/tasks/all.yml` sets `runInCI: always`, and CI
starts from an empty moon cache.

moon 2.5.4 was tried against this repository before anything was changed:

- **`moon run` runs what it is asked for, in CI as well.** Its affected filter is
  opt-in (`--affected`, or `MOON_AFFECTED`), and it follows only the inputs and
  dependencies a task declares. With `packages/astro-effect-ui` changed, it did not
  select `astro-foldkit:typecheck` or `astro-foldkit:test`, which import that package's
  source. `--include-relations` and `--downstream deep` add the tasks that depend on
  its build, not those two.
- **The cache has the same gap.** After the exported options type of
  `astro-effect-ui` was changed, `astro-foldkit:typecheck` was still served from the
  cache with the same hash.
- **The gap is 23 of 125 tasks.** Each belongs to a project with a workspace
  dependency that the task does not reach through its own dependencies:
  `astro-foldkit` (test, typecheck), `foldkit-viz` (six tasks), `foldkit-zloz` (four),
  `web` (integration), the three effect-three adapters (lint), and seven root tasks.
- **`--query` narrows `:task` selectors only.** A named target such as
  `web:integration` runs whatever the query says.
- **A run that selects no task fails**, with "No tasks found".

## Decision

1. **A pull request's `check` job runs the projects the change affects.**
   `tools/ci-scope.ts` runs after the install and works them out.
2. **Projects are the unit, not tasks.** Every task of a selected project runs, so the
   selection does not rest on what each task declares.
3. **The selection is a union.** moon is asked twice, each time with dependents
   followed all the way: by project, which follows the project graph, and by task,
   which follows declared inputs. The first finds a package and everything that depends
   on it. The second finds a project whose task reads a file outside its own folder,
   such as every manifest or the docs folder. The root project is always included.
4. **The scope reaches moon as one argument.** The tool writes
   `MOON_SCOPE=--query=project=[a,b,c]` to the job's environment, and `ci:check` ends
   each of its two moon runs with `$MOON_SCOPE`. Unset, as it is locally and on a push,
   it expands to nothing.
5. **A push to `main` runs every task.** The Zloz release train publishes only from a
   commit whose own run concluded `success`, and that run stays the full one.
6. **Anything unclear runs everything**: a checkout that is not a merge commit, a
   query moon could not answer, and a change to a file that affects every task without
   being an input of each. Those are the workflow, moon's configuration, a root tool,
   the lockfile and the root manifest.
7. **The root has a no-op `integration` task.** The root is always in scope, so the
   second moon run always selects something.
8. **The checkout fetches two commits.** A pull request is checked out as its merge
   commit, whose first parent is the base branch. That is the whole change.
9. **The moon cache is still not kept between CI runs.** Until the 23 tasks above
   declare what they read, a kept cache would pass a project whose dependency broke it.

## Evidence

The tool was run in shallow clones of real merge commits, one change each. The
workspace has 31 projects.

| Change                           | Projects selected                                                         |
| -------------------------------- | ------------------------------------------------------------------------- |
| An ADR                           | docs, root                                                                |
| `apps/zloz-team` test            | root, zloz-team                                                           |
| `apps/zloz-server` source        | root, zloz-server, zloz-team                                              |
| `packages/foldkit-dash` source   | foldkit-dash, root, web                                                   |
| `packages/astro-effect-ui`       | astro-effect-ui, astro-foldkit, root, web                                 |
| `packages/foldkit-dash` manifest | those of its source, effect-three and its three adapters, foldkit-viz     |
| `packages/foldkit-viz` source    | foldkit-viz, foldkit-viz-py, five foldkit-zloz packages, promo, root, web |

`ci:check` was then run with two of those scopes, with moon's cache off, on a 4-core
machine. CI's full run is 116 tasks in 11m34s on a 4-core runner; the two machines are
not the same, so read these as sizes and not as a ratio.

| Scope                   | Tasks | Time  |
| ----------------------- | ----- | ----- |
| docs, root              | 9     | 36s   |
| foldkit-dash, root, web | 17    | 1m50s |

## Consequences

- A pull request that touches one package waits for that package, its dependents and
  the root checks.
- A pull request that touches `apps/zloz-team` still waits about six minutes for its
  tests. One that changes a manifest, the lockfile, a root tool or the workflow runs
  everything. This pull request is one of those.
- A green `check` on a pull request no longer means every task ran. A break in a
  project that neither the project graph nor a declared input connects to the change
  shows on `main`'s run. `tools/ci-parity.test.ts` already requires each project's
  reads outside its folder to be declared, which is what keeps that set small.
- The selection errs wide. A manifest change selects effect-three, which reads every
  manifest, and then everything downstream of it.
- The other four jobs run as before. Their scripts name their targets, which a query
  does not narrow, and none of them is the wait.

## Not done

In the order they would pay:

- **Split the Teams browser tests from its unit tests**, into a job of their own, and
  run `:integration` beside the first moon run, not after it. The worst case then falls
  from about 12.5 minutes to the browser suite's six.
- **Shorten the browser suite.** Five of its tests take 107 seconds between them and
  are named for expiry, renewal and recovery. `moon ci --job` can split the rest.
- **Keep the moon cache between runs**, after the 23 tasks declare what they read. The
  same gap is in the cached local run behind the pre-push hook today.
- **Skip the other jobs** when none of their projects is in scope.

## Options considered

- **moon's affected filter**, through `MOON_AFFECTED`. It needs no tool, and it skipped
  a dependent project's typecheck and tests.
- **`moon ci`.** It selects the same tasks as the filter.
- **Selecting by the project graph alone.** It missed effect-three for a manifest
  change: effect-three reads every manifest, and depends on none of those packages.
- **A deep checkout and a diff against the base branch.** The merge commit's first
  parent gives the same change from two commits.
