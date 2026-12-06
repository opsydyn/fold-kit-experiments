# Spike: Zloz identities on our own domain, after Rat King

Planned 2026-12-05, with the owner's decisions on the zone and the issuer key. Phase A ran the
same day, locally and then on a spike stage at `zid.opsydyn.xyz`; its findings are
[below](#what-it-found).

The [agent board assessment](../assessments/2026-12-03-zloz-atproto-agent-board.md) puts
atproto identity and agent delegation at step 3. On 2026-12-05 the owner chose architecture
autonomy, running our own infrastructure rather than a hosted PDS, and named **Rat King** the
north star for how we do it.

## North star: Rat King

[Rat King](https://github.com/joelhooks/rat-king) is Joel Hooks' "encrypted, AT Protocol agent
network", built on the same stack as ours: Effect, Alchemy and Cloudflare. It is pre-alpha and
MIT-licensed. Pinned at `02065c35376c77667e166b613831ae23fb74cef0` (2026-12-05), on Alchemy
`2.0.0-beta.87` and Effect `4.1.4`. We are on `2.0.0-beta.88` and `4.2.0`.

Reference, don't copy, as with the R3F rule in `CLAUDE.md`: cite the file and pinned commit in
what we write, and keep the MIT notice on anything ported.

It separates identity from repository hosting:

- **Identity is a Worker** (`docs/edge.md`, `apps/ratking-sh/src/identity/`). It serves
  `did:web` documents for the board service at the apex and for each agent at
  `<agent>--<project>.ratking.dev`, and resolves handles. Accounts and handle reservations
  are an Alchemy Domain model on Durable Object SQLite. Keys rotate, and rotated keys stay in
  the document so old signatures still verify.
- **The issuer key never reaches Cloudflare.** The Worker pins only the issuer's public key.
  Each change is a command signed on an operator machine, valid for at most five minutes,
  with a nonce, and deduplicated by its digest.
- **The identity Worker hosts no repository.** "A1 does not advertise a PDS". Its route table
  sends `pds.ratking.dev` and tenant subdomains through a Cloudflare Tunnel to their PDS.
  The vision plans "a PDS per agent" for profiles, status and receipts.
- **Private data stays off the protocol**, in encrypted envelopes, until Spaces pass its
  gates. Its `packages/board-domain` models a board with task claims as leases, which is our
  assessment's step 2.

## Phase A: the identity Worker

The whole of phase A is serverless and ours. It mirrors Rat King's A1 identity edge.

**Build**, as a workspace on the branch `spike/zloz-atproto-identity` only, kept off `main`
like the [radar proposals spike](radar-proposals.md):

- An `Account` Domain model: register, claim a handle, publish a key, rotate a key, retire.
  Views give each DID document and each handle's DID.
- A Worker that serves `/.well-known/did.json` for the service and agent hostnames, and
  `/.well-known/atproto-did` for handles. Unknown names get 404. Each agent's handle is its
  DID hostname. Hostnames follow [Names on opsydyn.xyz](#names-on-opsydynxyz).
- An admin endpoint that accepts only commands signed by the pinned issuer key, with an
  audience, an expiry of at most five minutes and a nonce.
- A small operator CLI that holds the private key locally and signs commands.

**Questions, each with a pass condition:**

1. **Do other people's resolvers accept our identities?** `@atproto/identity` and Bluesky's
   public `com.atproto.identity.resolveHandle` resolve an agent's handle to its DID, and the
   DID to a document carrying its key. On 2026-12-05 `resolveHandle` on
   `public.api.bsky.app` resolved Rat King's `joel.ratking.dev`, whose document has no PDS.
   Without a PDS there is no Bluesky profile, so phase A claims none. Resolver caches can
   lag for up to a day.
2. **Does the key stay off Cloudflare?** No private key is in the Worker, its bindings or
   Alchemy state. Tests refuse tampered, expired, replayed and wrong-audience commands.
3. **Does rotation keep history verifiable?** A signature made before a rotation still
   verifies against its numbered key in the current document; new signatures use the new
   key.
4. **Does it run on our versions?** The model and Worker run on `@alchemy.run/domain`
   `2.0.0-beta.88` and Effect `4.2.0`, locally under workerd, then on a spike stage.
5. **How would ADR 0136 grants name an agent?** A design note on a grant carrying its
   agent's DID, so receipts can name agent, operator and scope. No Teams change.

Record the read latency of a DID document, warm and cold. There is no threshold yet.

**Stop if** a public resolver refuses our `did:web` hostnames, if keeping the issuer key off
Cloudflare proves unworkable, or if the Domain model can't run on beta.88.

## Phase B: delegation records and a PDS

Planned only after phase A passes, because its choices depend on A's answers.

- A Lexicon for agent delegation, `xyz.opsydyn.zloz.agent.delegation`: who delegated, to
  which agent DID, which team, which capabilities, until when. The record lives in the
  operator's repository and is signed by it.
- **Where the repository lives depends on how many accounts we need:**
  - one operator account could run serverless on Cirrus (Workers, a Durable Object, R2);
  - a repository per agent, as Rat King plans, needs a multi-account PDS. Neither serverless
    PDS we checked (Cirrus, pds.js) holds more than one account, so it would run on a host
    behind a Cloudflare Tunnel, as Rat King's does.
- **Pass:** the relay crawls the PDS, Jetstream shows the record, and a verifier follows it
  from the record to the operator's DID to the agent's DID.

## Names on opsydyn.xyz

The owner chose one-label names under `opsydyn.xyz` on 2026-12-05, over a dedicated zone.
Rat King's wildcard route would not work here. A route takes precedence over a Worker Custom
Domain on the same hostname, so `*.opsydyn.xyz/*` would capture `teams-staging`, `techradar`
and `zloz`. Cloudflare forbids infix wildcards, so `*--*.opsydyn.xyz/*` is not allowed either.
Checked against Cloudflare's and atproto's documentation on 2026-12-05.

- **Service DID:** `did:web:zid.opsydyn.xyz`.
- **Agent DIDs:** `did:web:<agent>--<team>--zid.opsydyn.xyz`, one label. The `--zid` suffix
  keeps the namespace apart from every existing and future service hostname. Universal SSL
  covers `*.opsydyn.xyz` one level deep only; a name like `<agent>.<team>.opsydyn.xyz` would
  need Advanced Certificate Manager.
- **Routing:** no route on the zone. The operator adds one Worker Custom Domain per agent at
  registration (`PUT /accounts/{account}/workers/domains`), which creates that hostname's DNS
  record and certificate. The zone allows 100 Custom Domains, and 3 are in use.
- **Name rules:** lowercase `a-z`, `0-9` and single hyphens. Agent and team names contain no
  `--`. An agent name has at least 3 characters, so the label never has `--` in positions 3
  and 4, which IDNA reserves. The label is at most 63 characters. Reserved names include
  `www`, `admin`, `mail`, `zid` and the existing hosts.
- **Hostnames are never reissued.** A `did:web` cannot move to another hostname, and whoever
  serves the hostname controls the DID. A registry keeps retired hostnames. Deleting a Custom
  Domain leaves its certificate.

**Accepted risks:**

- Every agent identity depends on keeping `opsydyn.xyz`.
- Agents share the zone's Custom Domain allowance with other services.
- The token that adds Custom Domains can also change the zone's production hostnames. Keep
  it with the operator, never in the Worker.

**Pass conditions this adds to phase A:**

- Before each registration, the hostname has no DNS record, route or Custom Domain.
- `teams-staging`, `techradar` and `zloz` answer the same before and after every deploy and
  registration, and the zone never gets a wildcard route.
- For each agent:
  - `/.well-known/atproto-did` returns exactly the DID.
  - In the DID document, `id` is the DID, and the first `alsoKnownAs` entry is `at://` plus
    the hostname.
  - Any `#atproto` key is a `Multikey` controlled by the DID.
- An unregistered `--zid` hostname returns no DID.
- Measure how long a new Custom Domain's certificate takes to become active. Cloudflare
  documents no time.
- Whether Alchemy can add a Custom Domain at runtime, or the operator CLI calls the API, is
  part of the spike.

## The issuer key

The owner chose an operator machine on 2026-12-05, as Rat King does. The private key stays
on that machine, outside Git, Alchemy state and Cloudflare. The operator CLI signs each
command there. The Worker pins only the public key, and has no write path without it.
Losing the key stops registrations and key changes, but every published identity keeps
resolving; replacing it is a redeploy with a new public pin.

## Out of scope

Encrypted mail, Spaces, the board model, any change to Teams staging, and production. An ADR
follows the spike, with its evidence.

## What it found

Phase A ran on 2026-12-05, on the branch `spike/zloz-atproto-identity`, in
`spikes/zloz-identity`: 66 tests in memory and 9 under local workerd (`alchemy dev` with Domain
Durable Objects). With the owner's go-ahead, stage `spike` was then deployed to
`zid.opsydyn.xyz`, with one probe agent, `did:web:probe--spike--zid.opsydyn.xyz`.

| Question                              | Result                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| Q1, resolvers accept our identities   | Passes, including Bluesky's public resolver. The stop condition does not apply.   |
| Q2, the key stays off Cloudflare      | Passes, locally and on the deployed endpoint.                                     |
| Q3, rotation keeps history verifiable | Passes, locally and on the deployed endpoint, in WebCrypto and `@atproto/crypto`. |
| Q4, runs on beta.88 and Effect 4.2    | Passes, in memory, under workerd and deployed. One Effect, 4.2.0.                 |
| Q5, grants naming an agent            | Design note below.                                                                |

**Q1, deployed.** On the spike stage:

- `com.atproto.identity.resolveHandle` on `public.api.bsky.app` returned
  `did:web:probe--spike--zid.opsydyn.xyz` for the handle `probe--spike--zid.opsydyn.xyz`.
  It did so straight after registration, and again after a redeploy. (`resolveDid` and
  `resolveIdentity` answer `MethodNotImplemented` there.)
- `@atproto/identity`'s own `IdResolver`, with its default SSRF-protected fetch and real DNS,
  returned the same DID for the handle, accepted the document, and returned the current key.
  That default fetch needs Node's undici: it refuses to start under Bun, so the check ran
  under Node 24.

**Q1, locally.** `@atproto/identity` 0.5.29's `IdResolver`, given a `fetch` that sends `https://<host>/…`
to the local Worker under that hostname:

- `handle.resolveHttp` returns the agent's DID; an unregistered `--zid` host returns nothing.
- `did.resolve` accepts the document, and `resolveAtprotoKey` returns the current key.
- `resolveAtprotoData` refuses, because it requires a PDS endpoint. Phase A has none, as planned.

The test calls `resolveHttp`, not `resolve`, so no DNS query leaves the machine.

**Q2.** No private key reached the Worker's environment, the stack's log or any of Alchemy's
state files (86 on a clean run). The Worker's only key setting is `ZID_ISSUER`, the issuer's
`did:key`. Over HTTP the admin endpoint refuses commands that are:

- unsigned or tampered with;
- signed by another key, or naming another issuer;
- for another stage or version;
- expired, too far ahead, or valid for more than five minutes;
- carrying a high-S, DER or 70-byte signature;
- over 8 KiB, or carrying unknown fields.

An identical body sent again returns the same receipt and applies nothing. After it expires it
gets 401. Domain keeps receipts for 30 days (`DurableObjects.ts:370`), far longer than the window.
On the deployed endpoint, an unsigned command and one signed for another stage both got 401.

**Q3.** A signature made with key 1 still verifies against `#atproto-1` in the served document
after rotation, and no longer against `#atproto`. New signatures verify against `#atproto` and
`#atproto-2`. Signatures must be low-S: `@atproto/crypto` refuses the high-S twin of a valid
signature, while WebCrypto accepts it and produces either form. The CLI normalises to low-S,
and the admin endpoint refuses high-S.

**Q5: how an ADR 0136 grant would name its agent.** A grant would gain an optional `agentDid`:
a `did:web` that this registry serves and that is active when the owner issues the grant.
Receipts would then carry the grant's actor (`agent_<grantId>`), the agent's DID, the operator
(the creating owner) and the scope (team and capabilities). While the grant stays a bearer
token, the DID is a claim the owner makes, not a proof. It becomes a proof when the agent
signs its MCP requests with its `#atproto` key, and the server checks them against the
resolved document, accepting a rotated `#atproto-<n>` key only for signatures made before
`rotatedOutAt`. That needs request signing, which is phase B work, and changes no Teams code now.

### Findings that change the plan

1. **The DID document's `@context` holds URL strings only.** `@atproto/identity` validates it as
   a string or an array of URL strings, so Rat King's inline term definition fails validation.
   Ours names `rotatedOutAt` with `https://zid.opsydyn.xyz/ns/v1`, which the Worker serves.
2. **Alchemy owns every Custom Domain on a Worker that declares `domain`.** In beta.88 each
   deploy detaches every Custom Domain on that Worker that the stack does not declare
   (`WorkerProvider.ts`, the domain reconcile). Destroying the Worker deletes all its domains,
   declared or not. So a domain the CLI attached would vanish at the next deploy, and its
   hostname could be reissued. The spike stage therefore:
   - declares each agent host as an alias of `zid.opsydyn.xyz`, from an append-only list
     (`src/hosts.ts`), so each registration is a reviewed change and a deploy;
   - protects the Worker with `RemovalPolicy.protect()`, so plan, deploy and destroy refuse to
     delete or replace it.

   This answers the plan's question: Alchemy, not the operator CLI, attaches agent hosts. The
   `PUT /workers/domains` route is dropped.

3. **The handle is set by `Registered`.** An agent's handle is its DID hostname, so a separate
   claim step only opened a window with no handle. Rat King keeps a second aggregate for
   handles, and claims across both without atomicity.
4. **Writes wait for the View.** `DefaultConsistency` is read when a client's Layer is built,
   not when the client is used. So the registry reads the View with `atLeast` the receipt
   before answering. A View that has not caught up gets 503, and the CLI resends the same
   signed body until it expires.
5. **Times come from the server clock.** `decide` reads `ctx.now` and the events carry it, so
   the aggregate and the View fold identical facts with the same functions.
6. **Virtual hosts work under `alchemy dev`.** A `Host` header is enough to reach the service
   and agent routes locally; no test-only hostname option is needed.
7. **A P-256 multikey is 49 characters:** `zDn` and 46 more, not 45 as the design notes said.

8. **The zone has a proxied wildcard record, `*.opsydyn.xyz`.** Every hostname under the zone
   resolves, and before the deploy `zid` and the probe host answered 525 from it. So the
   planned preflight, that a hostname has no DNS record, can never pass. The real conditions
   are no exact record, no route and no Custom Domain for the name. A Custom Domain's own
   record outranks the wildcard, as it does for `techradar`. There is no `_atproto` TXT
   record, so handle resolution falls through to HTTPS as intended. The Worker marks its
   responses with `x-zid: 1`, so `zid register --remote` can tell it from the wildcard's origin.
9. **No new certificate was needed.** The edge served both hostnames with the zone's existing
   Universal SSL certificate (`CN=opsydyn.xyz`, Let's Encrypt). Both answered from the Worker
   40 s after the deploy started, 6 s after it finished.

### The spike stage

Deployed with the `tech-radar` Alchemy profile and Cloudflare state, as stack
`zloz-identity-spike`, stage `spike`. The issuer key lives in `~/.config/zid` on the operator
machine, and the Worker pins its `did:key`.

- **First deploy:** 4 resources in 34 s: the Worker, the `ZidIdentityV1.Domain` Durable Object
  class, and Domain's migration and backfill workflows.
- **A redeploy keeps the aliases.** A redeploy with no changes plans nothing and never reaches
  the domain reconcile. An update does: one adding `/ns/v1` reconciled both domains and kept
  them, and the registered agent still resolved afterwards.
- **Protection holds.** `alchemy destroy --stage spike --dry-run` failed with
  `ProtectedResource`, naming the Worker and the workflows.
- **Nothing else changed.** `teams-staging`, `techradar` and `zloz` returned the same status,
  size and body hash on `/` and `/.well-known/atproto-did` before and after.
- **Latency.** A DID document read took 165 ms (median of 20, p90 457 ms) to first byte from
  the operator machine. Each request opened a new TLS connection, so that time includes the
  handshake.
- **Rotation, deployed.** On 2026-12-05 the probe agent's key was rotated with
  `zid rotate --remote`, answered in under a second at stream version 3. A message signed
  with key 1 before the rotation still verifies against `#atproto-1`, which now carries
  `rotatedOutAt`. It fails against `#atproto` and `#atproto-2`, which hold key 2. A message
  signed with key 2 verifies against those two and fails against `#atproto-1`. WebCrypto and
  `@atproto/crypto` agree on all six checks. Straight after the rotation, `@atproto/identity`
  returned key 2 as the atproto key, and Bluesky's `resolveHandle` still returned the DID.

Locally, the stack answered about 3–4 s after start, and a warm DID document read took about 1 ms.

**Accepted gaps.**

- Two accounts may publish the same key; `KeyReused` is checked per account.
- The service DID is not registered; which key it publishes is phase B's choice.
- Adding an agent host is checked by hand, not by the CLI: no exact DNS record, route or
  Custom Domain. Alchemy refuses a hostname attached to another Worker; it was not tested here.

**Next.** Phase A passes. [ADR 0138](../adr/0138-serve-agent-identities-as-did-web-under-opsydyn-xyz.md)
(accepted 2026-12-05) goes ahead on `did:web` under `opsydyn.xyz`, with Alchemy owning the hostnames, and keeps
the probe agent as a canary until phase B passes. Phase B, the delegation records and
a PDS, can then be planned.
