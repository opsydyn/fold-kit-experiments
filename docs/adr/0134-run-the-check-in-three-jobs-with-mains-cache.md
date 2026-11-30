# ADR 0134 — Run the check in three jobs and let pull requests read main's cache

Accepted on 2026-11-29 for CI. It takes up three items
[ADR 0133](0133-scope-a-pull-request-to-the-projects-it-affects.md) left undone and
replaces its ninth decision. Review when a release train is held up by the length of
main's run, or when the cache's size is measured after a week of use.

## Context

After ADR 0133 a pull request ran only the projects it affects, and `check` was still one
job. On a green run of `main` (`d5e75331`, moon 2.5.4) it took 13m17s:

| Part                                             | Time      |
| ------------------------------------------------ | --------- |
| Setup: checkout, install, browser                | about 37s |
| First moon run, 101 tasks                        | 9m36s     |
| Second moon run, `:integration`, 9 run, 8 cached | 2m59s     |

`zloz-team:test` took 5m58s. It started 3m38s into the first run, after the builds and
the typecheck it shares a mutex with, and every other task had finished 4m45s before it
did. Its browser tests in `runtime.test.ts` and `questmancer.test.ts` are 300 of its 332
seconds. The nine integration tasks ran one after another, as they must: each rebuilds
and packs packages. The other four jobs took between 45 seconds and four minutes.

CI kept no moon cache between runs, because 23 tasks read a workspace dependency's
source without declaring it (ADR 0133). After `astro-effect-ui`'s exported options type
changed, `astro-foldkit:typecheck` was still served from the cache.

## Decision

1. **Every task hashes the workspace packages its project can reach.**
   `.moon/tasks/all.yml` adds `project://^` to every task's inputs: every file of the
   projects this one depends on, one step out. moon reads those from `workspace:`
   entries in a manifest. Three projects name what it cannot infer, with `dependsOn` in
   their `moon.yml`: `astro-foldkit` pins the renderer by a version the workspace's own
   satisfies, and `foldkit-zloz-force` and `foldkit-viz-py` reach `effect-three` through
   Viz. `tools/ci-parity.test.ts` works out from the manifests what Bun links into each
   project, follows it all the way, and fails for a project that does not name it all.
2. **A pull request restores main's latest cache.** Each part of the check restores it
   under its own key (`moon-tasks-`, `moon-teams-`, `moon-integration-`), so a task whose
   inputs main has already run is not run again. What is kept is `.moon/cache/blobs` and
   `.moon/cache/manifests`: results and outputs, stored by content. The rest of
   `.moon/cache` is the state of the checkout that wrote it.
3. **A push to main never reads the cache, and saves it.** `MOON_CACHE` is `write` on a
   push: every task runs, and its result is stored. The release trains publish only from a
   main run, and that run stays the full one. Only main saves, so a pull request can
   neither fill nor replace what other pull requests read.
4. **The check is three jobs and a gate.** `tasks` runs every project but Teams, `teams`
   runs Teams, and `integration` runs the tests that rebuild and pack. `check` needs all
   three and passes when each has. It keeps the name branch protection requires, and it
   always runs: a job that needs a failed job is skipped otherwise, and GitHub counts a
   skipped required check as passed.
5. **Two jobs share one script by project.** `tasks` and `teams` both run `ci:tasks`.
   `tools/ci-scope.ts --except zloz-team` and `--only zloz-team` give each its share of
   the scope, on a push as well as a pull request. A job with none of its projects in
   scope sets `MOON_SHARE=none` and skips its run.
6. **`ci:check` still runs it all in one checkout.** It is `ci:tasks` and then
   `ci:integration`, which is what the pre-push hook and `ci:clean` run.
7. **`ci:tasks` names no target.** `root:format`, `root:catalog` and `root:skills` became
   `:format`, `:catalog` and `:skills`. Only the root has those tasks, and a named target
   runs whatever the scope, so Teams' job would have run the root's.

## Evidence

Tried on moon 2.6.6 before the change, and again after:

| Case                                                               | Before      | After |
| ------------------------------------------------------------------ | ----------- | ----- |
| Tasks missing a reachable project from their inputs, of 127        | not counted | 0     |
| `astro-foldkit:typecheck` and `:test` after a renderer type change | cached      | run   |
| `foldkit-zloz-force:typecheck` after an `effect-three` source edit | not tried   | run   |
| A fully cached run of 60 tasks                                     | 0.65s       | 0.81s |

moon's own alternatives were tried and set aside. `project!=zloz-team` in a query did not
leave the project out, so the scope tool lists the other projects. `cacheStrategy:
'outputs'` kept a dependent's cached typecheck after its dependency's `dist/` changed
([moon 2.6 notes](../releases/moon-2.6.md)). `moon run --job` and `--job-total` split
tasks across runners by position, which cannot shorten one six-minute task, and a share
that selects no task fails the run.

The cache was then carried between checkouts by hand, as `actions/cache` will carry it.
The 98 tasks of the `tasks` job were run in this checkout with `MOON_CACHE=write`, which
took 3m04s on a 4-core machine and ran all 98 although every one was cached. The two
folders were copied into a fresh shallow clone elsewhere, with no `dist/` in it:

| In the clone                             | Tasks run, of 98 |
| ---------------------------------------- | ---------------- |
| Nothing changed                          | 0, in 2 seconds  |
| One line added to `foldkit-viz`'s source | 16               |

The 16 were in Viz, in the four projects with a task that depends on it (`foldkit-viz-py`,
`foldkit-zloz`, `foldkit-zloz-force` and `promo`) and in the root. Web and Teams install
the published Viz, and stayed cached. All 24 `dist/` folders were restored. Of the 18
integration tasks, 17 were cached, the other being the root's no-op.

Copying the whole of `.moon/cache` did not work. With the first checkout's `states`
folder in place, `root:catalog` hashed 4,340 files in the clone where it hashes 43, so it
and two more root tasks missed the cache, and would miss it on every change.

The pull request that made this change ran every task from an empty cache, since `main`
had none to restore and the workflow itself had changed
([run 46325081402](https://github.com/opsydyn/fold-kit-experiments/actions/runs/46325081402)):

| Job           | Whole job | Its moon run |
| ------------- | --------- | ------------ |
| `tasks`       | 4m56s     | 4m09s        |
| `integration` | 4m34s     | 4m07s        |
| `teams`       | 6m30s     | 5m50s        |
| `check`       | 4s        |              |

The gate reported 6m37s after the run was created, against 13m17s for the one job. In
that run one Teams browser test failed, after all 242 had run, so `teams` and the gate
were red: the gate did what it is for.

The first pull request after the change merged restored all three caches
([run 46388176493](https://github.com/opsydyn/fold-kit-experiments/actions/runs/46388176493)).
It changed one file at the repository root:

| Job           | Whole job | Tasks cached | Cache restored |
| ------------- | --------- | ------------ | -------------- |
| `tasks`       | 1m23s     | 96 of 98     | 44 MB          |
| `teams`       | 50s       | 6 of 6       | 9 MB           |
| `integration` | 31s       | 17 of 18     | 2 MB           |

The gate reported 1m30s after the run was created. That run also showed a fault: it was
scoped to all 31 projects, not to the root. Under `CI`, moon 2.6 calls every task affected
that always runs in CI ([moon 2.6 notes](../releases/moon-2.6.md)), which the local trials
of the scope tool never set. The cache is why it cost seconds: `teams` hashed six tasks
it should have skipped. `tools/ci-scope.ts` now asks moon without `CI`.

## Consequences

- A full run waits for its slowest part, not for the sum of them.
- A pull request that changes only a root tool, the workflow or `.moon/workspace.yml`
  still asks for every task, and now takes most of them from main's cache. One that
  changes the lockfile or the root manifest changes every hash, and runs everything.
- A scoped pull request gains less: the builds its projects depend on are restored
  instead of rebuilt.
- A pull request's cached result is main's result for the same inputs. What a task reads
  without declaring it is still not hashed: the runner image, Node.js, and the network.
  A break from one of those shows on main's run, which reads no cache.
- The check uses three runners where it used one, and each installs the workspace.
  A pull request that does not touch Teams still starts its job, which stops after the
  scope step.
- Each push to main saves three caches, about 55 MB between them. GitHub keeps 10 GB for
  the repository and evicts the least recently used, so old ones go on their own.
- Dependents rerun more often locally. An edit to any file of a package now changes the
  hash of every task in the projects that link it, which is what closes the gap.

## Not done

- **Let main read the cache.** It would shorten main's run, and with it the wait before a
  release train. It changes what a passing main run means, so it is left as a decision
  for its own change: set `MOON_CACHE` to `read-write` on a push.
- **Split the Teams browser tests in two.** `runtime.test.ts` is 226 seconds of its
  tests and one file, so a second job would need the file split first.
- **Cache the other four jobs.** Their builds take seconds.
- **Skip a job whose projects are out of scope before it starts.** That needs a job that
  works out the scope first, which every other job would then wait for.

## Options considered

- **One job, with the cache.** A full run on main would still take thirteen minutes.
- **Splitting by task with `moon run --job`.** See the evidence above.
- **A task of its own for the Teams browser tests.** Each task runs its package script
  (`tools/ci-parity.test.ts`), so it needed a second script, and `bun run test` in Teams
  would no longer run them. Splitting by project changes no script.
- **moon's remote cache.** It needs a `bazel-remote` server or Depot. `actions/cache`
  needs neither.
