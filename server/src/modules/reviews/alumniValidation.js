/** Alumni directory and mentorship rules (pure, unit-tested without a database). */
const { HttpError } = require('../../core/errors');
const { FIELDS, CONTACTS } = require('./models/AlumniProfile');
const { clean, escapeRegex } = require('./validation');

const MAX_SKILLS = 10;

function normalizeSkills(input) {
  const raw = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];
  const out = [];
  for (const s of raw) {
    const tag = clean(String(s ?? '').toLowerCase(), 30);
    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length === MAX_SKILLS) break;
  }
  return out;
}

/** Create / update my alumni profile. Only alumni may have one (checked by the controller). */
function validateProfile(body = {}) {
  const errors = {};
  const headline = clean(body.headline, 120);
  const field = clean(body.field, 20) || 'other';
  const contactPreference = clean(body.contactPreference, 10) || 'in-app';
  let contactValue = '';
  if (headline.length < 3) errors.headline = 'Add a headline, e.g. "Software Engineer at Careem"';
  if (!FIELDS.includes(field)) errors.field = 'Choose a field';
  if (!CONTACTS.includes(contactPreference)) errors.contactPreference = 'Choose how mentees reach you';
  else if (contactPreference === 'email') {
    contactValue = clean(body.contactValue, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(contactValue)) errors.contactValue = 'Enter a valid email address';
  } else if (contactPreference === 'linkedin') {
    contactValue = clean(body.contactValue, 200);
    if (!/^https:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+\/?$/.test(contactValue))
      errors.contactValue = 'Enter your LinkedIn profile link (https://www.linkedin.com/in/…)';
  }
  const batch = clean(body.batch, 10);
  if (batch && !/^(19|20)\d{2}$/.test(batch)) errors.batch = 'Batch is a year, e.g. 2019';
  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  return {
    headline,
    company: clean(body.company, 80),
    field,
    school: clean(body.school, 40),
    batch,
    city: clean(body.city, 60),
    skills: normalizeSkills(body.skills),
    bio: String(body.bio ?? '').trim().slice(0, 1000),
    mentoring: body.mentoring !== false && body.mentoring !== 'false',
    contactPreference,
    contactValue,
  };
}

/** Directory filter. Query: q (name, headline, company, skills), field, school, mentoring=true. */
function buildAlumniFilter(query = {}, { staff = false } = {}) {
  const filter = {};
  if (!staff) filter.hidden = { $ne: true };
  const field = clean(query.field, 20);
  if (FIELDS.includes(field)) filter.field = field;
  const school = clean(query.school, 40);
  if (school) filter.school = school;
  if (query.mentoring === 'true') filter.mentoring = true;
  const q = clean(query.q, 80);
  if (q) {
    const re = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ name: re }, { headline: re }, { company: re }, { skills: re }, { city: re }];
  }
  return filter;
}

function validateMentorshipRequest(body = {}) {
  const errors = {};
  const topic = clean(body.topic, 120);
  const message = String(body.message ?? '').trim().slice(0, 1000);
  if (topic.length < 3) errors.topic = 'What would you like help with? (3+ characters)';
  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  return { topic, message };
}

/**
 * accept / decline: the mentor, while requested. cancel: the student, while requested or accepted.
 * Returns the new status or throws 400 / 403 / 409.
 */
function planMentorshipAction(action, request, user) {
  const isMentor = request.mentorId === user.id;
  const isStudent = request.studentId === user.id;
  if (action === 'accept' || action === 'decline') {
    if (!isMentor) throw new HttpError(403, 'Only the mentor can answer this request');
    if (request.status !== 'requested') throw new HttpError(409, 'This request has already been answered');
    return action === 'accept' ? 'accepted' : 'declined';
  }
  if (action === 'cancel') {
    if (!isStudent) throw new HttpError(403, 'Only the student can cancel this request');
    if (!['requested', 'accepted'].includes(request.status)) throw new HttpError(409, 'This request is already closed');
    return 'cancelled';
  }
  throw new HttpError(400, 'Action must be accept, decline or cancel');
}

module.exports = {
  validateProfile,
  buildAlumniFilter,
  validateMentorshipRequest,
  planMentorshipAction,
  normalizeSkills,
  MAX_SKILLS,
};
