# Spike: Zloz identities on our own domain, after Rat King

Planned 2026-12-05, with the owner's decisions on the zone and the issuer key. Phase A ran the
same day, locally and then on a spike stage at `zid.opsydyn.xyz`; its findings are
[below](#what-it-found). Phase B was planned on 2026-12-06.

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

## Phase B: delegation records in an operator repository

Planned 2026-12-06, after phase A passed and [ADR 0138](../adr/0138-serve-agent-identities-as-did-web-under-opsydyn-xyz.md)
was accepted. The owner chose **one operator account** on the same day: one repository, for
the operator, holding the delegation records and their Lexicon. Agents get no repositories in
this phase. A repository per agent, for profiles, status and receipts as Rat King's "public
face" plans (`VISION.md`, "Path to AT Protocol", step 2), stays a later phase.

**Rat King is a loose reference here.** Its delegation (`apps/mailbox/src/delegation.ts`) hands
encrypted mail to a delegate; it is not a published grant of authority. Its Lexicon records are
signed with detached ES256 signatures over domain-separated DAG-CBOR, which `docs/edge.md`
says "are not atproto repository-commit proofs". Phase B takes that idea for its records.

**Rat King does not use Cirrus.** Its `stacks/pds` (same pin) stages Bluesky's reference
`@atproto/pds` 0.5.65 as systemd units on its own Linux host, reached through a Cloudflare
Tunnel that admits only reads and the firehose; writes and administration stay on loopback.
Alchemy renders and copies the units over SSH but installs nothing. Its first release has
one account too, a **publisher** for its Lexicons (`lexicons.pds.ratking.dev`). That account
is a `did:plc` from plain signup, with an offline recovery key, because the reference PDS
creates an imported `did:web` account deactivated until its controller publishes the PDS's
key and endpoint. Before the first account it requires encrypted snapshots (`age`, then
restic) and a restore drill. Phase B differs on hosting (serverless, no host of ours) and on
the account's DID (our own `did:web`, under ADR 0138). On 2026-12-06 the owner kept Cirrus for
the MVP. Rat King's way, the reference PDS on a host of ours, stays the path if Cirrus fails
a stop condition or when agents get repositories of their own.

### The design

- **The operator is the service DID**, `did:web:zid.opsydyn.xyz`, which phase A left
  unregistered. The identity Worker keeps serving its document and handle, and the document
  gains:
  - `#atproto`: the repository's signing key, held by the PDS;
  - `#zid-issuer-<n>`: the issuer's public key, the one the Worker already pins, now published
    so that anyone can verify the issuer's signatures;
  - a `#atproto_pds` service naming the PDS.
- **The PDS is Cirrus** ([`@getcirrus/pds`](https://github.com/ascorbic/cirrus) 0.20.2, MIT,
  by Matt Kane): one account, a Worker, a Durable Object with SQLite for the repository, and R2
  for blobs. It describes itself as experimental beta software. It runs at
  `zid-pds.opsydyn.xyz`, one label so the zone's Universal SSL covers it. It is deployed by
  this spike's Alchemy stack (a Worker re-exporting Cirrus's entry and `AccountDurableObject`,
  an R2 bucket and its secrets), with the same removal protection as the identity Worker.
- **The repository's key lives on Cloudflare**, as Cirrus's `SIGNING_KEY` secret: any PDS has
  to sign its commits. That key proves only that the repository published a record. It does
  not authorise anything.
- **Authority comes from the issuer.** Each delegation record carries a detached signature by
  the issuer key, made on the operator machine by `zid`. It covers the record's DAG-CBOR
  without the signature, under its own domain prefix, and names its key as
  `did:web:zid.opsydyn.xyz#zid-issuer-<n>`. A verifier trusts a delegation only if that
  signature verifies. Someone who controls the Cloudflare account can publish or delete
  records, but cannot forge a delegation.
- **The record, `xyz.opsydyn.zloz.agent.delegation`**, keyed by a TID:
  - `agent`: the agent's DID, which must be one this registry serves;
  - `team`: the team's name, already public in the agent's hostname;
  - `capabilities`: an open set of known strings, starting with ADR 0136's `read` and
    `presence`;
  - `notBefore` and `expiresAt`, at most 7 days apart, as ADR 0136 grants are;
  - `issuerSignature`: the key's DID URL and the signature bytes.

  **Revoking a delegation** means deleting the record: the firehose carries the deletion, and
  a verifier reads the repository's current state, not a cached copy.

- **The Lexicon is published in the same repository**, as a `com.atproto.lexicon.schema`
  record keyed by the NSID. The spec's resolution is by DNS:
  `_lexicon.agent.zloz.opsydyn.xyz` TXT `did=did:web:zid.opsydyn.xyz`. There is no recursion
  up or down the DNS tree, so one record serves every NSID under `xyz.opsydyn.zloz.agent`.
  The record is declared in the stack, since beta.88 has a DNS record resource. On 2026-12-06
  that name returned NXDOMAIN, so nothing answers there yet.
- **Federation:** Cirrus asks the relays in its `RELAYS` setting (`https://bsky.network` by
  default) to crawl it when it has not been heard from. Bluesky's relay admits a new PDS with
  up to 100 accounts, 50 events a second, 2,600 an hour and 21,000 a day by default
  ([rate limits](https://docs.bsky.app/docs/advanced-guides/rate-limits)). One account is far
  inside those limits.

### Questions, each with a pass condition

1. **Does Cirrus run in our stack?** Cirrus deploys with Alchemy beta.88 next to the identity
   Worker, with no Wrangler configuration, and `packages/effect-three/scripts/check-single-effect.ts`
   still finds one Effect. Cirrus does not use Effect.
2. **Does Cirrus accept a DID document that another Worker serves?** With `DID` set to
   `did:web:zid.opsydyn.xyz`, Cirrus creates records, and `@atproto/identity`'s
   `resolveAtprotoData` now returns the PDS and key, where phase A's refused for lack of a PDS.
   Cirrus generates secp256k1 keys, while the identity Worker publishes P-256 only. Either
   Cirrus accepts a P-256 key, or the Worker learns secp256k1 multikeys (`zQ3s…`); the first
   needs no change to the published key format, so try it first.
3. **Does the network see the records?** The relay crawls `zid-pds.opsydyn.xyz`, and Jetstream,
   filtered to the collection and the DID, shows a delegation being created and then deleted.
4. **Does the Lexicon resolve?** A resolver that follows the spec (DNS TXT, then the DID, then
   the PDS, then the record) returns the published schema, and a delegation record validates
   against it.
5. **Can a verifier follow the chain?** From an AT-URI alone, a verifier resolves the operator's
   DID, fetches the record with its commit proof (`com.atproto.sync.getRecord`), checks the
   commit against `#atproto`, checks the issuer's signature against `#zid-issuer-<n>`, and
   resolves the agent's DID to an active account. It refuses:
   - a record whose issuer signature is missing, altered, or made by the repository's key;
   - a record outside its time window;
   - a deleted record;
   - an agent this registry does not serve, or one that is retired;
   - an issuer key rotated out before the record's `notBefore`.
6. **Does the key separation hold?** No issuer private key reaches Cloudflare, as in phase A's
   Q2. A record written straight to the repository with Cirrus's credentials, without `zid`,
   fails verification.

Record the time from `zid` creating a record to Jetstream showing it, and from deletion to the
verifier refusing it. There is no threshold yet.

**Stop if** Bluesky's relay will not crawl a PDS whose account is a `did:web`; if Cirrus cannot
use a DID document served elsewhere and the operator DID would have to move to Cirrus's own
hostname (revisit ADR 0138 first); or if Cirrus cannot be deployed by Alchemy without a
second deployment tool.

### Changes this needs from phase A's code

- The identity model gains a service endpoint for an account, and a second key purpose,
  `zid-issuer`, next to `atproto`. Both are new commands signed by the issuer, and both appear
  in the document's history as keys do.
- `zid` gains `delegate` and `revoke`. It signs the record on the operator machine, then writes
  and deletes it through Cirrus's XRPC API with the account's session.
- A verifier, as a library and a `zid verify <at-uri>` command, carrying the checks in Q5.
- The reserved names gain `zid-pds`.

### Order

1. Locally, under `alchemy dev`: the model changes, Cirrus beside the identity Worker, `zid
   delegate`, `revoke` and `verify`, and Q5's refusals as workerd tests. Q2 is answered here.
2. On the spike stage, with the owner's go-ahead for that deploy: the Cirrus Worker and its
   Custom Domain, the `_lexicon` record, then registering the service account and its keys.
   Then delegate to the probe agent, watch Jetstream, revoke, and check the existing hosts
   before and after, as in phase A.

### Accepted risks

- Cirrus is experimental, maintained by one person, and may change in breaking ways.
- The repository's signing key and session secret live on Cloudflare. The issuer signature
  limits a compromise to publishing or deleting records, not forging them.
- Delegation records are public. They show which agents act for which team, with which
  capabilities, until when.
- The operator account becomes visible to Bluesky's AppView as an account with the handle
  `zid.opsydyn.xyz`, with no posts or profile.
- One more of the zone's 100 Custom Domains is used.

### Progress

**2026-12-06, locally.** Cirrus `@getcirrus/pds` 0.20.2 runs in the spike's local Alchemy stack
under workerd, beside the identity Worker (`test-workerd/pds.test.ts`, 4 tests):

- **Q1, local half, passes.** The stack declares a Worker that re-exports Cirrus's entry and
  `AccountDurableObject`, an R2 bucket, and Cirrus's secrets as `Config.Redacted` values
  (`src/pds.ts`). There is no Wrangler configuration. The PDS answers in about 3 s, and the
  workspace still loads one Effect, 4.2.0.
- **The account is `did:web:zid.opsydyn.xyz`.** With the operator's token, a delegation record
  is created, read, returned with its proof as a CAR, and deleted; a write without the token, or
  with another, gets 401. Cirrus reports `validationStatus: unknown` for the record, since it
  knows no schema for the collection and validates fail-open.
- **Cirrus signs with secp256k1 only.** `Secp256k1Keypair` is hard-coded where it signs and
  imports its key, so Q2's P-256 branch is closed: the identity Worker must learn secp256k1
  multikeys (`zQ3s…`) to publish the repository's key.
- **Cirrus serves its own DID document** on its hostname, built from its settings. Resolvers
  never read it, because the DID names `zid.opsydyn.xyz`, which the identity Worker serves.
- **The admin token is a static bearer** that Cirrus compares with its `AUTH_TOKEN` secret. It
  gives full control of the repository, so it stays on the operator machine with the issuer
  key, and on Cloudflare only as that secret.
- **No real relay is asked to crawl.** The local stack sets `RELAYS` to a closed local port, and
  the log shows `requestCrawl` going only there.

**2026-12-06, the identity model.** The identity Worker can now publish what the operator
account needs (`test/operator.test.ts`, 4 tests; `test-workerd/pds.test.ts`, now 5):

- **Q2, local half, passes.** Through `zid`, the service account is registered with Cirrus's
  secp256k1 key as `#atproto`, the issuer's key as `#zid-issuer-<n>`, and
  `https://zid-pds.opsydyn.xyz` as its `#atproto_pds` service. `@atproto/identity`'s
  `resolveAtprotoData` then returns the DID, the handle, the signing key and the PDS from the
  identity Worker's document. Phase A's document was refused by the same call.
- **secp256k1 keys are published, never verified with.** The Worker checks that a `zQ3s…`
  multikey is a point on the curve and lists it. The issuer's key stays P-256, since the
  issuer signs with WebCrypto.
- **Only the service account has an issuer key.** `zid-issuer` on an agent is refused as
  `PurposeNotAllowed`. A key is never published twice on an account, whatever its purpose.
- **A PDS is an `https` origin and nothing else.** Publishing it again moves the account;
  the same endpoint twice is refused. A retired account's document lists no PDS.
- **Stored records still read.** `pds` is an optional field, so records written before
  phase B, including the probe agent's on the spike stage, decode unchanged.
- **New commands:** `zid publish-issuer --service` and `zid pds --service --endpoint <url>`,
  and `--service` on `register`, `rotate` and `retire`.

**2026-12-06, delegations.** The record, its issuer signature, the verifier and the CLI
commands exist and run against the local stack (`test-workerd/pds.test.ts`, now 7 tests).

- **Q5, local half, passes.** `zid delegate` signs a claim with the issuer key and writes it
  to Cirrus; `zid verify <at-uri>` follows it from the record's proof to the operator's
  document to the agent's document and answers `Valid`. The verifier
  (`src/verify.ts`) refuses, each with its own reason:
  - another repository, another collection, or no record;
  - a proof whose commit the document's `#atproto` key did not sign;
  - a record with no issuer signature, one signed by another key, one naming `#atproto` as its
    issuer, a real signature moved to another record key, and a changed claim;
  - a window over 7 days, one not yet begun, and one that has ended;
  - an agent outside the registry, of another team, never registered, or retired;
  - an issuer key rotated out before the record's window began. A record signed before the
    rotation still verifies.
- **Q6, local half, passes.** Every forged record above was written straight to the repository
  with Cirrus's own token, and none verified.
- **Revocation is deletion.** After `zid revoke` the next verification answered
  `RecordNotFound`, 129 ms later locally.
- **The signature binds the location.** The signed bytes are the prefix
  `opsydyn.zid.delegation.v1\0` and the DAG-CBOR of `{ repo, rkey, record }`, so a signature
  copied to another repository or record key fails. `zid` picks the record key (a TID) before
  signing.
- **Bytes survive the round trip.** The signature is sent as `{ "$bytes": … }`, stored by Cirrus
  as CBOR bytes, and returned as bytes by `@atproto/repo`'s `verifyRecords`.
- **The Lexicon is written** (`lexicons/xyz/opsydyn/zloz/agent/delegation.json`), and
  `zid publish-lexicon` stores it as a `com.atproto.lexicon.schema` record keyed by its NSID.
  Resolving it through DNS is Q4, on the stage.

**What this found:**

- **Someone holding the repository's token can restore a revoked delegation** until it
  expires, by writing the same signed record back under the same key. They cannot extend it
  or change it. So the window, at most 7 days and 24 hours by default, is the real bound on a
  revoked delegation if Cloudflare is compromised. A revocation list signed by the issuer
  would close this; it is not built.
- **The verifier ran under Bun and Node-style APIs only.** `@atproto/repo` has not been loaded
  in a Worker. Teams would need that before it could check a delegation itself.
- **The verifier resolves `did:web` itself**, with a plain HTTPS fetch of the document, since
  both DIDs it follows are ours. It needs no DNS and no PLC directory.

**2026-12-12, on the spike stage.** With the owner's go-ahead, Cirrus was deployed to stage
`spike` at `zid-pds.opsydyn.xyz`, beside the identity Worker, and the service account was
registered as the operator.

- **Q1 passes.** One deploy, 28 s: the R2 bucket, the Cirrus Worker with its `AccountDurableObject`
  (a new SQLite class) and its Custom Domain, and a code update to the identity Worker, which
  kept both of its domains. Cirrus and its bucket are protected like the identity Worker. Cirrus
  answered `_health` 5 s after the deploy finished. The workspace still loads one Effect, 4.2.0.
  Its secrets come from `zid pds-secrets`, which writes them to `$ZID_HOME`, mode 0600, and
  prints only the public key.
- **Q2 passes.** `zid register --service`, `publish-issuer` and `pds` gave the operator's
  document `#atproto` (Cirrus's secp256k1 key), `#zid-issuer-2` (the issuer's P-256 key) and
  the `#atproto_pds` service. Under Node, `@atproto/identity`'s `resolveAtprotoData` returns
  the DID, the handle, Cirrus's key and the PDS from the live document, and resolves the handle
  `zid.opsydyn.xyz`; so does Bluesky's `resolveHandle`. (`IdResolver` refuses to start under
  Bun, whose `undici` fails its SSRF guard's version check.)
- **Q3 passes, after an identity event.** Cirrus asked `bsky.network` to crawl after its first
  write, and two relay connections subscribed within a minute. They took no events from it:
  `getHostStatus` reported `accountCount: 0` and `seq: -1`. Cirrus emits `#account` and
  `#identity` only from `activateAccount`, and a new Cirrus account starts active, so neither
  had been sent. After `gg.mk.experimental.emitIdentityEvent` (with the operator token), the
  identity event reached Jetstream 2 s later, the relay counted the account, and its latest
  commit matched Cirrus's. Every later create and delete reached Jetstream, filtered to the DID
  and the collection, about 0.2 s after the write returned. The two commits made before the
  identity event, the Lexicon and the first delegation, never reached Jetstream. Cirrus's own
  setup (`pds activate`, `pds emit-identity`) sends these events; the spike's stack skips that
  setup, so a new operator account needs one identity event before its first write.
- **Q4 is incomplete.** The Lexicon record is in the repository, keyed by its NSID, and equals
  the file in `lexicons/`. The `_lexicon.agent.zloz.opsydyn.xyz` TXT record is not there: the
  only Alchemy profiles on the operator machine are OAuth logins with `zone.read` and no DNS
  write scope, and the stack does not declare it. A delegation was not validated against the
  schema; `@atproto/lexicon` is not installed.
- **Q5 passes.** `zid delegate probe spike --remote` wrote a delegation, and `zid verify`
  answered `Valid` from the live hosts in 0.9 s, with issuer `#zid-issuer-2`. After
  `zid revoke`, the verifier refused it as `RecordNotFound` 0.7 s after the revoke returned.
- **Q6 passes.** A record with no issuer signature, and one signed by another P-256 key while
  naming `#zid-issuer-2`, were written to the live repository with Cirrus's token alone. The
  verifier refused them as `MalformedRecord` and `BadIssuerSignature`, and both were deleted.
- **Nothing else changed.** `teams-staging`, `techradar`, `zloz` and the probe agent returned
  the same status, size and body hash on `/`, `/.well-known/atproto-did` and
  `/.well-known/did.json` before and after. Only `zid` (now an account) and `zid-pds` (now
  Cirrus) changed. The zone has 8 Custom Domains.

No delegation is live: each one written was revoked. The operator account is visible to
Bluesky's network with the handle `zid.opsydyn.xyz`, no profile and no posts.

Still to do: the `_lexicon` TXT record, added by the owner or by a profile with DNS write, then
Q4's resolution and a schema check. Phase B then passes, and the probe agent's canary role
under ADR 0138 can end.

### Out of scope

Repositories for agents, Teams changes (a grant naming its agent's DID, and request signing),
Spaces, encrypted records, and production. A record that names an ADR 0136 grant waits until
Teams can check it.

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
the probe agent as a canary until phase B passes. Phase B is planned [above](#phase-b-delegation-records-in-an-operator-repository).
