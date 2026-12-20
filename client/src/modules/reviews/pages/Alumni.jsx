import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GraduationCap, Inbox, Search, UserPen } from 'lucide-react';
import http from '@core/api/http.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SampleDataBanner,
  Skeleton,
} from '@core/ui';
import { ALUMNI_FIELD, ALUMNI_FIELDS } from '../constants.js';
import styles from './Phase2.module.css';

export function AlumniCard({ person }) {
  return (
    <Card className={styles.card}>
      <div className={styles.cardHead}>
        <Avatar name={person.name} />
        <div>
          <h3 className={styles.name}>
            <Link to={`/alumni/${person.id}`}>{person.name}</Link>
          </h3>
          <p className={styles.muted}>{person.headline}</p>
        </div>
      </div>
      <p className={styles.muted}>
        {[ALUMNI_FIELD[person.field], person.school, person.batch && `Batch ${person.batch}`, person.city]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className={styles.tags}>
        {person.mentoring ? <Badge variant="available">Open to mentoring</Badge> : <Badge>Not mentoring now</Badge>}
        {person.verified && <Badge variant="verified">Verified</Badge>}
      </p>
      {person.skills.length > 0 && <p className={styles.muted}>Skills: {person.skills.join(', ')}</p>}
    </Card>
  );
}

/** Alumni directory: search by name, company or skill; filter by field and mentoring. */
export default function Alumni() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [me, setMe] = useState({ profile: null, canCreate: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const query = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await http.get('/reviews/alumni', { params: Object.fromEntries(new URLSearchParams(query)) });
      setRows(data.alumni || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err?.message || 'Could not load the directory.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    http
      .get('/reviews/alumni/me')
      .then(({ data }) => setMe(data))
      .catch(() => {});
  }, []);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const filtered = ['q', 'field', 'mentoring'].some((k) => params.get(k));

  return (
    <div className={styles.page}>
      <PageHeader
        title="Alumni Directory"
        subtitle="Find NUST graduates in your field and ask for mentorship."
        actions={
          <>
            <Button variant="outline" to="/alumni/requests">
              <Inbox size={16} aria-hidden="true" /> Mentorship requests
            </Button>
            {(me.canCreate || me.profile) && (
              <Button to="/alumni/profile">
                <UserPen size={16} aria-hidden="true" /> {me.profile ? 'Edit my profile' : 'Join the directory'}
              </Button>
            )}
          </>
        }
      />

      <Card className={styles.filters}>
        <form
          role="search"
          aria-label="Search alumni"
          className={styles.searchRow}
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: q.trim() });
          }}
        >
          <Input
            label="Search"
            placeholder="Name, company or skill"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button type="submit" variant="outline" aria-label="Search">
            <Search size={16} aria-hidden="true" />
          </Button>
        </form>
        <Input as="select" label="Field" value={params.get('field') || ''} onChange={(e) => update({ field: e.target.value })}>
          <option value="">All fields</option>
          {ALUMNI_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Input>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={params.get('mentoring') === 'true'}
            onChange={(e) => update({ mentoring: e.target.checked ? 'true' : '' })}
          />
          Open to mentoring only
        </label>
      </Card>

      <section aria-busy={loading} aria-live="polite" className={styles.page}>
        <h2 className={styles.h2}>{loading ? 'Searching…' : `${total} ${total === 1 ? 'alumnus' : 'alumni'}`}</h2>
        {!loading && rows.some((r) => r.isSample) && (
          <SampleDataBanner>Sample data: profiles marked "(sample)" are fictional alumni.</SampleDataBanner>
        )}
        {loading ? (
          <Skeleton rows={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title={filtered ? 'No alumni match' : 'No alumni yet'}
            description={filtered ? 'Try another field or search term.' : 'Alumni appear here once they join the directory.'}
            action={
              filtered ? (
                <Button variant="outline" onClick={() => (setQ(''), setParams(new URLSearchParams(), { replace: true }))}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className={styles.grid}>
            {rows.map((p) => (
              <li key={p.id}>
                <AlumniCard person={p} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
