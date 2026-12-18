import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Car, Clock, Plus } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, Tabs } from '@core/ui';
import { formatDate, formatTime, seatsLabel } from '../format.js';
import styles from './Trips.module.css';

const REQUEST_BADGE = {
  requested: ['new', 'Pending'],
  accepted: ['verified', 'Accepted'],
  declined: ['full', 'Declined'],
  cancelled: ['full', 'Cancelled'],
};

const isPast = (ride) => new Date(ride.departAt) <= new Date();

function RideLine({ ride }) {
  return (
    <>
      <h3 className={styles.cardTitle}>
        <Link to={`/rides/${ride.id}`}>
          {ride.from} <ArrowRight size={16} aria-label="to" /> {ride.to}
        </Link>
      </h3>
      <p className={styles.meta}>
        <span>
          <Clock size={14} aria-hidden="true" /> {formatDate(ride.departAt)}, {formatTime(ride.departAt)}
        </span>
      </p>
    </>
  );
}

/** My rides: rides I am driving (with pending requests) and the seats I have asked for. */
export default function MyRides() {
  const [tab, setTab] = useState('driving');
  const [data, setData] = useState({ driving: [], requests: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: d } = await http.get('/rideshare/mine');
      setData({ driving: d.driving || [], requests: d.requests || [] });
    } catch (err) {
      setError(err?.message || 'Could not load your rides.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const items = [
    { value: 'driving', label: "Rides I'm driving", count: data.driving.length },
    { value: 'requests', label: 'My requests', count: data.requests.length },
  ];

  let content;
  if (loading) content = <Skeleton rows={3} />;
  else if (error) content = <ErrorState message={error} onRetry={load} />;
  else if (tab === 'driving') {
    content = data.driving.length ? (
      <ul className={styles.list}>
        {data.driving.map((ride) => (
          <li key={ride.id}>
            <Card className={styles.card}>
              <div className={styles.cardHead}>
                <RideLine ride={ride} />
                {ride.status === 'cancelled' ? (
                  <Badge variant="full">Cancelled</Badge>
                ) : isPast(ride) ? (
                  <Badge variant="full">Departed</Badge>
                ) : ride.pendingRequests > 0 ? (
                  <Badge variant="new">
                    {ride.pendingRequests} pending {ride.pendingRequests === 1 ? 'request' : 'requests'}
                  </Badge>
                ) : (
                  <Badge variant={ride.full ? 'full' : 'available'}>{seatsLabel(ride.seatsAvailable)}</Badge>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState
        icon={Car}
        title="You are not driving any rides"
        description="Post a ride to offer your empty seats."
        action={<Button to="/rides/new">Post a Ride</Button>}
      />
    );
  } else {
    content = data.requests.length ? (
      <ul className={styles.list}>
        {data.requests.map(({ request, ride }) => {
          const [variant, label] = REQUEST_BADGE[request.status] || ['neutral', request.status];
          return (
            <li key={request.id}>
              <Card className={styles.card}>
                <div className={styles.cardHead}>
                  <RideLine ride={ride} />
                  <Badge variant={variant}>{label}</Badge>
                </div>
                <p className={styles.meta}>
                  <span>
                    {request.seats} {request.seats === 1 ? 'seat' : 'seats'} · driver {ride.driver?.name}
                  </span>
                  {ride.status === 'cancelled' && <span>The driver cancelled this ride</span>}
                </p>
              </Card>
            </li>
          );
        })}
      </ul>
    ) : (
      <EmptyState
        icon={Car}
        title="No seat requests yet"
        description="Find a ride and ask the driver for a seat."
        action={<Button to="/rides">Find a Ride</Button>}
      />
    );
  }

  return (
    <div className={styles.page}>
      <Link to="/rides" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Rides
      </Link>
      <PageHeader
        title="My rides"
        subtitle="Rides you are driving and the seats you have asked for."
        actions={
          <Button to="/rides/new">
            <Plus size={16} aria-hidden="true" /> Post a Ride
          </Button>
        }
      />
      <Tabs items={items} value={tab} onChange={setTab} label="My rides" />
      <section className={styles.results} aria-busy={loading} aria-live="polite">
        {content}
      </section>
    </div>
  );
}
