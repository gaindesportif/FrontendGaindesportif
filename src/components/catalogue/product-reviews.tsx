'use client';

import { useId, useRef, useState } from 'react';
import { useCustomer } from '@/components/account/customer-provider';
import { Dialog } from '@/components/dialog';
import { reviewsSchema } from '@/lib/boutique-order';
import type { PublicProduct } from '@/lib/catalogue';
import { useCatalogueResource } from './use-catalogue-resource';
import { ProductReviewForm, ReviewSavedNotice, type ReviewSaveResult } from './product-review-form';
import { ProductRating, ReviewStars } from './product-rating';
import styles from './catalogue.module.css';

export function ProductReviews({
  product,
  initiallyOpen = false,
}: {
  product: PublicProduct;
  initiallyOpen?: boolean;
}) {
  const { user } = useCustomer();
  const descriptionId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(initiallyOpen);
  const [requested, setRequested] = useState(initiallyOpen);
  const [savedReview, setSavedReview] = useState<ReviewSaveResult | null>(null);
  const { resource, retry } = useCatalogueResource(
    `/api/catalogue/${encodeURIComponent(product.slug)}/reviews`,
    reviewsSchema.parse,
    requested,
  );
  function close() {
    setOpen(false);
    if (initiallyOpen) requestAnimationFrame(() => trigger.current?.focus());
  }
  return (
    <>
      <button
        ref={trigger}
        className={styles.reviewTrigger}
        type="button"
        aria-label="Voir les avis"
        aria-describedby={descriptionId}
        aria-haspopup="dialog"
        aria-controls="product-reviews"
        onClick={() => {
          setSavedReview(null);
          if (requested) retry();
          setRequested(true);
          setOpen(true);
        }}
      >
        <ProductRating
          summary={resource.state === 'ready' ? resource.data : product.reviewSummary}
          descriptionId={descriptionId}
        />
        <span className={styles.reviewLinkText}>Voir les avis</span>
      </button>
      <ReviewSavedNotice result={savedReview} onDismiss={() => setSavedReview(null)} />
      <Dialog
        id="product-reviews"
        className={styles.reviews}
        title="Avis sur ce produit"
        open={open}
        onClose={close}
      >
        <div className={styles.reviewContent} role="region" aria-label="Avis clients" tabIndex={0}>
          <h2>{product.name}</h2>
          {resource.state === 'ready' ? (
            resource.data.total > 0 ? (
              <>
                <p className={styles.reviewSummary}>
                  <ReviewStars rating={resource.data.average ?? 0} />
                  <strong aria-hidden="true">
                    {resource.data.average?.toLocaleString('fr-SN', { maximumFractionDigits: 1 })}/5
                  </strong>
                  <span>{resource.data.total} avis</span>
                </p>
                <ul className={styles.reviewList}>
                  {resource.data.items.map((review, index) => (
                    <li key={`${review.createdAt}-${index}`}>
                      <div className={styles.reviewMeta}>
                        {review.authorName && <strong>{review.authorName}</strong>}
                        <ReviewStars rating={review.rating} />
                        <time dateTime={review.createdAt}>
                          {new Date(review.createdAt).toLocaleDateString('fr-SN')}
                        </time>
                      </div>
                      {review.comment && <p>{review.comment}</p>}
                    </li>
                  ))}
                </ul>
                {resource.data.total > resource.data.items.length && (
                  <p>Les {resource.data.items.length} avis les plus récents sont affichés.</p>
                )}
              </>
            ) : (
              <p>Aucun avis pour cet article pour le moment.</p>
            )
          ) : resource.state === 'loading' ? (
            <p role="status">Chargement des avis…</p>
          ) : (
            <>
              <p role="alert">Les avis sont momentanément indisponibles.</p>
              <button type="button" className={styles.reviewTextAction} onClick={retry}>
                Réessayer
              </button>
            </>
          )}
          {user && (
            <details className={styles.reviewForm}>
              <summary>Donner ou modifier mon avis</summary>
              <ProductReviewForm
                key={user.id}
                productId={product.id}
                onSaved={(edited) => {
                  retry();
                  close();
                  setSavedReview(edited ? 'updated' : 'published');
                }}
              />
            </details>
          )}
        </div>
      </Dialog>
    </>
  );
}
