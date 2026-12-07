import { InfraAuthForm } from '@/components/infra/infra-auth-form';

export const metadata = { title: 'Créer un compte Gaindé Infra' };

export default function InfraAuthPage() {
  return <InfraAuthForm mode="register" />;
}
