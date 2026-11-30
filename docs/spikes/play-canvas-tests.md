# Mount-driven tests without a browser

A spike from 30 November 2026, on Effect UI snapshot `6679263`. It asks whether a Teams
case that a browser test drives through a mount can run as a Play test instead, what the
Play test catches, and whether that shortens the Teams job.

**Finding: worth having beside the browser test, not in place of it, and it does not
shorten the job.**

## The case

The Balanced Coupling map draws its chart only when its own column is 300px or wider. The
width comes from a mount, `ObserveCouplingWidth`, whose body is a `ResizeObserver`.

- **Browser.** "Balanced Coupling map is read-only, responsive and preserves hidden
  assessment saves" in `apps/zloz-team/test/runtime.test.ts` resizes a real page to 360px
  and 390px, waits 100 ms, measures the column and expects twelve marks or none.
- **Play.** [`apps/zloz-team/test/coupling-play.test.ts`](https://github.com/opsydyn/fold-kit-experiments/blob/main/apps/zloz-team/test/coupling-play.test.ts)
  mounts the map's view and update in a fixture component on the test host. The host
  records the mount and never runs its body, and `play.mounted` sends the width the body
  would have sent.

## What it took

- The mount definition is exported, since `play.mounted` and `play.expectMount` match by
  it. Nothing else in the app changed.
- The map is a view function and not a component, so the test wraps it in one, with a
  button that shows and clears the connection notice.
- `Play.custom` was not needed. It is for a host of our own, and the test host is enough.

## Time

| Test                             | Time                                           |
| -------------------------------- | ---------------------------------------------- |
| Browser case, on main's last run | 4.6 s, in a file that needs the stack started  |
| Play file, two tests             | 0.27 s for the file, under 60 ms for the tests |

The Teams tests took 351 s on that run. This case is 4.6 s of them, and it also checks
roles, saves, themes and a screenshot, which stay in the browser. Moving its mount-driven
part saves nothing measurable. The roadmap item assumed there were canvas cases that are
mostly mount logic; the long ones are flows across two signed-in sessions and a Worker.

## What it catches

Each break was made in the source and the Play file rerun.

| Break                                | Play test | Browser test                        |
| ------------------------------------ | --------- | ----------------------------------- |
| The mount is removed from the column | fails     | fails: no chart at any width        |
| The threshold is 320, not 300        | fails     | passes unless a column lands on 300 |
| The width is rounded up, not down    | fails     | passes                              |
| The column loses its key             | passes    | not run                             |

- **Exact widths.** The Play test sends 299.9, 300.4, 280 and 390. The browser test
  expects `measured >= 300 ? 12 : 0`, which follows whatever the page measured, so it
  holds on either side of the threshold.
- **The wiring.** `expectMount` fails when the view stops asking for the mount, and a
  stream mount takes one result after another, so a resize after the first is covered.
- **The observer staying put.** The test shows and clears the notice above the map and
  checks the host still holds the same mount on the same node.

### The key

The column was given a key on 29 November: a notice going just after a page loaded
rebuilt every unkeyed sibling after it, and restarted the observer. Removing the key does
not fail the Play test. A probe run against each snapshot on disk shows why:

| Snapshot  | Unkeyed sibling after a notice that comes or goes |
| --------- | ------------------------------------------------- |
| `77dcd92` | rebuilt                                           |
| `1b89db4` | kept                                              |
| `6679263` | kept                                              |

The renderer changed between `77dcd92` and `1b89db4`, and the key is no longer what keeps
the column. It stays: it costs nothing and says what must not move. The same check on
`77dcd92` would have failed, so a Play test would have found the fault that took a
flaking browser test to find.

## What it cannot catch

- **The mount's body.** The `ResizeObserver`, its first report and its disconnect never
  run on the test host.
- **Layout.** Whether a 390px page gives the column 300px, and whether the page scrolls
  sideways, are CSS.
- **The real page.** The fixture supplies its own parent message and notice. The board's
  wiring of both is covered only in the browser.

## Things that went wrong on the way

- A fixture view that returned an array rendered nothing, with no error. It needs one
  root element.
- A recorded mount's element is `node`. Comparing a property that does not exist compares
  `undefined` with `undefined`, and passed. The control that should have failed is what
  showed it.

## Recommendation

Write a Play test when a view's behaviour hangs on what a mount reports: thresholds,
rounding, a mount that must survive a re-render. Keep one browser case per mount for its
body and the layout. Do not expect it to shorten the Teams job.

## Running it

```sh
cd apps/zloz-team && bun test test/coupling-play.test.ts
```
