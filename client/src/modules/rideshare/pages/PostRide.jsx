import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader } from '@core/ui';
import { todayPKT } from '../format.js';
import styles from './PostRide.module.css';

const EMPTY = { from: '', to: '', date: '', time: '', seats: '3', pricePerSeat: '', pickupPoint: '', notes: '' };

/** Client-side checks mirror the server (which always re-validates). */
export function validate(form) {
  const e = {};
  if (form.from.trim().length < 2) e.from = 'Enter where the ride starts';
  if (form.to.trim().length < 2) e.to = 'Enter the destination';
  if (!e.from && !e.to && form.from.trim().toLowerCase() === form.to.trim().toLowerCase())
    e.to = 'Destination must differ from the start';
  if (!form.date) e.date = 'Choose a travel date';
  if (!form.time) e.time = 'Choose a departure time';
  const price = Number(form.pricePerSeat);
  if (form.pricePerSeat === '' || !Number.isInteger(price) || price < 0 || price > 5000)
    e.pricePerSeat = 'Enter a whole amount between 0 and 5,000';
  return e;
}

/** A ride's departure as the PKT date and time the form shows. */
const pktParts = (d) => {
  const iso = new Date(new Date(d).getTime() + 5 * 3600000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
};

/**
 * Post a Ride, and Edit a ride at /rides/:id/edit (driver only). Not in the A2 wireframes: built with the design
 * system's form pattern. Pickup suggestions come from the campus locations contract and fall back to free text.
 */
export default function PostRide() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState(editing ? 'loading' : 'ready');
  const [places, setPlaces] = useState([]);

  useEffect(() => {
    let alive = true;
    http
      .get('/campus/locations')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : data?.locations || [];
        if (alive) setPlaces([...new Set(list.map((l) => l.name).filter(Boolean))].slice(0, 60));
      })
      .catch(() => {}); // free text still works
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!editing) return;
    let alive = true;
    http
      .get(`/rideshare/rides/${id}`)
      .then(({ data }) => {
        if (!alive) return;
        if (!data.isDriver) return setLoadState('forbidden');
        const r = data.ride;
        setForm({
          from: r.from,
          to: r.to,
          ...pktParts(r.departAt),
          seats: String(r.seatsTotal),
          pricePerSeat: String(r.pricePerSeat),
          pickupPoint: r.pickupPoint || '',
          notes: r.notes || '',
        });
        setLoadState('ready');
      })
      .catch(() => alive && setLoadState('error'));
    return () => {
      alive = false;
    };
  }, [editing, id]);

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
      const body = { ...form, seats: Number(form.seats), pricePerSeat: Number(form.pricePerSeat) };
      const { data } = editing
        ? await http.patch(`/rideshare/rides/${id}`, body)
        : await http.post('/rideshare/rides', body);
      navigate(`/rides/${data.ride.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || (editing ? 'Could not save the ride.' : 'Could not post the ride.'));
      setBusy(false);
    }
  };

  const backTo = editing ? `/rides/${id}` : '/rides';
  if (loadState === 'loading') return <Loading label="Loading ride" />;
  if (loadState !== 'ready') {
    return (
      <div className={styles.page}>
        <ErrorState message={loadState === 'forbidden' ? 'Only the driver can edit this ride.' : 'Could not load the ride.'} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Link to={backTo} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> {editing ? 'Back to the ride' : 'Back to Rides'}
      </Link>
      <PageHeader
        title={editing ? 'Edit ride' : 'Post a Ride'}
        subtitle={
          editing
            ? 'Passengers with a request get a notification when you save.'
            : 'Offer empty seats to verified NUST students and share the fuel cost.'
        }
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}
        <div className={styles.row}>
          <Input label="From" placeholder="e.g. Islamabad F-10" autoComplete="off" {...field('from')} />
          <Input label="Destination" placeholder="e.g. NUST H-12" autoComplete="off" {...field('to')} />
        </div>
        <div className={styles.row}>
          <Input label="Travel date" type="date" min={todayPKT()} {...field('date')} />
          <Input label="Departure time" type="time" hint="Pakistan time" {...field('time')} />
        </div>
        <div className={styles.row}>
          <Input as="select" label="Seats offered" {...field('seats')}>
            {['1', '2', '3', '4', '5', '6'].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Input>
          <Input
            label="Price per passenger (PKR)"
            type="number"
            min="0"
            max="5000"
            step="10"
            inputMode="numeric"
            placeholder="e.g. 250"
            {...field('pricePerSeat')}
          />
        </div>
        <Input
          label="Pickup point (optional)"
          placeholder="e.g. F-10 Markaz"
          list={places.length ? 'pickup-places' : undefined}
          hint={places.length ? 'Pick a campus place or type any spot' : undefined}
          {...field('pickupPoint')}
        />
        {places.length > 0 && (
          <datalist id="pickup-places">
            {places.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        )}
        <Input
          as="textarea"
          rows={4}
          maxLength={500}
          label="Ride description (optional)"
          placeholder="e.g. Daily morning ride to campus. Please be on time."
          {...field('notes')}
        />
        <div className={styles.actions}>
          <Button type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Post Ride'}
          </Button>
          <Button to={backTo} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
