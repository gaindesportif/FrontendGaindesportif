'use client';

import Image from 'next/image';
import Link from 'next/link';
import {
  Camera,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { OrderProgress } from '@/components/account/order-progress';
import { FlockingPhoto } from '@/components/catalogue/flocking-photo';
import {
  flockingInks,
  orderSteps,
  usesLightFlocking,
  type OrderDetails,
  type OrderStatus,
} from '@/lib/boutique-order';
import { adminFetch, adminError, formatAdminPrice } from '@/lib/admin-client';
import { publicMediaSchema } from '@/lib/catalogue';
import { requestStatusLabels } from '@/lib/customer-client';
import { useAdminSession } from './admin-session';
import styles from './admin.module.css';

type Contact = {
  displayName: string;
  email: string;
  phone?: string | null;
  region?: string | null;
  locality?: string | null;
};
type Entry = {
  id: string;
  productName: string;
  productSlug: string;
  image: string | null;
  orderDetails?: OrderDetails | null;
  productPreviewColor?: string | null;
  quantity: number;
  priceXof: number;
  size: string | null;
  color: string | null;
  createdAt: string;
  processingStatus: OrderStatus;
  statusVersion: number;
  notificationStatus: string;
  account: Contact & { emailVerifiedAt: string | null };
};
type Result = { items: Entry[]; total: number; page: number; mailConfigured: boolean };
type SupplierPhoto = { label: string; downloadLabel: string; url: string; public: boolean };
type SupplierShare = { text: string; photos: SupplierPhoto[] };
type SupplierSelection = { entry: Entry; image: string | null; backImage: string | null };
type SupplierRequest = {
  selection: SupplierSelection;
  share?: SupplierShare;
  error?: string;
};
const legacyTransitions: Record<OrderStatus, OrderStatus[]> = {
  prepared: ['received', 'cancelled'],
  received: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  preparing: [],
  ready: [],
  delivered: [],
  cancelled: [],
};
const actionLabels: Record<OrderStatus | 'delete', string> = {
  prepared: 'Préparer la demande',
  received: 'Confirmer la commande',
  preparing: 'Démarrer la préparation',
  shipped: 'Confirmer le départ en livraison',
  ready: 'Marquer prête au retrait',
  delivered: 'Confirmer la remise',
  cancelled: 'Annuler la commande',
  delete: 'Supprimer la commande',
};
const notifications: Record<string, string> = {
  queued: 'Confirmation e-mail en attente',
  sending: 'Confirmation e-mail en cours',
  sent: 'Confirmation acceptée par le serveur e-mail',
  failed: 'Envoi e-mail en échec',
  cancelled: 'Envoi e-mail annulé ou expiré',
};

function transitions(entry: Entry): readonly OrderStatus[] {
  if (!entry.orderDetails) return legacyTransitions[entry.processingStatus];
  const steps = orderSteps(entry.orderDetails.fulfillment);
  const index = steps.findIndex(({ id }) => id === entry.processingStatus);
  const next = steps[index + 1];
  return index >= 0 && next ? [next.id, 'cancelled'] : [];
}

function photoUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const result = publicMediaSchema.shape.url.safeParse(value);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function supplierShare(
  { entry, image, backImage }: SupplierSelection,
  flockingUrl?: string,
): SupplierShare {
  const { orderDetails: details } = entry;
  const flocking = details?.flocking;
  const photos = [
    { label: 'Voir l’image de l’article', downloadLabel: 'Télécharger le recto', url: image },
    {
      label: flockingUrl ? 'Voir le verso personnalisé' : 'Voir le verso',
      downloadLabel: 'Télécharger le verso',
      url: flockingUrl || backImage,
    },
  ].flatMap(({ label, downloadLabel, url }) =>
    url
      ? [{ label, downloadLabel, url, public: url === flockingUrl || url.startsWith('https:') }]
      : [],
  );
  const text = [
    'Préparation article · Gaindé Sportif',
    `Article : ${entry.productName}`,
    `Quantité : ${entry.quantity}`,
    ...(details?.edition ? [`Version : ${details.edition === 'player' ? 'Player' : 'Fan'}`] : []),
    ...(details?.age
      ? [`Taille enfant : ${details.age} ans`]
      : entry.size
        ? [`Taille : ${entry.size}`]
        : []),
    ...(entry.color ? [`Couleur : ${entry.color}`] : []),
    ...(flocking
      ? [
          'Avec flocage',
          `Nom : ${flocking.name}`,
          `Numéro : ${flocking.number}`,
          ...(flocking.inkColor
            ? [`Couleur du flocage : ${flockingInks[flocking.inkColor].label}`]
            : []),
          `Position du nom (depuis gauche et haut) : ${flocking.namePosition.x} %, ${flocking.namePosition.y} %`,
          `Position du numéro (depuis gauche et haut) : ${flocking.numberPosition.x} %, ${flocking.numberPosition.y} %`,
        ]
      : [details ? 'Sans flocage' : 'Flocage à vérifier avant préparation']),
    ...photos.flatMap(({ label, url, public: isPublic }) => (isPublic ? ['', label, url] : [])),
  ].join('\n');
  return { text, photos };
}

function OrderCard({
  entry,
  onChange,
  onShare,
  onDelete,
}: {
  entry: Entry;
  onChange: (status: OrderStatus) => void;
  onShare: (selection: SupplierSelection) => void;
  onDelete?: () => void;
}) {
  const order = entry.orderDetails;
  const client = order?.contact ?? entry.account;
  const image = photoUrl(order?.image) ?? photoUrl(entry.image);
  const backImage = photoUrl(order?.backImage);
  const phone = client.phone && /^\+[1-9]\d{7,14}$/.test(client.phone) ? client.phone : null;
  const fulfillment =
    order?.fulfillment === 'delivery'
      ? 'Livraison'
      : order?.fulfillment === 'pickup'
        ? 'Retrait'
        : 'À convenir';
  const label =
    orderSteps(order?.fulfillment).find((step) => step.id === entry.processingStatus)?.label ??
    requestStatusLabels[entry.processingStatus];
  return (
    <article className={styles.orderCard}>
      <header className={styles.orderHead}>
        <div>
          <time dateTime={entry.createdAt}>
            {new Date(entry.createdAt).toLocaleString('fr-SN', {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: 'Africa/Dakar',
            })}
          </time>
          <h2>{entry.productName}</h2>
        </div>
        <span className={styles.orderBadge} data-status={entry.processingStatus}>
          {label}
        </span>
      </header>
      <div className={styles.orderColumns}>
        <section className={styles.orderProduct} aria-label="Article commandé">
          {image ? (
            <a
              className={styles.orderPhoto}
              href={image}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Voir l’image de l’article"
            >
              <Image src={image} alt={entry.productName} fill unoptimized sizes="120px" />
            </a>
          ) : (
            <div className={styles.orderPhoto}>
              <Camera size={27} aria-label="Photo indisponible" />
            </div>
          )}
          <div>
            <h3>Article</h3>
            <p>
              {entry.quantity} × {formatAdminPrice(entry.priceXof)}
            </p>
            <strong>{formatAdminPrice(entry.quantity * entry.priceXof)}</strong>
            <p>
              {[
                order?.edition === 'player' ? 'Player' : order?.edition === 'fan' ? 'Fan' : null,
                order?.age ? `${order.age} ans` : entry.size,
                entry.color,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {order && (
              <p>
                {order.flocking
                  ? `Flocage · ${order.flocking.name} · N° ${order.flocking.number}`
                  : 'Sans flocage'}
                {order.flocking?.inkColor && ` · ${flockingInks[order.flocking.inkColor].label}`}
              </p>
            )}
          </div>
          {order?.flocking && backImage && (
            <figure className={styles.orderFlocking}>
              <FlockingPhoto
                key={backImage}
                url={backImage}
                value={order.flocking}
                light={usesLightFlocking(
                  order.flockingPreviewColor ?? (entry.productPreviewColor || entry.color),
                )}
              />
              <figcaption>Verso personnalisé</figcaption>
            </figure>
          )}
        </section>
        <section className={styles.orderContact} aria-label="Coordonnées client">
          <h3>Client</h3>
          <strong>{client.displayName}</strong>
          <p>{client.email}</p>
          {phone && <p>{phone}</p>}
          <p className={styles.orderLocation}>
            <MapPin size={15} aria-hidden="true" />
            {client.locality && client.region
              ? `${client.locality}, ${client.region}`
              : 'Localité non renseignée'}{' '}
            · {fulfillment}
          </p>
          {phone && (
            <div className={styles.orderLinks}>
              <a
                className={`${styles.secondary} button-fill`}
                href={`https://wa.me/${phone.slice(1)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={16} aria-hidden="true" /> WhatsApp
              </a>
              <a className={`${styles.secondary} button-fill`} href={`tel:${phone}`}>
                <Phone size={16} aria-hidden="true" /> Appeler
              </a>
            </div>
          )}
        </section>
      </div>
      {entry.processingStatus !== 'cancelled' && (
        <OrderProgress status={entry.processingStatus} fulfillment={order?.fulfillment} />
      )}
      <p className={styles.orderReference}>Référence {entry.id}</p>
      {notifications[entry.notificationStatus] && (
        <p className={styles.hint}>{notifications[entry.notificationStatus]}</p>
      )}
      <footer className={styles.orderActions}>
        <button
          className={`${styles.secondary} button-fill`}
          type="button"
          disabled={Boolean(order?.flocking && entry.processingStatus === 'cancelled')}
          onClick={() => onShare({ entry, image, backImage })}
        >
          <Share2 size={16} aria-hidden="true" /> Partager avec le fournisseur
        </button>
        <div className={styles.actions}>
          {transitions(entry).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => onChange(status)}
              className={status === 'cancelled' ? styles.danger : styles.button}
            >
              {actionLabels[status]}
            </button>
          ))}
          {onDelete && (
            <button className={styles.danger} type="button" onClick={onDelete}>
              <Trash2 size={16} aria-hidden="true" /> {actionLabels.delete}
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}

export function AdminCustomerRequests({ reference }: { reference?: string }) {
  const { user } = useAdminSession();
  const canDelete = user?.role === 'owner';
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeadingAfterClose = useRef(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [supplierRequest, setSupplierRequest] = useState<SupplierRequest | null>(null);
  const share = supplierRequest?.share;
  const [shareNotice, setShareNotice] = useState('');
  const [choice, setChoice] = useState<{ entry: Entry; status: OrderStatus | 'delete' } | null>(
    null,
  );
  const deletingOrder = choice?.status === 'delete';
  useEffect(() => {
    let active = true;
    let fetching = false;
    async function load(background = false) {
      if (fetching || (background && document.hidden)) return;
      fetching = true;
      try {
        const query = reference ? `reference=${reference}` : `page=${page}`;
        const value = await adminFetch<Result>(`customer-requests?${query}`);
        if (active) {
          setData(value);
          setLoadError('');
        }
      } catch (error) {
        if (active && !background) setLoadError(adminError(error));
      } finally {
        fetching = false;
      }
    }
    function refresh() {
      void load(true);
    }
    void load();
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [page, reference, revision]);

  async function prepareSupplier(selection: SupplierSelection) {
    const opened: SupplierRequest = { selection };
    setShareNotice('');
    setSupplierRequest(opened);
    try {
      let flockingUrl: string | undefined;
      if (selection.entry.orderDetails?.flocking && selection.backImage) {
        const { token } = await adminFetch<{ token: string }>(
          `customer-requests/${selection.entry.id}/flocking-share`,
          { method: 'POST', body: '{}' },
        );
        if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Lien invalide');
        flockingUrl = new URL(`/fournisseur/flocage/${token}`, window.location.origin).href;
      }
      const share = supplierShare(selection, flockingUrl);
      setSupplierRequest((current) => (current === opened ? { selection, share } : current));
    } catch (error) {
      setSupplierRequest((current) =>
        current === opened ? { selection, error: adminError(error) } : current,
      );
    }
  }

  async function copySupplier() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.text);
      setShareNotice('Fiche fournisseur copiée.');
    } catch {
      setShareNotice('Sélectionnez le texte pour le copier.');
    }
  }
  async function shareSupplier() {
    if (!share) return;
    if (!navigator.share) {
      await copySupplier();
      return;
    }
    try {
      await navigator.share({ text: share.text });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      await copySupplier();
    }
  }
  async function confirm() {
    if (!choice || pending || (choice.status === 'delete' && !canDelete)) return;
    setPending(true);
    setError('');
    setNotice('');
    try {
      if (choice.status === 'delete') {
        await adminFetch(`customer-requests/${choice.entry.id}`, { method: 'DELETE' });
        const lastItemOnPage = data?.items.length === 1 && data.items[0].id === choice.entry.id;
        setData((current) =>
          current?.items.some(({ id }) => id === choice.entry.id)
            ? {
                ...current,
                items: current.items.filter(({ id }) => id !== choice.entry.id),
                total: current.total - 1,
              }
            : current,
        );
        setNotice('Commande supprimée.');
        focusHeadingAfterClose.current = true;
        setChoice(null);
        if (!reference && page > 1 && lastItemOnPage) setPage((value) => value - 1);
        else setRevision((value) => value + 1);
        return;
      }
      const result = await adminFetch<{ notification: string }>(
        `customer-requests/${choice.entry.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: choice.status,
            version: choice.entry.statusVersion,
            confirmed: true,
          }),
        },
      );
      setNotice(
        result.notification === 'queued'
          ? 'Étape enregistrée. L’e-mail de confirmation est en attente d’envoi.'
          : result.notification === 'unverified'
            ? 'Étape enregistrée. Le client doit vérifier son adresse pour recevoir des e-mails.'
            : result.notification === 'unconfigured'
              ? 'Étape enregistrée. Aucun e-mail envoyé.'
              : 'Étape enregistrée dans l’espace du client.',
      );
      setChoice(null);
      setRevision((value) => value + 1);
    } catch (error) {
      setError(adminError(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className={styles.orderWorkspace} aria-labelledby="orders-title">
      <header className={styles.ordersHeader}>
        <div>
          <h1 id="orders-title" className={styles.title} ref={heading} tabIndex={-1}>
            {reference ? 'Détail de la commande' : 'Commandes clients'}
          </h1>
          <p>
            Convenez des modalités avec le client sur WhatsApp ou par téléphone, puis confirmez la
            commande.
          </p>
        </div>
        <div className={styles.actions}>
          {reference && (
            <Link href="/administration/demandes" className={`${styles.secondary} button-fill`}>
              Toutes les commandes
            </Link>
          )}
          <button
            type="button"
            className={`${styles.secondary} button-fill`}
            disabled={pending}
            onClick={() => setRevision((value) => value + 1)}
          >
            <RefreshCw size={16} aria-hidden="true" /> Actualiser
          </button>
        </div>
      </header>
      {data && !data.mailConfigured && (
        <p className={styles.notice}>
          Les e-mails sont désactivés. Les étapes restent visibles dans l’espace client.
        </p>
      )}
      {(loadError || (error && !choice)) && (
        <p role="alert" className={styles.error}>
          {loadError || error}
        </p>
      )}
      {notice && (
        <p role="status" className={styles.success}>
          {notice}
        </p>
      )}
      {!data && !loadError && <p role="status">Chargement des commandes…</p>}
      {data?.items.length === 0 && (
        <div className={styles.orderEmpty}>
          <Package size={32} aria-hidden="true" />
          <p>{reference ? 'Cette demande est introuvable.' : 'Aucune demande pour l’instant.'}</p>
        </div>
      )}
      {data?.items.map((entry) => (
        <OrderCard
          key={entry.id}
          entry={entry}
          onShare={(selection) => void prepareSupplier(selection)}
          onChange={(status) => {
            setError('');
            setChoice({ entry, status });
          }}
          onDelete={
            canDelete
              ? () => {
                  setError('');
                  setChoice({ entry, status: 'delete' });
                }
              : undefined
          }
        />
      ))}
      {data && data.total > 20 && (
        <div className={styles.orderPagination}>
          <button
            type="button"
            className={`${styles.secondary} button-fill`}
            disabled={page === 1}
            onClick={() => setPage((value) => value - 1)}
          >
            Précédent
          </button>
          <span>
            Page {data.page} · {data.total} demandes
          </span>
          <button
            type="button"
            className={`${styles.secondary} button-fill`}
            disabled={page * 20 >= data.total}
            onClick={() => setPage((value) => value + 1)}
          >
            Suivant
          </button>
        </div>
      )}
      <Dialog
        open={!!supplierRequest}
        onClose={() => setSupplierRequest(null)}
        title="Partager avec le fournisseur"
        className={styles.supplierDialog}
      >
        <h2>Fiche fournisseur</h2>
        {supplierRequest?.error ? (
          <>
            <p role="alert" className={styles.error}>
              {supplierRequest.error}
            </p>
            <button
              className={styles.button}
              type="button"
              onClick={() => void prepareSupplier(supplierRequest.selection)}
            >
              Réessayer
            </button>
          </>
        ) : !share ? (
          <p role="status">Préparation du lien fournisseur…</p>
        ) : (
          <>
            <label className={styles.field}>
              Informations de préparation
              <textarea className={styles.supplierText} readOnly rows={9} value={share.text} />
            </label>
            {!!share?.photos.length && (
              <ul className={styles.supplierPhotos}>
                {share.photos.map(({ label, downloadLabel, url, public: isPublic }) => (
                  <li key={label}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {label}
                    </a>
                    {!isPublic && (
                      <a href={url} download>
                        {downloadLabel}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {share?.photos.some((photo) => !photo.public) && (
              <p className={styles.hint}>
                Téléchargez les photos locales pour les joindre au message WhatsApp.
              </p>
            )}
            <div className={styles.actions}>
              <button
                className={`${styles.secondary} button-fill`}
                type="button"
                onClick={() => void copySupplier()}
              >
                Copier
              </button>
              <button className={styles.button} type="button" onClick={() => void shareSupplier()}>
                Partager
              </button>
            </div>
            {shareNotice && <p role="status">{shareNotice}</p>}
          </>
        )}
      </Dialog>
      <Dialog
        open={!!choice}
        onClose={() => {
          if (!pending) setChoice(null);
        }}
        afterClose={() => {
          if (!focusHeadingAfterClose.current) return;
          focusHeadingAfterClose.current = false;
          heading.current?.focus();
        }}
        title={deletingOrder ? actionLabels.delete : 'Mettre à jour le suivi'}
      >
        {choice && (
          <>
            <h2>{actionLabels[choice.status]}</h2>
            <p>
              {choice.entry.productName} · {choice.entry.quantity} article(s)
            </p>
            {deletingOrder && (
              <p>
                Cette action est définitive. La commande disparaîtra aussi de l’espace du client.
              </p>
            )}
            {choice.status === 'received' && (
              <p>
                Confirmez après accord avec le client. Le suivi sera mis à jour.{' '}
                {data?.mailConfigured
                  ? 'Un e-mail sera préparé si son adresse est vérifiée.'
                  : 'Aucun e-mail ne sera envoyé.'}
              </p>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            <div className={styles.actions}>
              <button
                className={`${styles.secondary} button-fill`}
                type="button"
                disabled={pending}
                onClick={() => setChoice(null)}
              >
                Retour
              </button>
              <button
                type="button"
                className={deletingOrder ? styles.danger : styles.button}
                disabled={pending}
                onClick={() => void confirm()}
              >
                {deletingOrder
                  ? pending
                    ? 'Suppression…'
                    : 'Supprimer définitivement'
                  : pending
                    ? 'Enregistrement…'
                    : 'Confirmer cette étape'}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </section>
  );
}
