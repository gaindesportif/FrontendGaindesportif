'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AdminApiError, adminError, adminFetch } from '@/lib/admin-client';
import { useAdminSession } from './admin-session';
import { PasswordInput } from '../password-input';
import styles from './admin.module.css';

export function AdminLogin({ reference }: { reference?: string }) {
  const router = useRouter();
  const destination = reference
    ? `/administration/demandes?reference=${reference}`
    : '/administration';
  const { user, refresh } = useAdminSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!user) titleRef.current?.focus();
  }, [user]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      await adminFetch('auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: fields.get('username'),
          password: fields.get('password'),
        }),
      });
      form.reset();
      await refresh();
      router.replace(destination);
    } catch (error) {
      setError(error instanceof AdminApiError ? error.message : adminError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={`${styles.panel} ${styles.narrow}`}>
      <p className={styles.eyebrow}>Gestion de la boutique</p>
      <h1 className={styles.title} ref={titleRef} tabIndex={-1}>
        Connexion
      </h1>
      {user ? (
        <>
          <p>Votre session est ouverte.</p>
          <Link className={styles.button} href={destination}>
            {reference ? 'Ouvrir la commande' : 'Gérer les produits'}
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className={styles.form}>
          <p className={styles.subtitle}>
            Accès réservé aux comptes autorisés par le propriétaire.
          </p>
          <div className={styles.field}>
            <label htmlFor="admin-username">Identifiant du compte</label>
            <input
              id="admin-username"
              name="username"
              autoComplete="username"
              required
              minLength={3}
              disabled={busy}
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="admin-password">Mot de passe</label>
            <PasswordInput
              id="admin-password"
              name="password"
              label="Mot de passe"
              autoComplete="current-password"
              required
              maxLength={200}
              disabled={busy}
            />
          </div>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <button type="submit" className={styles.button} disabled={busy}>
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
          <p className={styles.hint}>
            Si vous n’avez pas encore de compte ou avez perdu votre accès, contactez le propriétaire
            de la boutique.
          </p>
        </form>
      )}
    </section>
  );
}
