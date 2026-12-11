'use client';

import { CircleCheck, Star, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Dialog } from '@/components/dialog';
import { customerError, customerFetch, ownReviewSchema } from '@/lib/customer-client';
import { useCatalogueResource } from './use-catalogue-resource';
import styles from './catalogue.module.css';

type Review = { rating: number; comment: string };
export type ReviewSaveResult = 'published' | 'updated';

export function ReviewSavedNotice({
  result,
  onDismiss,
}: {
  result: ReviewSaveResult | null;
  onDismiss: () => void;
}) {
  return (
    <div className={styles.reviewNotice} data-visible={result !== null}>
      {result && <CircleCheck size={22} aria-hidden="true" />}
      <p role="status">
        {result && (
          <>
            <strong>Merci pour votre avis !</strong>
            <span>
              {result === 'updated' ? 'Votre avis a été mis à jour.' : 'Votre avis a été publié.'}
            </span>
          </>
        )}
      </p>
      {result && (
        <button type="button" aria-label="Fermer le message de confirmation" onClick={onDismiss}>
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function ProductReviewForm({
  productId,
  onSaved,
}: {
  productId: string;
  onSaved: (edited: boolean) => void;
}) {
  const { resource, retry } = useCatalogueResource(
    `/api/customer/reviews/${encodeURIComponent(productId)}`,
    ownReviewSchema.parse,
  );
  if (resource.state === 'loading') return <p role="status">Chargement de votre avis…</p>;
  if (resource.state !== 'ready')
    return (
      <>
        <p role="alert">Votre avis est momentanément inaccessible.</p>
        <button type="button" className={styles.reviewTextAction} onClick={retry}>
          Réessayer
        </button>
      </>
    );
  if (!resource.data.eligible)
    return <p>Vous pourrez donner votre avis après réception de cet article.</p>;
  return <ReviewFields productId={productId} review={resource.data.review} onSaved={onSaved} />;
}

function ReviewFields({
  productId,
  review,
  onSaved,
}: {
  productId: string;
  review: Review | null;
  onSaved: (edited: boolean) => void;
}) {
  const commentId = useId();
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? '');
  const editing = !!review;
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !rating) return;
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      await customerFetch('reviews', {
        method: 'POST',
        body: JSON.stringify({ productId, rating, comment }),
      });
      onSaved(editing);
    } catch (error) {
      setError(customerError(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  return (
    <form className={styles.reviewEditor} onSubmit={submit}>
      <p>Votre nom de profil sera affiché avec votre avis.</p>
      <fieldset disabled={pending}>
        <legend>Note sur 5</legend>
        <div className={styles.ratingChoices}>
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value}>
              <input
                aria-label={`${value} étoile${value === 1 ? '' : 's'}`}
                type="radio"
                name={`${commentId}-rating`}
                required
                checked={rating === value}
                onChange={() => setRating(value)}
              />
              <Star size={27} fill={value <= rating ? 'currentColor' : 'none'} aria-hidden="true" />
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.field}>
        <label htmlFor={commentId}>Commentaire public (facultatif)</label>
        <textarea
          id={commentId}
          value={comment}
          maxLength={1000}
          rows={3}
          disabled={pending}
          onChange={(event) => setComment(event.target.value)}
        />
      </div>
      <button className="button button-dark" type="submit" disabled={pending || !rating}>
        {pending ? 'Enregistrement…' : editing ? 'Enregistrer mon avis' : 'Publier mon avis'}
      </button>
      {error && (
        <p role="alert" className={styles.orderError}>
          {error}
        </p>
      )}
    </form>
  );
}

export type OrderReviewTarget = { productId: string; productName: string; automatic: boolean };

export function OrderReviewDialog({
  target,
  onClose,
  onSaved,
}: {
  target: OrderReviewTarget | null;
  onClose: () => void;
  onSaved: (edited: boolean) => void;
}) {
  return (
    <Dialog
      open={!!target}
      onClose={onClose}
      title="Votre avis sur ce produit"
      className={styles.reviews}
    >
      {target && (
        <div className={styles.reviewContent}>
          <h2>{target.productName}</h2>
          <ProductReviewForm
            key={target.productId}
            productId={target.productId}
            onSaved={onSaved}
          />
          {target.automatic && (
            <button type="button" className={styles.reviewTextAction} onClick={onClose}>
              Plus tard
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
