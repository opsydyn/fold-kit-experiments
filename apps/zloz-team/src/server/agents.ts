import {
  AgentGrantList,
  CreateAgentGrant,
  CreatedAgentGrant,
  type AgentGrantView,
} from '@opsydyn/zloz-server/src/agent-contract';
import { bodyText, BodyRejected } from '@opsydyn/zloz-server/src/http-body';
import { Problem } from '@opsydyn/zloz-server/src/team-contract';
import { Match, Option, Schema } from 'effect';

import { forward } from './backend';
import { loginPath } from './continuation';

/** Owner-only agent grants (ADR 0136). The token is shown in one response and never again. */
const agentsPath = (teamId: string) => `/api/zloz/teams/${encodeURIComponent(teamId)}/agents`;

async function problemOf(response: Response) {
  const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(Problem))(await response.text());
  return Option.isSome(decoded)
    ? decoded.value.message
    : 'The team service is unavailable. Try again.';
}

export async function loadAgents(request: Request, teamId: string) {
  const response = await forward(
    new Request(new URL(agentsPath(teamId), request.url), {
      headers: { cookie: request.headers.get('cookie') ?? '' },
    }),
  );
  if (response.status === 404) return { _tag: 'Off' as const };
  if (!response.ok)
    return {
      _tag: 'Failure' as const,
      status: response.status,
      message: await problemOf(response),
    };
  return {
    _tag: 'Ready' as const,
    value: Schema.decodeUnknownSync(AgentGrantList)(await response.json()),
  };
}

const rejected = (status: number, message: string, name = '') => ({
  _tag: 'Rejected' as const,
  status,
  message,
  name,
});
const redirected = (location: string, response: Response) => {
  const headers = new Headers({ location, 'cache-control': 'private, no-store' });
  for (const cookie of response.headers.getSetCookie()) headers.append('set-cookie', cookie);
  return { _tag: 'Redirect' as const, response: new Response(null, { status: 303, headers }) };
};

const grantFromForm = (form: URLSearchParams, name: string) => {
  const grant = { name, days: Number(form.get('days')) };
  return Match.value(form.get('propose')).pipe(
    Match.when('true', () => ({ ...grant, propose: true })),
    Match.orElse(() => grant),
    Schema.decodeUnknownOption(CreateAgentGrant),
  );
};

/** Native SSR form boundary, as `teamAction`: no browser state is trusted. */
export async function agentAction(request: Request, teamId: string) {
  if (request.method !== 'POST') return { _tag: 'Idle' as const };
  const origin = new URL(request.url).origin;
  if (request.headers.get('origin') !== origin)
    return rejected(403, 'This form must be submitted from this site.');
  if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))
    return rejected(415, 'Submit the agent form.');
  try {
    const form = new URLSearchParams(await bodyText(request, 1024));
    const name = (form.get('name') ?? '').trim();
    const command = Match.value(form.get('action')).pipe(
      Match.when('create', () => {
        const input = grantFromForm(form, name);
        return Option.isSome(input) ? { action: 'create', body: input.value } : undefined;
      }),
      Match.when('revoke', () => ({ action: 'revoke', body: { grantId: form.get('grantId') } })),
      Match.orElse(() => undefined),
    );
    if (!command)
      return rejected(
        400,
        'Name the agent with lower-case letters, digits and dashes, and choose 1, 3 or 7 days.',
        name,
      );
    const response = await forward(
      new Request(new URL(`${agentsPath(teamId)}/${command.action}`, origin), {
        method: 'POST',
        headers: {
          origin,
          cookie: request.headers.get('cookie') ?? '',
          'content-type': 'application/json',
        },
        body: JSON.stringify(command.body),
      }),
    );
    if (response.status === 401) return redirected(loginPath(`/app/${teamId}/agents`), response);
    if (!response.ok) return rejected(response.status, await problemOf(response), name);
    if (command.action === 'revoke')
      return redirected(`/app/${teamId}/agents?notice=revoked`, response);
    return {
      _tag: 'Created' as const,
      value: Schema.decodeUnknownSync(CreatedAgentGrant)(await response.json()),
    };
  } catch (error) {
    if (error instanceof BodyRejected) return rejected(error.status, 'This form is too large.');
    return rejected(503, 'The change could not be completed. Refresh the page before retrying.');
  }
}

export type AgentGrantState = 'Active' | 'Revoked' | 'Expired';
export const grantState = (grant: AgentGrantView, now: number): AgentGrantState =>
  grant.revokedAt !== null ? 'Revoked' : grant.expiresAt <= now ? 'Expired' : 'Active';

/** A client configuration for MCP clients that take HTTP servers with headers. */
export const clientConfig = (endpoint: string, token: string) =>
  JSON.stringify(
    {
      mcpServers: {
        zloz: { type: 'http', url: endpoint, headers: { Authorization: `Bearer ${token}` } },
      },
    },
    null,
    2,
  );
