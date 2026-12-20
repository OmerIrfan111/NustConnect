import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, PenLine, Pencil, ThumbsUp, Trash2 } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, ErrorState, Loading, ReportButton, SampleDataBanner, StarRating } from '@core/ui';
import { TYPE, formatDate } from '../constants.js';
import styles from './ReviewDetail.module.css';

/** View Review: the full review and the place's overall rating. */
export default function ReviewDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/reviews/reviews/${id}`);
      setData(body);
    } catch (err) {
      setError(
        err?.status === 404
          ? 'This review does not exist or was removed.'
          : err?.message || 'Could not load the review.',
      );
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleHelpful = async () => {
    const voted = data.review.votedHelpful;
    setBusy('helpful');
    setActionError('');
    try {
      const { data: body } = voted
        ? await http.delete(`/reviews/reviews/${id}/helpful`)
        : await http.post(`/reviews/reviews/${id}/helpful`);
      setData((d) => ({ ...d, review: { ...d.review, ...body } }));
    } catch (err) {
      setActionError(err?.message || 'Could not save your vote.');
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    if (!window.confirm('Delete your review? This cannot be undone.')) return;
    setBusy('delete');
    setActionError('');
    try {
      await http.delete(`/reviews/reviews/${id}`);
      navigate(`/reviews/place/${data.review.entity.id}`, { replace: true });
    } catch (err) {
      setActionError(err?.message || 'Could not delete the review.');
      setBusy('');
    }
  };

  const back = (type) => (
    <Link to={type ? `/reviews?type=${type}` : '/reviews'} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to Review Hub
    </Link>
  );

  if (error) {
    return (
      <div className={styles.page}>
        {back()}
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return <Loading label="Loading review" />;

  const { review, entityStats } = data;
  const { entity } = review;
  return (
    <div className={styles.page}>
      {back(entity.type)}
      {review.isSample && (
        <SampleDataBanner>Sample review: example content, not a real student review.</SampleDataBanner>
      )}

      <Card className={styles.place}>
        <div>
          <p className={styles.kind}>{TYPE[entity.type]?.singular}</p>
          <h2 className={styles.placeName}>{entity.name}</h2>
          {entity.department && <p className={styles.muted}>{entity.department}</p>}
        </div>
        <div className={styles.overall}>
          {entityStats.avgRating != null && (
            <>
              <StarRating value={entityStats.avgRating} size={18} label={`Average ${entityStats.avgRating} out of 5`} />
              <p className={styles.muted}>
                {entityStats.avgRating} average · {entityStats.reviewCount}{' '}
                {entityStats.reviewCount === 1 ? 'review' : 'reviews'}
              </p>
            </>
          )}
          <Button variant="outline" size="sm" to={`/reviews/place/${entity.id}`}>
            All reviews of this {TYPE[entity.type]?.singular.toLowerCase()}
          </Button>
        </div>
      </Card>

      <Card as="article" aria-labelledby="review-title">
        <div className={styles.head}>
          <p className={styles.author}>
            {review.author.name} {review.mine && <Badge variant="neutral">Your review</Badge>}
          </p>
          <StarRating value={review.rating} size={22} label={`Rated ${review.rating} out of 5`} />
        </div>
        <h1 id="review-title" className={styles.title}>
          {review.title}
        </h1>
        <p className={styles.meta}>
          <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
          {review.edited && ' · edited'}
        </p>
        <p className={styles.body}>{review.body}</p>
        <p className={styles.helpful}>
          {review.mine ? (
            <span className={styles.muted}>
              <ThumbsUp size={16} aria-hidden="true" /> {review.helpfulCount || 0}{' '}
              {review.helpfulCount === 1 ? 'student found' : 'students found'} this helpful
            </span>
          ) : (
            <Button
              size="sm"
              variant={review.votedHelpful ? 'secondary' : 'outline'}
              aria-pressed={Boolean(review.votedHelpful)}
              loading={busy === 'helpful'}
              onClick={toggleHelpful}
            >
              <ThumbsUp size={14} aria-hidden="true" /> Helpful ({review.helpfulCount || 0})
            </Button>
          )}
        </p>
      </Card>

      {actionError && (
        <p role="alert" className={styles.alert}>
          {actionError}
        </p>
      )}

      <div className={styles.actions}>
        {review.mine ? (
          <>
            <Button to={`/reviews/${review.id}/edit`}>
              <Pencil size={16} aria-hidden="true" /> Edit review
            </Button>
            <Button variant="outline" onClick={remove} loading={busy === 'delete'}>
              <Trash2 size={16} aria-hidden="true" /> Delete
            </Button>
          </>
        ) : (
          <Button to={`/reviews/new?type=${entity.type}&entityId=${entity.id}`}>
            <PenLine size={16} aria-hidden="true" /> Write a review
          </Button>
        )}
        {!review.mine && <ReportButton targetType="review" targetId={review.id} label="Report this review" />}
      </div>
    </div>
  );
}
