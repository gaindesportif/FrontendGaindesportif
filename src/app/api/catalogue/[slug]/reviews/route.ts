import { NextResponse } from 'next/server';
import { reviewsSchema } from '@/lib/boutique-order';
import { backendClientHeaders } from '@/lib/backend-request.server';

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 220)
    return NextResponse.json({ message: 'Produit introuvable.' }, { status: 404 });
  try {
    const backend = process.env.BACKEND_URL;
    if (!backend) throw new Error('Backend indisponible.');
    const response = await fetch(`${backend.replace(/\/$/, '')}/api/v1/products/${slug}/reviews`, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: backendClientHeaders(request.headers),
    });
    if (response.status === 404)
      return NextResponse.json({ message: 'Produit introuvable.' }, { status: 404 });
    if (!response.ok) throw new Error('Avis indisponibles.');
    return NextResponse.json(reviewsSchema.parse(await response.json()), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ message: 'Avis momentanément indisponibles.' }, { status: 503 });
  }
}
