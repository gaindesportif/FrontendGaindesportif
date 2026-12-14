import { AccountDashboard } from '@/components/account/account-dashboard';
import { safeCustomerReturn } from '@/lib/customer-client';

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ onglet?: string; next?: string }>;
}) {
  const { onglet, next } = await searchParams;
  const returnPath = safeCustomerReturn(typeof next === 'string' ? next : null);
  return (
    <AccountDashboard
      key={onglet}
      initialTab={onglet}
      resumeOrder={returnPath.startsWith('/boutique/') ? returnPath : undefined}
    />
  );
}
