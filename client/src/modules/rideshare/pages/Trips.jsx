import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock, Lock, MapPin, Plus, Search, Users } from 'lucide-react';
import http from '@core/api/http.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SampleDataBanner,
  Skeleton,
  Tabs,
} from '@core/ui';
import { formatDate, formatTime } from '../format.js';
import styles from './Trips.module.css';

const SCOPES = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'mine', label: 'My trips' },
  { value: 'past', label: 'Past' },
];

const MY_STATUS = {
  organizer: ['verified', 'Organizer'],
  going: ['verified', 'Going'],
  maybe: ['new', 'Maybe'],
  invited: ['new', 'Invited'],
  declined: ['full', 'Not going'],
};

export function TripCard({ trip }) {
  const [variant, label] = MY_STATUS[trip.myStatus] || [];
  return (
    <Card className={styles.card}>
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>
          <Link to={`/trips/${trip.id}`}>{trip.title}</Link>
        </h3>
        {trip.status === 'cancelled' ? <Badge variant="full">Cancelled</Badge> : label && <Badge variant={variant}>{label}</Badge>}
      </div>
      <p className={styles.meta}>
        <span>
          <MapPin size={14} aria-hidden="true" /> {trip.destination}
        </span>
        <span>
          <Clock size={14} aria-hidden="true" /> {formatDate(trip.startAt)}, {formatTime(trip.startAt)}
        </span>
      </p>
      <p className={styles.meta}>
        <span>
          <Users size={14} aria-hidden="true" /> {trip.counts.going} going
          {trip.counts.maybe ? ` · ${trip.counts.maybe} maybe` : ''}
        </span>
        {trip.visibility === 'invite' && (
          <span>
            <Lock size={14} aria-hidden="true" /> Invite only
          </span>
        )}
        <span>by {trip.organizer.name}</span>
      </p>
    </Card>
  );
}

/** Trips & Meetups: upcoming open trips, trips I organise or am invited to, and past trips. */
export default function Trips() {
  const [params, setParams] = useSearchParams();
  const scope = SCOPES.some((s) => s.value === params.get('scope')) ? params.get('scope') : 'upcoming';
  const q = params.get('q') || '';
  const [draft, setDraft] = useState(q);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await http.get('/rideshare/trips', { params: { scope, ...(q ? { q } : {}) } });
      setTrips(data.trips || []);
    } catch (err) {
      setError(err?.message || 'Could not load trips.');
    } finally {
      setLoading(false);
    }
  }, [scope, q]);

  useEffect(() => {
    load();
  }, [load]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v && !(k === 'scope' && v === 'upcoming')) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const emptyText = {
    upcoming: ['No upcoming trips', 'Plan a hike, a city trip or a study meetup and invite your friends.'],
    mine: ['You have no trips yet', 'Trips you organise or are invited to show up here.'],
    past: ['No past trips', 'Trips move here once their date has passed.'],
  }[scope];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Trips & Meetups"
        subtitle="Plan group trips and meetups, collect RSVPs, and link a shared ride or bill."
        actions={
          <Button to="/trips/new">
            <Plus size={16} aria-hidden="true" /> Plan a trip
          </Button>
        }
      />
      <div className={styles.toolbar}>
        <Tabs items={SCOPES} value={scope} onChange={(v) => update({ scope: v })} label="Trip lists" />
        <form
          className={styles.search}
          role="search"
          aria-label="Search trips"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: draft.trim() });
          }}
        >
          <Input
            label="Search trips"
            placeholder="e.g. Murree, hike"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" variant="outline" aria-label="Search">
            <Search size={16} aria-hidden="true" />
          </Button>
        </form>
      </div>

      <section className={styles.results} aria-busy={loading} aria-live="polite">
        {!loading && trips.some((t) => t.isSample) && (
          <SampleDataBanner>Sample data: some trips below are seeded demo trips.</SampleDataBanner>
        )}
        {loading ? (
          <Skeleton rows={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : trips.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={q ? 'No trips match your search' : emptyText[0]}
            description={q ? 'Try another word.' : emptyText[1]}
            action={
              q ? (
                <Button variant="outline" onClick={() => (setDraft(''), update({ q: '' }))}>
                  Clear search
                </Button>
              ) : (
                <Button to="/trips/new">Plan a trip</Button>
              )
            }
          />
        ) : (
          <ul className={styles.grid}>
            {trips.map((trip) => (
              <li key={trip.id}>
                <TripCard trip={trip} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
