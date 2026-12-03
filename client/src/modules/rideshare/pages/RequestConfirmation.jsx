import { useEffect, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, Loading } from '@core/ui';
import { formatLongDate, formatPKR, formatTime } from '../format.js';
import styles from './RequestConfirmation.module.css';

/** Ride Request Confirmation (prototype screen `rideok`). Opened right after a request, or later from the ride page. */
export default function RequestConfirmation() {
  const { id } = useParams();
  const { state } = useLocation();
  const [data, setData] = useState(state?.ride && state?.request ? state : null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (data) return;
    http
      .get(`/rideshare/rides/${id}`)
      .then(({ data: body }) =>
        body.myRequest ? setData({ ride: body.ride, request: body.myRequest }) : setMissing(true),
      )
      .catch(() => setMissing(true));
  }, [data, id]);

  if (missing) return <Navigate to={`/rides/${id}`} replace />;
  if (!data) return <Loading label="Loading your request" />;

  const { ride, request } = data;
  return (
    <Card className={styles.card} padding="lg">
      <span className={styles.ok} aria-hidden="true">
        <Check size={36} strokeWidth={3} />
      </span>
      <h1 className={styles.title}>Your ride request has been submitted!</h1>
      <dl className={styles.facts}>
        <div>
          <dt>Driver</dt>
          <dd>{ride.driver.name}</dd>
        </div>
        <div>
          <dt>Route</dt>
          <dd>
            {ride.from} → {ride.to}
          </dd>
        </div>
        <div>
          <dt>Departure</dt>
          <dd>
            {formatTime(ride.departAt)} · {formatLongDate(ride.departAt)}
          </dd>
        </div>
        <div>
          <dt>Seats requested</dt>
          <dd>{request.seats}</dd>
        </div>
        <div>
          <dt>Price</dt>
          <dd>
            {formatPKR(ride.pricePerSeat)} per passenger · {formatPKR(ride.pricePerSeat * request.seats)} in total
          </dd>
        </div>
      </dl>
      <p className={styles.note}>The driver has been notified. You will get a notification when they respond.</p>
      <div className={styles.actions}>
        <Button to="/dashboard">Back to Dashboard</Button>
        <Button to="/rides" variant="outline">
          Explore More Rides
        </Button>
      </div>
    </Card>
  );
}
