import { InfraAuthForm } from '@/components/infra/infra-auth-form';

export const metadata = { title: 'Connexion Gaindé Infra' };

export default function InfraAuthPage() {
  return <InfraAuthForm mode="login" />;
}
