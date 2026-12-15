'use client';
import Link from 'next/link';
import { OrderContactFields } from './order-contact-fields';
import { OrderProgress } from './order-progress';
import {
  deliveryTimeLabel,
  flockingInks,
  orderSteps,
  readContact,
  usesLightFlocking,
} from '@/lib/boutique-order';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { ArrowRight, Heart, History, LogOut, MessageCircle, RefreshCw, Trash2 } from 'lucide-react';
import { CatalogueImage } from '@/components/catalogue/catalogue-image';
import { FlockingPhoto } from '@/components/catalogue/flocking-photo';
import {
  OrderReviewDialog,
  ReviewSavedNotice,
  type OrderReviewTarget,
  type ReviewSaveResult,
} from '@/components/catalogue/product-review-form';
import { formatXof, type PublicProduct } from '@/lib/catalogue';
import {
  requestStatusLabels,
  customerError,
  customerFetch,
  notifyCustomerChange,
  type CustomerUser,
  type HistoryResponse,
  type RequestsResponse,
  type WishlistResponse,
} from '@/lib/customer-client';
import { useCustomer } from './customer-provider';
import { PasswordField } from './password-field';
import styles from './account.module.css';

function useAccountResource<T>(path: string, userId: string, refreshInterval?: number) {
  const [revision, setRevision] = useState(0);
  const [resource, setResource] = useState<{
    key: string;
    revision: number;
    data?: T;
    error?: string;
  }>({ key: '', revision: -1 });
  const key = `${userId}:${path}`;
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    const abort = new AbortController();
    let inFlight = false;
    async function load() {
      if (inFlight || abort.signal.aborted) return;
      inFlight = true;
      try {
        const data = await customerFetch<T>(path, { signal: abort.signal });
        if (!abort.signal.aborted) setResource({ key, revision, data });
      } catch (error) {
        if (!abort.signal.aborted)
          setResource((previous) => ({
            key,
            revision,
            data: refreshInterval && previous.key === key ? previous.data : undefined,
            error: customerError(error),
          }));
      } finally {
        inFlight = false;
      }
    }
    void load();
    if (!refreshInterval) return () => abort.abort();

    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void load();
    }
    const timer = window.setInterval(refreshWhenVisible, refreshInterval);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('online', refreshWhenVisible);
    return () => {
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenVisible);
    };
  }, [key, path, revision, refreshInterval]);
  useEffect(() => {
    if (path !== 'wishlist') return;
    window.addEventListener('gainde-customer-wishlist-changed', reload);
    return () => window.removeEventListener('gainde-customer-wishlist-changed', reload);
  }, [path, reload]);
  const loading = resource.key !== key || resource.revision !== revision;
  const current = resource.key === key && (!loading || refreshInterval) ? resource : undefined;
  return { data: current?.data, error: current?.error, loading, reload };
}
function ResourceError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className={styles.error} role="alert">
      <p>{message}</p>
      <button className={`${styles.secondary} button-fill`} onClick={retry}>
        Réessayer
      </button>
    </div>
  );
}
function ProductTile({
  product,
  children,
}: {
  product: PublicProduct;
  children?: React.ReactNode;
}) {
  const image = [...product.media]
    .sort((a, b) => a.position - b.position)
    .find((item) => item.type === 'image');
  return (
    <article className={styles.product}>
      <Link href={`/boutique/${product.slug}`} className={styles.productLink}>
        <div className={styles.visual}>
          {image && (
            <CatalogueImage
              media={{ ...image, alt: image.alt || product.name }}
              sizes="(max-width: 800px) 44vw, 30vw"
            />
          )}
        </div>
        <h3>{product.name}</h3>
        <p className={styles.price}>{formatXof(product.priceXof)}</p>
      </Link>
      {children}
    </article>
  );
}
function Empty({ kind }: { kind: 'wishlist' | 'history' | 'requests' }) {
  const Icon = kind === 'wishlist' ? Heart : kind === 'history' ? History : MessageCircle;
  return (
    <div className={styles.empty}>
      <Icon size={32} aria-hidden="true" />
      <h2>
        {kind === 'wishlist'
          ? 'Vos prochains coups de cœur'
          : kind === 'history'
            ? 'Vos découvertes commencent ici'
            : 'Vos demandes, au même endroit'}
      </h2>
      <p>
        {kind === 'wishlist'
          ? 'Touchez le cœur d’un produit pour le retrouver ici sur tous vos appareils.'
          : kind === 'history'
            ? 'Les produits que vous consultez apparaîtront ici, si votre historique est activé.'
            : 'Retrouvez ici les demandes préparées depuis la boutique et suivez leurs étapes après confirmation par notre équipe.'}
      </p>
      <Link className={styles.primary} href="/boutique">
        Découvrir la boutique <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </div>
  );
}
function Wishlist({ userId }: { userId: string }) {
  const { data, error, reload } = useAccountResource<WishlistResponse>('wishlist', userId);
  const [pending, setPending] = useState('');
  const [actionError, setActionError] = useState('');
  async function remove(id: string) {
    setPending(id);
    setActionError('');
    try {
      await customerFetch(`wishlist/${id}`, { method: 'DELETE' });
      window.dispatchEvent(new Event('gainde-customer-wishlist-changed'));
    } catch (error) {
      setActionError(customerError(error));
    } finally {
      setPending('');
    }
  }
  return (
    <section aria-labelledby="favorites-title">
      <div className={styles.row}>
        <div>
          <h2 className={styles.formTitle} id="favorites-title">
            Mes favoris
          </h2>
          <p className={styles.description}>Vos envies, conservées dans votre compte.</p>
        </div>
        {data && (
          <span className={styles.hint}>
            {data.items.length} produit{data.items.length > 1 ? 's' : ''}
          </span>
        )}
      </div>
      {actionError && (
        <p role="alert" className={styles.error}>
          {actionError}
        </p>
      )}
      {error ? (
        <ResourceError message={error} retry={reload} />
      ) : !data ? (
        <p role="status">Chargement de vos favoris…</p>
      ) : data.items.length === 0 ? (
        <Empty kind="wishlist" />
      ) : (
        <div className={styles.grid}>
          {data.items.map((product) => (
            <ProductTile key={product.id} product={product}>
              <div className={styles.productFooter}>
                <span className={styles.hint}>Dans vos favoris</span>
                <button
                  className={styles.remove}
                  onClick={() => void remove(product.id)}
                  disabled={Boolean(pending)}
                  aria-label={`Retirer ${product.name} de mes favoris`}
                >
                  <Trash2 size={17} aria-hidden="true" />
                  {pending === product.id && 'Retrait…'}
                </button>
              </div>
            </ProductTile>
          ))}
        </div>
      )}
    </section>
  );
}
function BrowsingHistory({ userId }: { userId: string }) {
  const { data, error, reload } = useAccountResource<HistoryResponse>('history', userId);
  const [pending, setPending] = useState(false);
  const [enabledIntent, setEnabledIntent] = useState<boolean | null>(null);
  const [actionError, setActionError] = useState('');
  async function mutate(settings?: boolean) {
    setPending(true);
    if (settings !== undefined) setEnabledIntent(settings);
    setActionError('');
    try {
      await customerFetch(
        settings === undefined ? 'history' : 'history/settings',
        settings === undefined
          ? { method: 'DELETE' }
          : { method: 'PATCH', body: JSON.stringify({ enabled: settings }) },
      );
      reload();
    } catch (error) {
      setEnabledIntent(null);
      setActionError(customerError(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section aria-labelledby="history-title">
      <div className={styles.row}>
        <div>
          <h2 className={styles.formTitle} id="history-title">
            Mon historique
          </h2>
          <p className={styles.description}>Retrouvez vos dernières fiches produit consultées.</p>
        </div>
        {data && data.items.length > 0 && (
          <button
            className={`${styles.secondary} button-fill`}
            disabled={pending}
            onClick={() => void mutate()}
          >
            <Trash2 size={16} aria-hidden="true" />
            Effacer mon historique
          </button>
        )}
      </div>
      {data && (
        <div className={styles.notice}>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={enabledIntent ?? data.enabled}
              disabled={pending}
              onChange={(event) => void mutate(event.target.checked)}
            />
            Enregistrer les produits que je consulte
          </label>
          <p className={styles.hint}>
            Désactiver cette option efface votre historique et arrête son enregistrement.
          </p>
        </div>
      )}
      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}
      {error ? (
        <ResourceError message={error} retry={reload} />
      ) : !data ? (
        <p role="status">Chargement de votre historique…</p>
      ) : data.items.length === 0 ? (
        <Empty kind="history" />
      ) : (
        <div className={styles.grid}>
          {data.items.map(({ product, viewedAt }) => (
            <ProductTile product={product} key={product.id}>
              <p className={styles.hint}>
                Consulté le{' '}
                {new Date(viewedAt).toLocaleDateString('fr-SN', { day: 'numeric', month: 'long' })}
              </p>
            </ProductTile>
          ))}
        </div>
      )}
    </section>
  );
}
const orderPhotoSizes = '(max-width: 480px) 42vw, 170px';

function OrderPhotos({ item }: { item: RequestsResponse['items'][number] }) {
  const details = item.orderDetails;
  const media = item.product?.media ?? [];
  const front =
    details?.image ??
    media.find(({ view }) => view === 'front')?.url ??
    media.find(({ view }) => view !== 'back')?.url;
  const back = details?.backImage ?? media.find(({ view }) => view === 'back')?.url;
  const flocking = details?.backImage ? details.flocking : undefined;
  if (!front && !back) return null;

  return (
    <div className={styles.orderPhotos} role="group" aria-label="Photos du produit commandé">
      {front && front !== back && (
        <figure>
          <div className={styles.orderPhotoImage}>
            <CatalogueImage
              key={front}
              media={{ url: front, alt: 'Recto du produit' }}
              sizes={orderPhotoSizes}
            />
          </div>
          <figcaption>Recto</figcaption>
        </figure>
      )}
      {back && (
        <figure>
          {flocking ? (
            <FlockingPhoto
              key={back}
              url={back}
              value={flocking}
              light={usesLightFlocking(
                details?.flockingPreviewColor ?? (item.product?.previewColor || item.color),
              )}
              loading="lazy"
            />
          ) : (
            <div className={styles.orderPhotoImage}>
              <CatalogueImage
                key={back}
                media={{ url: back, alt: 'Verso du produit' }}
                sizes={orderPhotoSizes}
              />
            </div>
          )}
          <figcaption>{flocking ? 'Verso avec flocage' : 'Verso'}</figcaption>
        </figure>
      )}
    </div>
  );
}

function WhatsappRequests({
  userId,
  reviewPrompts,
}: {
  userId: string;
  reviewPrompts: RefObject<Set<string>>;
}) {
  const { data, error, loading, reload } = useAccountResource<RequestsResponse>(
    'requests',
    userId,
    15_000,
  );
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [reviewTarget, setReviewTarget] = useState<OrderReviewTarget | null>(null);
  const [savedReview, setSavedReview] = useState<ReviewSaveResult | null>(null);
  useEffect(() => {
    if (!data || loading || reviewTarget) return;
    const candidates = data.items.flatMap(({ productName, reviewTarget: review }) =>
      review && !review.hasReview
        ? [{ productId: review.productId, productName, promptKey: `${userId}:${review.productId}` }]
        : [],
    );
    const suggested = candidates.find(({ promptKey }) => !reviewPrompts.current.has(promptKey));
    if (!suggested) return;
    const timer = window.setTimeout(() => {
      for (const { promptKey } of candidates) reviewPrompts.current.add(promptKey);
      setReviewTarget({
        productId: suggested.productId,
        productName: suggested.productName,
        automatic: true,
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [data, loading, reviewPrompts, reviewTarget, userId]);
  async function clear() {
    setPending(true);
    setActionError('');
    try {
      await customerFetch('requests', { method: 'DELETE' });
      reload();
    } catch (error) {
      setActionError(customerError(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section aria-labelledby="requests-title">
      <div className={styles.row}>
        <h2 className={styles.formTitle} id="requests-title">
          Mes commandes
        </h2>
        <div className={styles.actions}>
          <button
            className={`${styles.secondary} button-fill`}
            type="button"
            onClick={reload}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" />
            {loading && data ? 'Actualisation…' : 'Actualiser le suivi'}
          </button>
          {data?.items.some((item) => !item.orderDetails) && (
            <button
              className={`${styles.secondary} button-fill`}
              type="button"
              disabled={pending || loading}
              onClick={() => void clear()}
            >
              <Trash2 size={16} aria-hidden="true" />
              Effacer l’ancien historique
            </button>
          )}
        </div>
      </div>
      <p className={styles.notice}>
        Envoyez votre message dans WhatsApp. Dès que notre équipe confirme la commande, retrouvez
        ici les étapes jusqu’à la livraison ou au retrait.
      </p>
      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}
      <ReviewSavedNotice result={savedReview} onDismiss={() => setSavedReview(null)} />
      {error && data && (
        <p className={styles.notice} role="status">
          La mise à jour a échoué. Les dernières étapes connues restent affichées.
        </p>
      )}
      {!data ? (
        error ? (
          <ResourceError message={error} retry={reload} />
        ) : (
          <p role="status">Chargement de vos commandes…</p>
        )
      ) : data.items.length === 0 ? (
        <Empty kind="requests" />
      ) : (
        <div>
          {data.items.map((item) => {
            const status = item.processingStatus ?? 'prepared';
            const details = item.orderDetails;
            const review = item.reviewTarget;
            const statusLabel =
              orderSteps(details?.fulfillment).find((step) => step.id === status)?.label ??
              requestStatusLabels[status];
            return (
              <article className={`${styles.panel} ${styles.orderCard}`} key={item.id}>
                <header className={styles.orderHeader}>
                  <div>
                    <time className={styles.hint} dateTime={item.createdAt}>
                      {new Date(item.createdAt).toLocaleDateString('fr-SN', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </time>
                    <h3>{item.productName}</h3>
                  </div>
                  <span className={styles.orderStatus} data-status={status}>
                    {statusLabel}
                  </span>
                </header>
                <div className={styles.orderBody}>
                  <div className={styles.orderDetails}>
                    <p className={styles.description}>
                      Quantité souhaitée : {item.quantity}
                      {item.size ? ` · Taille : ${item.size}` : ''}
                      {item.color ? ` · Couleur : ${item.color}` : ''}
                    </p>
                    {details && (
                      <>
                        <p className={styles.description}>
                          {details.fulfillment === 'delivery'
                            ? `Livraison · ${details.contact.locality}, ${details.contact.region}`
                            : 'Retrait'}
                          {details.edition
                            ? ` · ${details.edition === 'player' ? 'Player' : 'Fan'}`
                            : ''}
                          {details.age ? ` · ${details.age} ans` : ''}
                        </p>
                        {details.fulfillment === 'delivery' &&
                          status !== 'delivered' &&
                          status !== 'cancelled' && <p>{deliveryTimeLabel}</p>}
                        {details.flocking && (
                          <p>
                            Flocage · {details.flocking.name} · N° {details.flocking.number}
                            {details.flocking.inkColor &&
                              ` · ${flockingInks[details.flocking.inkColor].label}`}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <OrderPhotos item={item} />
                </div>
                {status !== 'cancelled' && (
                  <OrderProgress status={status} fulfillment={details?.fulfillment} />
                )}
                <p className={styles.description}>
                  Prix unitaire affiché lors de la demande : {formatXof(item.priceXof)}
                </p>
                <div className={styles.orderFooter}>
                  <div className={styles.hint}>
                    <p>Référence {item.id}</p>
                    {item.statusUpdatedAt && (
                      <p>
                        Dernière étape enregistrée le{' '}
                        <time dateTime={item.statusUpdatedAt}>
                          {new Date(item.statusUpdatedAt).toLocaleDateString('fr-SN')}
                        </time>
                      </p>
                    )}
                  </div>
                  <div className={styles.actions}>
                    {item.product ? (
                      <Link className={styles.textLink} href={`/boutique/${item.product.slug}`}>
                        Revoir le produit
                      </Link>
                    ) : (
                      <p className={styles.hint}>
                        Ce produit n’est plus proposé dans le catalogue.
                      </p>
                    )}
                    {review && (
                      <button
                        type="button"
                        className={`${styles.secondary} button-fill`}
                        aria-haspopup="dialog"
                        onClick={() => {
                          reviewPrompts.current.add(`${userId}:${review.productId}`);
                          setSavedReview(null);
                          setReviewTarget({
                            productId: review.productId,
                            productName: item.productName,
                            automatic: false,
                          });
                        }}
                      >
                        {review.hasReview ? 'Modifier mon avis' : 'Donner mon avis'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <OrderReviewDialog
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSaved={(edited) => {
          setReviewTarget((current) => (current === reviewTarget ? null : current));
          setSavedReview(edited ? 'updated' : 'published');
          reload();
        }}
      />
    </section>
  );
}
function EmailVerification({ user }: { user: CustomerUser }) {
  const { emailEnabled } = useCustomer();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function resend() {
    setPending(true);
    setMessage('');
    setError('');
    try {
      const result = await customerFetch<{ queued: boolean; verified: boolean }>(
        'auth/resend-verification',
        { method: 'POST', body: '{}' },
      );
      setMessage(
        result.verified
          ? 'Votre adresse est déjà confirmée.'
          : result.queued
            ? 'Un lien de confirmation va vous être envoyé. Consultez aussi vos courriers indésirables.'
            : 'Un lien a été demandé récemment. Patientez une minute et vérifiez votre boîte e-mail.',
      );
      if (result.verified) notifyCustomerChange();
    } catch (error) {
      setError(customerError(error));
    } finally {
      setPending(false);
    }
  }
  if (!emailEnabled)
    return (
      <p className={styles.hint}>Les e-mails liés au compte ne sont pas activés pour le moment.</p>
    );
  return user.emailVerifiedAt ? (
    <p className={styles.hint}>Adresse e-mail confirmée.</p>
  ) : (
    <div className={styles.notice}>
      <p>Confirmez votre adresse e-mail pour recevoir les nouvelles de vos demandes.</p>
      <button
        className={`${styles.secondary} button-fill`}
        onClick={() => void resend()}
        disabled={pending}
      >
        {pending ? 'Envoi…' : 'Recevoir le lien de confirmation'}
      </button>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Profile({ user, resumeOrder }: { user: CustomerUser; resumeOrder?: string }) {
  const { refresh } = useCustomer();
  const router = useRouter();
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [deleting, setDeleting] = useState(false);
  async function submit(
    event: FormEvent<HTMLFormElement>,
    action: 'profile' | 'password' | 'delete',
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (action === 'password' && fields.get('newPassword') !== fields.get('confirmPassword')) {
      setError('Les deux nouveaux mots de passe doivent être identiques.');
      return;
    }
    setPending(action);
    setError('');
    setSuccess('');
    try {
      if (action === 'profile') {
        await customerFetch('profile', {
          method: 'PATCH',
          body: JSON.stringify({
            displayName: String(fields.get('displayName') || '').trim(),
            ...readContact(fields),
          }),
        });
        await refresh();
        setSuccess('Vos coordonnées ont été mises à jour.');
      } else {
        await customerFetch(action === 'password' ? 'auth/password' : 'profile', {
          method: action === 'password' ? 'POST' : 'DELETE',
          body: JSON.stringify(
            action === 'password'
              ? {
                  currentPassword: fields.get('currentPassword'),
                  newPassword: fields.get('newPassword'),
                }
              : { password: fields.get('deletePassword') },
          ),
        });
        notifyCustomerChange();
        await refresh();
        router.replace('/compte/connexion');
      }
      form.reset();
    } catch (error) {
      setError(customerError(error));
    } finally {
      setPending('');
    }
  }
  return (
    <section aria-labelledby="profile-title">
      <h2 className={styles.formTitle} id="profile-title">
        Mon profil
      </h2>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {success && (
        <div className={styles.success}>
          <p role="status">{success}</p>
          {resumeOrder && (
            <Link className={styles.textLink} href={resumeOrder}>
              Reprendre ma commande
            </Link>
          )}
        </div>
      )}
      <section className={styles.panel} aria-labelledby="profile-info">
        <h2 id="profile-info">Mes informations</h2>
        <p className={styles.description}>Adresse e-mail : {user.email}</p>
        <EmailVerification user={user} />
        <p className={styles.hint}>
          Membre depuis le{' '}
          {new Date(user.createdAt).toLocaleDateString('fr-SN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </p>
        <form className={styles.form} onSubmit={(event) => void submit(event, 'profile')}>
          <div className={styles.field}>
            <label htmlFor="profileName">Votre nom</label>
            <input
              className={styles.input}
              id="profileName"
              name="displayName"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
              defaultValue={user.displayName}
            />
          </div>
          <OrderContactFields prefix="account" user={user} />
          <button className={styles.primary} disabled={Boolean(pending)}>
            {pending === 'profile' ? 'Enregistrement…' : 'Enregistrer mes coordonnées'}
          </button>
        </form>
      </section>
      <section className={styles.panel} aria-labelledby="security-title">
        <h2 id="security-title">Mon mot de passe</h2>
        <p className={styles.description}>
          Le changement de mot de passe ferme toutes vos sessions. Vous pourrez ensuite vous
          reconnecter.
        </p>
        <form className={styles.form} onSubmit={(event) => void submit(event, 'password')}>
          <PasswordField
            id="currentPassword"
            label="Mot de passe actuel"
            autoComplete="current-password"
            minimum={1}
            hint={false}
          />
          <PasswordField id="newPassword" label="Nouveau mot de passe" />
          <PasswordField
            id="confirmPassword"
            label="Confirmer le nouveau mot de passe"
            hint={false}
          />
          <button className={styles.primary} disabled={Boolean(pending)}>
            {pending === 'password' ? 'Modification…' : 'Changer mon mot de passe'}
          </button>
        </form>
      </section>
      <section className={styles.panel} aria-labelledby="delete-title">
        <h2 id="delete-title">Supprimer mon compte</h2>
        <p className={styles.description}>
          La suppression retire votre profil, vos favoris, votre historique et vos demandes
          enregistrées de votre espace. Cette action est définitive.
        </p>
        {!deleting ? (
          <button className={styles.danger} onClick={() => setDeleting(true)}>
            Supprimer mon compte
          </button>
        ) : (
          <form className={styles.form} onSubmit={(event) => void submit(event, 'delete')}>
            <PasswordField
              id="deletePassword"
              label="Votre mot de passe"
              autoComplete="current-password"
              minimum={1}
              hint={false}
            />
            <label className={styles.checkbox}>
              <input type="checkbox" required />
              Je confirme la suppression définitive de mon compte.
            </label>
            <div className={styles.actions}>
              <button className={styles.danger} disabled={Boolean(pending)}>
                {pending === 'delete' ? 'Suppression…' : 'Confirmer la suppression'}
              </button>
              <button
                className={`${styles.secondary} button-fill`}
                type="button"
                onClick={() => setDeleting(false)}
                disabled={Boolean(pending)}
              >
                Annuler
              </button>
            </div>
          </form>
        )}
      </section>
    </section>
  );
}
const tabs = [
  { id: 'favorites', label: 'Mes favoris' },
  { id: 'history', label: 'Mon historique' },
  { id: 'requests', label: 'Mes commandes' },
  { id: 'profile', label: 'Mon profil' },
] as const;
export function AccountDashboard({
  initialTab = 'favorites',
  resumeOrder,
}: {
  initialTab?: string;
  resumeOrder?: string;
}) {
  const router = useRouter();
  const { user, status, error, refresh, logout } = useCustomer();
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>(
    tabs.find((item) => item.id === initialTab)?.id ?? 'favorites',
  );
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const reviewPrompts = useRef(new Set<string>());
  async function signOut() {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
      router.replace('/compte/connexion');
    } catch (error) {
      setLogoutError(customerError(error));
    } finally {
      setLoggingOut(false);
    }
  }
  return (
    <div className={styles.root}>
      {status === 'loading' ? (
        <section className={styles.panel}>
          <h1 className={styles.formTitle}>Mon espace Gaindé</h1>
          <p role="status">Ouverture de votre espace…</p>
        </section>
      ) : !user ? (
        <section className={styles.panel}>
          <p className={styles.eyebrow}>Votre espace Gaindé</p>
          <h1 className={styles.title}>
            Tout ce qui vous plaît,
            <br />
            au même endroit.
          </h1>
          <p className={styles.description}>
            Connectez-vous pour suivre vos commandes et retrouver vos favoris.
          </p>
          {status === 'error' && <ResourceError message={error} retry={() => void refresh()} />}
          <div className={styles.actions} style={{ marginTop: 24 }}>
            <Link className={styles.primary} href="/compte/connexion">
              Me connecter
            </Link>
            <Link className={`${styles.secondary} button-fill`} href="/compte/inscription">
              Créer mon compte
            </Link>
          </div>
        </section>
      ) : (
        <>
          <header className={styles.header}>
            <div>
              <p className={styles.eyebrow}>Votre espace Gaindé</p>
              <h1 className={styles.title}>Bonjour, {user.displayName}</h1>
              <p className={styles.description}>Suivez vos commandes et retrouvez vos favoris.</p>
            </div>
            <button
              className={`${styles.secondary} button-fill`}
              onClick={() => void signOut()}
              disabled={loggingOut}
            >
              <LogOut size={17} aria-hidden="true" />
              {loggingOut ? 'Déconnexion…' : 'Se déconnecter'}
            </button>
          </header>
          {logoutError && (
            <p className={styles.error} role="alert">
              {logoutError}
            </p>
          )}
          <nav className={styles.tabs} aria-label="Mon compte">
            {tabs.map((item) => (
              <button
                className={styles.tab}
                key={item.id}
                onClick={() => setTab(item.id)}
                aria-pressed={tab === item.id}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div key={`${user.id}:${tab}`}>
            {tab === 'favorites' ? (
              <Wishlist userId={user.id} />
            ) : tab === 'history' ? (
              <BrowsingHistory userId={user.id} />
            ) : tab === 'requests' ? (
              <WhatsappRequests userId={user.id} reviewPrompts={reviewPrompts} />
            ) : (
              <Profile user={user} resumeOrder={resumeOrder} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
