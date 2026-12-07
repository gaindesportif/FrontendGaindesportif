import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { infraCookie, validInfraToken } from '@/lib/infra.server';

export default async function InfraEntry() {
  const token = (await cookies()).get(infraCookie)?.value;
  redirect(validInfraToken(token) ? '/infra/espace' : '/infra/inscription');
}
