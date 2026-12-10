'use client';

import { Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useCustomer } from '@/components/account/customer-provider';
import { customerError, customerFetch } from '@/lib/customer-client';
import { reviewsSchema } from '@/lib/boutique-order';
import type { PublicProduct } from '@/lib/catalogue';
import { useCatalogueResource } from './use-catalogue-resource';
import styles from './catalogue.module.css';

function Stars({ rating }: { rating: number }) {
  return (
    <span
      className={styles.reviewStars}
      role="img"
      aria-label={`${rating.toLocaleString('fr-SN')} sur 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={16}
          fill={star <= Math.round(rating) ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function ProductReviews({ product }: { product: PublicProduct }) {
  const { user } = useCustomer();
  const { resource, retry } = useCatalogueResource(
    `/api/catalogue/${encodeURIComponent(product.slug)}/reviews`,
    reviewsSchema.parse,
  );
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !rating) return;
    setPending(true);
    setNotice('');
    setError('');
    try {
      await customerFetch('reviews', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, rating, comment }),
      });
      setNotice('Votre avis a été publié.');
      retry();
    } catch (error) {
      setError(customerError(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className={styles.reviews} id="avis" aria-labelledby="reviews-title">
      <h2 id="reviews-title">Avis sur ce produit</h2>
      {resource.state === 'ready' ? (
        resource.data.total > 0 ? (
          <>
            <p className={styles.reviewSummary}>
              <Stars rating={resource.data.average ?? 0} />
              <strong>
                {resource.data.average?.toLocaleString('fr-SN', { maximumFractionDigits: 1 })}/5
              </strong>
              <span>· {resource.data.total} avis</span>
            </p>
            <ul className={styles.reviewList}>
              {resource.data.items.map((review, index) => (
                <li key={`${review.createdAt}-${index}`}>
                  <div>
                    <Stars rating={review.rating} />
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
        <button type="button" className={styles.textLink} onClick={retry}>
          Réessayer de charger les avis
        </button>
      )}
      {user && (
        <details className={styles.reviewForm}>
          <summary>Donner ou modifier mon avis</summary>
          <form onSubmit={submit}>
            <p>Vous pouvez publier un avis après réception de cet article.</p>
            <fieldset>
              <legend>Note sur 5</legend>
              <div className={styles.ratingChoices}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <label key={value}>
                    <input
                      aria-label={`${value} étoile${value === 1 ? '' : 's'}`}
                      type="radio"
                      name="review-rating"
                      required
                      checked={rating === value}
                      onChange={() => setRating(value)}
                    />
                    <Star
                      size={27}
                      fill={value <= rating ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                  </label>
                ))}
              </div>
            </fieldset>
            <div className={styles.field}>
              <label htmlFor="review-comment">Commentaire public (facultatif)</label>
              <textarea
                id="review-comment"
                value={comment}
                maxLength={1000}
                rows={3}
                onChange={(event) => setComment(event.target.value)}
              />
            </div>
            <button className="button button-dark" disabled={pending || !rating}>
              {pending ? 'Publication…' : 'Publier mon avis'}
            </button>
            {notice && <p role="status">{notice}</p>}
            {error && (
              <p role="alert" className={styles.orderError}>
                {error}
              </p>
            )}
          </form>
        </details>
      )}
    </section>
  );
}
