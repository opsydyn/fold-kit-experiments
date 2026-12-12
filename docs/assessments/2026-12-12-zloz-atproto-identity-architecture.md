# Zloz agent identity and delegation: architecture assessment

12 December 2026 · Architecture assessment

- **result:** complete, for the spike as built at commit `d30745b4` on the branch
  `spike/zloz-atproto-identity`. No code changed.
- **claim:** the identity registry is sound and worth keeping. The delegation chain works end to
  end, but three of its trust claims are weaker than our documents say, nothing in Teams uses it
  yet, and two choices cannot be changed cheaply once real agents exist: who signs a delegation,
  and where agent hostnames live.
- **evidence:** every source and test file in `spikes/zloz-identity` (about 2,150 lines in `src` and
  `cli`, and 2,050 of tests); its 71 unit and 16 workerd tests; a temporary three-part test against
  the local stack, removed afterwards; read-only requests to the live stage on 2026-12-12; the
  stage's Alchemy state records; ADRs
  [0136](../adr/0136-admit-agents-to-zloz-rooms-through-a-scoped-mcp-endpoint.md) and
  [0138](../adr/0138-serve-agent-identities-as-did-web-under-opsydyn-xyz.md); the [spike
  record](../spikes/zloz-atproto-identity.md) and its
  [handoff](../spikes/zloz-atproto-identity-handoff.md).
- **remaining uncertainty:** nothing here measured load, latency from inside a Worker, backup
  and restore, or a repository key rotation. Every fix proposed below is untested. How the
  deployed state store holds Cirrus's secrets was not checked.
- **next:** the owner's choices in [Decisions due](#decisions-due), then the work in
  [Order of work](#order-of-work).

## What was assessed

| Part                | Where it runs                                 | What it does                                                                                                                                       |
| ------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity Worker     | `zid.opsydyn.xyz`, and one hostname per agent | Serves each account's DID document and handle from an event-sourced registry. Changes it only for commands signed by the issuer key.               |
| Operator repository | `zid-pds.opsydyn.xyz`                         | Cirrus, a single-account PDS (the server that hosts an atproto repository). Holds the delegation records and their Lexicon, which is their schema. |
| `zid` CLI           | The operator machine                          | Holds the issuer key. Signs registry commands and delegations, and writes records to the repository.                                               |
| Verifier            | A library (`src/verify.ts`) and `zid verify`  | Decides from a record's address alone whether a delegation holds.                                                                                  |

Three words carry the design, so this document uses them in one sense each:

- **The operator account** is `did:web:zid.opsydyn.xyz`, whose repository holds the delegations.
- **The issuer key** is the P-256 key in `~/.config/zid` on the operator machine. The identity
  Worker pins its public half.
- **A team owner** is the person in Teams who creates an agent grant under ADR 0136.

**How a delegation is trusted.** A verifier:

1. fetches the operator account's DID document from `zid.opsydyn.xyz`;
2. reads from it the repository's address, the repository's signing key and the issuer's keys;
3. fetches the record from the repository with a proof, and checks the proof against the
   repository's key;
4. checks the issuer's signature inside the record, which covers the repository, the record's
   key and every field of the claim;
5. checks the time window, then fetches the agent's DID document and checks the agent is active
   and belongs to the named team.

Everything a verifier believes therefore starts from step 1. Finding 1 follows from that.

## Verdict by area

| Area                                         | Verdict                          | Why                                                                                        |
| -------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| Identity registry, admin commands and routes | Sound                            | Small, event-sourced, refuses by default, and tested in memory, under workerd and live.    |
| Delegation record and verifier               | Sound design, with three gaps    | Findings 1 to 3: each was shown by a test.                                                 |
| Naming and hostnames                         | Needs a decision before real use | Finding 6: a lifetime allowance, a deploy per agent, and names that can never move.        |
| Operator repository                          | Works; too open for production   | Finding 8: Cirrus serves its whole API, of which our own code calls four.                  |
| Trust and key custody                        | Weaker than our documents say    | Findings 1 and 9: the hosting account is a root of trust, and one machine holds every key. |
| Fit with Teams                               | Not connected                    | Findings 4 and 5: no team owner in the chain, and nothing checks a delegation.             |
| Operations                                   | Spike grade                      | Findings 9 to 12: no backup, no monitoring, outside CI, on an unpushed branch.             |

## What is sound

- **Identity is separate from the repository.** We serve the DID document, so the document decides
  where the repository is and which key signs it. Cirrus can be replaced by another PDS with two
  signed commands (`zid pds --service` and `zid rotate --service`), and the account keeps its DID.
  That makes the experimental dependency a replaceable part.
- **The registry cannot be changed without the issuer's signature.** A command carries a domain
  prefix, the stage as its audience, a window of at most five minutes and a low-S signature,
  and is applied at most once under the digest of its bytes. Each refusal is tested, including
  ones WebCrypto alone would let through. An unsigned request is refused before it reaches the
  registry.
- **The registry's state and its served view cannot drift.** One set of pure fold functions
  feeds both the aggregate and the view. A command answers only once the view has applied it,
  so a read after a `200` sees the change.
- **A delegation is bound to its place.** The issuer signs the repository, the record key and
  the claim together, so a signature copied elsewhere fails. The verifier refuses unknown
  fields, since nothing outside the claim is signed.
- **The verifier trusts neither Teams nor the PDS.** It gives 18 distinct refusals, and 15 of
  them are tested under workerd against a local Cirrus, several with records forged using the
  repository's own token. It fetches only from our service host, the PDS our document names
  and agent hostnames of our own shape.
- **The firehose is not in the trust path.** The verifier reads the repository directly. The
  missing identity event (found on 2026-12-12) delayed discovery by other people's indexers, not
  verification.
- **Hostnames cannot be dropped by accident.** Alchemy owns every hostname, the agent list is
  append-only, and all three live resources carry `removalPolicy: protect` in the stage's state
  (read on 2026-12-12). Other services answered the same before and after each deploy.
- **The seams are clean.** The routes depend on a small `Registry` interface and the verifier
  on an injected `fetch`, so the same code ran in memory, under workerd and against live hosts.
- **Outside software accepts it.** `@atproto/identity`, Bluesky's handle resolver, Bluesky's
  relay and Jetstream all accepted identities and records that our own code produced.

## Findings

| #   | Finding                                                               | Weight | Fix before                          |
| --- | --------------------------------------------------------------------- | ------ | ----------------------------------- |
| 1   | Whoever serves the operator's DID document can forge a delegation     | High   | Anyone relies on a delegation       |
| 2   | A rotated-out issuer key keeps working for up to seven days           | High   | The first real delegation           |
| 3   | Revoking by deletion is only as strong as the repository token        | Medium | Teams relies on a delegation        |
| 4   | No team owner appears in a delegation                                 | High   | The Teams integration is designed   |
| 5   | Nothing checks a delegation, and an agent cannot prove who it is      | High   | The next phase                      |
| 6   | Agent hostnames are a lifetime allowance, and each one costs a deploy | High   | The first real agent                |
| 7   | The spike stage holds the names production will need                  | Medium | The first real agent                |
| 8   | Cirrus serves its whole API to the public                             | Medium | Production                          |
| 9   | No backup exists, and every key sits on one machine                   | Medium | The first real agent                |
| 10  | The live stage is defined on an unpushed branch, outside CI           | Medium | Now                                 |
| 11  | The verifier is unproven where it would run, with no caching design   | Medium | Teams relies on a delegation        |
| 12  | Rotating the repository's key is untested and would break every check | Medium | Production                          |
| 13  | The record has two definitions and nothing ties them                  | Low    | The Lexicon is published for others |

"High" means the finding undermines something the design claims, or cannot be undone later.
"Medium" must be settled before someone depends on the system. "Low" is tidying.

### 1. Whoever serves the operator's DID document can forge a delegation

The spike record says someone who controls the Cloudflare account "cannot forge a delegation",
and ADR 0138 calls the operator machine "the only place a compromise could mint identities".
Both are too strong.

- **Evidence.** A record signed by a stranger's key was refused as `BadIssuerSignature`. The
  same record verified as `Valid` once the operator's document named that stranger's key as
  `#zid-issuer-2`. The document also names the repository and its key, so whoever serves it
  needs nothing from Cirrus.
- **Consequence.** Anyone who can deploy to the Cloudflare account can replace the identity
  Worker or its issuer pin, and then mint identities and delegations with no issuer key. This
  is how `did:web` works, not a defect in the code. Keeping the issuer key off Cloudflare
  protects the key's secrecy, not its authority. What the separation does hold against is a
  leak of Cirrus's secrets alone.
- **Fix.** Say so in ADR 0138 and the spike record. Then choose a posture: accept the account
  as a root and guard it (few members, scoped tokens, audit log alerts), or move the identity
  root to its own Cloudflare account so that other deploys cannot reach it. `did:plc`, whose
  history is signed by keys held offline, is the stronger answer, but it depends on the PLC
  directory, which sits against the owner's choice of architecture autonomy on 2026-12-05.

### 2. A rotated-out issuer key keeps working for up to seven days

The verifier accepts a rotated-out issuer key when the record's window began before the
rotation. The record's start time is written by the signer.

- **Evidence.** After rotating the issuer key, a delegation signed with the old key and
  starting now was refused as `IssuerKeyRotatedOut`. One signed with the same old key, starting
  an hour earlier and lasting six days, verified as `Valid`.
- **The key lives in two places.** The Worker's pin (`ZID_ISSUER`, set by a deploy) authorises
  registry commands. The `#zid-issuer-<n>` entry in the operator's document (set by a signed
  command) authorises delegations. Nothing ties them. Only the document half has been rotated,
  and only in the local stack, whose pin never changed. No procedure is written, and
  `zid keygen` refuses to replace `issuer.jwk`.
- **Consequence.** Rotating the issuer key because it leaked does not stop it. Until a deploy
  changes the pin, the old key still commands the registry: it can name a key of its own as
  issuer, or move the operator's repository to a PDS of its own. After the pin changes, a thief
  can still mint backdated delegations for seven days, the longest window allowed. For those
  they need to write the record, and the repository token sits beside the issuer key in
  `~/.config/zid`.
- **Fix.** Write and rehearse the rotation: the pin first, by deploy, then the document, signed by
  the new key. Treat an issuer key's rotation as the end of everything it signed, and have `zid
  rotate --service --purpose zid-issuer` sign the live delegations again with the new key. Windows
  are short and there is one issuer, so this is cheap. Rotate the repository token in the same step.
  The same care applies to agent keys later: a verifier must judge "signed before the rotation" by a
  time it observed itself, never by one the signer wrote.

### 3. Revoking by deletion is only as strong as the repository token

Recorded on 2026-12-06 and confirmed here.

- **Evidence.** A delegation was issued, revoked and refused as `RecordNotFound`. The stored
  record was then written back under the same key with the repository token alone, and
  verified as `Valid`.
- **Consequence.** Until a delegation expires, whoever holds the token decides whether a
  revocation sticks. The window (24 hours by default) is the real bound. The only revocation
  that survives the token today is retiring the agent, which ends that identity for good.
- **Fix.** Record a revocation in the identity registry, as a command the issuer signs, and
  have the verifier ask the registry as it already does for a retired agent. Keep deleting the
  record too, so the network sees it. A revocation list kept in the repository would not close
  the gap, because the token can delete that list as well.

### 4. No team owner appears in a delegation

A delegation says that our issuer key admits an agent to a team. Under ADR 0136 it is a team
owner who admits an agent, on a web page, for one, three or seven days.

- **Evidence.** The record's only signer is the issuer key, held by one person on one machine.
  Its `team` field is a name taken from the agent's hostname; nothing maps it to a team in
  Teams. The verifier accepts only our operator account and only agents our registry serves.
  The word "operator" also means three things across our documents: the person at the operator
  machine, the account `did:web:zid.opsydyn.xyz`, and (in ADR 0136 and the spike's note on
  grants) the team owner who created a grant.
- **Consequence.** As built, a delegation is the platform vouching for an agent. No team owner
  can issue or revoke one, and issuing one needs a person at the operator machine, which cannot
  keep pace with self-service grants. Another organisation can verify our agents, but we cannot
  verify theirs.
- **Fix.** Decide who signs. Three options, none tested:
  - **The platform, as now.** Honest for our own agents, and enough for dogfooding. Describe
    the record as an attestation by the platform.
  - **An online grants key under the offline issuer.** The Teams server holds a second key,
    published in the operator's document under its own purpose, and signs a delegation when an
    owner creates a grant. The offline issuer key stays the root and can rotate it.
  - **The team owner's own atproto identity.** The owner signs in with a handle (step 3 of the
    [agent board assessment](2026-12-03-zloz-atproto-agent-board.md)) and the record lives in
    their repository. This is the reading that assessment intended.

  Whatever is chosen, give each of the three roles its own word.

### 5. Nothing checks a delegation, and an agent cannot prove who it is

- **Evidence.** Teams still admits agents by bearer grant alone. No code outside the spike
  calls the verifier. A delegation names an agent's DID, but an agent has no way yet to show a
  request comes from the holder of that DID's key. `zid agent-key` creates agent keys on the
  operator machine, so that machine holds every agent's private key today.
- **Consequence.** Phase B proves that a delegation can be published and verified. It
  authorises nothing until a request is tied to the agent's key. ADR 0138 already lists request
  signing as follow-up work; where an agent's key lives is not yet decided anywhere.
- **Fix.** Design request signing and key custody together. An agent can create its own key and
  hand over only the public half, which `zid register --key` already accepts.

### 6. Agent hostnames are a lifetime allowance, and each one costs a deploy

- **Evidence.** The spike record puts the zone's limit at 100 Worker Custom Domains. Eight are
  in use (read on 2026-12-12), three of them this stack's. A retired agent keeps its hostname
  for good, so a place is never returned. Registering an agent means a change to
  `src/hosts.ts`, a review and a deploy. An agent's team is part of its permanent name
  (`<agent>--<team>--zid`), so an agent cannot change team, and a renamed team strands its
  agents' names.
- **Consequence.** At most 92 more identities can ever exist on this design, shared with every
  other service on the zone. A team may hold ten live grants that each expire within seven
  days: if every grant had its own identity, the allowance would last weeks. The design only
  holds if identities are few and long-lived while delegations are many and short-lived. A
  `did:web` cannot move to another hostname, so this is cheapest to change now, while the only
  identities are the operator account and one probe agent.
- **Fix.** ADR 0138 names its own way out, a dedicated zone, and its review date has arrived:
  it falls due "when phase B's repository choice is made", which happened on 2026-12-06. On a
  zone that holds nothing else, a wildcard route is safe, so an agent needs no deploy and no
  allowance, and the deploy credential no longer reaches production hostnames. Every
  well-formed name would then reach the Worker, and each read asks a Durable Object named for
  that DID, so names that were never registered need a cheap answer. Not measured. Decide before
  the first real agent is registered. If the names stay as they are, write down the rule that
  an identity is a long-lived role, not a grant.

### 7. The spike stage holds the names production will need

- **Evidence.** `src/names.ts` fixes the zone and the service hostname, and the stack refuses
  every stage but `spike`. The live operator account, `did:web:zid.opsydyn.xyz`, is therefore
  both the spike's and the only one there can be. The word "spike" is in the stack's name and
  the identity Worker's name, and the registry's Durable Object class is named for good.
- **Consequence.** There is no second environment in which to try a change to identities. The
  account that Bluesky's relay now carries is the one production would use, with the spike's
  test history behind it. Moving to a maintained workspace, as ADR 0138 plans, means either
  promoting this stage in place or moving live, protected resources; neither was tried.
- **Fix.** Decide whether this stage becomes production in place. Make the hostnames a function
  of the stage, so a staging registry can exist under names that are plainly not production's.

### 8. Cirrus serves its whole API to the public

- **Evidence.** The Worker re-exports Cirrus unchanged. On 2026-12-12 the live host answered:
  an OAuth authorisation server's metadata; a password login (`401` for a wrong password);
  passkey pages; a status page; and an unauthenticated request for a Bluesky profile, which it
  fetched from Bluesky and returned. Behind the token it also offers account deactivation and
  whole-repository import. The token is a static string that never expires. Alchemy's local
  state files hold such secrets in clear, under a `__redacted__` key (checked on a discarded
  test stage); the deployed store prints a mask, and its stored form was not checked.
- **Consequence.** The token's holder can do more than publish or delete records: they can
  replace the whole repository, or post as `zid.opsydyn.xyz`. The surface we do not use is
  surface we must still watch. Rat King's PDS admits only reads and the firehose from outside,
  and keeps writes on loopback.
- **Fix.** Put our own handler in `src/pds-worker.ts` that passes only the calls in use (the
  reads and firehose that a verifier and a relay make, three record writes and the identity
  event) and refuses the rest. Add a way to
  rotate the token. Check how the deployed state store holds the secrets.

### 9. No backup exists, and every key sits on one machine

- **Evidence.** The registry's only copy is the identity Worker's Durable Objects, and no route
  exports it. Commands expire in five minutes, so a journal of them could not be replayed. The
  repository's only copy is Cirrus's Durable Object; anyone can download it whole from
  `com.atproto.sync.getRepo`, but restoring it was not tried. `~/.config/zid` holds the issuer
  key, the repository's secrets and token, and the agents' keys, on one machine that also holds
  the Cloudflare deploy login. `issuer.jwk` is a private key in a plain file, mode 0600.
- **Consequence.** Losing that folder stops every change. Losing `pds.env` forces a repository
  key rotation, which is finding 12. A compromise of the machine yields everything at once.
  Rat King requires encrypted snapshots and a restore drill before its first account.
- **Fix.** The owner backs up `~/.config/zid`, encrypted. Add an export of the registry and a
  rehearsed restore of both stores. For production, hold the issuer key in hardware: P-256 is
  what security keys and the Secure Enclave support.

### 10. The live stage is defined on an unpushed branch, outside CI

- **Evidence.** The stack, the hostname list and the CLI exist only in a local worktree. Before this
  assessment the branch was eight commits ahead of `main` and seven behind it, as last fetched.
  moon's project globs cover `packages/*`, `apps/*` and `infra/*`, so `bun run test`, `bun
  typecheck` and CI skip `spikes/*`; only lint and format reach it. The before-and-after host
  comparison and the identity event were run from throwaway scripts and a hand-typed request.
- **Consequence.** One disk holds the only definition of live, protected resources. A later
  deploy from a stale branch could ship an Alchemy version the shared state store has moved
  past; `main` was still on beta.88 when last fetched.
- **Fix.** Push the branch when the owner agrees. Add the spike to moon's projects. Commit the
  host comparison as a tool, add a `zid` command for the identity event, and check the Alchemy
  version against `main` before each deploy.

### 11. The verifier is unproven where it would run, with no caching design

- **Evidence.** The verifier has only run under Bun; `@atproto/repo` was never loaded in a
  Worker. Each check makes three fetches and keeps nothing. From the operator machine a whole
  `zid verify` took 0.9 s. DID documents are served with `cache-control: max-age=60`.
- **Consequence.** A check per agent request would add three network calls and two more
  Workers to every request's failure modes. Any cache trades speed against how fast a
  revocation takes hold, and nobody has chosen that trade.
- **Fix.** Run the verifier in workerd first, since a failure there changes the design. Then
  set a revocation budget (how stale a `Valid` may be) and cache within it. The verifier
  already imports nothing from Domain or Alchemy, so it can become a small package of its own.

### 12. Rotating the repository's key is untested and would break every check

- **Evidence.** The verifier accepts only the current `#atproto` key. A test that swaps that
  key in the document gets `BadProof` for a delegation that was valid a moment before. The
  repository's latest commit stays signed by the old key until the next write.
- **Consequence.** Between changing Cirrus's secret and publishing the new key, or between
  publishing it and the next commit, every delegation fails. The order of steps and the length
  of the gap are unknown.
- **Fix.** Rehearse it on a throwaway stage and write the steps down, ending with a write that
  signs the head again.

### 13. The record has two definitions and nothing ties them

- **Evidence.** The record's shape is written once as a Lexicon (`lexicons/…/delegation.json`)
  and once as an Effect Schema (`src/delegation.ts`). No test compares them. Cirrus stores the
  record unvalidated. Phase B's question 4 is still open: the `_lexicon` DNS record is missing,
  and no delegation has been validated against the published schema.
- **Fix.** Finish question 4, and add a test that validates a signed delegation against the
  Lexicon file.

### Smaller points

- **The zone's wildcard record is inside the trust boundary.** An agent-shaped hostname that is
  not a Custom Domain answers `525` from the wildcard's origin today. If that origin ever
  answers, it could serve a DID document for any undeclared name.
- **Nothing watches the live hosts.** If the identity Worker fails, every identity stops
  resolving and nobody is told. The probe agent is checked by hand at deploy time.
- **Three refusals have no test:** an operator document that does not resolve
  (`OperatorUnresolved`), names no PDS (`NoPds`) or names no repository key (`NoRepositoryKey`).
- **`AgentRetired` covers two cases.** An agent that is registered but has no key yet gets the
  same refusal as a retired one.
- **Local test stages leave Durable Object folders behind**, 46 MB so far in `.alchemy/local`.
  The tests remove their bundles but not these.

## Who can do what

| If this is lost or stolen                          | They can                                                                                                                                                                             | They cannot                                                    |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Cirrus's token or password                         | Publish, delete or replace any record; restore a revoked delegation until it expires; post as `zid.opsydyn.xyz`                                                                      | Sign a delegation; change a DID document                       |
| The issuer key, while the Worker pins it           | Register, rotate and retire any identity; replace the issuer key in the document; move the operator's repository to a PDS of their own, so publish delegations with no Cirrus secret | Change the pin, which takes a deploy                           |
| A former issuer key, after pin and document change | Sign delegations dated before the rotation, valid for up to seven days                                                                                                               | Publish them without a Cirrus credential; command the registry |
| The Cloudflare account, or a deploy login          | Replace either Worker or the issuer pin, so mint identities and forge delegations; delete resources, since `protect` binds only Alchemy                                              | Read the issuer's private key                                  |
| The operator machine                               | All of the above: it holds the issuer key, the token, the agents' keys and a deploy login                                                                                            | Nothing is out of reach                                        |
| The zone's wildcard origin                         | Serve a DID document for a hostname that is not a Custom Domain                                                                                                                      | Affect a declared hostname                                     |
| Bluesky's relay                                    | Hide our records from other people's indexers                                                                                                                                        | Affect a verification, which reads the PDS                     |

## Decisions due

These are the owner's. Each is cheapest now.

1. **Who signs a delegation:** the platform as now, an online grants key under the offline
   issuer, or the team owner's own identity (finding 4).
2. **Where agent hostnames live from here on:** stay under `opsydyn.xyz` with a lifetime
   allowance and a deploy per agent, or move to a dedicated zone before the first real agent
   (finding 6). ADR 0138's review is due by its own terms.
3. **Whether the spike stage becomes production in place** (finding 7).
4. **What rotating the issuer key means:** the end of everything it signed, which this
   assessment recommends, or history kept as now; and the order of its two halves (finding 2).
5. **How much of Cirrus stays public** (finding 8).

## Order of work

**Now, inside the spike. Each is small.**

- Add the `_lexicon` DNS record and finish question 4.
- Keep the three probe results as permanent tests, so a later change to them is deliberate.
- Apply decision 4 in the verifier, and add revocation to the registry (findings 2 and 3).
- Add the spike to moon's projects, commit the host comparison, and add a `zid` command for the
  identity event (finding 10).
- Back up `~/.config/zid` and push the branch, when the owner chooses to (findings 9 and 10).

**Before the first real agent.**

- Decisions 1 to 3.
- An ADR for the operator repository, and a revision of ADR 0138 (see below).

**Before Teams relies on a delegation.**

- Request signing and agent key custody (finding 5).
- The verifier under workerd, a revocation budget and a cache (finding 11).
- A mapping from a team in Teams to the team named in a delegation (finding 4).

**Before production.**

- A handler in front of Cirrus, and a token rotation (finding 8).
- Backups, a restore drill and a repository key rotation drill (findings 9 and 12).
- Monitoring of the live hosts, a hardware-held issuer key, and a deploy login that reaches
  only this stack (findings 1 and 9).

## Statements to correct

Left as they are for now; correcting an accepted ADR is the owner's call.

- **Spike record, phase B design:** "Someone who controls the Cloudflare account can publish or
  delete records, but cannot forge a delegation." True of someone who holds only Cirrus's
  secrets; false of someone who controls the account (finding 1).
- **ADR 0138, trade-offs:** the operator machine "is the only place a compromise could mint
  identities". The Cloudflare account is another (finding 1).
- **ADR 0138, decision 2:** the Worker "advertises no PDS". The operator account's document now
  names one.
- **ADR 0138, consequences:** five Custom Domains in use. There are eight.
- **Spike record and handoff:** "a revocation list signed by the issuer would close this".
  Only if the list is kept outside the repository (finding 3).

## How this was checked

**The probes.** A temporary test used the stack from `test-workerd`, with the operator account
registered and an agent `scribe` in team `core`. It ran on 2026-12-12, passed, and was removed.

1. Issue a delegation: `Valid`. Revoke it: `RecordNotFound`. Write the stored record back under
   the same key with the repository token: `Valid`.
2. Publish a record signed by a new P-256 key that names `#zid-issuer-2`:
   `BadIssuerSignature`. Verify the same record through a `fetch` that returns the operator's
   document with that key's value swapped in: `Valid`.
3. Rotate the issuer key. With the old key, sign a window starting now: `IssuerKeyRotatedOut`.
   With the old key, sign a window starting an hour earlier and six days long: `Valid`.

**The live stage, read only, 2026-12-12.**

- The delegation collection listed no records; the schema collection listed one.
- `/.well-known/oauth-authorization-server`, `/status` and an `app.bsky.actor.getProfile`
  request for Bluesky's own account all returned `200` from `zid-pds.opsydyn.xyz`.
- A password login with a wrong password returned `401`.
- `ghost--spike--zid.opsydyn.xyz`, which is not declared, returned `525`.
- The stage's state records showed `removalPolicy: protect` for the identity Worker, Cirrus and
  the bucket, and the identity Worker's domain as `zid.opsydyn.xyz` with one alias.

**Not checked.** Load; latency from inside a Worker; the verifier under workerd; backup and
restore; a repository key rotation; renaming or moving the live resources; how the deployed
state store holds secrets; whether Durable Object point-in-time recovery could serve as a
backup for either store.
