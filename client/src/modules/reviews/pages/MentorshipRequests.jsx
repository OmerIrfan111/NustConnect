import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Inbox } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, Tabs } from '@core/ui';
import { MENTORSHIP_STATUS, formatDate } from '../constants.js';
import styles from './Phase2.module.css';

/** Mentorship requests: received (as a mentor: accept / decline) and sent (as a student: withdraw). */
export default function MentorshipRequests() {
  const [data, setData] = useState({ received: [], sent: [] });
  const [tab, setTab] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: body } = await http.get('/reviews/mentorship');
      setData(body);
      setTab((t) => t || (body.received.length ? 'received' : 'sent'));
    } catch (err) {
      setError(err?.message || 'Could not load your requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (id, action, list) => {
    if (action === 'cancel' && !window.confirm('Withdraw this request?')) return;
    setBusyId(id + action);
    setActionError('');
    try {
      const { data: body } = await http.patch(`/reviews/mentorship/${id}`, { action });
      setData((d) => ({ ...d, [list]: d[list].map((r) => (r.id === id ? body.request : r)) }));
    } catch (err) {
      setActionError(err?.message || 'Could not update the request.');
    } finally {
      setBusyId('');
    }
  };

  const current = tab || 'sent';
  const rows = data[current] || [];
  const pending = data.received.filter((r) => r.status === 'requested').length;

  return (
    <div className={`${styles.page} ${styles.narrow}`}>
      <Link to="/alumni" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Alumni
      </Link>
      <PageHeader title="Mentorship requests" subtitle="Requests you sent to alumni, and requests sent to you." />
      <Tabs
        label="Mentorship requests"
        value={current}
        onChange={setTab}
        items={[
          { value: 'sent', label: 'Sent', count: data.sent.length },
          { value: 'received', label: 'Received', count: pending || undefined },
        ]}
      />
      {actionError && (
        <p role="alert" className={styles.alert}>
          {actionError}
        </p>
      )}
      <section aria-busy={loading} aria-live="polite">
        {loading ? (
          <Skeleton rows={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={current === 'sent' ? 'You have not asked anyone yet' : 'No requests received'}
            description={
              current === 'sent'
                ? 'Browse the directory and ask an alumnus for mentorship.'
                : 'Students who ask you for mentorship appear here.'
            }
            action={current === 'sent' ? <Button to="/alumni">Browse alumni</Button> : undefined}
          />
        ) : (
          <ul className={styles.list}>
            {rows.map((r) => {
              const [variant, label] = MENTORSHIP_STATUS[r.status] || ['neutral', r.status];
              return (
                <li key={r.id}>
                  <Card className={styles.requestRow}>
                    <div className={styles.toolbar}>
                      <h2 className={styles.name}>
                        {current === 'sent' ? <Link to={`/alumni/${r.profileId}`}>{r.mentorName}</Link> : r.studentName}
                      </h2>
                      <Badge variant={variant}>{label}</Badge>
                    </div>
                    <p className={styles.body}>
                      <strong>{r.topic}</strong>
                      {r.message ? `\n${r.message}` : ''}
                    </p>
                    <p className={styles.muted}>Sent {formatDate(r.createdAt)}</p>
                    <div className={styles.actions}>
                      {current === 'received' && r.status === 'requested' && (
                        <>
                          <Button size="sm" loading={busyId === r.id + 'accept'} onClick={() => act(r.id, 'accept', 'received')}>
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            loading={busyId === r.id + 'decline'}
                            onClick={() => act(r.id, 'decline', 'received')}
                          >
                            Decline
                          </Button>
                        </>
                      )}
                      {current === 'sent' && ['requested', 'accepted'].includes(r.status) && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busyId === r.id + 'cancel'}
                          onClick={() => act(r.id, 'cancel', 'sent')}
                        >
                          Withdraw
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
