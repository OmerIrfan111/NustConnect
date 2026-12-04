/** WF-05 tabs, in design order. `singular` is used in the Write a Review form. */
export const TYPES = [
  { value: 'teacher', label: 'Teachers', singular: 'Teacher' },
  { value: 'cafe', label: 'Cafes', singular: 'Cafe' },
  { value: 'hostel', label: 'Hostels', singular: 'Hostel' },
  { value: 'mess', label: 'Mess', singular: 'Mess' },
  { value: 'school', label: 'Schools', singular: 'School' },
];
export const TYPE = Object.fromEntries(TYPES.map((t) => [t.value, t]));

export const RATINGS = [
  { value: '', label: 'Any rating' },
  { value: '4', label: '4 stars & up' },
  { value: '3', label: '3 stars & up' },
  { value: '2', label: '2 stars & up' },
];

export const DEPARTMENTS = ['SEECS', 'SMME', 'NBS', 'SCME', 'SCEE', 'S3H', 'SADA', 'ASAB', 'SNS'];

export const formatDate = (d) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  }).format(new Date(d));
