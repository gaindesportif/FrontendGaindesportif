'use client';

import { Copy, KeyRound } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { adminError, adminFetch, type AdminUser } from '@/lib/admin-client';
import { useAdminSession } from './admin-session';
import { PasswordInput } from '../password-input';
import { Dialog } from '../dialog';
import styles from './admin.module.css';

const accessActions = {
  resetPassword: {
    title: 'Réinitialiser le mot de passe',
    detail:
      'Choisissez un nouveau mot de passe. Vous pourrez le transmettre à cet administrateur par un canal privé.',
    done: 'Mot de passe réinitialisé. Les anciennes sessions sont fermées.',
  },
  suspend: {
    title: 'Suspendre le compte',
    detail: 'Ses sessions seront fermées immédiatement. Vous pourrez réactiver son accès.',
    done: 'Compte suspendu. Ses sessions sont fermées.',
  },
  reactivate: {
    title: 'Réactiver le compte',
    detail: 'Cette personne pourra de nouveau se connecter avec ses identifiants.',
    done: 'Compte réactivé. L’administrateur peut se reconnecter.',
  },
  delete: {
    title: 'Supprimer le compte',
    detail:
      'Cette suppression est définitive. Elle ferme les sessions du compte et retire ses abonnements aux notifications.',
    done: 'Compte administrateur supprimé.',
  },
};

type AccessAction = keyof typeof accessActions;

export function AdminAccounts() {
  const { user, refresh } = useAdminSession();
  const owner = user?.role === 'owner';
  const [accounts, setAccounts] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(owner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [accessChange, setAccessChange] = useState<{
    account: AdminUser;
    action: AccessAction;
  } | null>(null);
  const [accessError, setAccessError] = useState('');
  const [teamNotice, setTeamNotice] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<{ accountId: string; copied: boolean } | null>(
    null,
  );
  const teamHeading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    if (!owner) return;
    setLoading(true);
    try {
      setAccounts((await adminFetch<{ items: AdminUser[] }>('accounts')).items);
    } catch (error) {
      setError(adminError(error));
    } finally {
      setLoading(false);
    }
  }, [owner]);
  useEffect(() => {
    if (!owner) return;
    let current = true;
    adminFetch<{ items: AdminUser[] }>('accounts')
      .then((result) => {
        if (current) setAccounts(result.items);
      })
      .catch((error: unknown) => {
        if (current) setError(adminError(error));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [owner]);
  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = String(fields.get('username') || '').trim();
    setSuccess('');
    if (!/^[^\p{Cc}]{4,60}$/u.test(username)) {
      setError('L’identifiant doit contenir de 4 à 60 caractères.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await adminFetch('accounts', {
        method: 'POST',
        body: JSON.stringify({
          username,
          displayName: String(fields.get('displayName') || '').trim(),
          password: fields.get('password'),
        }),
      });
      form.reset();
      setSuccess('Compte administrateur créé. Transmettez son accès par un canal privé.');
      await load();
    } catch (error) {
      setError(adminError(error));
    } finally {
      setBusy(false);
    }
  }
  async function updateAccount(event: FormEvent<HTMLFormElement>, account: AdminUser) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await adminFetch(`accounts/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ displayName: String(fields.get('displayName') || '').trim() }),
      });
      setSuccess('Nom affiché mis à jour.');
      await load();
    } catch (error) {
      setError(adminError(error));
    } finally {
      setBusy(false);
    }
  }
  async function copyUsername(account: AdminUser) {
    try {
      await navigator.clipboard.writeText(account.username);
      setCopyFeedback({ accountId: account.id, copied: true });
    } catch {
      setCopyFeedback({ accountId: account.id, copied: false });
    }
  }
  function askAccessChange(account: AdminUser, action: AccessAction) {
    setAccessError('');
    setTeamNotice('');
    setAccessChange({ account, action });
  }
  async function confirmAccessChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessChange || busy) return;
    const { account, action } = accessChange;
    const path = `accounts/${account.id}`;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('newPassword') ?? '');
    if (action === 'resetPassword' && password !== fields.get('confirmPassword')) {
      setAccessError('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    setAccessError('');
    try {
      if (action === 'delete') {
        await adminFetch(path, { method: 'DELETE' });
        setAccounts((items) => items.filter((item) => item.id !== account.id));
        requestAnimationFrame(() => teamHeading.current?.focus());
      } else {
        const updated = await adminFetch<AdminUser>(path, {
          method: 'PATCH',
          body: JSON.stringify(
            action === 'resetPassword' ? { password } : { active: action === 'reactivate' },
          ),
        });
        setAccounts((items) => items.map((item) => (item.id === updated.id ? updated : item)));
      }
      setTeamNotice(accessActions[action].done);
      setAccessChange(null);
    } catch (error) {
      setAccessError(adminError(error));
    } finally {
      setBusy(false);
    }
  }
  async function changeUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const newUsername = String(fields.get('newUsername') || '').trim();
    setSuccess('');
    if (!/^[^\p{Cc}]{4,60}$/u.test(newUsername)) {
      setError('L’identifiant doit contenir de 4 à 60 caractères.');
      return;
    }
    if (newUsername === user?.username) {
      setError('Saisissez un nouvel identifiant.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await adminFetch('auth/username', {
        method: 'PATCH',
        body: JSON.stringify({ newUsername, currentPassword: fields.get('currentPassword') }),
      });
      form.reset();
      setSuccess('Identifiant modifié. Vos autres sessions sont fermées.');
      await Promise.all([refresh(), load()]);
    } catch (error) {
      setError(adminError(error));
    } finally {
      setBusy(false);
    }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (fields.get('newPassword') !== fields.get('confirmPassword')) {
      setError('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await adminFetch('auth/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: fields.get('currentPassword'),
          newPassword: fields.get('newPassword'),
        }),
      });
      form.reset();
      setSuccess('Mot de passe modifié. Vos autres sessions sont fermées.');
    } catch (error) {
      setError(adminError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className={styles.eyebrow}>Accès privés</p>
      <h1 className={styles.title}>{owner ? 'Comptes et sécurité' : 'Ma sécurité'}</h1>
      <p className={styles.subtitle}>
        Chaque personne dispose de son propre compte. Le propriétaire gère les accès de l’équipe.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {success && (
        <p role="status" className={styles.success}>
          {success}
        </p>
      )}
      {owner && (
        <section className={styles.panel}>
          <h2>Modifier mon identifiant</h2>
          <form onSubmit={changeUsername} className={styles.form}>
            <div className={styles.grid}>
              <div className={styles.field}>
                <label htmlFor="own-username">Nouvel identifiant</label>
                <input
                  key={user.username}
                  id="own-username"
                  name="newUsername"
                  defaultValue={user.username}
                  required
                  minLength={4}
                  maxLength={60}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="username-current-password">
                  Confirmer avec votre mot de passe actuel
                </label>
                <PasswordInput
                  id="username-current-password"
                  name="currentPassword"
                  label="Mot de passe actuel pour l’identifiant"
                  required
                  autoComplete="current-password"
                  maxLength={128}
                  disabled={busy}
                />
              </div>
            </div>
            <div className={styles.actions}>
              <button className={styles.button} disabled={busy} type="submit">
                Enregistrer le nouvel identifiant
              </button>
            </div>
          </form>
        </section>
      )}
      <section className={styles.panel}>
        <h2>Changer mon mot de passe</h2>
        <form onSubmit={changePassword} className={styles.form}>
          <div className={styles.grid}>
            <div className={styles.field}>
              <label htmlFor="own-current-password">Mot de passe actuel</label>
              <PasswordInput
                id="own-current-password"
                name="currentPassword"
                label="Mot de passe actuel"
                required
                autoComplete="current-password"
                maxLength={128}
                disabled={busy}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="own-new-password">Nouveau mot de passe</label>
              <PasswordInput
                id="own-new-password"
                name="newPassword"
                label="Nouveau mot de passe"
                required
                autoComplete="new-password"
                minLength={4}
                maxLength={128}
                disabled={busy}
                aria-describedby="own-password-help"
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="own-confirm-password">Confirmer le nouveau mot de passe</label>
              <PasswordInput
                id="own-confirm-password"
                name="confirmPassword"
                label="Confirmer le nouveau mot de passe"
                required
                autoComplete="new-password"
                minLength={4}
                maxLength={128}
                disabled={busy}
              />
            </div>
          </div>
          <p className={styles.hint} id="own-password-help">
            Au moins 4 caractères. Utilisez un mot de passe unique et conservez-le dans votre
            gestionnaire de mots de passe.
          </p>
          <div className={styles.actions}>
            <button className={styles.button} disabled={busy} type="submit">
              {busy ? 'Enregistrement…' : 'Changer mon mot de passe'}
            </button>
          </div>
        </form>
      </section>
      {owner && (
        <>
          <section className={styles.panel}>
            <h2>Créer un compte administrateur</h2>
            <p className={styles.hint}>
              Le compte pourra gérer les produits et les médias. La gestion des comptes reste
              réservée au propriétaire.
            </p>
            <form onSubmit={createAccount} className={styles.form} style={{ marginTop: 20 }}>
              <div className={`${styles.grid} ${styles.accountGrid}`}>
                <div className={styles.field}>
                  <label htmlFor="new-username">Identifiant</label>
                  <input
                    id="new-username"
                    name="username"
                    required
                    minLength={4}
                    aria-describedby="new-username-help"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={busy}
                  />
                  <p className={styles.hint} id="new-username-help">
                    De 4 à 60 caractères. Vous pouvez aussi utiliser une adresse e-mail.
                  </p>
                </div>
                <div className={styles.field}>
                  <label htmlFor="new-displayname">Nom affiché</label>
                  <input
                    id="new-displayname"
                    name="displayName"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="off"
                    disabled={busy}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="new-account-password">Mot de passe initial</label>
                  <PasswordInput
                    id="new-account-password"
                    name="password"
                    label="Mot de passe initial"
                    required
                    minLength={4}
                    maxLength={128}
                    autoComplete="new-password"
                    disabled={busy}
                    aria-describedby="new-password-help"
                  />
                  <p className={styles.hint} id="new-password-help">
                    Au moins 4 caractères. À transmettre par un canal privé.
                  </p>
                </div>
              </div>
              <div className={styles.actions}>
                <button className={styles.button} disabled={busy} type="submit">
                  {busy ? 'Enregistrement…' : 'Créer le compte'}
                </button>
              </div>
            </form>
          </section>
          <section className={styles.panel}>
            <h2 ref={teamHeading} tabIndex={-1}>
              Comptes de l’équipe
            </h2>
            {accessError && !accessChange && (
              <p role="alert" className={styles.error}>
                {accessError}
              </p>
            )}
            {teamNotice && (
              <p role="status" className={styles.success}>
                {teamNotice}
              </p>
            )}
            {loading ? (
              <p role="status">Chargement des comptes…</p>
            ) : (
              <div className={styles.list}>
                {accounts.map((account) => (
                  <article key={account.id} className={styles.account}>
                    <header className={styles.headingRow}>
                      <div>
                        <h3>{account.displayName}</h3>
                        <p className={styles.hint}>
                          {account.role === 'owner' ? 'Propriétaire' : 'Administrateur'}
                        </p>
                      </div>
                      <span className={styles.accountStatus} data-active={account.active}>
                        {account.active ? 'Actif' : 'Suspendu'}
                      </span>
                    </header>
                    <div className={styles.accountIdentity}>
                      <div>
                        <p className={styles.hint}>Identifiant de connexion</p>
                        <code>{account.username}</code>
                      </div>
                      <button
                        className={`${styles.secondary} button-fill`}
                        type="button"
                        onClick={() => void copyUsername(account)}
                        aria-label={`Copier l’identifiant de ${account.displayName}`}
                      >
                        <Copy size={16} aria-hidden="true" /> Copier l’identifiant
                      </button>
                    </div>
                    {copyFeedback?.accountId === account.id && (
                      <p role="status" className={styles.hint}>
                        {copyFeedback.copied
                          ? 'Identifiant copié.'
                          : 'Sélectionnez l’identifiant pour le copier manuellement.'}
                      </p>
                    )}
                    {account.role === 'admin' && (
                      <>
                        <form
                          onSubmit={(event) => updateAccount(event, account)}
                          className={styles.form}
                        >
                          <div className={styles.accountNameForm}>
                            <div className={styles.field}>
                              <label htmlFor={`name-${account.id}`}>Nom affiché</label>
                              <input
                                id={`name-${account.id}`}
                                name="displayName"
                                required
                                minLength={2}
                                maxLength={100}
                                defaultValue={account.displayName}
                                disabled={busy}
                              />
                            </div>
                            <button
                              className={`${styles.secondary} button-fill`}
                              type="submit"
                              disabled={busy}
                            >
                              Enregistrer le compte
                            </button>
                          </div>
                        </form>
                        <div className={`${styles.actions} ${styles.accountActions}`}>
                          <button
                            className={`${styles.secondary} button-fill`}
                            type="button"
                            disabled={busy}
                            onClick={() => askAccessChange(account, 'resetPassword')}
                          >
                            <KeyRound size={16} aria-hidden="true" /> Réinitialiser le mot de passe
                          </button>
                          <button
                            className={
                              account.active ? `${styles.secondary} button-fill` : styles.button
                            }
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              askAccessChange(account, account.active ? 'suspend' : 'reactivate')
                            }
                          >
                            {account.active ? 'Suspendre' : 'Réactiver'}
                          </button>
                          <button
                            className={styles.danger}
                            type="button"
                            disabled={busy}
                            onClick={() => askAccessChange(account, 'delete')}
                          >
                            Supprimer
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                ))}
              </div>
            )}
            <button
              className={`${styles.secondary} button-fill`}
              disabled={loading || busy}
              onClick={() => void load()}
              style={{ marginTop: 20 }}
            >
              Actualiser les comptes
            </button>
          </section>
          <Dialog
            open={!!accessChange}
            onClose={() => setAccessChange(null)}
            title={accessChange ? accessActions[accessChange.action].title : 'Gestion de l’accès'}
            className={styles.accountDialog}
          >
            {accessChange && (
              <>
                <h2>{accessChange.account.displayName}</h2>
                <p className={styles.hint}>{accessChange.account.username}</p>
                <p>{accessActions[accessChange.action].detail}</p>
                <form onSubmit={confirmAccessChange}>
                  {accessChange.action === 'resetPassword' && (
                    <div className={styles.accountResetFields}>
                      <div className={styles.field}>
                        <label htmlFor="admin-reset-password">Nouveau mot de passe</label>
                        <PasswordInput
                          id="admin-reset-password"
                          name="newPassword"
                          label="Nouveau mot de passe"
                          autoComplete="new-password"
                          required
                          minLength={4}
                          maxLength={128}
                          disabled={busy}
                          aria-describedby="admin-reset-help"
                        />
                        <p className={styles.hint} id="admin-reset-help">
                          Au moins 4 caractères.
                        </p>
                      </div>
                      <div className={styles.field}>
                        <label htmlFor="admin-reset-confirm">
                          Confirmer le nouveau mot de passe
                        </label>
                        <PasswordInput
                          id="admin-reset-confirm"
                          name="confirmPassword"
                          label="Confirmation du mot de passe"
                          autoComplete="new-password"
                          required
                          minLength={4}
                          maxLength={128}
                          disabled={busy}
                        />
                      </div>
                    </div>
                  )}
                  {accessError && (
                    <p role="alert" className={styles.error}>
                      {accessError}
                    </p>
                  )}
                  <div className={styles.actions}>
                    <button
                      className={`${styles.secondary} button-fill`}
                      type="button"
                      onClick={() => setAccessChange(null)}
                    >
                      Annuler
                    </button>
                    <button
                      className={
                        accessChange.action === 'delete' || accessChange.action === 'suspend'
                          ? styles.danger
                          : styles.button
                      }
                      type="submit"
                      disabled={busy}
                    >
                      {busy ? 'Enregistrement…' : accessActions[accessChange.action].title}
                    </button>
                  </div>
                </form>
              </>
            )}
          </Dialog>
        </>
      )}
    </>
  );
}
