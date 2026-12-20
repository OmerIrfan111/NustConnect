/**
 * Alumni directory and mentorship (FR-12). Alumni opt in with a profile; students browse it and send mentorship requests.
 * Privacy: a mentor's email / LinkedIn is returned only to the mentor and to students whose request was accepted.
 */
const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const AlumniProfile = require('../models/AlumniProfile');
const Mentorship = require('../models/Mentorship');
const {
  validateProfile,
  buildAlumniFilter,
  validateMentorshipRequest,
  planMentorshipAction,
} = require('../alumniValidation');
const { notifyUser } = require('../notifyHelper');

const isStaff = (user) => user && (user.role === 'moderator' || user.role === 'admin');
const MAX_OPEN_REQUESTS = 5; // live requests a student may have at once

async function findProfile(id, user, { withContact = false } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Profile not found');
  const q = AlumniProfile.findById(id);
  const profile = withContact ? await q.select('+contactValue') : await q;
  if (!profile || (profile.hidden && !isStaff(user) && profile.userId !== user.id))
    throw new HttpError(404, 'Profile not found');
  return profile;
}

/** GET /alumni: the directory. */
async function listAlumni(req, res) {
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 30));
  const filter = buildAlumniFilter(req.query, { staff: isStaff(req.user) });
  const [rows, total] = await Promise.all([
    AlumniProfile.find(filter).sort({ mentoring: -1, name: 1 }).limit(limit),
    AlumniProfile.countDocuments(filter),
  ]);
  res.json({ alumni: rows.map((p) => p.toPublic()), total });
}

/** GET /alumni/me: my own profile (alumni), or null. */
async function myProfile(req, res) {
  const profile = await AlumniProfile.findOne({ userId: req.user.id }).select('+contactValue');
  res.json({ profile: profile ? profile.toPublic({ contact: profile.contactValue || '' }) : null, canCreate: req.user.role === 'alumni' });
}

/** PUT /alumni/me: create or update my profile. Alumni only. */
async function saveProfile(req, res) {
  if (req.user.role !== 'alumni') throw new HttpError(403, 'Only alumni can join the directory');
  const data = validateProfile(req.body);
  const profile = await AlumniProfile.findOneAndUpdate(
    { userId: req.user.id },
    { $set: { ...data, name: req.user.name, verified: Boolean(req.user.verified) }, $setOnInsert: { userId: req.user.id } },
    { new: true, upsert: true },
  ).select('+contactValue');
  res.json({ profile: profile.toPublic({ contact: profile.contactValue || '' }) });
}

/** DELETE /alumni/me: leave the directory; open requests to me are declined. */
async function deleteProfile(req, res) {
  const profile = await AlumniProfile.findOne({ userId: req.user.id });
  if (!profile) throw new HttpError(404, 'You are not in the directory');
  await Mentorship.updateMany(
    { profileId: String(profile._id), status: 'requested' },
    { $set: { status: 'declined', respondedAt: new Date() } },
  );
  await AlumniProfile.deleteOne({ _id: profile._id });
  res.status(204).end();
}

/** GET /alumni/:id: one profile, my request to them (if any), and their contact once a request is accepted. */
async function getAlumnus(req, res) {
  const profile = await findProfile(req.params.id, req.user, { withContact: true });
  const isMe = profile.userId === req.user.id;
  const request = isMe
    ? null
    : await Mentorship.findOne({ profileId: String(profile._id), studentId: req.user.id }).sort({ createdAt: -1 });
  const accepted = request?.status === 'accepted';
  const showContact = profile.contactPreference !== 'in-app' && (isMe || accepted);
  res.json({
    profile: profile.toPublic(showContact ? { contact: profile.contactValue || '' } : {}),
    isMe,
    myRequest: request ? request.toPublic() : null,
  });
}

/** POST /alumni/:id/mentorship: a student asks for mentorship. */
async function requestMentorship(req, res) {
  const profile = await findProfile(req.params.id, req.user);
  if (profile.userId === req.user.id) throw new HttpError(409, 'You cannot request mentorship from yourself');
  if (!profile.mentoring) throw new HttpError(409, `${profile.name} is not taking mentees right now`);
  const data = validateMentorshipRequest(req.body);
  const live = { $in: ['requested', 'accepted'] };
  if (await Mentorship.findOne({ profileId: String(profile._id), studentId: req.user.id, status: live }))
    throw new HttpError(409, `You already have a request with ${profile.name}`);
  if ((await Mentorship.countDocuments({ studentId: req.user.id, status: 'requested' })) >= MAX_OPEN_REQUESTS)
    throw new HttpError(409, `You can have at most ${MAX_OPEN_REQUESTS} pending requests`);
  let request;
  try {
    request = await Mentorship.create({
      ...data,
      profileId: String(profile._id),
      mentorId: profile.userId,
      mentorName: profile.name,
      studentId: req.user.id,
      studentName: req.user.name,
    });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, `You already have a request with ${profile.name}`);
    throw err;
  }
  await notifyUser(profile.userId, {
    type: 'reviews',
    title: 'New mentorship request',
    body: `${req.user.name} asked for mentorship: "${data.topic}".`,
    link: '/alumni/requests',
    important: true,
  });
  res.status(201).json({ request: request.toPublic() });
}

/** GET /mentorship: requests I received (as a mentor) and requests I sent (as a student). */
async function myMentorship(req, res) {
  const [received, sent] = await Promise.all([
    Mentorship.find({ mentorId: req.user.id }).sort({ createdAt: -1 }).limit(100),
    Mentorship.find({ studentId: req.user.id }).sort({ createdAt: -1 }).limit(100),
  ]);
  res.json({ received: received.map((r) => r.toPublic()), sent: sent.map((r) => r.toPublic()) });
}

/** PATCH /mentorship/:id { action }: mentor accepts / declines, student cancels. The other side is notified. */
async function updateMentorship(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Request not found');
  const request = await Mentorship.findById(req.params.id);
  if (!request || (request.mentorId !== req.user.id && request.studentId !== req.user.id))
    throw new HttpError(404, 'Request not found');
  const status = planMentorshipAction(String(req.body?.action || ''), request, req.user);
  const updated = await Mentorship.findOneAndUpdate(
    { _id: request._id, status: request.status },
    { $set: { status, respondedAt: new Date() } },
    { new: true },
  );
  if (!updated) throw new HttpError(409, 'This request changed in the meantime; reload and try again');

  if (status === 'cancelled') {
    await notifyUser(request.mentorId, {
      type: 'reviews',
      title: 'Mentorship request withdrawn',
      body: `${request.studentName} withdrew the request "${request.topic}".`,
      link: '/alumni/requests',
    });
  } else {
    await notifyUser(request.studentId, {
      type: 'reviews',
      title: status === 'accepted' ? 'Mentorship request accepted' : 'Mentorship request declined',
      body:
        status === 'accepted'
          ? `${request.mentorName} accepted your request "${request.topic}". Their contact details are on their profile.`
          : `${request.mentorName} cannot take your request "${request.topic}" right now.`,
      link: `/alumni/${request.profileId}`,
      important: status === 'accepted',
    });
  }
  res.json({ request: updated.toPublic() });
}

module.exports = {
  listAlumni,
  myProfile,
  saveProfile,
  deleteProfile,
  getAlumnus,
  requestMentorship,
  myMentorship,
  updateMentorship,
};
