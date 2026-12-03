import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, Input, PageHeader } from '@core/ui';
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

/** Post a Ride (not in the A2 wireframes: built with the design system's form pattern). */
export default function PostRide() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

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
      const { data } = await http.post('/rideshare/rides', {
        ...form,
        seats: Number(form.seats),
        pricePerSeat: Number(form.pricePerSeat),
      });
      navigate(`/rides/${data.ride.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not post the ride.');
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <Link to="/rides" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Rides
      </Link>
      <PageHeader title="Post a Ride" subtitle="Offer empty seats to verified NUST students and share the fuel cost." />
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
        <Input label="Pickup point (optional)" placeholder="e.g. F-10 Markaz" {...field('pickupPoint')} />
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
            Post Ride
          </Button>
          <Button to="/rides" variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
