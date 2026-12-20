import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Scale } from 'lucide-react';
import http from '@core/api/http.js';
import { Card, EmptyState, ErrorState, Input, PageHeader, Skeleton, StarRating } from '@core/ui';
import RatingBars from '../components/RatingBars.jsx';
import { TYPE, TYPES } from '../constants.js';
import styles from './Phase2.module.css';

/** Compare two places or people from the same tab: average, review count, breakdown and the most helpful review. */
export default function Compare() {
  const [params, setParams] = useSearchParams();
  const type = TYPE[params.get('type')] ? params.get('type') : 'cafe';
  const a = params.get('a') || '';
  const b = params.get('b') || '';
  const [entities, setEntities] = useState([]);
  const [result, setResult] = useState(null);
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    http
      .get('/reviews/entities', { params: { type } })
      .then(({ data }) => alive && setEntities(data.entities || []))
      .catch(() => alive && setEntities([]));
    return () => {
      alive = false;
    };
  }, [type]);

  useEffect(() => {
    if (!a || !b || a === b) {
      setResult(null);
      setState('idle');
      return undefined;
    }
    let alive = true;
    setState('loading');
    http
      .get('/reviews/compare', { params: { ids: `${a},${b}` } })
      .then(({ data }) => {
        if (!alive) return;
        setResult(data.compare);
        setState('ready');
      })
      .catch((err) => {
        if (!alive) return;
        setError(err?.message || 'Could not compare these two.');
        setState('error');
      });
    return () => {
      alive = false;
    };
  }, [a, b]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const picker = (key, label, other) => (
    <Input as="select" label={label} value={params.get(key) || ''} onChange={(e) => update({ [key]: e.target.value })}>
      <option value="">Choose…</option>
      {entities
        .filter((e) => e.id !== other)
        .map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
    </Input>
  );

  return (
    <div className={styles.page}>
      <Link to={`/reviews?type=${type}`} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Review Hub
      </Link>
      <PageHeader title="Compare" subtitle="Put two places or people side by side before you decide." />

      <Card className={styles.filters}>
        <Input as="select" label="Category" value={type} onChange={(e) => update({ type: e.target.value, a: '', b: '' })}>
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Input>
        {picker('a', 'First', b)}
        {picker('b', 'Second', a)}
      </Card>

      <section aria-live="polite" aria-busy={state === 'loading'}>
        {state === 'idle' ? (
          <EmptyState icon={Scale} title="Pick two to compare" description={`Choose two ${TYPE[type].label.toLowerCase()} above.`} />
        ) : state === 'loading' ? (
          <Skeleton rows={3} />
        ) : state === 'error' ? (
          <ErrorState message={error} />
        ) : (
          <div className={styles.two}>
            {result.map(({ entity, distribution, topReview }) => (
              <Card key={entity.id} className={styles.card}>
                <h2 className={styles.name}>
                  <Link to={`/reviews/place/${entity.id}`}>{entity.name}</Link>
                </h2>
                {entity.department && <p className={styles.muted}>{entity.department}</p>}
                <div className={styles.big}>
                  <span className={styles.score}>{entity.avgRating ?? '–'}</span>
                  {entity.avgRating != null && (
                    <StarRating value={entity.avgRating} size={18} label={`Average ${entity.avgRating} out of 5`} />
                  )}
                  <span className={styles.muted}>
                    {entity.reviewCount} {entity.reviewCount === 1 ? 'review' : 'reviews'}
                  </span>
                </div>
                <RatingBars distribution={distribution} total={entity.reviewCount} />
                <h3 className={styles.h2}>Most helpful review</h3>
                {topReview ? (
                  <p className={styles.body}>
                    <strong>{topReview.title}</strong>: {topReview.body.length > 180 ? `${topReview.body.slice(0, 180)}…` : topReview.body}{' '}
                    <Link to={`/reviews/${topReview.id}`} className={styles.back}>
                      Read
                    </Link>
                  </p>
                ) : (
                  <p className={styles.muted}>No reviews yet.</p>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
