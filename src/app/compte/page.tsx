import { AccountDashboard } from '@/components/account/account-dashboard';

export default async function CustomerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ onglet?: string }>;
}) {
  const { onglet } = await searchParams;
  return <AccountDashboard key={onglet} initialTab={onglet} />;
}
