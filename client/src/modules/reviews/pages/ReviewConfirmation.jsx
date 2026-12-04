import { Navigate, useLocation } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Button, Card, StarRating } from '@core/ui';
import styles from './ReviewConfirmation.module.css';

/** Review Confirmation (prototype screen `reviewok`). Only reachable right after submitting a review. */
export default function ReviewConfirmation() {
  const { state } = useLocation();
  const review = state?.review;
  if (!review) return <Navigate to="/reviews" replace />;

  return (
    <Card className={styles.card} padding="lg">
      <span className={styles.ok} aria-hidden="true">
        <Check size={36} strokeWidth={3} />
      </span>
      <h1 className={styles.title}>Thank You for Your Feedback!</h1>
      <p className={styles.text}>
        Your review of <strong>{review.entity.name}</strong> has been published
        {review.author.anonymous ? ' anonymously' : ''}.
      </p>
      <StarRating value={review.rating} size={24} label={`You rated it ${review.rating} out of 5`} />
      <div className={styles.actions}>
        <Button to={`/reviews?type=${review.entity.type}`}>Back to Review Hub</Button>
        <Button to="/dashboard" variant="outline">
          Return to Dashboard
        </Button>
      </div>
    </Card>
  );
}
