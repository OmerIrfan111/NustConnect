import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare, PenLine, Scale } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, EmptyState, ErrorState, Input, Loading, SampleDataBanner, Skeleton, StarRating } from '@core/ui';
import ReviewCard from '../components/ReviewCard.jsx';
import RatingBars from '../components/RatingBars.jsx';
import { TYPE } from '../constants.js';
import styles from './Phase2.module.css';

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'helpful', label: 'Most helpful' },
  { value: 'highest', label: 'Highest rated' },
  { value: 'lowest', label: 'Lowest rated' },
];

/** A place or person: overall rating, star breakdown, and every review of it (sortable). */
export default function EntityPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('newest');
  const [reviews, setReviews] = useState([]);
  const [listState, setListState] = useState('loading');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/reviews/entities/${id}`);
      setData(body);
    } catch (err) {
      setError(
        err?.status === 404 ? 'This place or person does not exist.' : err?.message || 'Could not load the page.',
      );
    }
  }, [id]);

  const loadReviews = useCallback(async () => {
    setListState('loading');
    try {
      const { data: body } = await http.get('/reviews/reviews', { params: { entityId: id, sort, limit: 50 } });
      setReviews(body.reviews || []);
      setListState('ready');
    } catch {
      setListState('error');
    }
  }, [id, sort]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  if (error) {
    return (
      <div className={styles.page}>
        <Link to="/reviews" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Review Hub
        </Link>
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return <Loading label="Loading" />;

  const { entity, distribution, myReviewId } = data;
  const kind = TYPE[entity.type];

  return (
    <div className={styles.page}>
      <Link to={`/reviews?type=${entity.type}`} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to {kind?.label || 'Review Hub'}
      </Link>
      {entity.isSample && (
        <SampleDataBanner>Sample data: a demo {kind?.singular.toLowerCase()} with example reviews.</SampleDataBanner>
      )}

      <header className={styles.toolbar}>
        <div>
          <p className={styles.kind}>{kind?.singular}</p>
          <h1 className={styles.title}>{entity.name}</h1>
          {(entity.department || entity.description) && (
            <p className={styles.muted}>{[entity.department, entity.description].filter(Boolean).join(' · ')}</p>
          )}
        </div>
        <div className={styles.actions}>
          <Button variant="outline" to={`/reviews/compare?type=${entity.type}&a=${entity.id}`}>
            <Scale size={16} aria-hidden="true" /> Compare
          </Button>
          {myReviewId ? (
            <Button to={`/reviews/${myReviewId}`}>View your review</Button>
          ) : (
            <Button to={`/reviews/new?type=${entity.type}&entityId=${entity.id}`}>
              <PenLine size={16} aria-hidden="true" /> Write a review
            </Button>
          )}
        </div>
      </header>

      <Card className={styles.summary}>
        <div className={styles.big}>
          <span className={styles.score}>{entity.avgRating ?? '–'}</span>
          {entity.avgRating != null && (
            <StarRating value={entity.avgRating} size={20} label={`Average ${entity.avgRating} out of 5`} />
          )}
          <span className={styles.muted}>
            {entity.reviewCount} {entity.reviewCount === 1 ? 'review' : 'reviews'}
          </span>
        </div>
        <RatingBars distribution={distribution} total={entity.reviewCount} />
      </Card>

      <section className={styles.stack} aria-labelledby="entity-reviews" aria-busy={listState === 'loading'}>
        <div className={styles.toolbar}>
          <h2 id="entity-reviews" className={styles.h2}>
            Reviews
          </h2>
          <Input as="select" label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Input>
        </div>
        {listState === 'loading' ? (
          <Skeleton rows={3} />
        ) : listState === 'error' ? (
          <ErrorState message="Could not load the reviews." onRetry={loadReviews} />
        ) : reviews.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No reviews yet"
            description={`Be the first to review ${entity.name}.`}
            action={<Button to={`/reviews/new?type=${entity.type}&entityId=${entity.id}`}>Write a review</Button>}
          />
        ) : (
          <ul className={styles.list}>
            {reviews.map((r) => (
              <li key={r.id}>
                <ReviewCard review={r} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
