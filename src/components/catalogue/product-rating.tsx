import { Star } from 'lucide-react';
import type { ReviewSummary } from '@/lib/catalogue';
import styles from './catalogue.module.css';

function formatRating(rating: number) {
  return rating.toLocaleString('fr-SN', { maximumFractionDigits: 1 });
}

export function ReviewStars({ rating, size = 16 }: { rating: number | null; size?: number }) {
  return (
    <span
      className={styles.reviewStars}
      role={rating === null ? undefined : 'img'}
      aria-label={rating === null ? undefined : `${formatRating(rating)} sur 5`}
      aria-hidden={rating === null ? true : undefined}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const unfilledPercentage = Math.max(0, Math.min(1, star - (rating ?? 0))) * 100;
        return (
          <span key={star} className={styles.reviewStar} aria-hidden="true">
            <Star size={size} />
            <Star
              className={styles.reviewStarFill}
              size={size}
              fill="currentColor"
              style={{ clipPath: `inset(0 ${unfilledPercentage}% 0 0)` }}
            />
          </span>
        );
      })}
    </span>
  );
}

export function ProductRating({
  summary,
  descriptionId,
}: {
  summary?: ReviewSummary;
  descriptionId?: string;
}) {
  const rating = summary?.average ?? null;
  return (
    <span className={styles.ratingPreview}>
      <span aria-hidden="true">
        <ReviewStars rating={rating} size={14} />
      </span>
      <span className={styles.ratingValue} id={descriptionId}>
        {rating !== null && <strong>{formatRating(rating)}/5</strong>}
        <span>
          {summary ? (summary.total ? `${summary.total} avis` : 'Aucun avis') : 'Avis clients'}
        </span>
      </span>
    </span>
  );
}
