'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  MessageCircle,
  Minus,
  Plus,
  Shirt,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  catalogueCategoryLabel,
  formatXof,
  publicProductSchema,
  type PublicProduct,
} from '@/lib/catalogue';
import { useCatalogueResource } from './use-catalogue-resource';
import { CatalogueState } from './catalogue-state';
import { validFlockingName, validFlockingNumber } from '@/lib/jersey-flocking';
import { contactDetails } from '@/lib/contact';
import {
  defaultFlocking,
  deliveryTimeLabel,
  flockingInkColors,
  flockingInks,
  usesLightFlocking,
  type OrderFlocking,
} from '@/lib/boutique-order';
import { FlockingPhoto } from './flocking-photo';
import { ProductReviews } from './product-reviews';
import {
  readProductOrderDraft,
  writeProductOrderDraft,
  type ProductOrderDraft,
} from './product-order-draft';
import { CatalogueImage } from './catalogue-image';
import styles from './catalogue.module.css';
import { SaveProductButton } from './save-product-button';
import { CustomerProductActivity } from './customer-product-activity';
import { Dialog } from '@/components/dialog';
import { useCustomer } from '@/components/account/customer-provider';
import { customerError, customerFetch, type CheckoutResponse } from '@/lib/customer-client';

function ProductGallery({
  product,
  flocking,
}: {
  product: PublicProduct;
  flocking: OrderFlocking | null;
}) {
  const media = [...product.media].sort((a, b) => {
    const order = (view: typeof a.view) => (view === 'front' ? 0 : view === 'back' ? 1 : 2);
    return order(a.view) - order(b.view) || a.position - b.position;
  });
  const [selectedId, setSelectedId] = useState(media[0].id);
  const [zoom, setZoom] = useState(false);
  const [browsedFlocking, setBrowsedFlocking] = useState<OrderFlocking | null>(null);
  const selected = media.find((item) => item.id === selectedId) || media[0];
  const back = media.find(({ view }) => view === 'back');
  const showPair = flocking && back && browsedFlocking !== flocking;
  const personalizedView = flocking && selected.view === 'back';
  return (
    <div
      id="product-gallery"
      className={styles.gallery}
      role="group"
      aria-label="Galerie du produit"
    >
      {showPair ? (
        <div className={styles.flockingPair} role="group" aria-label="Recto et verso personnalisés">
          <figure>
            <div className={styles.flockingFront}>
              <CatalogueImage
                media={{ ...media[0], alt: 'Recto du maillot' }}
                sizes="(max-width:650px) 45vw,25vw"
              />
            </div>
            <figcaption>Recto</figcaption>
          </figure>
          <figure>
            <FlockingPhoto key={back.id} url={back.url} value={flocking} />
            <figcaption>Verso avec flocage</figcaption>
          </figure>
        </div>
      ) : (
        <div
          className={styles.mainMedia}
          data-zoom={zoom}
          onPointerMove={(event) => {
            if (event.pointerType !== 'mouse') return;
            const rect = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty(
              '--zoom-x',
              `${((event.clientX - rect.left) / rect.width) * 100}%`,
            );
            event.currentTarget.style.setProperty(
              '--zoom-y',
              `${((event.clientY - rect.top) / rect.height) * 100}%`,
            );
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setZoom(false);
          }}
        >
          {personalizedView ? (
            <FlockingPhoto key={selected.id} url={selected.url} value={flocking} />
          ) : (
            <CatalogueImage
              key={selected.id}
              media={{ ...selected, alt: selected.alt || product.name }}
              sizes="(max-width:650px) 90vw,50vw"
              priority
            />
          )}
          <button
            type="button"
            className={styles.zoomButton}
            aria-label={zoom ? 'Réduire le zoom' : 'Agrandir la photo'}
            aria-pressed={zoom}
            onClick={(event) => {
              event.currentTarget.parentElement?.style.removeProperty('--zoom-x');
              event.currentTarget.parentElement?.style.removeProperty('--zoom-y');
              setZoom(!zoom);
            }}
          >
            {zoom ? <ZoomOut size={21} /> : <ZoomIn size={21} />}
          </button>
        </div>
      )}
      {media.length > 1 && (
        <div className={styles.thumbnails} role="group" aria-label="Choisir une photo">
          {flocking && !showPair && (
            <button
              type="button"
              className={styles.thumbnail}
              onClick={() => {
                setZoom(false);
                setBrowsedFlocking(null);
              }}
            >
              Recto et verso
            </button>
          )}
          {media.map((item, index) => (
            <button
              type="button"
              key={item.id}
              className={styles.thumbnail}
              aria-pressed={!showPair && item.id === selected.id}
              aria-label={
                item.view === 'front'
                  ? 'Voir le recto'
                  : item.view === 'back'
                    ? 'Voir le verso'
                    : `Voir la photo ${index + 1}${item.alt ? ` : ${item.alt}` : ''}`
              }
              onClick={() => {
                setZoom(false);
                setSelectedId(item.id);
                setBrowsedFlocking(flocking);
              }}
            >
              <CatalogueImage media={{ ...item, alt: '' }} sizes="74px" />
              {item.view && <span>{item.view === 'front' ? 'Recto' : 'Verso'}</span>}
            </button>
          ))}
        </div>
      )}
      {!showPair && (
        <p className={styles.caption} aria-live="polite">
          Photo {media.indexOf(selected) + 1} sur {media.length}
          {selected.alt ? ` · ${selected.alt}` : ''}
        </p>
      )}
    </div>
  );
}

const childSizes = Array.from({ length: 11 }, (_, index) => String(index + 2));
const standardSizes = new Map(
  ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'XXXL', '4XL', '5XL'].map(
    (size, index) => [size, index],
  ),
);

function sizeRank(size: string) {
  return standardSizes.get(size.toUpperCase()) ?? standardSizes.size;
}

function SizeChoices({
  child,
  options,
  value,
  onChange,
}: {
  child?: boolean;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className={styles.sizes} id="product-sizes" tabIndex={-1}>
      <legend>{child ? 'Taille enfant' : 'Taille'}</legend>
      <div className={styles.sizeOptions}>
        {options.map((option) => (
          <label key={option} className={styles.sizeOption}>
            <input
              type="radio"
              name={child ? 'product-age' : 'product-size'}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              required
            />
            {child ? option + ' ans' : option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ProductRequest({
  product,
  draft,
  appliedFlocking,
  onApplyFlocking,
}: {
  product: PublicProduct;
  draft: ProductOrderDraft;
  appliedFlocking: OrderFlocking | null;
  onApplyFlocking: (value: OrderFlocking | null) => void;
}) {
  const { user, status } = useCustomer();
  const identity = useRef(user?.id);
  useLayoutEffect(() => {
    identity.current = user?.id;
  }, [user?.id]);
  const [size, setSize] = useState(draft.size);
  const [color, setColor] = useState(draft.color);
  const [quantity, setQuantity] = useState(draft.quantity);
  const [kid, setKid] = useState(draft.kid);
  const [age, setAge] = useState(draft.age);
  const [edition, setEdition] = useState(draft.edition);
  const [fulfillment, setFulfillment] = useState(draft.fulfillment);
  const [withFlocking, setWithFlocking] = useState(draft.withFlocking);
  const [editorOpen, setEditorOpen] = useState(false);
  const [flocking, setFlocking] = useState<OrderFlocking>(draft.flocking ?? defaultFlocking);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const attempt = useRef<{ payload: string; key: string; accountId: string } | null>(null);
  const [error, setError] = useState('');
  const [prepared, setPrepared] = useState<{
    url: string;
    id: string;
    payload: string;
    accountId: string;
  } | null>(null);
  const isJersey = product.category === 'maillots';
  const adultSizes = isJersey
    ? product.sizes.toSorted((left, right) => sizeRank(left) - sizeRank(right))
    : product.sizes;
  const back = product.media.find((item) => item.view === 'back');
  const flockingPrice = isJersey && back ? product.flockingPriceXof : null;
  const includeFlocking = Boolean(flockingPrice && withFlocking);
  const lightFlocking = usesLightFlocking(product.previewColor || color);
  const inkColor = flocking.inkColor ?? (lightFlocking ? 'blanc' : 'vert');
  const unitPrice =
    (edition === 'player' && product.playerPriceXof ? product.playerPriceXof : product.priceXof) +
    (includeFlocking ? flockingPrice! : 0);
  const completeContact = Boolean(user?.phone && user.region && user.locality);
  const maximum = Math.min(99, product.stockQuantity);
  const amount = Number(quantity);
  const validQuantity = Number.isInteger(amount) && amount >= 1 && amount <= maximum;
  const missingSize = kid ? !age : adultSizes.length > 0 && !size;
  const missingOptions = missingSize || (product.colors.length > 0 && !color);
  const canApplyFlocking = validFlockingName(flocking.name) && validFlockingNumber(flocking.number);
  const orderFlocking = includeFlocking ? appliedFlocking : null;
  const validFlocking = !includeFlocking || Boolean(orderFlocking);
  const payload = {
    productId: product.id,
    quantity: amount,
    ...(kid ? { age: Number(age) } : size ? { size } : {}),
    ...(color ? { color } : {}),
    ...(isJersey ? { edition } : {}),
    ...(orderFlocking ? { withFlocking: true, flocking: orderFlocking } : {}),
    fulfillment,
  };
  const serialized = JSON.stringify(payload);
  const currentOrder =
    prepared?.payload === serialized && prepared.accountId === user?.id ? prepared : null;
  const productPath = '/boutique/' + product.slug;

  function saveDraft() {
    writeProductOrderDraft(product.id, {
      size,
      color,
      quantity,
      kid,
      age,
      edition,
      fulfillment,
      withFlocking,
      flocking: orderFlocking,
    });
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      submitting.current ||
      !user ||
      !completeContact ||
      !validQuantity ||
      missingOptions ||
      !validFlocking
    )
      return;
    const accountId = user.id;
    submitting.current = true;
    setPending(true);
    setError('');
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    try {
      if (attempt.current?.payload !== serialized || attempt.current.accountId !== accountId)
        attempt.current = { payload: serialized, key: crypto.randomUUID(), accountId };
      const result = await customerFetch<CheckoutResponse>('requests/checkout', {
        method: 'POST',
        body: JSON.stringify({ ...payload, requestKey: attempt.current.key }),
      });
      if (identity.current !== accountId) {
        tab?.close();
        return;
      }
      const whatsapp = new URL(contactDetails.whatsapp);
      const photo = product.media.find((item) => item.view === 'front') ?? product.media[0];
      const flockingPhoto = result.flockingShareToken
        ? new URL(`/fournisseur/flocage/${result.flockingShareToken}`, window.location.origin).href
        : null;
      whatsapp.searchParams.set(
        'text',
        [
          'Bonjour Gaindé Sportif, je souhaite commander cet article.',
          `Référence de la demande : ${result.id}`,
          `Produit : ${product.name}`,
          `Quantité : ${amount}`,
          ...(isJersey ? [`Version : ${edition === 'player' ? 'Player' : 'Fan'}`] : []),
          ...(kid ? [`Taille enfant : ${age} ans`] : size ? [`Taille : ${size}`] : []),
          ...(color ? [`Couleur : ${color}`] : []),
          ...(orderFlocking
            ? [
                `Flocage : ${orderFlocking.name} · N° ${orderFlocking.number}`,
                ...(orderFlocking.inkColor
                  ? [`Couleur du flocage : ${flockingInks[orderFlocking.inkColor].label}`]
                  : []),
              ]
            : []),
          ...(fulfillment === 'delivery'
            ? [`Livraison à ${user.locality}, ${user.region}`, deliveryTimeLabel]
            : ['Retrait']),
          `Sous-total produits : ${formatXof(result.unitPriceXof * amount)}`,
          `Photo : ${photo.url}`,
          ...(flockingPhoto ? [`Verso avec flocage : ${flockingPhoto}`] : []),
        ].join('\n'),
      );
      setPrepared({ id: result.id, url: whatsapp.href, payload: serialized, accountId });
      writeProductOrderDraft(product.id, null);
      if (tab && !tab.closed) tab.location.replace(whatsapp.href);
      else window.location.assign(whatsapp.href);
    } catch (error) {
      tab?.close();
      if (identity.current === accountId) setError(customerError(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (!maximum || product.availability === 'unavailable')
    return (
      <div className={styles.order}>
        <strong>{maximum ? 'Article indisponible' : 'Rupture de stock'}</strong>
        <p>Ce produit ne peut pas faire l’objet d’une demande de commande pour le moment.</p>
        <Link href="/boutique" className={styles.textLink}>
          Découvrir les autres produits
        </Link>
      </div>
    );

  return (
    <>
      <form className={styles.options} onSubmit={prepare} aria-busy={pending}>
        <div className={styles.selectionGrid}>
          {isJersey && product.kidsEnabled && (
            <div className={styles.field}>
              <label htmlFor="product-fit">Coupe</label>
              <select
                id="product-fit"
                value={kid ? 'kid' : 'adult'}
                onChange={(event) => setKid(event.target.value === 'kid')}
              >
                <option value="adult">Adulte</option>
                <option value="kid">Enfant</option>
              </select>
            </div>
          )}
          {kid ? (
            <SizeChoices child options={childSizes} value={age} onChange={setAge} />
          ) : (
            adultSizes.length > 0 && (
              <SizeChoices options={adultSizes} value={size} onChange={setSize} />
            )
          )}
          {product.colors.length > 0 && (
            <div className={styles.field}>
              <label htmlFor="product-color">Couleur</label>
              <select
                id="product-color"
                required
                value={color}
                onChange={(event) => setColor(event.target.value)}
              >
                <option value="">Choisir une couleur</option>
                {product.colors.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </div>
          )}
          {isJersey && !!product.playerPriceXof && (
            <div className={styles.field}>
              <label htmlFor="product-edition">Version du maillot</label>
              <select
                id="product-edition"
                value={edition}
                onChange={(event) => setEdition(event.target.value === 'player' ? 'player' : 'fan')}
              >
                <option value="fan">Fan · {formatXof(product.priceXof)}</option>
                <option value="player">Player · {formatXof(product.playerPriceXof)}</option>
              </select>
            </div>
          )}
        </div>
        {back && !!flockingPrice && (
          <fieldset className={styles.flocking}>
            <legend>Personnalisation</legend>
            <div className={styles.flockingOptions}>
              {[
                {
                  label: 'Sans flocage',
                  detail: 'Sans supplément',
                  Icon: Shirt,
                  personalized: false,
                },
                {
                  label: 'Avec flocage',
                  detail: '+' + formatXof(flockingPrice),
                  Icon: Type,
                  personalized: true,
                },
              ].map(({ label, detail, Icon, personalized }) => (
                <label key={label} className={styles.flockingOption}>
                  <input
                    type="radio"
                    name="flocking-choice"
                    checked={withFlocking === personalized}
                    onChange={() => {
                      setWithFlocking(personalized);
                      if (personalized) setEditorOpen(true);
                      else onApplyFlocking(null);
                    }}
                  />
                  <span className={styles.flockingOptionTop}>
                    <Icon className={styles.flockingOptionIcon} size={19} aria-hidden="true" />
                    <span className={styles.flockingOptionCheck} aria-hidden="true">
                      <Check size={13} strokeWidth={2.8} />
                    </span>
                  </span>
                  <strong>{label}</strong>
                  <span className={styles.flockingOptionDetail}>{detail}</span>
                </label>
              ))}
            </div>
            {includeFlocking && (
              <button
                type="button"
                className={styles.editFlocking}
                aria-haspopup="dialog"
                onClick={() => setEditorOpen(true)}
              >
                <Type size={17} aria-hidden="true" />
                {orderFlocking
                  ? `Modifier · ${orderFlocking.name} · N° ${orderFlocking.number}`
                  : 'Personnaliser le flocage'}
              </button>
            )}
            {orderFlocking && (
              <a className={styles.textLink} href="#product-gallery">
                Voir le recto et le verso personnalisés
              </a>
            )}
          </fieldset>
        )}
        {isJersey && !!product.flockingPriceXof && !back && (
          <p className={styles.hint}>
            La personnalisation en ligne sera disponible avec la photo du verso.
          </p>
        )}
        <div className={styles.selectionGrid}>
          <div className={styles.quantity}>
            <label htmlFor="product-quantity">Quantité</label>
            <div className={styles.quantityControl}>
              <button
                type="button"
                aria-label="Diminuer la quantité"
                disabled={!validQuantity || amount <= 1}
                onClick={() => setQuantity(String(amount - 1))}
              >
                <Minus size={16} />
              </button>
              <input
                id="product-quantity"
                type="number"
                required
                min={1}
                max={maximum}
                step={1}
                inputMode="numeric"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
              <button
                type="button"
                aria-label="Augmenter la quantité"
                disabled={!validQuantity || amount >= maximum}
                onClick={() => setQuantity(String(amount + 1))}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
          <div className={styles.field}>
            <label htmlFor="product-fulfillment">Remise de la commande</label>
            <select
              id="product-fulfillment"
              aria-describedby={fulfillment === 'delivery' ? 'product-delivery-time' : undefined}
              value={fulfillment}
              onChange={(event) =>
                setFulfillment(event.target.value === 'delivery' ? 'delivery' : 'pickup')
              }
            >
              <option value="pickup">Retrait</option>
              <option value="delivery">Livraison</option>
            </select>
          </div>
        </div>
        <div className={styles.order}>
          {fulfillment === 'delivery' && (
            <p id="product-delivery-time">
              <strong>{deliveryTimeLabel}</strong>
            </p>
          )}
          {!validQuantity && (
            <p className={styles.orderError} role="status">
              Choisissez une quantité entière de 1 à {maximum}.
            </p>
          )}
          <p>
            Sous-total produits{' '}
            <strong aria-live="polite">
              {validQuantity ? formatXof(unitPrice * amount) : '—'}
            </strong>
          </p>
          {missingSize && (
            <p id="product-size-hint" className={styles.orderError} role="status">
              <a className={styles.textLink} href="#product-sizes">
                Choisissez une taille{kid ? ' enfant' : ''}
              </a>{' '}
              pour commander.
            </p>
          )}
          {status === 'loading' ? (
            <p role="status">Vérification de votre session…</p>
          ) : !user ? (
            <Link
              className="button button-dark"
              href={`/compte/connexion?next=${encodeURIComponent(productPath)}`}
              onClick={saveDraft}
            >
              Se connecter pour commander
            </Link>
          ) : !completeContact ? (
            <Link
              className="button button-dark"
              href={`/compte?onglet=profile&next=${encodeURIComponent(productPath)}`}
              onClick={saveDraft}
            >
              Compléter mes coordonnées
            </Link>
          ) : currentOrder ? (
            <>
              <p role="status">Demande enregistrée. L’équipe Gaindé Sportif peut la consulter.</p>
              <a
                className="button button-dark"
                href={currentOrder.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                Ouvrir WhatsApp <MessageCircle size={20} />
              </a>
              <Link className={styles.textLink} href="/compte?onglet=requests">
                Suivre la demande
              </Link>
            </>
          ) : (
            <button
              data-testid="product-whatsapp"
              type="submit"
              className="button button-dark"
              aria-describedby={missingSize ? 'product-size-hint' : undefined}
              disabled={pending || !validQuantity || missingOptions || !validFlocking}
            >
              {pending ? 'Préparation…' : 'Commander sur WhatsApp'}{' '}
              <MessageCircle size={20} aria-hidden="true" />
            </button>
          )}
          {error && (
            <p role="alert" className={styles.orderError}>
              {error}
            </p>
          )}
          <p>
            Envoyez le message dans WhatsApp. Notre équipe confirme ensuite la commande et les
            modalités {fulfillment === 'delivery' ? 'de livraison' : 'de retrait'}.
          </p>
        </div>
      </form>
      {back && includeFlocking && (
        <Dialog
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          title="Personnaliser le flocage"
          className={styles.flockingDialog}
        >
          <div className={styles.flockingStudio}>
            <div className={styles.editorImage}>
              <FlockingPhoto
                key={back.id}
                url={back.url}
                value={{ ...flocking, inkColor }}
                light={lightFlocking}
                onMove={(layer, position) =>
                  setFlocking((previous) => ({ ...previous, [layer]: position }))
                }
              />
            </div>
            <form
              className={styles.printEditor}
              onSubmit={(event) => {
                event.preventDefault();
                if (!canApplyFlocking) return;
                onApplyFlocking({ ...flocking, name: flocking.name.trim(), inkColor });
                setEditorOpen(false);
              }}
            >
              <div className={styles.selectionGrid}>
                <div className={styles.field}>
                  <label htmlFor="print-name">Nom à floquer</label>
                  <input
                    id="print-name"
                    required
                    maxLength={24}
                    autoComplete="off"
                    autoCapitalize="none"
                    value={flocking.name}
                    onChange={(event) =>
                      setFlocking((previous) => ({ ...previous, name: event.target.value }))
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="print-number">Numéro</label>
                  <input
                    id="print-number"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{1,2}"
                    maxLength={2}
                    autoComplete="off"
                    value={flocking.number}
                    onChange={(event) =>
                      setFlocking((previous) => ({
                        ...previous,
                        number: event.target.value.replace(/[^0-9]/g, ''),
                      }))
                    }
                  />
                </div>
              </div>
              <fieldset className={styles.printInk}>
                <legend>Couleur du flocage</legend>
                <div className={styles.printInkOptions}>
                  {flockingInkColors.map((value) => (
                    <label key={value} className={styles.printInkOption}>
                      <input
                        type="radio"
                        name="flocking-ink"
                        value={value}
                        checked={inkColor === value}
                        onChange={() =>
                          setFlocking((previous) => ({ ...previous, inkColor: value }))
                        }
                      />
                      <span
                        aria-hidden="true"
                        style={{ '--swatch': flockingInks[value].fill } as CSSProperties}
                      />
                      {flockingInks[value].label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className={styles.printTools}>
                <p id="print-instructions">
                  Glissez le nom et le numéro séparément sur le dos du maillot. Au clavier,
                  sélectionnez l’un des deux puis utilisez les flèches.
                </p>
                <button
                  type="button"
                  className={styles.textLink}
                  onClick={() =>
                    setFlocking((previous) => ({
                      ...previous,
                      namePosition: defaultFlocking.namePosition,
                      numberPosition: defaultFlocking.numberPosition,
                    }))
                  }
                >
                  Recentrer
                </button>
              </div>
              <button type="submit" className="button button-dark" disabled={!canApplyFlocking}>
                Appliquer le flocage
              </button>
            </form>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function CatalogueProduct({ slug, showReviews }: { slug: string; showReviews?: boolean }) {
  const { resource, retry } = useCatalogueResource(
    `/api/catalogue/${encodeURIComponent(slug)}`,
    publicProductSchema.parse,
  );
  return (
    <section className={`${styles.page} ${styles.productPage}`} aria-labelledby="product-title">
      <Link href="/boutique" className={styles.backLink}>
        <ArrowLeft size={17} aria-hidden="true" /> Retour à la boutique
      </Link>
      {resource.state === 'loading' && (
        <div className={styles.state} aria-busy="true">
          <h1 id="product-title" className={styles.productTitle}>
            Votre prochain Gainde.
          </h1>
          <p role="status">Chargement du produit…</p>
        </div>
      )}
      {(resource.state === 'missing' || resource.state === 'error') && (
        <>
          <h1 id="product-title" className={styles.productTitle}>
            Le produit se fait attendre.
          </h1>
          <CatalogueState
            title={
              resource.state === 'missing'
                ? 'Ce produit n’est plus proposé.'
                : 'Le produit est momentanément inaccessible.'
            }
            description={
              resource.state === 'missing'
                ? 'Cette fiche a été retirée ou le lien a changé. Retrouvez les produits actuellement proposés dans la boutique.'
                : 'Vérifiez votre connexion puis réessayez. Vous pouvez aussi contacter notre équipe sur WhatsApp.'
            }
            onRetry={resource.state === 'error' ? retry : undefined}
            contact={resource.state === 'error'}
          />
        </>
      )}
      {resource.state === 'ready' && (
        <AvailableProduct
          key={`${resource.data.id}-${resource.data.updatedAt}`}
          product={resource.data}
          showReviews={showReviews}
        />
      )}
    </section>
  );
}

function AvailableProduct({
  product,
  showReviews,
}: {
  product: PublicProduct;
  showReviews?: boolean;
}) {
  const [draft] = useState(() => readProductOrderDraft(product));
  const [appliedFlocking, setAppliedFlocking] = useState(draft.flocking);
  return (
    <div className={styles.product}>
      <CustomerProductActivity productId={product.id} />
      <ProductGallery product={product} flocking={appliedFlocking} />
      <div className={styles.productInfo}>
        <header>
          <Link href="/boutique" className={styles.category}>
            {product.categoryLabel || catalogueCategoryLabel(product.category)}{' '}
            <ArrowUpRight size={12} className="inline" aria-hidden="true" />
          </Link>
          <h1 id="product-title" className={styles.productTitle}>
            {product.name}
          </h1>
          <p className={styles.productPrice}>
            {product.playerPriceXof ? 'Dès ' : ''}
            {formatXof(product.priceXof)}
          </p>
          <ProductReviews product={product} initiallyOpen={showReviews} />
        </header>
        {product.description && <p className={styles.description}>{product.description}</p>}
        {!!product.stockQuantity && product.availability !== 'unavailable' && (
          <p className="small">
            {product.stockQuantity} article{product.stockQuantity > 1 ? 's' : ''} en stock au total
          </p>
        )}
        <ProductRequest
          product={product}
          draft={draft}
          appliedFlocking={appliedFlocking}
          onApplyFlocking={setAppliedFlocking}
        />
        <SaveProductButton product={product} showLabel />
        <details className={styles.details}>
          <summary>Comment commander</summary>
          <p>
            La demande est préparée avec le produit, son prix affiché et vos choix. Les tailles et
            couleurs proposées sont à confirmer avec notre équipe.
          </p>
        </details>
      </div>
    </div>
  );
}
