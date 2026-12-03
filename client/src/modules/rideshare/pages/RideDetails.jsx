import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, MapPin, User, Users, Wallet } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, ErrorState, Input, Loading, ReportButton, SampleDataBanner } from '@core/ui';
import { formatLongDate, formatPKR, formatTime, seatsLabel } from '../format.js';
import styles from './RideDetails.module.css';

const STATUS_TEXT = {
  requested: 'Waiting for the driver',
  accepted: 'Accepted',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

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

/** Ride Details (prototype screen `ride`): facts, driver, description, and the seat request form. */
export default function RideDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [seats, setSeats] = useState('1');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/rideshare/rides/${id}`);
      setData(body);
    } catch (err) {
      setError(
        err?.status === 404
          ? 'This ride does not exist or is no longer available.'
          : err?.message || 'Could not load the ride.',
      );
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const requestSeat = async (e) => {
    e.preventDefault();
    setSending(true);
    setFormError('');
    try {
      const { data: body } = await http.post(`/rideshare/rides/${id}/requests`, { seats: Number(seats), message });
      navigate(`/rides/${id}/confirmation`, { state: { ride: body.ride, request: body.request } });
    } catch (err) {
      setFormError(err?.message || 'Could not send the request.');
      setSending(false);
    }
  };

  if (error) {
    return (
      <div className={styles.page}>
        <Link to="/rides" className={styles.back}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Rides
        </Link>
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return <Loading label="Loading ride" />;

  const { ride, isDriver, myRequest, requests } = data;
  const { driver } = ride;
  const canRequest = !isDriver && !myRequest && !ride.full;

  return (
    <div className={styles.page}>
      <Link to="/rides" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Rides
      </Link>

      {ride.isSample && (
        <SampleDataBanner>Sample ride: this is a demo offer, not a real or confirmed ride.</SampleDataBanner>
      )}

      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>
            {ride.from} <ArrowRight size={26} aria-label="to" className={styles.arrow} /> {ride.to}
          </h1>
          <p className={styles.driverLine}>
            Driver: {driver.name} {driver.verified && <Badge variant="verified" />}
          </p>
        </div>
        {canRequest && (
          <Button variant="secondary" href="#request">
            Request Seat
          </Button>
        )}
        {ride.full && !isDriver && <Badge variant="full" />}
      </header>

      <div className={styles.grid3}>
        <Fact icon={Clock} label="Departure">
          {formatTime(ride.departAt)} · {formatLongDate(ride.departAt)}
        </Fact>
        <Fact icon={Users} label="Available seats">
          {seatsLabel(ride.seatsAvailable)} <span className={styles.muted}>of {ride.seatsTotal}</span>
        </Fact>
        <Fact icon={Wallet} label="Price">
          {formatPKR(ride.pricePerSeat)} per passenger
        </Fact>
      </div>

      <div className={styles.grid3}>
        <Fact icon={MapPin} label="Pickup location">
          {ride.pickupPoint || `${ride.from} (ask the driver for the exact spot)`}
        </Fact>
        <Fact icon={MapPin} label="Destination">
          {ride.to}
        </Fact>
        <Fact icon={User} label="Driver information">
          {[driver.name, driver.department, driver.batch && `Batch ${driver.batch}`].filter(Boolean).join(' · ')}
        </Fact>
      </div>

      <Card>
        <h2 className={styles.h2}>Ride description</h2>
        <p className={styles.body}>{ride.notes || 'The driver did not add a description.'}</p>
      </Card>

      {isDriver && (
        <Card>
          <h2 className={styles.h2}>Seat requests</h2>
          {requests.length === 0 ? (
            <p className={styles.body}>No requests yet. You will get a notification when someone asks for a seat.</p>
          ) : (
            <ul className={styles.requests}>
              {requests.map((r) => (
                <li key={r.id}>
                  <strong>{r.passengerName}</strong> · {r.seats} {r.seats === 1 ? 'seat' : 'seats'}
                  {r.message && <span className={styles.muted}> · “{r.message}”</span>}
                  <Badge variant={r.status === 'requested' ? 'new' : 'neutral'}>{STATUS_TEXT[r.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.note}>Accepting and declining requests arrives in the next RideShare release.</p>
        </Card>
      )}

      {myRequest && (
        <Card className={styles.requested}>
          <h2 className={styles.h2}>Your request</h2>
          <p className={styles.body}>
            You asked for {myRequest.seats} {myRequest.seats === 1 ? 'seat' : 'seats'}. Status:{' '}
            <strong>{STATUS_TEXT[myRequest.status]}</strong>.
          </p>
        </Card>
      )}

      {canRequest && (
        <Card as="section" id="request" aria-labelledby="request-title">
          <h2 id="request-title" className={styles.h2}>
            Request a seat
          </h2>
          <form className={styles.form} onSubmit={requestSeat} noValidate>
            <Input as="select" label="Seats" value={seats} onChange={(e) => setSeats(e.target.value)}>
              {Array.from({ length: ride.seatsAvailable }, (_, i) => String(i + 1)).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Input>
            <Input
              as="textarea"
              label="Message to the driver (optional)"
              rows={3}
              maxLength={300}
              placeholder="e.g. I will be at the pickup point 5 minutes early."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            {formError && (
              <p role="alert" className={styles.error}>
                {formError}
              </p>
            )}
            <div className={styles.actions}>
              <Button type="submit" variant="secondary" loading={sending}>
                Request Seat · {formatPKR(ride.pricePerSeat * Number(seats))}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {!isDriver && (
        <div className={styles.report}>
          <ReportButton targetType="ride" targetId={ride.id} label="Report this ride" />
        </div>
      )}
    </div>
  );
}
