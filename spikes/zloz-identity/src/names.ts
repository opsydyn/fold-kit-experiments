/**
 * Hostnames, DIDs and handles on `opsydyn.xyz`, as `docs/spikes/zloz-atproto-identity.md`
 * sets them out. The shape follows Rat King's `apps/ratking-sh/src/identity/names.ts`
 * (joelhooks/rat-king@02065c35, MIT), rewritten for one-label names on a shared zone.
 *
 * - The service is `did:web:zid.opsydyn.xyz`.
 * - An agent is `did:web:<agent>--<team>--zid.opsydyn.xyz`, and its handle is that hostname.
 */
import { Option, Result, Schema } from 'effect';

export const zone = 'opsydyn.xyz';
export const serviceHost = `zid.${zone}`;
export const serviceDid = `did:web:${serviceHost}`;
/** The operator's PDS: one label, so the zone's Universal SSL covers it. */
export const pdsHost = `zid-pds.${zone}`;
export const pdsEndpoint = `https://${pdsHost}`;

/** Lowercase letters and digits, joined by single hyphens: never `--`. */
const part = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const agentSuffix = '--zid';
const hostSuffix = `.${zone}`;

export type Host =
  | { readonly kind: 'service' }
  | { readonly kind: 'agent'; readonly agent: string; readonly team: string };

export type NameRefused = {
  readonly _tag: 'NameRefused';
  readonly reason: string;
};

const refuse = (reason: string): NameRefused => ({ _tag: 'NameRefused', reason });

/** Why an agent and team cannot make a label, or `undefined` when they can. */
const labelRefusal = (agent: string, team: string): string | undefined => {
  if (!part.test(agent)) return 'agent: lowercase letters, digits and single hyphens';
  if (!part.test(team)) return 'team: lowercase letters, digits and single hyphens';
  // Three characters keep `--` out of label positions 3-4, which IDNA reserves.
  if (agent.length < 3) return 'agent: at least 3 characters';
  if (labelOf(agent, team).length > 63) return 'label: at most 63 characters';
  return undefined;
};

const labelOf = (agent: string, team: string): string => `${agent}--${team}${agentSuffix}`;

/** What a hostname names on the zone, if anything. */
export const parseHost = (host: string): Host | undefined => {
  if (host === serviceHost) return { kind: 'service' };
  if (!host.endsWith(hostSuffix)) return undefined;
  const label = host.slice(0, -hostSuffix.length);
  if (label.includes('.') || !label.endsWith(agentSuffix)) return undefined;
  const parts = label.slice(0, -agentSuffix.length).split('--');
  if (parts.length !== 2) return undefined;
  // SAFETY: `parts` has exactly two entries, checked above.
  const [agent, team] = parts as [string, string];
  return labelRefusal(agent, team) === undefined ? { kind: 'agent', agent, team } : undefined;
};

const didPrefix = 'did:web:';

const hostOfDidString = (did: string): string | undefined =>
  did.startsWith(didPrefix) && parseHost(did.slice(didPrefix.length)) !== undefined
    ? did.slice(didPrefix.length)
    : undefined;

/** A `did:web` this registry can serve: the service's, or a well-formed agent's. */
export const AccountDid = Schema.String.check(
  Schema.makeFilter((did: string) =>
    hostOfDidString(did) === undefined ? 'a did:web on zid.opsydyn.xyz or an agent host' : true,
  ),
).pipe(Schema.brand('AccountDid'));
export type AccountDid = typeof AccountDid.Type;

// SAFETY: callers pass only strings `parseHost` or `labelRefusal` has already accepted.
const asDid = (did: string): AccountDid => did as AccountDid;

/** The service's own DID. */
export const serviceAccount: AccountDid = asDid(serviceDid);

/** The DID a hostname would serve, if the hostname follows the naming rules. */
export const didForHost = (host: string): Option.Option<AccountDid> =>
  parseHost(host) === undefined ? Option.none() : Option.some(asDid(`${didPrefix}${host}`));

/** The hostname of an account's DID, which is also its handle. */
export const hostOf = (did: AccountDid): string => did.slice(didPrefix.length);

/** The DID for an agent of a team, or why those names are refused. */
export const agentDid = (agent: string, team: string): Result.Result<AccountDid, NameRefused> => {
  const refusal = labelRefusal(agent, team);
  return refusal === undefined
    ? Result.succeed(asDid(`${didPrefix}${labelOf(agent, team)}${hostSuffix}`))
    : Result.fail(refuse(refusal));
};
