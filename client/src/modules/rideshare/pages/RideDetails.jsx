import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, MapPin, Pencil, User, Users, Wallet, XCircle } from 'lucide-react';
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
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');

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

  /** accept / decline (driver) or cancel (passenger) a seat request. */
  const act = async (requestId, action) => {
    setBusyId(requestId + action);
    setActionError('');
    try {
      await http.patch(`/rideshare/requests/${requestId}`, { action });
      await load();
    } catch (err) {
      setActionError(err?.message || 'Could not update the request.');
    } finally {
      setBusyId('');
    }
  };

  const cancelRide = async () => {
    if (!window.confirm('Cancel this ride? Everyone with a request will be told.')) return;
    setBusyId('ride');
    setActionError('');
    try {
      await http.post(`/rideshare/rides/${id}/cancel`);
      await load();
    } catch (err) {
      setActionError(err?.message || 'Could not cancel the ride.');
    } finally {
      setBusyId('');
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
  const upcoming = new Date(ride.departAt) > new Date();
  const open = ride.status === 'open' && upcoming;
  const liveRequest = myRequest && ['requested', 'accepted'].includes(myRequest.status) ? myRequest : null;
  const canRequest = !isDriver && !liveRequest && !ride.full && open;
  const pending = requests.filter((r) => r.status === 'requested').length;

  return (
    <div className={styles.page}>
      <Link to="/rides" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Rides
      </Link>

      {ride.isSample && (
        <SampleDataBanner>Sample ride: this is a demo offer, not a real or confirmed ride.</SampleDataBanner>
      )}

      {ride.status === 'cancelled' && (
        <p role="status" className={styles.closed}>
          <XCircle size={18} aria-hidden="true" /> This ride was cancelled by the driver.
        </p>
      )}
      {ride.status === 'open' && !upcoming && (
        <p role="status" className={styles.closed}>
          <Clock size={18} aria-hidden="true" /> This ride has already left.
        </p>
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
        {isDriver && open && (
          <div className={styles.ownerActions}>
            <Button variant="outline" to={`/rides/${ride.id}/edit`}>
              <Pencil size={16} aria-hidden="true" /> Edit ride
            </Button>
            <Button variant="outline" onClick={cancelRide} loading={busyId === 'ride'}>
              Cancel ride
            </Button>
          </div>
        )}
      </header>

      {actionError && (
        <p role="alert" className={styles.error}>
          {actionError}
        </p>
      )}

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
          <h2 className={styles.h2}>
            Seat requests {pending > 0 && <Badge variant="new">{pending} waiting</Badge>}
          </h2>
          {requests.length === 0 ? (
            <p className={styles.body}>No requests yet. You will get a notification when someone asks for a seat.</p>
          ) : (
            <ul className={styles.requests}>
              {requests.map((r) => (
                <li key={r.id} className={styles.requestRow}>
                  <div>
                    <strong>{r.passengerName}</strong> · {r.seats} {r.seats === 1 ? 'seat' : 'seats'}
                    {r.message && <span className={styles.muted}> · “{r.message}”</span>}{' '}
                    <Badge variant={r.status === 'accepted' ? 'verified' : r.status === 'requested' ? 'new' : 'neutral'}>
                      {STATUS_TEXT[r.status]}
                    </Badge>
                  </div>
                  {open && r.status === 'requested' && (
                    <div className={styles.rowActions}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => act(r.id, 'accept')}
                        loading={busyId === r.id + 'accept'}
                        disabled={r.seats > ride.seatsAvailable}
                        aria-label={`Accept ${r.passengerName}`}
                      >
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => act(r.id, 'decline')}
                        loading={busyId === r.id + 'decline'}
                        aria-label={`Decline ${r.passengerName}`}
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                  {open && r.status === 'accepted' && (
                    <div className={styles.rowActions}>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => act(r.id, 'decline')}
                        loading={busyId === r.id + 'decline'}
                        aria-label={`Remove ${r.passengerName}`}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className={styles.note}>Accepting a request reserves the seats; passengers get a notification either way.</p>
        </Card>
      )}

      {myRequest && (
        <Card className={styles.requested}>
          <h2 className={styles.h2}>Your request</h2>
          <p className={styles.body}>
            You asked for {myRequest.seats} {myRequest.seats === 1 ? 'seat' : 'seats'}. Status:{' '}
            <strong>{STATUS_TEXT[myRequest.status]}</strong>.
            {myRequest.status === 'accepted' && ' Be at the pickup point on time.'}
            {myRequest.status === 'declined' && open && ' You can send a new request below.'}
          </p>
          {liveRequest && open && (
            <div className={styles.rowActions}>
              <Button variant="outline" onClick={() => act(myRequest.id, 'cancel')} loading={busyId === myRequest.id + 'cancel'}>
                Cancel my request
              </Button>
            </div>
          )}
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
          <ReportButton targetType="ride" targetId={ride.id} label="Report" />
        </div>
      )}
    </div>
  );
}
