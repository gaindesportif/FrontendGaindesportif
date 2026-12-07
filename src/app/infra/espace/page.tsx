import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { CircleCheck, LandPlot, UserRound } from 'lucide-react';
import { infraBackend, infraCookie, infraProfile, validInfraToken } from '@/lib/infra.server';
import { InfraLogout } from '@/components/infra/infra-logout';
import styles from '@/components/infra/infra.module.css';

export const metadata = { title: 'Mon espace Gaindé Infra' };
export const dynamic = 'force-dynamic';

export default async function InfraWorkspace() {
  const token = (await cookies()).get(infraCookie)?.value;
  if (!validInfraToken(token)) redirect('/infra/connexion');
  const response = await infraBackend('me', await headers(), { token }).catch(() => null);
  if (response?.status === 401) redirect('/infra/connexion');
  const profile = response?.ok
    ? infraProfile.safeParse(await response.json().catch(() => null))
    : null;

  if (!profile?.success)
    return (
      <section className={styles.unavailable}>
        <h1>Votre espace est momentanément inaccessible</h1>
        <p>Vérifiez votre connexion ou réessayez dans quelques instants.</p>
        <form method="get" action="/infra/espace">
          <button className={styles.outline} type="submit">
            Réessayer
          </button>
        </form>
      </section>
    );

  const { user, workspace } = profile.data;
  const date = new Intl.DateTimeFormat('fr-SN', {
    dateStyle: 'long',
    timeZone: 'Africa/Dakar',
  }).format(new Date(workspace.createdAt));
  return (
    <section className={styles.workspace}>
      <header className={styles.workspaceHero}>
        <span>
          <LandPlot size={18} aria-hidden="true" /> Gaindé Infra
        </span>
        <h1>Mon espace de gestion</h1>
        <p>Bienvenue, {user.displayName}.</p>
      </header>
      <div className={styles.workspaceBody}>
        <article className={styles.workspaceCard}>
          <CircleCheck size={27} aria-hidden="true" />
          <h2>Votre espace privé est prêt</h2>
          <p>
            Espace ouvert le {date}. Vous pourrez y ajouter votre premier site à l’étape suivante de
            Gaindé Infra.
          </p>
        </article>
        <article className={styles.workspaceCard}>
          <UserRound size={27} aria-hidden="true" />
          <h2>Mon compte</h2>
          <dl>
            <dt>Nom</dt>
            <dd>{user.displayName}</dd>
            <dt>Adresse e-mail</dt>
            <dd>{user.email}</dd>
          </dl>
          <InfraLogout />
        </article>
      </div>
    </section>
  );
}
