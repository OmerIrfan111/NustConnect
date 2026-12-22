import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader } from '@core/ui';
import { ALUMNI_FIELDS, DEPARTMENTS, MENTOR_CONTACTS } from '../constants.js';
import styles from './Phase2.module.css';

const EMPTY = {
  headline: '',
  company: '',
  field: 'software',
  school: '',
  batch: '',
  city: '',
  skills: '',
  bio: '',
  mentoring: true,
  contactPreference: 'in-app',
  contactValue: '',
};

export function validate(f) {
  const e = {};
  if (f.headline.trim().length < 3) e.headline = 'Add a headline, e.g. "Software Engineer at Careem"';
  if (f.batch && !/^(19|20)\d{2}$/.test(f.batch.trim())) e.batch = 'Batch is a year, e.g. 2019';
  if (f.contactPreference === 'email' && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(f.contactValue.trim()))
    e.contactValue = 'Enter a valid email address';
  if (
    f.contactPreference === 'linkedin' &&
    !/^https:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+\/?$/.test(f.contactValue.trim())
  )
    e.contactValue = 'Enter your LinkedIn profile link (https://www.linkedin.com/in/…)';
  return e;
}

/** My alumni profile (alumni only): join, edit or leave the directory. */
export default function AlumniProfileForm() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [existing, setExisting] = useState(null);
  const [state, setState] = useState('loading');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    http
      .get('/reviews/alumni/me')
      .then(({ data }) => {
        if (!data.canCreate && !data.profile) return setState('forbidden');
        if (data.profile) {
          const p = data.profile;
          setExisting(p);
          setForm({
            headline: p.headline,
            company: p.company,
            field: p.field,
            school: p.school,
            batch: p.batch,
            city: p.city,
            skills: p.skills.join(', '),
            bio: p.bio,
            mentoring: p.mentoring,
            contactPreference: p.contactPreference,
            contactValue: p.contact || '',
          });
        }
        setState('ready');
      })
      .catch(() => setState('error'));
  }, []);

  const field = (key) => ({
    value: form[key],
    error: errors[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { data } = await http.put('/reviews/alumni/me', form);
      navigate(`/alumni/${data.profile.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not save your profile.');
      setBusy(false);
    }
  };

  const leave = async () => {
    if (!window.confirm('Leave the alumni directory? Pending mentorship requests will be declined.')) return;
    setBusy(true);
    try {
      await http.delete('/reviews/alumni/me');
      navigate('/alumni', { replace: true });
    } catch (err) {
      setMessage(err?.message || 'Could not remove your profile.');
      setBusy(false);
    }
  };

  if (state === 'loading') return <Loading label="Loading your profile" />;
  if (state !== 'ready') {
    return (
      <div className={styles.page}>
        <PageHeader title="My alumni profile" />
        <ErrorState
          message={
            state === 'forbidden' ? 'Only alumni accounts can join the directory.' : 'Could not load your profile.'
          }
        />
      </div>
    );
  }

  return (
    <div className={`${styles.page} ${styles.narrow}`}>
      <Link to="/alumni" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Alumni
      </Link>
      <PageHeader
        title={existing ? 'Edit my alumni profile' : 'Join the alumni directory'}
        subtitle="Students see this profile. Your contact details are shared only with mentees you accept."
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}
        <Input label="Headline" placeholder="e.g. Software Engineer at Careem" maxLength={120} {...field('headline')} />
        <div className={styles.row}>
          <Input label="Company (optional)" maxLength={80} {...field('company')} />
          <Input as="select" label="Field" {...field('field')}>
            {ALUMNI_FIELDS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </Input>
        </div>
        <div className={styles.row}>
          <Input as="select" label="School (optional)" {...field('school')}>
            <option value="">Not specified</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Input>
          <Input
            label="Batch (optional)"
            placeholder="e.g. 2019"
            inputMode="numeric"
            maxLength={4}
            {...field('batch')}
          />
        </div>
        <div className={styles.row}>
          <Input label="City (optional)" maxLength={60} {...field('city')} />
          <Input
            label="Skills (optional)"
            placeholder="e.g. react, system design"
            hint="Comma separated, up to 10"
            {...field('skills')}
          />
        </div>
        <Input as="textarea" rows={4} maxLength={1000} label="About you (optional)" {...field('bio')} />
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={form.mentoring}
            onChange={(e) => setForm((f) => ({ ...f, mentoring: e.target.checked }))}
          />
          I am open to mentorship requests
        </label>
        <div className={styles.row}>
          <Input as="select" label="How mentees reach you" {...field('contactPreference')}>
            {MENTOR_CONTACTS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Input>
          {form.contactPreference !== 'in-app' && (
            <Input
              label={form.contactPreference === 'email' ? 'Email address' : 'LinkedIn profile link'}
              type={form.contactPreference === 'email' ? 'email' : 'url'}
              hint="Shown only to students whose request you accept"
              {...field('contactValue')}
            />
          )}
        </div>
        <div className={styles.actions}>
          <Button type="submit" loading={busy}>
            {existing ? 'Save profile' : 'Join the directory'}
          </Button>
          <Button to="/alumni" variant="outline">
            Cancel
          </Button>
          {existing && (
            <Button variant="outline" onClick={leave} disabled={busy}>
              Leave the directory
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
