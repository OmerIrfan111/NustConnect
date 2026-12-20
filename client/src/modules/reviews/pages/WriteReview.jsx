import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader, StarRating } from '@core/ui';
import { TYPE, TYPES } from '../constants.js';
import styles from './WriteReview.module.css';

/** Client-side checks mirror the server (which always re-validates). */
export function validate(form) {
  const e = {};
  if (!form.entityId) e.entityId = 'Choose what you are reviewing';
  if (!form.rating) e.rating = 'Give a rating from 1 to 5 stars';
  if (form.title.trim().length < 3) e.title = 'Add a short title (at least 3 characters)';
  if (form.body.trim().length < 20) e.body = 'Share a little more (at least 20 characters)';
  return e;
}

/** Share Your Experience (prototype screen `write`), and Edit review at /reviews/:id/edit (author only). */
export default function WriteReview() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [type, setType] = useState(TYPE[params.get('type')] ? params.get('type') : 'teacher');
  const [entities, setEntities] = useState([]);
  const [form, setForm] = useState({
    entityId: params.get('entityId') || '',
    rating: 0,
    title: '',
    body: '',
    anonymous: true,
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState(editing ? 'loading' : 'ready');
  const [editEntity, setEditEntity] = useState(null);

  useEffect(() => {
    if (!editing) return undefined;
    let active = true;
    http
      .get(`/reviews/reviews/${id}`)
      .then(({ data }) => {
        if (!active) return;
        const r = data.review;
        if (!r.mine) return setLoadState('forbidden');
        setType(r.entity.type);
        setEditEntity(r.entity);
        setForm({ entityId: r.entity.id, rating: r.rating, title: r.title, body: r.body, anonymous: r.author.anonymous });
        setLoadState('ready');
      })
      .catch(() => active && setLoadState('error'));
    return () => {
      active = false;
    };
  }, [editing, id]);

  useEffect(() => {
    if (editing) return undefined;
    let active = true;
    http
      .get('/reviews/entities', { params: { type } })
      .then(({ data }) => active && setEntities(data.entities || []))
      .catch(() => active && setEntities([]));
    return () => {
      active = false;
    };
  }, [type, editing]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = { ...form, title: form.title.trim(), body: form.body.trim() };
      if (editing) {
        const { rating, title, body: text, anonymous } = body;
        await http.patch(`/reviews/reviews/${id}`, { rating, title, body: text, anonymous });
        navigate(`/reviews/${id}`);
        return;
      }
      const { data } = await http.post('/reviews/reviews', body);
      navigate('/reviews/confirmation', { state: { review: data.review } });
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not submit the review.');
      setBusy(false);
    }
  };

  if (loadState === 'loading') return <Loading label="Loading review" />;
  if (loadState !== 'ready') {
    return (
      <div className={styles.page}>
        <ErrorState message={loadState === 'forbidden' ? 'You can only edit your own review.' : 'Could not load the review.'} />
      </div>
    );
  }
  const backTo = editing ? `/reviews/${id}` : `/reviews?type=${type}`;
  const options = editing && editEntity ? [editEntity] : entities;

  return (
    <div className={styles.page}>
      <Link to={backTo} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> {editing ? 'Back to your review' : 'Back to Review Hub'}
      </Link>
      <PageHeader
        title={editing ? 'Edit your review' : 'Share Your Experience'}
        subtitle={editing ? 'The place stays the same; update your rating and words.' : 'Help other students with an honest review.'}
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}
        <div className={styles.row}>
          <Input
            as="select"
            label="Category"
            value={type}
            disabled={editing}
            onChange={(e) => {
              setType(e.target.value);
              set('entityId', '');
            }}
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.singular}
              </option>
            ))}
          </Input>
          <Input
            as="select"
            label={`Which ${TYPE[type].singular.toLowerCase()}?`}
            value={form.entityId}
            disabled={editing}
            error={errors.entityId}
            onChange={(e) => set('entityId', e.target.value)}
          >
            <option value="">Choose…</option>
            {options.map((en) => (
              <option key={en.id} value={en.id}>
                {en.name}
              </option>
            ))}
          </Input>
        </div>

        <div className={styles.rating} role="group" aria-labelledby="rating-label">
          <p id="rating-label" className={styles.label}>
            Rating
          </p>
          <StarRating value={form.rating} size={30} onChange={(v) => set('rating', v)} label="Your rating" />
          {errors.rating && (
            <p role="alert" className={styles.fieldError}>
              {errors.rating}
            </p>
          )}
        </div>

        <Input
          label="Review title"
          placeholder="e.g. Helpful and approachable"
          maxLength={100}
          value={form.title}
          error={errors.title}
          onChange={(e) => set('title', e.target.value)}
        />
        <Input
          as="textarea"
          rows={5}
          maxLength={2000}
          label="Description"
          placeholder="Share your experience in a few sentences…"
          value={form.body}
          error={errors.body}
          hint={`${form.body.trim().length} / 2000`}
          onChange={(e) => set('body', e.target.value)}
        />

        <label className={styles.check}>
          <input type="checkbox" checked={form.anonymous} onChange={(e) => set('anonymous', e.target.checked)} />
          Post anonymously
        </label>
        <p className={styles.privacy}>
          <ShieldCheck size={16} aria-hidden="true" />
          {form.anonymous
            ? 'Privacy: other students see "Anonymous Student", never your name or account.'
            : 'Privacy: your name will be shown with this review.'}{' '}
          Please do not share personal or sensitive information about anyone.
        </p>

        <div className={styles.actions}>
          <Button type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Submit Review'}
          </Button>
          <Button to={backTo} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
