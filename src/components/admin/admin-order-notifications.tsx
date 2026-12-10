'use client';

import { Bell, BellOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminError, adminFetch } from '@/lib/admin-client';
import styles from './admin.module.css';

const route = 'order-notifications';
type Ready = { publicKey: string; registration: ServiceWorkerRegistration };
function post<T>(action: string, body: object) {
  return adminFetch<T>(`${route}/${action}`, { method: 'POST', body: JSON.stringify(body) });
}

async function orderWorker() {
  const registration = await navigator.serviceWorker.register('/sw.js', {
    scope: '/administration/',
  });
  if (registration.active) return registration;
  const worker = registration.installing ?? registration.waiting;
  if (!worker) throw new Error('Service de notifications indisponible.');
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => settle(false), 10000);
    function settle(activated: boolean) {
      window.clearTimeout(timer);
      worker?.removeEventListener('statechange', onState);
      if (activated) resolve();
      else reject(new Error('Impossible d’activer les notifications.'));
    }
    function onState() {
      if (worker?.state === 'activated') settle(true);
      else if (worker?.state === 'redundant') settle(false);
    }
    worker.addEventListener('statechange', onState);
    onState();
  });
  return registration;
}

export function AdminOrderNotifications() {
  const [ready, setReady] = useState<Ready>();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      if (
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !('Notification' in window)
      ) {
        if (active) setProblem('Les notifications push sont indisponibles sur ce navigateur.');
        return;
      }
      const { publicKey } = await adminFetch<{ publicKey: string | null }>(route + '/config');
      if (!active) return;
      if (!publicKey) {
        setProblem('Le serveur doit être configuré pour envoyer les notifications de commande.');
        return;
      }
      const registration = await orderWorker();
      const subscription = await registration.pushManager.getSubscription();
      const registered =
        subscription && Notification.permission === 'granted'
          ? await post<{ enabled: boolean }>('status', { endpoint: subscription.endpoint })
          : null;
      if (!active) return;
      setEnabled(Boolean(registered?.enabled));
      setReady({ publicKey, registration });
    }
    void load().catch((error) => {
      if (active) setProblem(adminError(error));
    });
    return () => {
      active = false;
    };
  }, []);

  async function toggle() {
    if (!ready || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const push = ready.registration.pushManager;
      if (enabled) {
        const subscription = await push.getSubscription();
        if (subscription) await post('unsubscribe', { endpoint: subscription.endpoint });
        setEnabled(false);
        setNotice('Alertes commande désactivées sur cet appareil.');
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setNotice('Autorisez les notifications dans les réglages de ce site, puis réessayez.');
        return;
      }
      const key = Uint8Array.from(
        atob(ready.publicKey.replace(/-/g, '+').replace(/_/g, '/')),
        (value) => value.charCodeAt(0),
      );
      const subscription =
        (await push.getSubscription()) ??
        (await push.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      const { endpoint, keys } = subscription.toJSON();
      await post('subscribe', { endpoint, auth: keys?.auth, p256dh: keys?.p256dh });
      setEnabled(true);
      setNotice('Les nouvelles demandes seront signalées sur cet appareil.');
    } catch (error) {
      setNotice(adminError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.adminAlerts}>
      <button
        type="button"
        className={`${styles.secondary} button-fill`}
        aria-pressed={enabled}
        disabled={busy || (!ready && !problem)}
        onClick={() => (ready ? void toggle() : setNotice(problem))}
      >
        {enabled ? <Bell size={17} /> : <BellOff size={17} />}
        {busy
          ? 'Mise à jour…'
          : !ready && !problem
            ? 'Vérification des alertes…'
            : enabled
              ? 'Alertes commande activées'
              : 'Activer les alertes commande'}
      </button>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
