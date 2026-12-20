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

/** Opportunities board types (FR-5, mirrors server Opportunity model). */
export const OPPORTUNITY_TYPES = [
  { value: 'internship', label: 'Internships', single: 'Internship', hint: 'Summer or semester internship' },
  { value: 'job', label: 'Jobs', single: 'Job', hint: 'Full-time or part-time role' },
  { value: 'referral', label: 'Referrals', single: 'Referral', hint: 'Alumni or student employee referral' },
];

export const OPPORTUNITY_LABEL = Object.fromEntries(OPPORTUNITY_TYPES.map((t) => [t.value, t.single]));
export const OPPORTUNITY_BADGE = { internship: 'available', job: 'neutral', referral: 'new' };

/** Formats an ISO deadline into YYYY-MM-DD in Pakistan time for `<input type="date">`. */
export function toDateInputValue(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d);
}

/** Human-readable deadline label ("Closes in 5 days" / "Closes today" / "Closed"). */
export function deadlineStatus(deadline, now = Date.now()) {
  const dueMs = new Date(deadline).getTime();
  if (Number.isNaN(dueMs) || dueMs < now) {
    return { closed: true, urgent: false, label: 'Closed' };
  }
  const diffMs = dueMs - now;
  const hoursLeft = diffMs / 3600000;
  if (hoursLeft < 24) {
    return { closed: false, urgent: true, label: 'Closes today' };
  }
  const days = Math.ceil(diffMs / 86400000);
  if (days === 1) {
    return { closed: false, urgent: true, label: 'Closes tomorrow' };
  }
  return { closed: false, urgent: days <= 3, label: `Closes in ${days} days` };
}

/** Alumni directory (FR-12). */
export const ALUMNI_FIELDS = [
  { value: 'software', label: 'Software' },
  { value: 'data', label: 'Data & AI' },
  { value: 'electrical', label: 'Electrical & electronics' },
  { value: 'mechanical', label: 'Mechanical' },
  { value: 'civil', label: 'Civil & environment' },
  { value: 'business', label: 'Business & product' },
  { value: 'research', label: 'Research & academia' },
  { value: 'design', label: 'Design' },
  { value: 'other', label: 'Other' },
];
export const ALUMNI_FIELD = Object.fromEntries(ALUMNI_FIELDS.map((f) => [f.value, f.label]));
export const MENTOR_CONTACTS = [
  { value: 'in-app', label: 'In-app notifications only' },
  { value: 'email', label: 'Email' },
  { value: 'linkedin', label: 'LinkedIn' },
];
export const MENTORSHIP_STATUS = {
  requested: ['new', 'Pending'],
  accepted: ['verified', 'Accepted'],
  declined: ['full', 'Declined'],
  cancelled: ['full', 'Withdrawn'],
};
