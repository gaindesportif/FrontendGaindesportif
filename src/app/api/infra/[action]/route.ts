import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { infraPasswordMinLength } from '@/lib/infra-auth';
import { readBoundedBody } from '@/lib/bounded-json.server';
import { infraBackend, infraCookie, infraSession, validInfraToken } from '@/lib/infra.server';

export const dynamic = 'force-dynamic';
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(infraPasswordMinLength).max(128);
const schemas = {
  register: z.strictObject({ email, displayName: z.string().trim().min(2).max(100), password }),
  login: z.strictObject({ email, password: z.string().min(1).max(128) }),
  forgot: z.strictObject({ email }),
  reset: z.strictObject({ token: z.string().refine(validInfraToken), newPassword: password }),
  logout: z.strictObject({}),
};
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const cookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const;
const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status, headers });
const unavailable = 'Gaindé Infra est momentanément indisponible. Réessayez dans un instant.';

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!Object.hasOwn(schemas, action)) return fail('Page indisponible.', 404);
  const operation = action as keyof typeof schemas;
  const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin).origin;
  if (request.headers.get('origin') !== origin) return fail('Origine non autorisée.', 403);
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    return fail('Format de demande non pris en charge.', 415);
  const body = await readBoundedBody(request);
  if (body.status) return fail('Impossible de lire cette demande.', body.status);
  const parsed = schemas[operation].safeParse(body.data);
  if (!parsed.success) return fail('Vérifiez les champs du formulaire.', 400);

  const token = request.cookies.get(infraCookie)?.value;
  const logout = () => {
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(infraCookie, '', { ...cookie, maxAge: 0 });
    return response;
  };
  if (operation === 'logout' && !validInfraToken(token)) return logout();

  try {
    const upstream = await infraBackend(operation, request.headers, {
      body: JSON.stringify(parsed.data),
      ...(operation === 'logout' ? { token } : {}),
    });
    if (operation === 'logout' && (upstream.ok || upstream.status === 401)) return logout();
    if (!upstream.ok) {
      if (upstream.status === 409)
        return fail(
          'Cette adresse est déjà inscrite. Connectez-vous ou récupérez votre accès.',
          409,
        );
      if (upstream.status === 401) return fail('Adresse e-mail ou mot de passe incorrect.', 401);
      if (upstream.status === 429) {
        const response = fail('Trop de tentatives. Patientez une minute avant de réessayer.', 429);
        response.headers.set('Retry-After', upstream.headers.get('Retry-After') ?? '60');
        return response;
      }
      if (upstream.status === 400)
        return fail(
          operation === 'reset'
            ? 'Ce lien est invalide, expiré ou déjà utilisé.'
            : 'Vérifiez les champs du formulaire.',
          400,
        );
      return fail(
        operation === 'forgot'
          ? 'L’envoi des e-mails est momentanément indisponible. Réessayez plus tard.'
          : unavailable,
        503,
      );
    }
    if (operation === 'register' || operation === 'login') {
      const session = infraSession.parse(await upstream.json());
      const response = NextResponse.json({ ok: true }, { status: upstream.status, headers });
      response.cookies.set(infraCookie, session.token, {
        ...cookie,
        expires: new Date(session.expiresAt),
      });
      return response;
    }
    if (operation === 'reset') return logout();
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return fail(unavailable, 503);
  }
}
