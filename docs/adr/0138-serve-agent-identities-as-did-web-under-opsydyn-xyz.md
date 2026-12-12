# Serve agent identities as did:web under opsydyn.xyz

## Status

Accepted 2026-12-05. The owner accepted the identity design the spike verified, and chose to
keep the probe agent as a canary until phase B passes. Earlier the same day the owner chose
architecture autonomy with Rat King as the north star, one-label names under `opsydyn.xyz`, and
an operator machine for the issuer key. Follows the
[identity spike](../spikes/zloz-atproto-identity.md), phase A, and the
[agent board assessment](../assessments/2026-12-03-zloz-atproto-agent-board.md), step 3.

## Context

ADR 0136 admits agents to Teams rooms with owner-issued bearer grants. A grant names its agent
only as `agent_<grantId>`: the agent has no identity outside Teams, and nothing it signs can be
checked by anyone else. Step 3 of the assessment gives agents atproto identities, so that a
delegation record (phase B) can say which operator delegated what to which agent, and a
verifier can follow it without trusting Teams.

[Rat King](https://github.com/joelhooks/rat-king) (pinned at `02065c35`, MIT) does this on our
stack. An identity Worker serves `did:web` documents and handles from an Alchemy Domain model;
the issuer key stays on an operator machine and signs each change; the Worker hosts no
repository.

Phase A of the spike built the same shape on `@alchemy.run/domain` `2.0.0-beta.88` and Effect
`4.2.0` (`spikes/zloz-identity`, branch `spike/zloz-atproto-identity`) and deployed it as stage
`spike` at `zid.opsydyn.xyz`, with one probe agent. Its evidence:

- **Resolvers accept it.** Bluesky's public `com.atproto.identity.resolveHandle` returned
  `did:web:probe--spike--zid.opsydyn.xyz` for its handle, after registration, after a redeploy
  and after a key rotation. `@atproto/identity`'s own resolver, with its default protected
  fetch and real DNS, resolved the handle, accepted the document and returned the current key.
- **The key stays off Cloudflare.** No private key reached the Worker's environment, the
  stack's log or Alchemy's state. The deployed admin endpoint refused unsigned commands and
  commands signed for another stage.
- **Rotation keeps history.** On the deployed endpoint, a signature made with key 1 before a
  rotation still verifies against `#atproto-1`, and new signatures verify against `#atproto`
  and `#atproto-2`, in WebCrypto and `@atproto/crypto`.
- **Alchemy owns a Worker's Custom Domains.** In beta.88 a Worker that declares `domain`
  detaches every Custom Domain the stack does not declare, on each deploy, and destroying it
  deletes them all. A hostname attached by a separate API call would vanish at the next deploy.
- **The zone has a proxied wildcard record.** Every name under `opsydyn.xyz` resolves, so "no
  DNS record" can never be a registration precondition. A Custom Domain's own record outranks
  the wildcard. The zone's Universal SSL certificate already covers one-label names, and the
  deployed hosts answered 6 s after the deploy finished.
- **Existing services are untouched.** `teams-staging`, `techradar` and `zloz` answered the same
  before and after every deploy.

## Decision

1. **Agents are `did:web` identities under `opsydyn.xyz`.** The service is
   `did:web:zid.opsydyn.xyz`; each agent is `did:web:<agent>--<team>--zid.opsydyn.xyz`, one
   label of at most 63 characters, under the spike's name rules (`a-z`, `0-9`, single hyphens,
   an agent name of at least 3 characters). An agent's handle is its DID hostname.
2. **One identity Worker serves them**, from a Domain model whose `Registered` event sets the
   handle, with keys published and rotated by event and rotated keys kept in the document as
   `#atproto-<n>` with `rotatedOutAt`. The document's `@context` holds URL strings only; the
   Worker serves its own term context at `https://zid.opsydyn.xyz/ns/v1`. The Worker serves no
   repository and advertises no PDS.
3. **Alchemy owns every agent hostname.** Each agent host is a declared alias of the service
   domain, from an append-only list in the repository, so registering an agent is a reviewed
   change and a deploy. The Worker carries `RemovalPolicy.protect()`, so no plan, deploy or
   destroy can delete it or its hostnames. No route is ever added to the zone.
4. **The issuer key stays on the operator machine.** The Worker pins only the issuer's
   `did:key`. Each change is a command signed there with a domain-separated, low-S ES256
   signature, naming its stage as audience, valid for at most five minutes and applied at most
   once under the digest of its bytes. Losing the key stops changes but not resolution;
   replacing it is a redeploy with a new pin.
5. **Hostnames are never reissued.** Retiring an agent ends its handle and marks every key
   rotated out, so its document still verifies the signatures it made. Its hostname stays
   declared and served for good, since whoever serves the hostname controls the DID.
6. **The probe agent stays active as the canary until phase B passes**, so each deploy and
   resolver check has a known identity to resolve. It is retired then, and its hostname stays
   declared.

## Consequences

- Every agent identity depends on keeping `opsydyn.xyz` and this Worker; there is no way to
  move a `did:web` to another hostname.
- Registering an agent costs a deploy, and each agent uses one of the zone's 100 Custom Domain
  places, shared with other services (3 were in use before the spike, 5 now). That bounds us to
  under a hundred agents on this design; more would need a dedicated zone or another method.
- The deploy credential can change the zone's production hostnames. It stays with the
  operator, never in the Worker.
- A grant from ADR 0136 can name an agent DID, but only as the owner's claim until agents sign
  their requests (phase B). Teams code is unchanged by this decision.
- The identity Worker is still a spike workspace on a branch. Moving it to a maintained
  workspace, with its own stack and stages, is follow-up work.

## Options considered

- **`did:plc` through the PLC directory.** The atproto default. Identities can move between
  hosts and domains, and rotation keys are first-class. Rejected for now: the directory is a
  service we do not run, which the owner's autonomy decision rules out, and Rat King, the north
  star, uses `did:web` for agents.
- **A dedicated zone for agents.** Keeps agent hostnames out of the production zone's allowance
  and credentials. The owner chose one-label names under `opsydyn.xyz` instead; this remains the
  way out if the allowance or the credential's reach becomes a problem.
- **Multi-label names (`<agent>.<team>.opsydyn.xyz`).** Readable, but Universal SSL covers one
  level only, so each would need Advanced Certificate Manager.
- **A wildcard Worker route, as Rat King uses.** A route outranks a Custom Domain on the same
  hostname, so `*.opsydyn.xyz/*` would capture `teams-staging`, `techradar` and `zloz`, and
  Cloudflare forbids infix wildcards such as `*--*.opsydyn.xyz/*`.
- **The operator CLI attaching Custom Domains by API.** Alchemy detaches undeclared domains on
  the next deploy, so the hostname would silently stop serving and could be reissued.
- **A separate handle aggregate, as Rat King has.** Handles equal hostnames here, so a claim
  step only opened a window with no handle, and claiming across two aggregates is not atomic.

## Trade-offs

`did:web` gives us full control and no outside directory, at the price of portability: an
agent's identity lives exactly as long as our domain and Worker. Alchemy owning hostnames makes
each registration slower (a reviewed change and a deploy) but means no deploy can drop an
identity silently. Keeping the issuer key off Cloudflare means the operator machine is needed
for every change, and is the only place a compromise could mint identities.

## Follow-up work

- Phase B: the delegation Lexicon and a repository. Its first choice is the owner's: one
  operator account (serverless, on Cirrus) or a repository per agent (a multi-account PDS on a
  host behind a Cloudflare Tunnel, as Rat King plans).
- Request signing for agents, so a grant's `agentDid` becomes a proof rather than a claim.
- Move the identity Worker out of `spikes/` into a maintained workspace and stack.
- Retire the probe agent when phase B passes.

## Review date

When phase B's repository choice is made, or when agent hostnames pass 50 of the zone's Custom
Domain places, whichever comes first.
