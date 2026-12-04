import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, Input, PageHeader, StarRating } from '@core/ui';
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

/** Share Your Experience (prototype screen `write`). */
export default function WriteReview() {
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

  useEffect(() => {
    let active = true;
    http
      .get('/reviews/entities', { params: { type } })
      .then(({ data }) => active && setEntities(data.entities || []))
      .catch(() => active && setEntities([]));
    return () => {
      active = false;
    };
  }, [type]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { data } = await http.post('/reviews/reviews', {
        ...form,
        title: form.title.trim(),
        body: form.body.trim(),
      });
      navigate('/reviews/confirmation', { state: { review: data.review } });
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not submit the review.');
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <Link to={`/reviews?type=${type}`} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Review Hub
      </Link>
      <PageHeader title="Share Your Experience" subtitle="Help other students with an honest review." />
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
            error={errors.entityId}
            onChange={(e) => set('entityId', e.target.value)}
          >
            <option value="">Choose…</option>
            {entities.map((en) => (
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
            Submit Review
          </Button>
          <Button to={`/reviews?type=${type}`} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
