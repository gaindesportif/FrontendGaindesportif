import { AdminCustomerRequests } from '@/components/admin/admin-customer-requests';
import { validAdminOrderReference } from '@/lib/admin-client';

export default async function CustomerRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[] }>;
}) {
  const { reference } = await searchParams;
  const orderReference = validAdminOrderReference(reference) ? reference : undefined;
  return <AdminCustomerRequests key={orderReference} reference={orderReference} />;
}
