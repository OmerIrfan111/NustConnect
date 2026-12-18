import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Car, Clock, Lock, MapPin, Pencil, Receipt, UserPlus, Users, XCircle } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, ErrorState, Input, Loading, ReportButton, SampleDataBanner } from '@core/ui';
import { formatLongDate, formatTime } from '../format.js';
import styles from './Trips.module.css';

const STATUS_LABEL = { going: 'Going', maybe: 'Maybe', invited: 'Invited', declined: 'Not going' };
const STATUS_BADGE = { going: 'verified', maybe: 'new', invited: 'neutral', declined: 'full' };
const RSVP = [
  { value: 'going', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'declined', label: 'Not going' },
];

function Fact({ icon: Icon, label, children }) {
  return (
    <Card className={styles.fact}>
      <p className={styles.factLabel}>
        <Icon size={16} aria-hidden="true" /> {label}
      </p>
      <p className={styles.factValue}>{children}</p>
    </Card>
  );
}

/** Invite form: search users by name (user lookup contract), pick some, send. */
function InviteForm({ trip, onDone }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return undefined;
    }
    let alive = true;
    const t = setTimeout(() => {
      http
        .get('/auth/users/lookup', { params: { q: term } })
        .then(({ data }) => {
          if (!alive) return;
          const taken = new Set([trip.organizer.id, ...trip.attendees.map((a) => a.userId), ...picked.map((p) => p.id)]);
          setResults((Array.isArray(data) ? data : data?.users || []).filter((u) => !taken.has(u.id)).slice(0, 6));
        })
        .catch(() => alive && setResults([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, trip, picked]);

  const send = async (e) => {
    e.preventDefault();
    if (!picked.length) return setMsg('Pick at least one person.');
    setBusy(true);
    setMsg('');
    try {
      const { data } = await http.post(`/rideshare/trips/${trip.id}/invite`, {
        users: picked.map(({ id, name }) => ({ id, name })),
      });
      setPicked([]);
      setQ('');
      setMsg(`${data.invited} ${data.invited === 1 ? 'person' : 'people'} invited.`);
      onDone(data.trip);
    } catch (err) {
      setMsg(err?.message || 'Could not send the invites.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className={styles.h2}>
        <UserPlus size={18} aria-hidden="true" /> Invite people
      </h2>
      <form onSubmit={send} className={styles.form} noValidate>
        <Input
          label="Search by name"
          placeholder="Type at least 2 letters"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
        {results.length > 0 && (
          <ul className={styles.suggestions} aria-label="Matching people">
            {results.map((u) => (
              <li key={u.id}>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPicked((p) => [...p, u]);
                    setResults((r) => r.filter((x) => x.id !== u.id));
                  }}
                >
                  + {u.name}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {picked.length > 0 && (
          <ul className={styles.suggestions} aria-label="People to invite">
            {picked.map((u) => (
              <li key={u.id}>
                <Button size="sm" variant="secondary" onClick={() => setPicked((p) => p.filter((x) => x.id !== u.id))}>
                  {u.name} <span aria-label="remove">×</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        {msg && (
          <p role="status" className={styles.note}>
            {msg}
          </p>
        )}
        <div className={styles.actions}>
          <Button type="submit" size="sm" loading={busy} disabled={!picked.length}>
            Send invites
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Trip details: facts, who is going, RSVP, organizer tools (edit, cancel, invite), ride and bill links. */
export default function TripDetails() {
  const { id } = useParams();
  const [trip, setTrip] = useState(null);
  const [isOrganizer, setIsOrganizer] = useState(false);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const { data } = await http.get(`/rideshare/trips/${id}`);
      setTrip(data.trip);
      setIsOrganizer(Boolean(data.isOrganizer));
      setState('ready');
    } catch (err) {
      setError(err?.status === 404 ? 'This trip does not exist or is not visible to you.' : err?.message || 'Could not load the trip.');
      setState('error');
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const rsvp = async (status) => {
    setBusy(status);
    setActionError('');
    try {
      const { data } = await http.post(`/rideshare/trips/${id}/rsvp`, { status });
      setTrip(data.trip);
    } catch (err) {
      setActionError(err?.message || 'Could not save your answer.');
    } finally {
      setBusy('');
    }
  };

  const cancelTrip = async () => {
    if (!window.confirm('Cancel this trip? Everyone on it gets a notification.')) return;
    setBusy('cancel');
    setActionError('');
    try {
      const { data } = await http.post(`/rideshare/trips/${id}/cancel`);
      setTrip(data.trip);
    } catch (err) {
      setActionError(err?.message || 'Could not cancel the trip.');
    } finally {
      setBusy('');
    }
  };

  if (state === 'loading') return <Loading label="Loading trip" />;
  if (state === 'error') {
    return (
      <div className={styles.page}>
        <Link to="/trips" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Trips
        </Link>
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }

  const past = new Date(trip.startAt) <= new Date();
  const cancelled = trip.status === 'cancelled';
  const closed = past || cancelled;
  const canRsvp = !isOrganizer && !closed;

  return (
    <div className={styles.page}>
      <Link to="/trips" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Trips
      </Link>
      {trip.isSample && <SampleDataBanner>Sample data: this is a seeded demo trip.</SampleDataBanner>}
      {cancelled && (
        <p role="status" className={styles.closed}>
          The organizer cancelled this trip.
        </p>
      )}
      {!cancelled && past && (
        <p role="status" className={styles.closed}>
          This trip has already started. RSVPs are closed.
        </p>
      )}

      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>{trip.title}</h1>
          <p className={styles.meta}>
            <span>
              Organized by {trip.organizer.name}
              {trip.organizer.verified && <Badge variant="verified" />}
            </span>
            {trip.visibility === 'invite' && (
              <span>
                <Lock size={14} aria-hidden="true" /> Invite only
              </span>
            )}
          </p>
        </div>
        {isOrganizer && !closed && (
          <div className={styles.actions}>
            <Button to={`/trips/${trip.id}/edit`} variant="outline" size="sm">
              <Pencil size={14} aria-hidden="true" /> Edit trip
            </Button>
            <Button variant="outline" size="sm" onClick={cancelTrip} loading={busy === 'cancel'}>
              <XCircle size={14} aria-hidden="true" /> Cancel trip
            </Button>
          </div>
        )}
      </header>

      {actionError && (
        <p role="alert" className={styles.alert}>
          {actionError}
        </p>
      )}

      <div className={styles.facts}>
        <Fact icon={MapPin} label="Destination">
          {trip.destination}
        </Fact>
        <Fact icon={CalendarDays} label="Date">
          {formatLongDate(trip.startAt)}
          {trip.endAt ? ` to ${formatLongDate(trip.endAt)}` : ''}
        </Fact>
        <Fact icon={Clock} label="Start time">
          {formatTime(trip.startAt)}
          {trip.meetingPoint ? ` at ${trip.meetingPoint}` : ''}
        </Fact>
      </div>

      {canRsvp && (
        <Card className={trip.myStatus && trip.myStatus !== 'declined' ? styles.highlight : undefined}>
          <h2 className={styles.h2}>Are you going?</h2>
          <p className={styles.note}>
            {trip.myStatus === 'invited'
              ? 'You are invited. Let the organizer know.'
              : trip.myStatus
                ? `Your answer: ${STATUS_LABEL[trip.myStatus]}. You can change it until the trip starts.`
                : 'RSVP so the organizer can plan rides and costs.'}
          </p>
          <div className={styles.actions} role="group" aria-label="RSVP">
            {RSVP.map((o) => (
              <Button
                key={o.value}
                size="sm"
                variant={trip.myStatus === o.value ? 'primary' : 'outline'}
                aria-pressed={trip.myStatus === o.value}
                loading={busy === o.value}
                onClick={() => rsvp(o.value)}
              >
                {o.label}
              </Button>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <h2 className={styles.h2}>About this trip</h2>
        <p className={styles.body}>{trip.description || 'The organizer did not add a description.'}</p>
      </Card>

      <Card>
        <h2 className={styles.h2}>
          <Users size={18} aria-hidden="true" /> Who is coming ({trip.counts.going} going
          {trip.counts.maybe ? `, ${trip.counts.maybe} maybe` : ''})
        </h2>
        <ul className={styles.people}>
          <li>
            <span>{trip.organizer.name}</span>
            <Badge variant="verified">Organizer</Badge>
          </li>
          {trip.attendees.map((a) => (
            <li key={a.userId}>
              <span>{a.name}</span>
              <Badge variant={STATUS_BADGE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
            </li>
          ))}
        </ul>
        {trip.visibility === 'invite' && !trip.myStatus && (
          <p className={styles.note}>Only people on this trip can see the guest list.</p>
        )}
      </Card>

      {isOrganizer && !closed && <InviteForm trip={trip} onDone={setTrip} />}

      <Card>
        <h2 className={styles.h2}>Travel and costs</h2>
        <div className={styles.actions}>
          {trip.rideId ? (
            <Button to={`/rides/${trip.rideId}`} variant="outline" size="sm">
              <Car size={14} aria-hidden="true" /> View the shared ride
            </Button>
          ) : (
            isOrganizer && (
              <Button to="/rides/new" variant="outline" size="sm">
                <Car size={14} aria-hidden="true" /> Post a ride for this trip
              </Button>
            )
          )}
          {trip.billId ? (
            <Button to={`/bills/${trip.billId}`} variant="outline" size="sm">
              <Receipt size={14} aria-hidden="true" /> View the shared bill
            </Button>
          ) : (
            isOrganizer && (
              <Button to="/bills/new" variant="outline" size="sm">
                <Receipt size={14} aria-hidden="true" /> Split costs in a bill
              </Button>
            )
          )}
        </div>
        {isOrganizer && !trip.rideId && !trip.billId && (
          <p className={styles.note}>After you create a ride or bill, paste its link in Edit trip to show it here.</p>
        )}
        {!isOrganizer && !trip.rideId && !trip.billId && (
          <p className={styles.note}>The organizer has not linked a ride or bill yet.</p>
        )}
      </Card>

      {!isOrganizer && (
        <div className={styles.report}>
          <ReportButton targetType="trip" targetId={trip.id} label="Report" />
        </div>
      )}
    </div>
  );
}
