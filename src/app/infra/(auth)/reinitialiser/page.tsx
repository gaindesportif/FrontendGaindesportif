import { InfraAuthForm } from '@/components/infra/infra-auth-form';

export const metadata = { title: 'Nouveau mot de passe Gaindé Infra' };

export default function InfraAuthPage() {
  return <InfraAuthForm mode="reset" />;
}
