'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from './infra.module.css';

export function InfraLogout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function logout() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/infra/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) throw new Error();
      router.replace('/infra/connexion');
      router.refresh();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <div className={styles.logout}>
      <button type="button" className={styles.outline} onClick={logout} disabled={busy}>
        <LogOut size={16} aria-hidden="true" /> {busy ? 'Déconnexion…' : 'Se déconnecter'}
      </button>
      {error && (
        <p role="alert" className={styles.error}>
          La déconnexion a échoué. Réessayez.
        </p>
      )}
    </div>
  );
}
