import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader } from '@core/ui';
import { OPPORTUNITY_TYPES, toDateInputValue } from '../constants.js';
import styles from './PostOpportunity.module.css';

const EMPTY = {
  type: '',
  title: '',
  organization: '',
  location: '',
  deadline: '',
  applyLink: '',
  description: '',
};

function isValidApplyLink(raw) {
  if (!raw || raw.length > 400) return false;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(raw)) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Client-side checks mirror server validation in server/src/modules/reviews/validation.js. */
export function validate(form, { editing = false, now = Date.now() } = {}) {
  const e = {};
  if (!form.type) e.type = 'Choose internship, job or referral';
  if (form.title.trim().length < 3) e.title = 'Give the opportunity a title (at least 3 characters)';
  if (form.organization.trim().length < 2) e.organization = 'Enter the company, lab or organization name';
  if (form.location.trim().length < 2) e.location = 'Enter a location (for example Islamabad or Remote)';
  if (form.description.trim().length < 15) {
    e.description = 'Describe the role and requirements (at least 15 characters)';
  }
  if (!isValidApplyLink(form.applyLink.trim())) {
    e.applyLink = 'Enter a valid https:// URL or mailto: email link';
  }
  const due = form.deadline ? new Date(`${form.deadline}T23:59:59+05:00`) : null;
  if (!due || Number.isNaN(due.getTime())) {
    e.deadline = 'Choose a valid application deadline';
  } else if (!editing && due.getTime() <= now) {
    e.deadline = 'Deadline must be in the future';
  }
  return e;
}

/** Post an opportunity (`/opportunities/new`) or edit one (`/opportunities/:id/edit`). */
export default function PostOpportunity() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) return;
    let live = true;
    http
      .get(`/reviews/opportunities/${id}`)
      .then(({ data }) => {
        if (!live) return;
        if (!data.canManage) {
          setLoadError('Only the poster or staff can edit this opportunity.');
          return;
        }
        const opp = data.opportunity;
        setForm({
          type: opp.type,
          title: opp.title,
          organization: opp.organization,
          location: opp.location,
          deadline: toDateInputValue(opp.deadline),
          applyLink: opp.applyLink,
          description: opp.description,
        });
      })
      .catch((err) => live && setLoadError(err?.message || 'Could not load the opportunity.'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id]);

  const field = (key) => ({
    value: form[key],
    error: errors[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form, { editing: Boolean(id) });
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;

    setBusy(true);
    const body = {
      type: form.type,
      title: form.title.trim(),
      organization: form.organization.trim(),
      location: form.location.trim(),
      deadline: form.deadline,
      applyLink: form.applyLink.trim(),
      description: form.description.trim(),
    };

    try {
      const { data } = id
        ? await http.patch(`/reviews/opportunities/${id}`, body)
        : await http.post('/reviews/opportunities', body);
      navigate(`/opportunities/${data.opportunity.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not save the opportunity.');
      setBusy(false);
    }
  };

  const back = (
    <Link to={id ? `/opportunities/${id}` : '/opportunities'} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back
    </Link>
  );

  if (loading) return <Loading label="Loading opportunity" />;
  if (loadError) {
    return (
      <div className={styles.page}>
        {back}
        <ErrorState message={loadError} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {back}
      <PageHeader
        title={id ? 'Edit opportunity' : 'Post an opportunity'}
        subtitle="Share internships, graduate jobs or employee referrals with verified NUST students and alumni."
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}

        <Input as="select" label="Opportunity type" {...field('type')}>
          <option value="">Choose…</option>
          {OPPORTUNITY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.single}: {t.hint}
            </option>
          ))}
        </Input>

        <Input
          label="Role title"
          maxLength={120}
          placeholder="e.g. Software Engineering Summer Intern"
          {...field('title')}
        />

        <div className={styles.row}>
          <Input
            label="Organization"
            maxLength={120}
            placeholder="e.g. Systems Limited"
            {...field('organization')}
          />
          <Input
            label="Location"
            maxLength={120}
            placeholder="e.g. Islamabad · Hybrid or Remote"
            {...field('location')}
          />
        </div>

        <div className={styles.row}>
          <Input type="date" label="Application deadline" {...field('deadline')} />
          <Input
            label="Application link or email"
            maxLength={400}
            placeholder="https://company.com/careers or mailto:hr@company.com"
            {...field('applyLink')}
          />
        </div>

        <Input
          as="textarea"
          rows={5}
          maxLength={2500}
          label="Description"
          placeholder="Responsibilities, required skills, batch eligibility and how to apply…"
          {...field('description')}
        />

        <div className={styles.actions}>
          <Button type="submit" loading={busy}>
            {id ? 'Save changes' : 'Publish opportunity'}
          </Button>
          <Button to={id ? `/opportunities/${id}` : '/opportunities'} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
