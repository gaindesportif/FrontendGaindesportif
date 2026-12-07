'use client';

import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CircleCheck, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { infraPasswordMinLength } from '@/lib/infra-auth';
import { PasswordInput } from '@/components/password-input';
import styles from './infra.module.css';

type Mode = 'register' | 'login' | 'forgot' | 'reset';
const content = {
  register: {
    title: 'Créer mon espace de gestion',
    detail: 'Votre espace privé s’ouvre dès la création du compte.',
    button: 'Créer mon espace',
  },
  login: {
    title: 'Se connecter à Gaindé Infra',
    detail: 'Retrouvez l’espace privé de votre terrain ou de votre salle.',
    button: 'Se connecter',
  },
  forgot: {
    title: 'Récupérer mon accès',
    detail: 'Renseignez l’e-mail de votre compte pour recevoir un lien de réinitialisation.',
    button: 'Envoyer le lien',
  },
  reset: {
    title: 'Choisir un nouveau mot de passe',
    detail: 'Ce lien de réinitialisation est utilisable une seule fois.',
    button: 'Enregistrer le mot de passe',
  },
};

function subscribeToFragment(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

export function InfraAuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const fragment = useSyncExternalStore(
    subscribeToFragment,
    () => window.location.hash,
    () => null,
  );
  const token = new URLSearchParams(fragment?.slice(1)).get('token') ?? '';
  const usableToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  const copy = content[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '');
    if (mode === 'reset' && password !== form.get('confirmPassword')) {
      setError('Les deux mots de passe doivent être identiques.');
      return;
    }
    const email = String(form.get('email') || '').trim();
    const payload =
      mode === 'reset'
        ? { token, newPassword: password }
        : mode === 'forgot'
          ? { email }
          : mode === 'login'
            ? { email, password }
            : { email, password, displayName: String(form.get('displayName') || '').trim() };
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/infra/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(data?.message || 'Impossible de terminer cette action. Réessayez.');
        return;
      }
      if (mode === 'register' || mode === 'login') {
        router.replace('/infra/espace');
        router.refresh();
        return;
      }
      if (mode === 'reset') window.history.replaceState(null, '', '/infra/reinitialiser');
      setSent(true);
    } catch {
      setError('La connexion a été interrompue. Vérifiez votre réseau et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div className={styles.success} role="status">
        {mode === 'forgot' ? (
          <Mail size={30} aria-hidden="true" />
        ) : (
          <CircleCheck size={30} aria-hidden="true" />
        )}
        <h1>{mode === 'forgot' ? 'Vérifiez votre boîte e-mail' : 'Mot de passe mis à jour'}</h1>
        <p>
          {mode === 'forgot'
            ? 'Si un compte correspond à cette adresse, vous recevrez un lien. Pensez à vérifier vos courriers indésirables.'
            : 'Vous pouvez vous reconnecter avec votre nouveau mot de passe.'}
        </p>
        <Link className={styles.submit} href="/infra/connexion">
          Se connecter <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    );

  return (
    <>
      <div className={styles.heading}>
        <h1>{copy.title}</h1>
        <p>{copy.detail}</p>
      </div>
      {mode === 'reset' && fragment === null ? (
        <p role="status">Vérification du lien…</p>
      ) : mode === 'reset' && !usableToken ? (
        <p className={styles.error} role="alert">
          Ce lien est incomplet. <Link href="/infra/recuperation">Demander un nouveau lien</Link>
        </p>
      ) : (
        <form className={styles.form} onSubmit={submit} aria-busy={busy}>
          {mode === 'register' && (
            <div className={styles.field}>
              <label htmlFor="infra-name">Nom et prénom</label>
              <input
                id="infra-name"
                name="displayName"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
              />
            </div>
          )}
          {mode !== 'reset' && (
            <div className={styles.field}>
              <label htmlFor="infra-email">Adresse e-mail</label>
              <input
                id="infra-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </div>
          )}
          {mode !== 'forgot' && (
            <div className={styles.field}>
              <div className={styles.labelRow}>
                <label htmlFor="infra-password">
                  {mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}
                </label>
                {mode === 'login' && <Link href="/infra/recuperation">Mot de passe oublié ?</Link>}
              </div>
              <PasswordInput
                id="infra-password"
                name="password"
                label="le mot de passe"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'login' ? 1 : infraPasswordMinLength}
                maxLength={128}
                aria-describedby={mode !== 'login' ? 'infra-password-hint' : undefined}
              />
              {mode !== 'login' && (
                <small id="infra-password-hint">
                  Au moins {infraPasswordMinLength} caractères.
                </small>
              )}
            </div>
          )}
          {mode === 'reset' && (
            <div className={styles.field}>
              <label htmlFor="infra-password-confirm">Confirmer le nouveau mot de passe</label>
              <PasswordInput
                id="infra-password-confirm"
                name="confirmPassword"
                label="la confirmation du mot de passe"
                autoComplete="new-password"
                required
                minLength={infraPasswordMinLength}
                maxLength={128}
              />
            </div>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
              {mode === 'reset' && (
                <>
                  {' '}
                  <Link href="/infra/recuperation">Demander un nouveau lien</Link>
                </>
              )}
            </p>
          )}
          <button type="submit" className={styles.submit} disabled={busy}>
            {busy ? 'Veuillez patienter…' : copy.button} <ArrowRight size={20} aria-hidden="true" />
          </button>
        </form>
      )}
      <p className={styles.alternate}>
        {mode === 'register' ? (
          <>
            Vous avez déjà un compte ?{' '}
            <Link href="/infra/connexion">
              Se connecter <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </>
        ) : mode === 'login' ? (
          <>
            Vous débutez sur Gaindé Infra ?{' '}
            <Link href="/infra/inscription">
              Créer mon espace <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </>
        ) : (
          <Link href="/infra/connexion">Retour à la connexion</Link>
        )}
      </p>
    </>
  );
}
