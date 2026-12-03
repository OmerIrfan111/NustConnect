/** Display helpers for rideshare. All times are shown in Pakistan time, whatever the viewer's device zone. */
const TZ = 'Asia/Karachi';

export const formatPKR = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;

export const formatTime = (d) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(d))
    .toUpperCase();

export const formatDate = (d) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(d),
  );

export const formatLongDate = (d) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(d));

export const seatsLabel = (n) => (n <= 0 ? 'Full' : `${n} ${n === 1 ? 'seat' : 'seats'} available`);

/** Today's date (YYYY-MM-DD) in Pakistan time, for date inputs. */
export const todayPKT = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);

export const DEPARTURE_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: 'morning', label: 'Morning (5 AM – 12 PM)' },
  { value: 'afternoon', label: 'Afternoon (12 – 5 PM)' },
  { value: 'evening', label: 'Evening (5 PM – 12 AM)' },
  { value: 'night', label: 'Night (12 – 5 AM)' },
];

export const PRICE_OPTIONS = [
  { value: '', label: 'Any price' },
  { value: '200', label: 'Up to PKR 200' },
  { value: '300', label: 'Up to PKR 300' },
  { value: '500', label: 'Up to PKR 500' },
  { value: '1000', label: 'Up to PKR 1,000' },
];

export const SEAT_OPTIONS = [
  { value: '', label: 'Any' },
  { value: '1', label: '1 or more' },
  { value: '2', label: '2 or more' },
  { value: '3', label: '3 or more' },
];
