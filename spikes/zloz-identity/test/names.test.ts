import { describe, expect, test } from 'bun:test';

import { isValidHandle } from '@atproto/syntax';
import { Option, Result, Schema } from 'effect';

import { agentHosts } from '../src/hosts';
import {
  AccountDid,
  agentDid,
  didForHost,
  hostOf,
  parseHost,
  serviceAccount,
  serviceDid,
} from '../src/names';

const asDid = Schema.decodeUnknownSync(AccountDid);

describe('agent names', () => {
  test.each([
    ['scribe', 'core', 'did:web:scribe--core--zid.opsydyn.xyz'],
    ['abc', 'x', 'did:web:abc--x--zid.opsydyn.xyz'],
    ['code-review', 'zloz-team', 'did:web:code-review--zloz-team--zid.opsydyn.xyz'],
    ['a1b', '2', 'did:web:a1b--2--zid.opsydyn.xyz'],
  ])('%s of %s is %s, a valid atproto handle', (agent, team, did) => {
    const result = agentDid(agent, team);
    expect(result).toEqual(Result.succeed(asDid(did)));
    const host = hostOf(asDid(did));
    expect(isValidHandle(host)).toBe(true);
    expect(parseHost(host)).toEqual({ kind: 'agent', agent, team });
    expect(didForHost(host)).toEqual(Option.some(asDid(did)));
  });

  test.each([
    ['Scribe', 'core', 'uppercase'],
    ['scr--ibe', 'core', '`--` inside the agent'],
    ['scribe', 'co--re', '`--` inside the team'],
    ['ab', 'core', 'agent shorter than 3'],
    ['scribe', '', 'empty team'],
    ['-scribe', 'core', 'leading hyphen'],
    ['scribe-', 'core', 'trailing hyphen'],
    ['scri.be', 'core', 'a dot'],
    ['scri_be', 'core', 'an underscore'],
    ['a'.repeat(30), 'b'.repeat(27), 'label of 64 characters'],
  ])('refuses %s of %s (%s)', (agent, team) => {
    expect(Result.isFailure(agentDid(agent, team))).toBe(true);
  });

  test('the longest label is 63 characters and still a valid handle', () => {
    const result = agentDid('a'.repeat(30), 'b'.repeat(26));
    expect(Result.isSuccess(result)).toBe(true);
    if (Result.isSuccess(result)) {
      expect(hostOf(result.success).split('.')[0]).toHaveLength(63);
      expect(isValidHandle(hostOf(result.success))).toBe(true);
    }
  });
});

describe('declared agent hosts', () => {
  test('each is a well-formed agent host and a valid handle, listed once', () => {
    for (const host of agentHosts) {
      expect([host, parseHost(host)?.kind, isValidHandle(host)]).toEqual([host, 'agent', true]);
    }
    expect(new Set(agentHosts).size).toBe(agentHosts.length);
  });
});

describe('hostnames', () => {
  test('the service host is zid.opsydyn.xyz', () => {
    expect(parseHost('zid.opsydyn.xyz')).toEqual({ kind: 'service' });
    expect(didForHost('zid.opsydyn.xyz')).toEqual(Option.some(serviceAccount));
  });

  test.each([
    'opsydyn.xyz',
    'www.opsydyn.xyz',
    'zloz.opsydyn.xyz',
    'teams-staging.opsydyn.xyz',
    'techradar.opsydyn.xyz',
    // The operator's PDS: never an account, though it shares the `zid` prefix.
    'zid-pds.opsydyn.xyz',
    'scribe--core.opsydyn.xyz',
    'a.scribe--core--zid.opsydyn.xyz',
    'scribe--core--zid.example.com',
    'scribe--core--zid.opsydyn.xyz.evil.com',
    'SCRIBE--core--zid.opsydyn.xyz',
    'ab--core--zid.opsydyn.xyz',
    'scribe--core--x--zid.opsydyn.xyz',
    '--zid.opsydyn.xyz',
    'zid.opsydyn.xyz.',
    'xzid.opsydyn.xyz',
  ])('%s names no account', (host) => {
    expect(parseHost(host)).toBeUndefined();
    expect(didForHost(host)).toEqual(Option.none());
  });
});

describe('AccountDid', () => {
  const decode = Schema.decodeUnknownResult(AccountDid);

  test('accepts the service and agent DIDs', () => {
    expect(Result.isSuccess(decode(serviceDid))).toBe(true);
    expect(Result.isSuccess(decode('did:web:scribe--core--zid.opsydyn.xyz'))).toBe(true);
  });

  test.each([
    'did:web:opsydyn.xyz',
    'did:web:zloz.opsydyn.xyz',
    'did:web:ab--core--zid.opsydyn.xyz',
    'did:plc:scribe--core--zid.opsydyn.xyz',
    'did:web:scribe--core--zid.opsydyn.xyz:path',
    'did:web:scribe--core--zid.opsydyn.xyz%3A8080',
    42,
  ])('refuses %p', (did) => {
    expect(Result.isFailure(decode(did))).toBe(true);
  });
});
