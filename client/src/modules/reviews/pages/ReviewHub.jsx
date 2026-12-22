import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquareText, PenLine } from 'lucide-react';
import http from '@core/api/http.js';
import {
  Button,
  Chips,
  EmptyState,
  ErrorState,
  FilterPanel,
  Input,
  PageHeader,
  SampleDataBanner,
  Skeleton,
  StarRating,
} from '@core/ui';
import ReviewCard from '../components/ReviewCard.jsx';
import { DEPARTMENTS, RATINGS, TYPE, TYPES } from '../constants.js';
import styles from './ReviewHub.module.css';

/** Campus Review Hub (WF-05): type tabs, filter bar, review list and "Popular on campus". State lives in the URL. */
export default function ReviewHub() {
  const [params, setParams] = useSearchParams();
  const type = TYPE[params.get('type')] ? params.get('type') : 'teacher';
  const [q, setQ] = useState(params.get('q') || '');
  const [reviews, setReviews] = useState([]);
  const [total, setTotal] = useState(0);
  const [entities, setEntities] = useState([]);
  const [popular, setPopular] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const query = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const p = new URLSearchParams(query);
    const api = { type };
    for (const k of ['entityId', 'minRating', 'department', 'q']) if (p.get(k)) api[k] = p.get(k);
    try {
      const { data } = await http.get('/reviews/reviews', { params: api });
      setReviews(data.reviews || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err?.message || 'Could not load reviews.');
    } finally {
      setLoading(false);
    }
  }, [query, type]);

  useEffect(() => {
    load();
  }, [load]);

  // The Category select lists the places / people of the current tab; Popular follows the tab too.
  useEffect(() => {
    let active = true;
    http
      .get('/reviews/entities', { params: { type } })
      .then(({ data }) => active && setEntities(data.entities || []))
      .catch(() => active && setEntities([]));
    http
      .get('/reviews/popular', { params: { type, limit: 4 } })
      .then(({ data }) => active && setPopular(data.popular || []))
      .catch(() => active && setPopular([]));
    return () => {
      active = false;
    };
  }, [type]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const switchTab = (value) => {
    setQ('');
    setParams(new URLSearchParams({ type: value }), { replace: true });
  };

  const filtered = ['entityId', 'minRating', 'department', 'q'].some((k) => params.get(k));
  const tab = TYPE[type];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Campus Review Hub"
        subtitle="Make informed decisions through honest student experiences."
        actions={
          <>
            <Button variant="outline" to={`/reviews/compare?type=${type}`}>
              Compare
            </Button>
            <Button
              to={`/reviews/new?type=${type}${params.get('entityId') ? `&entityId=${params.get('entityId')}` : ''}`}
            >
              <PenLine size={16} aria-hidden="true" /> Write a Review
            </Button>
          </>
        }
      />

      <Chips label="Review category" items={TYPES} value={type} onChange={switchTab} />

      <FilterPanel
        title="Filter reviews"
        layout="row"
        active={['q', 'entityId', 'minRating', 'department'].filter((k) => params.get(k)).length}
      >
        <Input
          label="Search"
          type="search"
          placeholder="Search reviews…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => update({ q: q.trim() })}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), update({ q: q.trim() }))}
        />
        <Input
          as="select"
          label="Category"
          value={params.get('entityId') || ''}
          onChange={(e) => update({ entityId: e.target.value })}
        >
          <option value="">All {tab.label.toLowerCase()}</option>
          {entities.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </Input>
        <Input
          as="select"
          label="Rating"
          value={params.get('minRating') || ''}
          onChange={(e) => update({ minRating: e.target.value })}
        >
          {RATINGS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Input>
        <Input
          as="select"
          label="Department"
          value={params.get('department') || ''}
          onChange={(e) => update({ department: e.target.value })}
        >
          <option value="">Any department</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Input>
      </FilterPanel>

      <div className={styles.layout}>
        <section className={styles.list} aria-labelledby="rv-count" aria-busy={loading}>
          <h2 id="rv-count" className="nc-sr-only" aria-live="polite">
            {loading ? 'Loading reviews' : `${total} ${total === 1 ? 'review' : 'reviews'}`}
          </h2>
          {!loading && reviews.some((r) => r.isSample) && (
            <SampleDataBanner>
              Sample data: seeded reviews and teacher profiles are examples, not real reviews.
            </SampleDataBanner>
          )}
          {loading ? (
            <Skeleton rows={3} />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : reviews.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              title={filtered ? 'No reviews match these filters' : `No ${tab.label.toLowerCase()} reviewed yet`}
              description={
                filtered ? 'Try a lower rating or another department.' : 'Be the first to share your experience.'
              }
              action={
                filtered ? (
                  <Button variant="outline" onClick={() => switchTab(type)}>
                    Clear filters
                  </Button>
                ) : (
                  <Button to={`/reviews/new?type=${type}`}>Write a Review</Button>
                )
              }
            />
          ) : (
            <ul className={styles.items}>
              {reviews.map((r) => (
                <li key={r.id}>
                  <ReviewCard review={r} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className={styles.popular} aria-labelledby="rv-popular">
          <h2 id="rv-popular" className={styles.popularTitle}>
            Popular on campus
          </h2>
          {popular.length === 0 ? (
            <p className={styles.muted}>No ratings yet.</p>
          ) : (
            <ul className={styles.popularList}>
              {popular.map((p, i) => (
                <li key={p.id}>
                  <Link to={`/reviews/place/${p.id}`} className={styles.popularItem}>
                    <span className={`${styles.rank} ${styles[`tone${i % 3}`]}`} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className={styles.popularText}>
                      <strong>{p.name}</strong>
                      <span className={styles.muted}>
                        <StarRating value={p.avgRating} size={13} label={`Average ${p.avgRating} out of 5`} />{' '}
                        {p.avgRating} · {p.reviewCount} {p.reviewCount === 1 ? 'review' : 'reviews'}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
