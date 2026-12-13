# Zloz agent identities on atproto: handoff, 2026-12-12

A status note for whoever picks this work up next, person or agent. It summarises the spike in
[zloz-atproto-identity.md](zloz-atproto-identity.md), which holds the full design, findings and
dated progress entries, and [ADR 0138](../adr/0138-serve-agent-identities-as-did-web-under-opsydyn-xyz.md).
Read this first, then those.

Updated 2026-12-13, after the spike merged to `main`.

## Where things stand

- **Phase A, agent identities, passes and is live.** One identity Worker serves `did:web`
  documents and handles at `zid.opsydyn.xyz` and at each agent's hostname. ADR 0138 is accepted.
- **Phase B, delegation records, passes on five of six questions and is live.** Cirrus runs at
  `zid-pds.opsydyn.xyz` as the operator's repository. A delegation can be signed, published,
  verified and revoked against the live hosts.
- **One thing is open: question 4, Lexicon resolution.** It waits for a DNS TXT record that the
  owner has to add by hand (see [Next steps](#next-steps)). On 2026-12-12 the name still returned
  nothing.

## Where the work is

- **On `main`** since 2026-12-12, as one squashed commit, `92f984c3`
  ([pull request 336](https://github.com/opsydyn/fold-kit-experiments/pull/336)). The branch
  `spike/zloz-atproto-identity` is deleted on GitHub.
- **Package:** `spikes/zloz-identity` (`@opsydyn/zloz-identity-spike`, private).
- **CI does not run the spike's tests.** moon's project globs leave out `spikes/*`: run them
  locally (see [How to run things](#how-to-run-things)).

The squash replaced the branch's commits, so the hashes below are not on `main`. They stay
readable on the pull request's Commits tab, and other documents cite them: the
[architecture assessment](../assessments/2026-12-12-zloz-atproto-identity-architecture.md)
describes the spike as built at `d30745b4`.

| Commit     | What it holds                                                      |
| ---------- | ------------------------------------------------------------------ |
| `db29006b` | The spike plan                                                     |
| `3064a20f` | Phase A: the identity Worker, the `zid` CLI, the spike stage       |
| `93f84713` | ADR 0138 accepted, and the deployed key rotation                   |
| `3d14d9e1` | Phase B plan; Cirrus in the local stack                            |
| `1e21ba3a` | The operator account: repository key, issuer key, PDS endpoint     |
| `ec38c285` | The delegation record, its issuer signature, the verifier, the CLI |
| `1954512f` | Cirrus on the spike stage, `zid pds-secrets`, the deployed results |
| `d30745b4` | This note                                                          |
| `3e933e4c` | The architecture assessment                                        |

## What is live on Cloudflare

Stack `zloz-identity-spike`, stage `spike`, deployed with the `tech-radar` Alchemy profile and
Cloudflare state. All three resources are protected: `alchemy destroy` refuses them.

The stage was last deployed on 2026-12-12 from the branch as it was before `main` was merged
into it, on Effect 4.2.0. `main` is on Effect 4.2.1, and that code has not been deployed. No
workflow deploys the spike: merging changed nothing on Cloudflare.

| Hostname                        | What answers                                                    |
| ------------------------------- | --------------------------------------------------------------- |
| `zid.opsydyn.xyz`               | The identity Worker; also the operator account's DID and handle |
| `probe--spike--zid.opsydyn.xyz` | The probe agent, kept as a canary under ADR 0138                |
| `zid-pds.opsydyn.xyz`           | Cirrus `@getcirrus/pds` 0.20.2, with an R2 bucket for blobs     |

- **Operator account:** `did:web:zid.opsydyn.xyz`. Its document lists `#atproto` (Cirrus's
  secp256k1 key), `#zid-issuer-2` (the issuer's P-256 key) and the `#atproto_pds` service.
  Bluesky's relay carries it, with no profile and no posts.
- **Repository contents:** one `com.atproto.lexicon.schema` record for
  `xyz.opsydyn.zloz.agent.delegation`. No delegation is live: every one written was revoked.
- **The zone has 8 Worker Custom Domains** of the 100 it allows.

## Keys and secrets

All of these are on the operator machine in `~/.config/zid` (`$ZID_HOME`), mode 0600, and never
in a checkout. `zid` refuses to write a key inside one.

| File                             | What it is                                                       |
| -------------------------------- | ---------------------------------------------------------------- |
| `issuer.jwk`                     | The issuer's private key. Signs admin commands and delegations.  |
| `agents/probe--spike--zid/*.jwk` | The probe agent's two keys; the second is current.               |
| `pds.env`                        | Cirrus's five `ZID_PDS_*` values, read by the deploy.            |
| `pds-token`                      | Cirrus's operator token: full control of the repository.         |
| `pds-password`                   | The account password behind Cirrus's stored hash. Unused so far. |

The issuer's private key never reaches Cloudflare. Cirrus's signing key and token do, as Worker
secrets: they let their holder publish or delete records, not forge a delegation.

## How to run things

From `spikes/zloz-identity`:

```sh
bun test ./test            # 71 unit tests
bun test ./test-workerd    # 16 tests against a local Alchemy stack under workerd
bunx tsc --noEmit
bun cli/zid.ts <command> --remote --stage spike   # the live stage
```

**To deploy the stage** (outward-facing: ask the owner first, every time):

```sh
set -a; . ~/.config/zid/pds.env; set +a
export ALCHEMY_PROFILE=tech-radar ZID_STAGE=spike ZID_ISSUER=<the issuer's did:key>
bunx alchemy plan --stage spike --no-input      # read the plan before deploying
bunx alchemy deploy --stage spike --yes --no-input
```

`ZID_ISSUER` is `did:key:` followed by the `#zid-issuer-2` multibase in the live document at
`https://zid.opsydyn.xyz/.well-known/did.json`. A plan that shows an update to the identity
Worker's bindings means the pin is wrong: stop.

**Before and after any deploy**, fetch `/`, `/.well-known/atproto-did` and
`/.well-known/did.json` on `teams-staging`, `techradar`, `zloz`, `zid` and the probe host, and
compare status, size and body hash. They have matched on every deploy so far.

## The six phase B questions

| Question                              | Result on the stage                                                      |
| ------------------------------------- | ------------------------------------------------------------------------ |
| 1. Cirrus runs in our Alchemy stack   | Passes. One deploy, 28 s, no Wrangler configuration, one Effect (4.2.0). |
| 2. Cirrus uses a DID served elsewhere | Passes. `@atproto/identity` and Bluesky resolve the operator.            |
| 3. The network sees the records       | Passes, after one identity event. Jetstream lag is about 0.2 s.          |
| 4. The Lexicon resolves               | Open. The record is published; the `_lexicon` DNS record is missing.     |
| 5. A verifier follows the chain       | Passes. `Valid` in 0.9 s; refused 0.7 s after a revoke.                  |
| 6. The key separation holds           | Passes. Records forged with Cirrus's token alone are refused.            |

## What we learned

- **Cirrus signs with secp256k1 only.** The identity Worker learned to publish `zQ3s…`
  multikeys. It checks that the point is on the curve and never verifies with it.
- **A new Cirrus account sends no identity event.** The relays subscribed and took nothing
  until `gg.mk.experimental.emitIdentityEvent` was called with the operator token. Commits made
  before that event never reached Jetstream. Send it before an operator account's first write.
- **Authority is the issuer's signature, not the repository's.** The signed bytes are a domain
  prefix and the DAG-CBOR of `{ repo, rkey, record }`, so a signature copied to another
  repository or record key fails.
- **Alchemy owns every Custom Domain on a Worker that declares `domain`.** An undeclared
  hostname is detached at the next deploy, so agent hosts live in an append-only list
  (`src/hosts.ts`) and each registration is a reviewed change and a deploy.
- **The zone has a proxied wildcard record.** Every name under `opsydyn.xyz` resolves, and an
  unserved one answers 525. "No DNS record" is not a usable preflight; the Worker marks its
  responses with `x-zid: 1` instead.
- **`@atproto/identity`'s `IdResolver` does not start under Bun.** Its SSRF guard checks the
  `undici` version. Run resolver checks under Node.

## Challenges and open risks

- **No Alchemy profile here may write DNS.** The logins are OAuth with `zone.read` only, so the
  stack cannot declare the `_lexicon` record. The owner adds it in the dashboard, or a profile
  gains DNS write.
- **A revoked delegation can be restored by someone holding the repository token**, by writing
  the same signed record back, until it expires. They cannot extend or change it. The window
  (24 hours by default, 7 days at most) is the real bound. A revocation list signed by the
  issuer would close this; it is not built.
- **The verifier has only run under Bun.** `@atproto/repo` has not been loaded in a Worker,
  which Teams needs before it can check a delegation itself.
- **Cirrus is experimental**, maintained by one person. Rat King's route, the reference PDS on
  a host of ours, stays the fallback and the path if agents get repositories of their own.
- **Disk space.** `alchemy dev` keeps about 10 MB of bundles per stage and Worker. The tests
  now remove their own; a full disk once crashed `bun run check` with exit 134.
- **Delegation records are public.** They show which agent acts for which team, until when.

## Next steps

1. **The owner adds the DNS record** in the Cloudflare dashboard for `opsydyn.xyz`:
   type `TXT`, name `_lexicon.agent.zloz`, content `did=did:web:zid.opsydyn.xyz`. Check with
   `dig +short TXT _lexicon.agent.zloz.opsydyn.xyz`.
2. **Finish question 4:** resolve the Lexicon the way the spec says (DNS TXT, then the DID,
   then the PDS, then the record) and validate a delegation against it. `@atproto/lexicon` is
   not installed yet.
3. **Record the result** in the spike doc. Phase B then passes, and the probe agent's canary
   role under ADR 0138 can end. Retiring it is the owner's call; its hostname is never reissued.
4. **Decide what follows the spike.** The candidates, none started:
   - a revocation list signed by the issuer;
   - running the verifier in a Worker;
   - Teams changes: a grant that names its agent's DID, and request signing;
   - an ADR for the operator repository, as ADR 0138 was for identities.
5. **Push or open a pull request only when the owner asks.** New work starts on a new branch
   from `main`.

## Related work, not part of this branch

- **Teams staging agent access (ADR 0136)** is prepared and not applied. The owner has seen
  the plan; do not ask again unprompted.
- **Agent proposals (ADR 0137)** merged as PR 324.

## Rules the owner has set

- GitHub Actions minutes are limited: work locally, and push or open a pull request only when
  asked.
- Commit only when asked. Never stage the owner's own files without permission.
- Every deploy to Cloudflare needs a fresh go-ahead.
- Never print tokens or `.env` values.
- Have verified confidence before removing anything.
