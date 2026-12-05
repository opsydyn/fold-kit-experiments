# Alchemy 2.0.0-beta.88 release notes

Every Alchemy package moves from `2.0.0-beta.85` to `2.0.0-beta.88` (`alchemy`,
`@alchemy.run/cloudflare`, `frontend-frameworks`, `domain`, `better-auth` and `sql`), and
`@opsydyn/foldkit-zloz-alchemy` qualifies beta.88 in place of beta.85.
`experiments/alchemy-domain-fidelity` stays on beta.85: it records that version.

Source: [Alchemy 2.0.0-beta.88](https://alchemy.run/blog/2026-12-01-beta-88/).

## Effect

The post says Effect peers move to `~4.1.7`. The published packages peer on `effect ~4.2.0`.
The repository is already on Effect 4.2.0, which beta.85 accepted only through a loose
`^4.1.0` peer. beta.88 is the first Alchemy built for the Effect we run.
`check-single-effect.ts` still finds one Effect.

## What changed upstream that matters here

The post lists 24 breaking changes. For us, the Domain and Cloudflare-hosting changes matter.
Several are not in the post:

- **A command's instance id is part of its input.** `Domain.Command` has no `target`. The
  aggregate declares `keyOf`, and `send(command, options)` takes no id. Over RPC the payload
  is `{ commandId, input }`, with the id inside `input`.
- **Aggregates can't be read by clients.** Aggregate `read` and Api `aggregates` are gone.
  Clients read a View, and a never-written View key reads as `state: null`, not the
  aggregate's `initial`. The aggregate client's `state(id)` is now `get(id)`.
- **A guarded View's `validate` comes from its Layer.** A View with `middleware` or
  `rejects` takes `View.toLayer(Effect.succeed(validate))`, passed to
  `model.layer(handlers)`. Without it the model dies with `UnvalidatedRead` when it is built,
  not when it is compiled.
- **`Domain.verify` is gone.** `Kernel.make(model.definitions)` runs the same checks with no
  handlers or Layers, and fails with a `DefinitionError` for each problem.
- **`CommandIdReused`.** A command id resent with another input fails in the engine, where
  beta.85 returned the first receipt. Every client error also includes `ConsistencyTimeout`.
- **Cloudflare hosting moved and changed layout.** `@alchemy.run/cloudflare/Domain` is now
  `@alchemy.run/domain/Cloudflare`. A model is hosted in one Durable Object class
  (`<Model>.Domain`). The first deploy moves existing objects into it and deletes the old
  classes as they empty. Stacks that deploy a model register `DomainCloudflare.providers()`
  beside `Cloudflare.providers()`.
- **Type fix.** The `exactOptionalPropertyTypes` failure on aggregates is gone. The one on
  state-less Views remains.

## What changed here

- `foldkit-zloz-alchemy`'s five diagram commands carry `diagramKey` in their input, and the
  aggregate keys on it. An engine `CommandIdReused` maps to the existing public
  `OperationIdReused` (`OperationIdMismatch` for relationship decisions), so callers see no
  new error.
- `DiagramDomain` gains `handlers`, the two guarded Views' Layers. Hosts call
  `domain.model.layer(domain.handlers)`, never `model.layer(Layer.empty)`, which now dies.
- `inspectAlchemyModel` checks definitions with `Kernel.make`, still synchronous and
  handler-free. The adapter's qualified version, descriptor format and infrastructure
  snapshots name beta.88.
- The app-private qualification probe in `zloz-server` takes `organizationId` in its input,
  and reads through a guarded `DiagramProbeTitle` View.
- The zloz-team stacks register `DomainCloudflare.providers()`. `qualify-packed.ts` installs
  Effect 4.2.0, which it should already have done when the repository moved to 4.2.

## Storage tests: behaviour, not layout

beta.85's `domain-snapshot-read.test.ts` and `domain-zloz-storage.test.ts` (13 tests, plus a
hand-built Durable Object storage fixture) asserted the exact keys, transactions and bytes
of one Durable Object per View. beta.88 replaced that layout, and any later beta may again,
so they are retired rather than ported. What they protected is now checked through
public APIs:

| Guarantee                                                                              | Owner            | Now checked by                                          |
| -------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------- |
| A View delivery that fails commits no state and emits nothing                          | Alchemy          | `zloz-server/test/domain-guarantees.test.ts`            |
| A command id commits once; resent with another input it is refused                     | Alchemy          | `zloz-server/test/domain-guarantees.test.ts`            |
| A frame refuses assessments over the bounds, extension fields included                 | Zloz             | `foldkit-zloz-alchemy/test/assessment-codec.test.ts`    |
| The public delta feed rebuilds the canonical frame and leaks no `binding` or `inverse` | Zloz             | `zloz-team/test/runtime.test.ts` (real workerd)         |
| Duplicates and refusals advance the feed once each                                     | Zloz             | `foldkit-zloz-alchemy/test/diagram.test.ts` (bootstrap) |
| Exact storage reads and writes                                                         | Alchemy, private | Not checked: not a guarantee                            |

Upstream doesn't document one behaviour the probe found. When a View delivery fails, the
View stops applying for that key, and on `Domain.InMemory` for its other keys too, while the
aggregate keeps accepting commands. A Zloz `evolve` that broke a frame's bounds would freeze
live reads without an error to the client. `decide` refusing first (`capacity-exceeded`,
covered in `assessment.test.ts`) is what prevents it.

## Verified

- `tsconfig.collaboration.json` is gone: with the aggregate type failure fixed,
  `collaboration.ts` and its tests typecheck and build under the package's strict
  `exactOptionalPropertyTypes` config.
- Typecheck: `foldkit-zloz-alchemy`, `zloz-server`, `zloz-team`,
  `infra/zloz`, `infra/tech-radar`.
- Tests: `foldkit-zloz-alchemy` unit 54/54 and package 2/2. `zloz-server` 27/27. `zloz-team`
  253 pass and 3 skip, including `runtime.test.ts` against a local stack with real workerd.
- `bun run check`: no errors.

## Open

- **Staging data.** The diagram objects on Teams staging are still in their beta.85
  classes. Since the merge, every quick staging deploy has stopped with
  `ZlozTeamServer has binding changes`, so nothing has moved yet. The move takes two
  reviewed direct deploys at least 15 minutes apart, with checkpoints taken before and
  compared after. See the
  [beta.88 Domain move runbook](https://github.com/opsydyn/fold-kit-experiments/blob/main/apps/zloz-team/docs/staging-runbook.md#alchemy-beta88-domain-move-one-time).
- **Receipt retention.** beta.88's Durable Object host deletes command receipts after 30
  days by default, and `zloz-server` sets no `retention`. After 30 days an operation ID is
  no longer recognised as a repeat. Decide whether that is long enough.
