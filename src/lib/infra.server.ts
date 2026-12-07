import 'server-only';

import { z } from 'zod';
import { backendClientHeaders } from './backend-request.server';

export const infraCookie = 'gs_infra_session';
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const infraProfile = z.object({
  user: z.object({ id: z.uuid(), displayName: z.string(), email: z.email() }),
  workspace: z.object({ id: z.uuid(), createdAt: z.iso.datetime() }),
});
export const infraSession = infraProfile.extend({ token, expiresAt: z.iso.datetime() });
export function validInfraToken(value: unknown): value is string {
  return token.safeParse(value).success;
}

type Action = 'register' | 'login' | 'me' | 'logout' | 'forgot' | 'reset';
export function infraBackend(
  action: Action,
  incoming: Headers,
  options: { token?: string; body?: string } = {},
) {
  const backend = new URL(process.env.BACKEND_URL || '');
  if (!['https:', 'http:'].includes(backend.protocol) || backend.username || backend.password)
    throw new Error('Configuration Infra indisponible.');
  return fetch(`${backend.href.replace(/\/$/, '')}/api/v1/infra/auth/${action}`, {
    method: action === 'me' ? 'GET' : 'POST',
    headers: {
      ...backendClientHeaders(incoming),
      Accept: 'application/json',
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
}
