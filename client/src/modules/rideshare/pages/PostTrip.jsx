import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader } from '@core/ui';
import { todayPKT } from '../format.js';
import styles from './Trips.module.css';

const EMPTY = {
  title: '',
  destination: '',
  date: '',
  time: '',
  endDate: '',
  meetingPoint: '',
  description: '',
  visibility: 'open',
  rideId: '',
  billId: '',
};

const pktParts = (d) => {
  const iso = new Date(new Date(d).getTime() + 5 * 3600000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
};

function validate(f) {
  const e = {};
  if (f.title.trim().length < 3) e.title = 'Give the trip a name (3+ characters)';
  if (f.destination.trim().length < 2) e.destination = 'Enter where you are going';
  if (!f.date) e.date = 'Choose a date';
  if (!f.time) e.time = 'Choose a start time';
  if (f.endDate && f.date && f.endDate < f.date) e.endDate = 'The trip must end after it starts';
  return e;
}

/** Plan a trip (/trips/new) and Edit trip (/trips/:id/edit, organizer only). */
export default function PostTrip() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState(editing ? 'loading' : 'ready');

  useEffect(() => {
    if (!editing) return;
    let alive = true;
    http
      .get(`/rideshare/trips/${id}`)
      .then(({ data }) => {
        if (!alive) return;
        if (!data.isOrganizer) return setLoadState('forbidden');
        const t = data.trip;
        setForm({
          title: t.title,
          destination: t.destination,
          ...pktParts(t.startAt),
          endDate: t.endAt ? pktParts(t.endAt).date : '',
          meetingPoint: t.meetingPoint || '',
          description: t.description || '',
          visibility: t.visibility,
          rideId: t.rideId || '',
          billId: t.billId || '',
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
      const { data } = editing
        ? await http.patch(`/rideshare/trips/${id}`, form)
        : await http.post('/rideshare/trips', form);
      navigate(`/trips/${data.trip.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not save the trip.');
      setBusy(false);
    }
  };

  const backTo = editing ? `/trips/${id}` : '/trips';
  if (loadState === 'loading') return <Loading label="Loading trip" />;
  if (loadState !== 'ready') {
    return (
      <div className={styles.page}>
        <ErrorState
          message={loadState === 'forbidden' ? 'Only the organizer can edit this trip.' : 'Could not load the trip.'}
        />
      </div>
    );
  }

  return (
    <div className={`${styles.page} ${styles.narrow}`}>
      <Link to={backTo} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> {editing ? 'Back to the trip' : 'Back to Trips'}
      </Link>
      <PageHeader
        title={editing ? 'Edit trip' : 'Plan a trip'}
        subtitle={
          editing
            ? 'Everyone on the trip gets a notification when you save.'
            : 'Set the date and place, then invite people and collect RSVPs.'
        }
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}
        <Input label="Trip name" placeholder="e.g. Margalla Trail 5 hike" {...field('title')} />
        <div className={styles.row}>
          <Input label="Destination" placeholder="e.g. Trail 5, Islamabad" {...field('destination')} />
          <Input label="Meeting point (optional)" placeholder="e.g. NUST Gate 1" {...field('meetingPoint')} />
        </div>
        <div className={styles.row}>
          <Input label="Date" type="date" min={todayPKT()} {...field('date')} />
          <Input label="Start time" type="time" hint="Pakistan time" {...field('time')} />
        </div>
        <div className={styles.row}>
          <Input
            label="End date (optional)"
            type="date"
            min={form.date || todayPKT()}
            hint="For trips longer than a day"
            {...field('endDate')}
          />
          <Input as="select" label="Who can see it" {...field('visibility')}>
            <option value="open">Open: any NUST student can join</option>
            <option value="invite">Invite only</option>
          </Input>
        </div>
        <Input
          as="textarea"
          rows={4}
          label="Description (optional)"
          placeholder="Plan, what to bring, costs…"
          {...field('description')}
        />
        <div className={styles.row}>
          <Input
            label="Linked ride (optional)"
            placeholder="Paste a ride link"
            hint="e.g. a ride you posted for the trip"
            {...field('rideId')}
          />
          <Input
            label="Linked bill (optional)"
            placeholder="Paste a bill link"
            hint="Split costs in Bill Splitting"
            {...field('billId')}
          />
        </div>
        <div className={styles.actions}>
          <Button type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Create trip'}
          </Button>
          <Button to={backTo} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
