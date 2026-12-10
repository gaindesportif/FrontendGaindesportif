import { AdminLogin } from '@/components/admin/admin-login';
import { validAdminOrderReference } from '@/lib/admin-client';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[] }>;
}) {
  const { reference } = await searchParams;
  return <AdminLogin reference={validAdminOrderReference(reference) ? reference : undefined} />;
}
