import { Link } from 'react-router-dom';
import { ThumbsUp, UserRound } from 'lucide-react';
import { Avatar, Button, StarRating } from '@core/ui';
import { formatDate } from '../constants.js';
import styles from './ReviewCard.module.css';

/** One review in the WF-05 list: reviewer, stars, title, excerpt, "date · place", View Review. */
export default function ReviewCard({ review }) {
  const { author, entity } = review;
  return (
    <article className={styles.card} aria-labelledby={`review-${review.id}`}>
      <header className={styles.head}>
        {author.anonymous ? (
          <span className={styles.anon} aria-hidden="true">
            <UserRound size={20} />
          </span>
        ) : (
          <Avatar name={author.name} size="sm" />
        )}
        <p className={styles.author}>
          {author.name}
          {review.mine && <span className={styles.mine}> (you)</span>}
        </p>
        <StarRating value={review.rating} size={18} label={`Rated ${review.rating} out of 5`} />
      </header>
      <h3 id={`review-${review.id}`} className={styles.title}>
        {review.title}
      </h3>
      <p className={styles.body}>{review.body}</p>
      <footer className={styles.foot}>
        <p className={styles.meta}>
          <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time> ·{' '}
          <Link to={`/reviews/place/${entity.id}`} className={styles.place}>
            {entity.name}
          </Link>
          {review.helpfulCount > 0 && (
            <span className={styles.helpful}>
              {' '}
              · <ThumbsUp size={13} aria-label="helpful votes" /> {review.helpfulCount}
            </span>
          )}
        </p>
        <Button variant="outline" size="sm" to={`/reviews/${review.id}`} aria-label={`View review: ${review.title}`}>
          View Review
        </Button>
      </footer>
    </article>
  );
}
