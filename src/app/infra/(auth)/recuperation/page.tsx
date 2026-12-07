import { InfraAuthForm } from '@/components/infra/infra-auth-form';

export const metadata = { title: 'Récupérer mon accès Gaindé Infra' };

export default function InfraAuthPage() {
  return <InfraAuthForm mode="forgot" />;
}
