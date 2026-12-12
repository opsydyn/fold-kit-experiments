/**
 * The routes over an in-memory registry: HTTP semantics, the per-agent pass conditions,
 * replays and retirement. The workerd test repeats the core of this under workerd.
 */
import { describe, expect, test } from 'bun:test';

import { Effect } from 'effect';

import { issuerDidKey, payloadFor, signPayload } from '../cli/sign';
import { pinIssuer } from '../src/admin';
import { audienceFor, type Mutation } from '../src/admin-wire';
import { domainRegistry } from '../src/registry';
import { routeIdentity } from '../src/router';
import { atprotoKey, did, inMemory, newKeyPair } from './support';

const audience = audienceFor('test');
const scribe = did('scribe');
const scribeHost = 'scribe--core--zid.opsydyn.xyz';

describe('identity routes', () => {
  test('serve, refuse, replay and retire', async () => {
    const issuer = await newKeyPair();
    const didKey = await issuerDidKey(issuer.pair.publicKey);
    const pin = await pinIssuer(didKey);
    const agentKey = await newKeyPair();
    const start = Date.now();

    await Effect.runPromise(
      Effect.gen(function* () {
        const registry = yield* domainRegistry;
        async function call(url: string, init: RequestInit = {}, now = start) {
          const response = await Effect.runPromise(
            routeIdentity({
              request: new Request(url, init),
              registry,
              issuer: pin,
              audience,
              now,
            }),
          );
          return response;
        }
        const signed = (command: Mutation, now = start, ttlMillis = 60_000) =>
          signPayload(
            issuer.pair.privateKey,
            payloadFor({ issuer: didKey, audience, command, now, ttlMillis }),
          );
        const post = (body: string, now = start) =>
          call('https://zid.opsydyn.xyz/admin', { method: 'POST', body }, now);
        const bodyOf = async (response: Response) => [response.status, await response.text()];

        yield* Effect.promise(async () => {
          // Nothing registered yet; unknown hosts and paths.
          for (const url of [
            'https://opsydyn.xyz/.well-known/did.json',
            'https://zloz.opsydyn.xyz/.well-known/did.json',
            'https://teams-staging.opsydyn.xyz/.well-known/atproto-did',
            `https://${scribeHost}/.well-known/did.json`,
            `https://${scribeHost}/.well-known/atproto-did`,
            `https://${scribeHost}/admin`,
            'https://zid.opsydyn.xyz/',
            'https://zid.opsydyn.xyz/.well-known/did.json',
          ]) {
            expect([url, (await call(url)).status]).toEqual([url, 404]);
          }
          const put = await call(`https://${scribeHost}/.well-known/did.json`, { method: 'PUT' });
          expect([put.status, put.headers.get('allow')]).toEqual([405, 'GET, HEAD']);
          const getAdmin = await call('https://zid.opsydyn.xyz/admin');
          expect([getAdmin.status, getAdmin.headers.get('allow')]).toEqual([405, 'POST']);
          const agentAdmin = await call(`https://${scribeHost}/admin`, {
            method: 'POST',
            body: '{}',
          });
          expect(agentAdmin.status).toBe(404);

          // The context the documents name.
          const context = await call('https://zid.opsydyn.xyz/ns/v1');
          expect([context.status, context.headers.get('content-type')]).toEqual([
            200,
            'application/ld+json',
          ]);
          expect((await context.json())['@context'].rotatedOutAt['@id']).toBe(
            'https://zid.opsydyn.xyz/ns/v1#rotatedOutAt',
          );
          expect((await call(`https://${scribeHost}/ns/v1`)).status).toBe(404);

          // Register and publish a key.
          const register = await signed({ _tag: 'Register', did: scribe });
          const registered = await post(register);
          expect(registered.status).toBe(200);
          const receipt = await registered.json();
          const publish = await post(
            await signed({ _tag: 'PublishKey', did: scribe, key: atprotoKey(agentKey.multibase) }),
          );
          expect(publish.status).toBe(200);

          // The per-agent pass conditions.
          const handle = await call(`https://${scribeHost}/.well-known/atproto-did`);
          expect(handle.headers.get('content-type')).toBe('text/plain; charset=utf-8');
          expect(await bodyOf(handle)).toEqual([200, scribe]);
          const documentResponse = await call(`https://${scribeHost}/.well-known/did.json`);
          expect(documentResponse.headers.get('content-type')).toBe('application/did+ld+json');
          const document = await documentResponse.json();
          expect(document.id).toBe(scribe);
          expect(document.alsoKnownAs[0]).toBe(`at://${scribeHost}`);
          const current = document.verificationMethod.find(
            (method: { id: string }) => method.id === `${scribe}#atproto`,
          );
          expect(current).toEqual({
            id: `${scribe}#atproto`,
            type: 'Multikey',
            controller: scribe,
            publicKeyMultibase: agentKey.multibase,
          });
          const head = await call(`https://${scribeHost}/.well-known/did.json`, { method: 'HEAD' });
          expect(await bodyOf(head)).toEqual([200, '']);

          // An identical replay: the same receipt, nothing applied twice.
          const replay = await post(register);
          expect([replay.status, await replay.json()]).toEqual([200, receipt]);
          // The same body after it expires is refused.
          expect((await post(register, start + 61_000)).status).toBe(401);
          // A fresh Register is a new command, and a refusal.
          expect(await bodyOf(await post(await signed({ _tag: 'Register', did: scribe })))).toEqual(
            [409, '{"error":"AccountExists"}'],
          );
          expect((await post(await signed({ _tag: 'Retire', did: did('nobody') }))).status).toBe(
            404,
          );
          expect((await post('x'.repeat(9000))).status).toBe(413);
          expect((await post('{}')).status).toBe(401);

          // Retired: the document stays, every key rotated out; the handle is gone.
          expect((await post(await signed({ _tag: 'Retire', did: scribe }))).status).toBe(200);
          const retired = await (await call(`https://${scribeHost}/.well-known/did.json`)).json();
          expect(retired.alsoKnownAs).toEqual([]);
          expect(
            retired.verificationMethod.map((method: { id: string; rotatedOutAt?: number }) => [
              method.id,
              (method.rotatedOutAt ?? 0) >= start,
            ]),
          ).toEqual([[`${scribe}#atproto-1`, true]]);
          expect((await call(`https://${scribeHost}/.well-known/atproto-did`)).status).toBe(404);
          expect((await post(await signed({ _tag: 'Register', did: scribe }))).status).toBe(409);
        });
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);
});
