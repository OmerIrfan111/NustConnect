import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Mail, UserPen } from 'lucide-react';
import http from '@core/api/http.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  Loading,
  ReportButton,
  SampleDataBanner,
} from '@core/ui';
import { ALUMNI_FIELD, MENTORSHIP_STATUS } from '../constants.js';
import styles from './Phase2.module.css';

/** One alumnus: profile, and the mentorship request form or the status of my request. */
export default function AlumniDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ topic: '', message: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/reviews/alumni/${id}`);
      setData(body);
    } catch (err) {
      setError(err?.status === 404 ? 'This profile does not exist or was removed.' : err?.message || 'Could not load the profile.');
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (e) => {
    e.preventDefault();
    if (form.topic.trim().length < 3) return setErrors({ topic: 'What would you like help with? (3+ characters)' });
    setErrors({});
    setMessage('');
    setBusy(true);
    try {
      const { data: body } = await http.post(`/reviews/alumni/${id}/mentorship`, {
        topic: form.topic.trim(),
        message: form.message.trim(),
      });
      setData((d) => ({ ...d, myRequest: body.request }));
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not send the request.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!window.confirm('Withdraw your mentorship request?')) return;
    setBusy(true);
    setMessage('');
    try {
      const { data: body } = await http.patch(`/reviews/mentorship/${data.myRequest.id}`, { action: 'cancel' });
      setData((d) => ({ ...d, myRequest: body.request, profile: { ...d.profile, contact: undefined } }));
    } catch (err) {
      setMessage(err?.message || 'Could not withdraw the request.');
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <Link to="/alumni" className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to Alumni
    </Link>
  );
  if (error) {
    return (
      <div className={styles.page}>
        {back}
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return <Loading label="Loading profile" />;

  const { profile: p, isMe, myRequest } = data;
  const live = myRequest && ['requested', 'accepted'].includes(myRequest.status);
  const [variant, label] = myRequest ? MENTORSHIP_STATUS[myRequest.status] : [];

  return (
    <div className={`${styles.page} ${styles.narrow}`}>
      {back}
      {p.isSample && <SampleDataBanner>Sample data: a fictional alumni profile.</SampleDataBanner>}

      <Card className={styles.card}>
        <div className={styles.cardHead}>
          <Avatar name={p.name} size="lg" />
          <div>
            <h1 className={styles.title}>{p.name}</h1>
            <p className={styles.muted}>{p.headline}</p>
          </div>
        </div>
        <p className={styles.muted}>
          {[p.company, ALUMNI_FIELD[p.field], p.school, p.batch && `Batch ${p.batch}`, p.city].filter(Boolean).join(' · ')}
        </p>
        <p className={styles.tags}>
          {p.mentoring ? <Badge variant="available">Open to mentoring</Badge> : <Badge>Not mentoring now</Badge>}
          {p.verified && <Badge variant="verified">Verified</Badge>}
          {p.skills.map((s) => (
            <Badge key={s}>{s}</Badge>
          ))}
        </p>
        {p.bio && <p className={styles.body}>{p.bio}</p>}
        {p.contact && (
          <p className={styles.contact}>
            {p.contactPreference === 'email' ? (
              <a href={`mailto:${p.contact}`}>
                <Mail size={16} aria-hidden="true" /> {p.contact}
              </a>
            ) : (
              <a href={p.contact} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={16} aria-hidden="true" /> LinkedIn profile
              </a>
            )}
          </p>
        )}
      </Card>

      {message && (
        <p role="alert" className={styles.alert}>
          {message}
        </p>
      )}

      {isMe ? (
        <Card>
          <h2 className={styles.h2}>This is your profile</h2>
          <div className={styles.actions}>
            <Button to="/alumni/profile">
              <UserPen size={16} aria-hidden="true" /> Edit my profile
            </Button>
            <Button variant="outline" to="/alumni/requests">
              Mentorship requests
            </Button>
          </div>
        </Card>
      ) : live ? (
        <Card className={styles.highlight}>
          <h2 className={styles.h2}>
            Your request <Badge variant={variant}>{label}</Badge>
          </h2>
          <p className={styles.body}>“{myRequest.topic}”</p>
          <p className={styles.muted}>
            {myRequest.status === 'accepted'
              ? p.contactPreference === 'in-app'
                ? `${p.name} accepted. They will reach out through NUSTConnect notifications.`
                : `${p.name} accepted. Their contact details are shown above.`
              : `${p.name} has been notified. You will get a notification when they answer.`}
          </p>
          <div className={styles.actions}>
            <Button variant="outline" size="sm" onClick={cancel} loading={busy}>
              Withdraw request
            </Button>
          </div>
        </Card>
      ) : p.mentoring ? (
        <Card as="form" onSubmit={send} noValidate className={styles.form}>
          <h2 className={styles.h2}>Ask for mentorship</h2>
          {myRequest && (
            <p className={styles.muted}>
              Your last request was {label.toLowerCase()}. You can send a new one.
            </p>
          )}
          <Input
            label="What would you like help with?"
            placeholder="e.g. Preparing for backend interviews"
            maxLength={120}
            value={form.topic}
            error={errors.topic}
            onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
          />
          <Input
            as="textarea"
            rows={4}
            maxLength={1000}
            label="Message (optional)"
            placeholder="A little about you and what you are working on"
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          />
          <div className={styles.actions}>
            <Button type="submit" loading={busy}>
              Send request
            </Button>
          </div>
        </Card>
      ) : (
        <Card>
          <p className={styles.muted}>{p.name} is not taking mentees right now.</p>
        </Card>
      )}

      {!isMe && <ReportButton targetType="alumni" targetId={p.id} label="Report" />}
    </div>
  );
}
