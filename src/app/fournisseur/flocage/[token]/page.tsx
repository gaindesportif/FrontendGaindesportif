import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FlockingPhoto } from '@/components/catalogue/flocking-photo';
import styles from '@/components/catalogue/catalogue.module.css';
import { flockingInks, orderFlockingSchema, usesLightFlocking } from '@/lib/boutique-order';
import { publicMediaSchema } from '@/lib/catalogue';
import { backendClientHeaders } from '@/lib/backend-request.server';

export const metadata: Metadata = {
  title: 'Visuel de flocage fournisseur',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

const schema = z.object({
  productName: z.string().max(160),
  backImage: publicMediaSchema.shape.url,
  previewColor: z.string().max(40).nullable(),
  flocking: orderFlockingSchema,
});

export default async function SupplierFlockingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  const backend = process.env.BACKEND_URL;
  const response = backend
    ? await fetch(`${backend.replace(/\/$/, '')}/api/v1/supplier-flocking/${token}`, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: backendClientHeaders(await headers()),
      }).catch(() => null)
    : null;
  if (response?.status === 404) notFound();
  const result = schema.safeParse(response?.ok ? await response.json().catch(() => null) : null);
  if (!result.success) {
    return (
      <section className={styles.supplierFlockingPage}>
        <h1>Visuel temporairement indisponible</h1>
        <p>Actualisez la page pour réessayer.</p>
      </section>
    );
  }
  const { backImage, flocking, previewColor, productName } = result.data;
  return (
    <section className={styles.supplierFlockingPage} aria-labelledby="supplier-flocking-title">
      <p className="eyebrow">Flocage fournisseur</p>
      <h1 id="supplier-flocking-title">{productName}</h1>
      <FlockingPhoto url={backImage} value={flocking} light={usesLightFlocking(previewColor)} />
      <p className={styles.caption}>
        {flocking.name} · N° {flocking.number}
        {flocking.inkColor && ` · ${flockingInks[flocking.inkColor].label}`}
      </p>
    </section>
  );
}
