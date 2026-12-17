import { BetterAuth } from '@alchemy.run/better-auth';
import { Random } from 'alchemy';
import { APIError } from 'better-auth/api';
import { Clock, Config, Context, Effect, Layer, Redacted } from 'effect';

import { authOptions } from './auth-options';
import { createSchemaGuard } from './auth-schema';
import { emailBindingName, emailSignInConfig } from './email-sign-in';

export const AuthSecret = Random('ZlozTeamSigningSecret');

const authConfig = Config.all({
  baseURL: Config.String('ZLOZ_ORIGIN'),
  clientId: Config.String('GOOGLE_CLIENT_ID').pipe(Config.withDefault('')),
  clientSecret: Config.Redacted('GOOGLE_CLIENT_SECRET').pipe(Config.withDefault(Redacted.make(''))),
});

const makeAuth = Effect.gen(function* () {
  const config = yield* authConfig;
  const secret = yield* AuthSecret;
  const emailSignIn = yield* emailSignInConfig;
  const emailOptions = emailSignIn && {
    teamId: emailSignIn.teamId,
    send: async (email: string, code: string) => {
      const { env } = await import('cloudflare:workers');
      // SAFETY: The backend registers this native SendEmail binding when email sign-in is enabled.
      const binding = (env as Record<string, SendEmail | undefined>)[emailBindingName];
      const unavailable = () =>
        new APIError('SERVICE_UNAVAILABLE', { message: 'Email delivery is unavailable.' });
      if (!binding) throw unavailable();
      await binding
        .send({
          from: emailSignIn.from,
          to: email,
          subject: 'Your Teams sign-in code',
          text: 'Your Teams sign-in code is ' + code + '. It expires in 5 minutes.',
        })
        .catch(() => {
          throw unavailable();
        });
    },
  };
  const options = authOptions(
    config.baseURL,
    config.clientId,
    Redacted.value(config.clientSecret),
    emailOptions,
  );
  const service = yield* BetterAuth({
    ...options,
    advanced: { ...options.advanced, database: { validateSchema: false } },
    migrate: false,
    secret: yield* secret.text,
  });

  // Alchemy makes a fresh adapter per execution. Explicitly validate the
  // schema before exposing any entry point, including RPC and native routes.
  const verify = createSchemaGuard();
  const auth = service.auth.pipe(
    Effect.tap((native) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        yield* Effect.promise(async () => verify(now, (await native.$context).explicitSchemaCheck));
      }),
    ),
  );
  return {
    auth,
    fetch: Effect.andThen(auth, service.fetch),
    requestSession: Effect.andThen(auth, service.getSession()),
    getSession: (headers: Headers) => Effect.andThen(auth, service.getSession(headers)),
  };
});

export class Auth extends Context.Service<Auth, Effect.Success<typeof makeAuth>>()('Zloz/Auth') {}
export const AuthLive = Layer.effect(Auth, makeAuth);
