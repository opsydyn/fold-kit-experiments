# Spike: Zloz identities on our own domain, after Rat King

Planned 2026-12-05, with the owner's decisions on the zone and the issuer key. Nothing is
built yet; findings go below when the spike runs.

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

Not run yet.
