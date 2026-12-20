/**
 * Real-stack smoke test: drives the running API with real sessions (cookies + CSRF) and checks the database directly
 * for the privacy rules. Not part of `npm test` (it needs a running server and a seeded MongoDB).
 *
 *   npm run seed -- all && npm run dev        # in one terminal
 *   npm run smoke                             # in another (repo root)
 *
 * SMOKE_BASE overrides the API base URL (default http://localhost:<PORT from .env>). Uses the demo accounts from the
 * auth seed (password SEED_DEMO_PASSWORD or the dev default). Creates its own records, tagged "[smoke]".
 *
 * Each run signs in about nine times. The auth limiter allows AUTH_RATE_LIMIT_MAX (default 20) per 15 minutes per IP,
 * so raise it in your local .env if you re-run the smoke test often (a 429 on login means the limiter is working).
 */
const mongoose = require('mongoose');
const config = require('../src/core/config');
const { demoPassword } = require('../src/modules/auth/seed');

const BASE = process.env.SMOKE_BASE || `http://localhost:${config.port}`;
const PASSWORD = demoPassword();
const RUN = Date.now().toString(36);

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✗ ${name}${detail !== undefined ? `\n      ${JSON.stringify(detail).slice(0, 400)}` : ''}`);
  }
}
const section = (title) => console.log(`\n${title}`);

/** Minimal cookie-jar client that echoes XSRF-TOKEN as X-XSRF-TOKEN, like the real axios client. */
class Agent {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }

  async req(method, path, body, { csrf = true, headers = {} } = {}) {
    const h = { ...headers };
    if (this.cookies.size) h.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (csrf && this.cookies.has('XSRF-TOKEN')) h['X-XSRF-TOKEN'] = decodeURIComponent(this.cookies.get('XSRF-TOKEN'));
    if (body !== undefined) h['content-type'] = 'application/json';
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i);
      const v = pair.slice(i + 1);
      if (v === '' || /expires=Thu, 01 Jan 1970/i.test(c) || /max-age=0/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data };
  }

  get(p, o) {
    return this.req('GET', p, undefined, o);
  }
  post(p, b, o) {
    return this.req('POST', p, b ?? {}, o);
  }
  put(p, b, o) {
    return this.req('PUT', p, b, o);
  }
  patch(p, b, o) {
    return this.req('PATCH', p, b ?? {}, o);
  }
  del(p, b, o) {
    return this.req('DELETE', p, b, o);
  }

  async login(email) {
    const r = await this.post('/api/auth/login', { email, password: PASSWORD });
    this.user = r.data?.user ?? r.data;
    return r;
  }
}

const hasKeyDeep = (obj, keys) => JSON.stringify(obj ?? {}).match(new RegExp(`"(${keys.join('|')})"\\s*:`)) !== null;
const list = (data, ...keys) => {
  if (Array.isArray(data)) return data;
  for (const k of keys) if (Array.isArray(data?.[k])) return data[k];
  return [];
};
const idOf = (x) => x?.id ?? x?._id;

async function main() {
  console.log(`NUSTConnect smoke test against ${BASE} (run ${RUN})`);
  const guest = new Agent('guest');
  const student = new Agent('student');
  const alumni = new Agent('alumni');
  const moderator = new Agent('moderator');
  const admin = new Agent('admin');

  // ------------------------------------------------------------------ core
  section('core');
  const health = await guest.get('/api/health');
  check('health reports a connected database', health.status === 200 && health.data?.db === 'connected', health.data);
  for (const slug of [
    'auth',
    'dashboard',
    'admin',
    'rideshare',
    'marketplace',
    'reviews',
    'lostfound',
    'support',
    'campus',
  ]) {
    const r = await guest.get(`/api/${slug}/ping`);
    check(`/api/${slug}/ping`, r.status === 200, r.data);
  }

  // ------------------------------------------------------------------ auth
  section('auth');
  for (const [agent, email, role] of [
    [student, 'demo.student@students.nust.edu.pk', 'student'],
    [alumni, 'demo.alumni@students.nust.edu.pk', 'alumni'],
    [moderator, 'demo.moderator@nust.edu.pk', 'moderator'],
    [admin, 'demo.admin@nust.edu.pk', 'admin'],
  ]) {
    const r = await agent.login(email);
    check(`login as demo ${role}`, r.status === 200 && agent.cookies.size > 0, r.data);
    const me = await agent.get('/api/auth/me');
    agent.user = me.data?.user ?? me.data;
    check(`/me returns role ${role}`, me.status === 200 && agent.user?.role === role, me.data);
  }
  check(
    'session is not returned with a password hash',
    !hasKeyDeep(student.user, ['passwordHash', 'password']),
    student.user,
  );

  const wrong = await new Agent('x').post('/api/auth/login', {
    email: 'demo.student@students.nust.edu.pk',
    password: 'Wrong12345',
  });
  const unknown = await new Agent('x').post('/api/auth/login', {
    email: `nobody.${RUN}@students.nust.edu.pk`,
    password: 'Wrong12345',
  });
  check('wrong password is 401', wrong.status === 401, wrong);
  check(
    'unknown email answers the same as a wrong password',
    unknown.status === wrong.status && unknown.data?.message === wrong.data?.message,
    [wrong.data, unknown.data],
  );

  const outsider = await new Agent('x').post('/api/auth/register', {
    name: 'Out Sider',
    email: `out.${RUN}@gmail.com`,
    department: 'SEECS',
    batch: '2024',
    password: 'Passw0rd1',
    confirmPassword: 'Passw0rd1',
    acceptTerms: true,
  });
  check('non-NUST email is rejected by the server', outsider.status === 400, outsider.data);

  const fresh = new Agent('fresh');
  const freshEmail = `smoke.${RUN}@students.nust.edu.pk`;
  const reg = await fresh.post('/api/auth/register', {
    name: 'Smoke Tester',
    email: freshEmail,
    department: 'SEECS',
    batch: '2024',
    password: 'Passw0rd1',
    confirmPassword: 'Passw0rd1',
    acceptTerms: true,
  });
  check('register with a NUST email', reg.status === 201, reg.data);
  const freshMe = await fresh.get('/api/auth/me');
  check(
    'a new account starts unverified',
    freshMe.data?.user?.verified === false || freshMe.data?.verified === false,
    freshMe.data,
  );
  const unverifiedLookup = await fresh.get('/api/auth/users/lookup?q=Demo');
  check('unverified account is refused on verified-only routes', unverifiedLookup.status === 403, unverifiedLookup);

  const lookup = await student.get('/api/auth/users/lookup?q=Demo');
  const people = list(lookup.data, 'users', 'results');
  check('user lookup finds the demo accounts', lookup.status === 200 && people.length >= 3, lookup.data);
  check('user lookup never returns email or phone', !hasKeyDeep(lookup.data, ['email', 'phone']), lookup.data);

  const noCsrf = await student.patch('/api/auth/settings', { emailNotifications: true }, { csrf: false });
  check('state-changing request without the CSRF header is refused', noCsrf.status === 403, noCsrf);

  // ------------------------------------------------------------------ roles
  section('roles');
  const auditAsStudent = await student.get('/api/admin/audit');
  const auditAsModerator = await moderator.get('/api/admin/audit');
  const auditAsAdmin = await admin.get('/api/admin/audit');
  check('student cannot read the audit log', auditAsStudent.status === 403, auditAsStudent.status);
  check('moderator cannot read the audit log (admin only)', auditAsModerator.status === 403, auditAsModerator.status);
  check('admin can read the audit log', auditAsAdmin.status === 200, auditAsAdmin.status);
  const queueAsStudent = await student.get('/api/admin/reports');
  const queueAsModerator = await moderator.get('/api/admin/reports');
  check('student cannot read the moderation queue', queueAsStudent.status === 403, queueAsStudent.status);
  check('moderator can read the moderation queue', queueAsModerator.status === 200, queueAsModerator.status);
  const guestBills = await guest.get('/api/campus/bills');
  check('guest is refused on signed-in routes (401)', guestBills.status === 401, guestBills.status);

  // ------------------------------------------------------------------ campus (+ notify through the dashboard)
  section('campus');
  const locations = await guest.get('/api/campus/locations');
  const locs = list(locations.data, 'locations');
  check('guest can read campus locations', locations.status === 200 && locs.length > 0, locations.status);
  check(
    'locations follow the contract shape',
    locs.every((l) => idOf(l) && l.name && l.category && typeof l.lat === 'number' && typeof l.lng === 'number'),
    locs[0],
  );
  const guides = await guest.get('/api/campus/guides');
  check(
    'guest can read the freshie guide',
    guides.status === 200 && list(guides.data, 'guides').length > 0,
    guides.status,
  );

  const unreadBefore = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  const bill = await student.post('/api/campus/bills', {
    title: `[smoke] Murree trip fuel ${RUN}`,
    total: 3000,
    splitMethod: 'equal',
    participants: [alumni.user, moderator.user].map((u) => ({ userId: u.id, name: u.name, verified: true })),
  });
  const billData = bill.data?.bill ?? bill.data;
  const billId = idOf(billData);
  check('create a bill with 3 people', bill.status === 201 && billId, bill.data);
  const shares = (billData?.participants ?? []).map((p) => p.owedCents);
  check(
    'equal split sums exactly to the total',
    shares.length === 3 && shares.reduce((a, b) => a + b, 0) === 300000,
    shares,
  );
  const billAsAdmin = await admin.get(`/api/campus/bills/${billId}`);
  check('a non-participant (even an admin) cannot open the bill', billAsAdmin.status === 403, billAsAdmin.status);
  const billAsAlumni = await alumni.get(`/api/campus/bills/${billId}`);
  check('a participant can open the bill', billAsAlumni.status === 200, billAsAlumni.status);
  const unreadAfter = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  check('bill creation notifies participants through dashboard notify()', unreadAfter > unreadBefore, {
    unreadBefore,
    unreadAfter,
  });

  // ------------------------------------------------------------------ dashboard
  section('dashboard');
  const notes = await alumni.get('/api/dashboard/notifications?filter=unread');
  const noteList = list(notes.data, 'items', 'notifications');
  check(
    'notifications list includes the bill notification',
    noteList.some((n) => /bill/i.test(`${n.title} ${n.body} ${n.link}`)),
    notes.data,
  );
  const readAll = await alumni.post('/api/dashboard/notifications/read-all');
  const unreadZero = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread;
  check('mark all read clears the unread count', readAll.status < 300 && unreadZero === 0, {
    readAll: readAll.status,
    unreadZero,
  });
  const summary = await student.get('/api/dashboard/summary');
  check(
    'dashboard summary aggregates module providers',
    summary.status === 200 && Array.isArray(summary.data?.stats),
    summary.data,
  );
  const search = await student.get('/api/dashboard/search?q=library');
  check('global search answers', search.status === 200 && Array.isArray(search.data?.groups), search.data);

  // ------------------------------------------------------------------ lost & found (+ moderation)
  section('lostfound');
  const lost = await student.post('/api/lostfound/items', {
    type: 'lost',
    title: `[smoke] Black wallet ${RUN}`,
    description: 'Black leather wallet with a student card, lost near the library.',
    category: 'accessories',
    location: 'Central Library',
    eventDate: new Date().toISOString(),
  });
  const lostId = idOf(lost.data?.item ?? lost.data);
  check('post a lost item', lost.status === 201 && lostId, lost.data);
  const found = await alumni.post('/api/lostfound/items', {
    type: 'found',
    title: `[smoke] Wallet found ${RUN}`,
    description: 'Found a black leather wallet with a student card at the library.',
    category: 'accessories',
    location: 'Central Library',
    eventDate: new Date().toISOString(),
  });
  const foundId = idOf(found.data?.item ?? found.data);
  check('post a found item', found.status === 201 && foundId, found.data);
  const matchesOwner = await student.get(`/api/lostfound/items/${lostId}/matches`);
  const matchesOther = await moderator.get(`/api/lostfound/items/${lostId}/matches`);
  check('owner sees match suggestions', matchesOwner.status === 200, matchesOwner.data);
  check('someone else cannot see the match suggestions', matchesOther.status === 403, matchesOther.status);
  check(
    'masked matching keywords are never returned',
    !hasKeyDeep([lost.data, found.data, matchesOwner.data], ['keywords', 'ocrTextMasked']),
    lost.data,
  );

  const report = await alumni.post('/api/admin/reports', {
    targetType: 'lostitem',
    targetId: lostId,
    reason: 'spam',
    details: '[smoke] test report',
  });
  check('report content (202)', report.status === 202, report.data);
  const queue = list((await moderator.get('/api/admin/reports?status=open')).data, 'reports', 'items');
  const ourReport = queue.find((r) => String(r.targetId) === String(lostId));
  check('report appears in the moderation queue', Boolean(ourReport), queue.slice(0, 2));
  const hide = await moderator.post(`/api/admin/reports/${idOf(ourReport)}/hide`, { note: '[smoke]' });
  check('moderator hides the reported item', hide.status === 200, hide.data);
  const asOther = await alumni.get(`/api/lostfound/items/${lostId}`);
  const asMod = await moderator.get(`/api/lostfound/items/${lostId}`);
  check('hidden item is 404 for students', asOther.status === 404, asOther.status);
  check('hidden item stays visible to moderators', asMod.status === 200, asMod.status);
  const restore = await moderator.post(`/api/admin/reports/${idOf(ourReport)}/restore`, { note: '[smoke]' });
  const afterRestore = await alumni.get(`/api/lostfound/items/${lostId}`);
  check('restore makes it visible again', restore.status === 200 && afterRestore.status === 200, [
    restore.status,
    afterRestore.status,
  ]);
  const audit = list((await admin.get('/api/admin/audit')).data, 'entries', 'items');
  check(
    'hide and restore are in the audit log',
    ['hide', 'restore'].every((a) =>
      audit.some((e) => String(e.action).includes(a) && String(e.targetId) === String(lostId)),
    ),
    audit.slice(0, 3),
  );

  // ------------------------------------------------------------------ support
  section('support');
  const complaint = await student.post('/api/support/complaints', {
    category: 'electrical',
    title: `[smoke] Fan not working ${RUN}`,
    description: 'The ceiling fan in room 12 has stopped working completely.',
    location: 'Hostel 3, room 12',
  });
  const complaintId = idOf(complaint.data?.complaint ?? complaint.data);
  check('submit a complaint', complaint.status === 201 && complaintId, complaint.data);
  const otherRead = await alumni.get(`/api/support/complaints/${complaintId}`);
  check('another student cannot read the complaint', otherRead.status === 403, otherRead.status);
  const staffRead = await moderator.get(`/api/support/complaints/${complaintId}`);
  check('staff can read the complaint', staffRead.status === 200, staffRead.status);
  const badMove = await moderator.patch(`/api/support/complaints/${complaintId}/status`, { status: 'reopened' });
  check('invalid status transition is rejected', badMove.status >= 400 && badMove.status < 500, badMove);
  const ownerUnreadBefore = (await student.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  const goodMove = await moderator.patch(`/api/support/complaints/${complaintId}/status`, {
    status: 'under_review',
    note: '[smoke]',
  });
  check('valid status transition is accepted', goodMove.status === 200, goodMove.data);
  const ownerUnreadAfter = (await student.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  check('status change notifies the complaint owner', ownerUnreadAfter === ownerUnreadBefore + 1, {
    ownerUnreadBefore,
    ownerUnreadAfter,
  });

  const question = `[smoke] anonymous question ${RUN}: where can I get counselling?`;
  const ask = await student.post('/api/support/helpbox', { question });
  check('submit an anonymous help-box question', ask.status === 201 || ask.status === 202, ask.data);
  const faq = await guest.get('/api/support/faq?q=library');
  check('guest can search the FAQ', faq.status === 200, faq.status);

  // ------------------------------------------------------------------ rideshare (Assignment 2 journey 2)
  section('rideshare');
  const sampleRides = await student.get('/api/rideshare/rides');
  check(
    'find a ride lists upcoming rides',
    sampleRides.status === 200 && Array.isArray(sampleRides.data?.rides),
    sampleRides.status,
  );
  const toNust = await student.get('/api/rideshare/rides?to=NUST&maxPrice=250');
  check(
    'search + filters narrow the results',
    toNust.status === 200 && toNust.data.rides.every((r) => /nust/i.test(r.to) && r.pricePerSeat <= 250),
    toNust.data?.rides?.slice(0, 2),
  );
  const pkt = new Date(Date.now() + 5 * 3600000 + 86400000).toISOString().slice(0, 10);
  const posted = await alumni.post('/api/rideshare/rides', {
    from: `[smoke] Islamabad F-7 ${RUN}`,
    to: 'NUST H-12',
    date: pkt,
    time: '08:10',
    seats: 2,
    pricePerSeat: 220,
  });
  const rideIdSmoke = posted.data?.ride?.id;
  check('post a ride', posted.status === 201 && rideIdSmoke, posted.data);
  const driverUnreadBefore = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  const ownReq = await alumni.post(`/api/rideshare/rides/${rideIdSmoke}/requests`, { seats: 1 });
  check('driver cannot request a seat on their own ride', ownReq.status === 409, ownReq.status);
  const seatReq = await student.post(`/api/rideshare/rides/${rideIdSmoke}/requests`, { seats: 1, message: '[smoke]' });
  check(
    'passenger requests a seat',
    seatReq.status === 201 && seatReq.data?.request?.status === 'requested',
    seatReq.data,
  );
  const dupReq = await student.post(`/api/rideshare/rides/${rideIdSmoke}/requests`, { seats: 1 });
  check('a second request on the same ride is refused', dupReq.status === 409, dupReq.status);
  const driverUnreadAfter = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  check('the driver is notified of the request', driverUnreadAfter === driverUnreadBefore + 1, {
    driverUnreadBefore,
    driverUnreadAfter,
  });
  const asDriver = await alumni.get(`/api/rideshare/rides/${rideIdSmoke}`);
  check(
    'the driver sees the request on the ride page',
    asDriver.data?.isDriver === true && asDriver.data?.requests?.length === 1,
    asDriver.data,
  );
  const rideSummary = await student.get('/api/dashboard/summary');
  check(
    'dashboard "Active Rides" comes from rideshare',
    (rideSummary.data?.stats || []).some((s) => s.module === 'rideshare' && s.value >= 1),
    rideSummary.data?.stats,
  );

  // Phase 2: accept / cancel a request, edit and cancel a ride, my rides
  const reqId = seatReq.data?.request?.id;
  const notDriver = await student.patch(`/api/rideshare/requests/${reqId}`, { action: 'accept' });
  check('only the driver can accept a request', notDriver.status === 403, notDriver.status);
  const accepted = await alumni.patch(`/api/rideshare/requests/${reqId}`, { action: 'accept' });
  check(
    'driver accepts the request and the seat is taken',
    accepted.status === 200 && accepted.data?.request?.status === 'accepted' && accepted.data?.ride?.seatsAvailable === 1,
    accepted.data,
  );
  const shrink = await alumni.patch(`/api/rideshare/rides/${rideIdSmoke}`, { seats: 0 });
  check('cannot cut seats below what is accepted', shrink.status === 400, shrink.status);
  const edited = await alumni.patch(`/api/rideshare/rides/${rideIdSmoke}`, { pricePerSeat: 240, seats: 3 });
  check(
    'driver edits the ride (price, seats)',
    edited.status === 200 && edited.data?.ride?.pricePerSeat === 240 && edited.data?.ride?.seatsAvailable === 2,
    edited.data,
  );
  const mine = await student.get('/api/rideshare/mine');
  check(
    'my rides lists the accepted request',
    mine.status === 200 && mine.data.requests.some((x) => x.request.id === reqId && x.request.status === 'accepted'),
    mine.data,
  );
  const cancelledReq = await student.patch(`/api/rideshare/requests/${reqId}`, { action: 'cancel' });
  check(
    'passenger cancels and the seat comes back',
    cancelledReq.status === 200 && cancelledReq.data?.ride?.seatsAvailable === 3,
    cancelledReq.data,
  );
  const cancelRide = await alumni.post(`/api/rideshare/rides/${rideIdSmoke}/cancel`);
  check('driver cancels the ride', cancelRide.status === 200 && cancelRide.data?.ride?.status === 'cancelled', cancelRide.data);
  const lateReq = await student.post(`/api/rideshare/rides/${rideIdSmoke}/requests`, { seats: 1 });
  check('a cancelled ride takes no requests', lateReq.status === 409, lateReq.status);

  // Trips & Meetups
  const tripDay = new Date(Date.now() + 5 * 3600000 + 3 * 86400000).toISOString().slice(0, 10);
  const openTrip = await alumni.post('/api/rideshare/trips', {
    title: `[smoke] Trail 5 hike ${RUN}`,
    destination: 'Trail 5',
    date: tripDay,
    time: '06:00',
    visibility: 'open',
  });
  const openTripId = openTrip.data?.trip?.id;
  check('plan an open trip', openTrip.status === 201 && openTripId, openTrip.data);
  const rsvp = await student.post(`/api/rideshare/trips/${openTripId}/rsvp`, { status: 'going' });
  check(
    'a student RSVPs going',
    rsvp.status === 200 && rsvp.data?.trip?.myStatus === 'going' && rsvp.data?.trip?.counts?.going === 2,
    rsvp.data,
  );
  const tripSearch = await student.get(`/api/dashboard/search?q=${encodeURIComponent(`Trail 5 hike ${RUN}`)}`);
  check(
    'search finds the open trip',
    JSON.stringify(tripSearch.data ?? {}).includes(`/trips/${openTripId}`),
    tripSearch.status,
  );
  const inviteTrip = await alumni.post('/api/rideshare/trips', {
    title: `[smoke] Private dinner ${RUN}`,
    destination: 'F-7 Markaz',
    date: tripDay,
    time: '20:00',
    visibility: 'invite',
  });
  const inviteTripId = inviteTrip.data?.trip?.id;
  const hiddenFromStudent = await student.get(`/api/rideshare/trips/${inviteTripId}`);
  check('an invite-only trip is hidden from others', hiddenFromStudent.status === 404, hiddenFromStudent.status);
  const invited = await alumni.post(`/api/rideshare/trips/${inviteTripId}/invite`, {
    users: [{ id: student.user?.id, name: student.user?.name }],
  });
  check('the organizer invites a student', invited.status === 200 && invited.data?.invited === 1, invited.data);
  const seenByInvitee = await student.get(`/api/rideshare/trips/${inviteTripId}`);
  check(
    'the invitee can now open the trip',
    seenByInvitee.status === 200 && seenByInvitee.data?.trip?.myStatus === 'invited',
    seenByInvitee.data,
  );
  const studentCancel = await student.post(`/api/rideshare/trips/${inviteTripId}/cancel`);
  check('only the organizer can cancel a trip', studentCancel.status === 403, studentCancel.status);
  const tripCancelled = await alumni.post(`/api/rideshare/trips/${inviteTripId}/cancel`);
  check(
    'the organizer cancels the trip',
    tripCancelled.status === 200 && tripCancelled.data?.trip?.status === 'cancelled',
    tripCancelled.data,
  );
  const eventsCard = await alumni.get('/api/dashboard/summary');
  check(
    'dashboard "Upcoming Events" comes from trips',
    (eventsCard.data?.stats || []).some((s) => s.module === 'rideshare' && s.label === 'Upcoming Events' && s.value >= 1),
    eventsCard.data?.stats,
  );

  // ------------------------------------------------------------------ marketplace (Assignment 2 journey 3a + CRUD)
  section('marketplace');
  const market = await student.get('/api/marketplace/items?category=electronics&sort=price-asc');
  const prices = (market.data?.items || []).map((i) => i.price);
  check(
    'category chip + sort come from the database',
    market.status === 200 &&
      prices.every((p, i) => i === 0 || prices[i - 1] <= p) &&
      market.data.items.every((i) => i.category === 'electronics'),
    prices,
  );
  const listed = await alumni.post('/api/marketplace/items', {
    title: `[smoke] Graphing Calculator ${RUN}`,
    description: 'TI-84 Plus, works fine, cover included.',
    category: 'electronics',
    condition: 'good',
    price: 6000,
  });
  const itemId = listed.data?.item?.id;
  check('post an item', listed.status === 201 && itemId, listed.data);
  const sellerUnreadBefore = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  const interest = await student.post(`/api/marketplace/items/${itemId}/interest`);
  await student.post(`/api/marketplace/items/${itemId}/interest`);
  const sellerUnreadAfter = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  check(
    'contact seller notifies the seller exactly once',
    interest.status === 200 && sellerUnreadAfter === sellerUnreadBefore + 1,
    { sellerUnreadBefore, sellerUnreadAfter },
  );
  const itemView = await student.get(`/api/marketplace/items/${itemId}`);
  check(
    'item details never expose who contacted the seller',
    itemView.status === 200 && !hasKeyDeep(itemView.data, ['interestedIds']),
    Object.keys(itemView.data || {}),
  );
  // Phase 2: FYP/ESE hardware fields, contact preference, edit, renew
  const kit = await alumni.post('/api/marketplace/items', {
    title: `[smoke] ESP32 robot kit ${RUN}`,
    description: 'ESP32, motor driver and chassis from an ESE project.',
    category: 'fyp',
    condition: 'good',
    price: 5000,
    projectType: 'ese',
    hardwareCondition: 'working',
    components: 'ESP32 DevKit\nL298N motor driver',
    contactPreference: 'phone',
    contactValue: '0300 7654321',
  });
  const kitId = kit.data?.item?.id;
  check(
    'post FYP/ESE hardware with components',
    kit.status === 201 && kit.data?.item?.hardware?.components?.length === 2,
    kit.data,
  );
  const kitFound = await student.get(`/api/marketplace/items?category=fyp&projectType=ese&q=L298N`);
  check('search matches components and the project type filter', kitFound.data?.items?.some((i) => i.id === kitId), kitFound.data?.total);
  const kitBefore = await student.get(`/api/marketplace/items/${kitId}`);
  check(
    'the seller phone stays hidden before Contact Seller',
    kitBefore.status === 200 && !JSON.stringify(kitBefore.data).includes('7654321'),
    kitBefore.data?.item?.contact,
  );
  const kitContact = await student.post(`/api/marketplace/items/${kitId}/interest`);
  const kitAfter = await student.get(`/api/marketplace/items/${kitId}`);
  check(
    'after Contact Seller the buyer sees the phone',
    kitContact.data?.contact === '0300-7654321' && kitAfter.data?.item?.contact === '0300-7654321',
    [kitContact.data, kitAfter.data?.item?.contact],
  );
  const kitEditOther = await student.patch(`/api/marketplace/items/${kitId}`, { price: 1 });
  const buyerUnreadBefore = (await student.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  const kitEdit = await alumni.patch(`/api/marketplace/items/${kitId}`, { price: 4200, contactPreference: 'in-app' });
  const buyerUnreadAfter = (await student.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  check(
    'only the seller edits; a price drop notifies the buyer',
    kitEditOther.status === 403 && kitEdit.status === 200 && kitEdit.data?.item?.price === 4200 && buyerUnreadAfter === buyerUnreadBefore + 1,
    [kitEditOther.status, kitEdit.status, buyerUnreadBefore, buyerUnreadAfter],
  );
  const kitInApp = await student.get(`/api/marketplace/items/${kitId}`);
  check('switching to in-app hides the phone again', !JSON.stringify(kitInApp.data).includes('7654321'), kitInApp.data?.item);
  const kitRenew = await alumni.post(`/api/marketplace/items/${kitId}/renew`);
  check('the seller can renew a listing', kitRenew.status === 200 && kitRenew.data?.item?.archived === false, kitRenew.data);
  await alumni.del(`/api/marketplace/items/${kitId}`);

  const soldByOther = await student.patch(`/api/marketplace/items/${itemId}/status`, { status: 'sold' });
  const soldBySeller = await alumni.patch(`/api/marketplace/items/${itemId}/status`, { status: 'sold' });
  check(
    'only the seller can mark the item sold',
    soldByOther.status === 403 && soldBySeller.data?.item?.status === 'sold',
    [soldByOther.status, soldBySeller.status],
  );
  const afterSold = await student.get(`/api/marketplace/items?q=${encodeURIComponent(`Graphing Calculator ${RUN}`)}`);
  check('sold items drop out of the default list', afterSold.data?.total === 0, afterSold.data?.total);
  const delOther = await student.del(`/api/marketplace/items/${itemId}`);
  const delSeller = await alumni.del(`/api/marketplace/items/${itemId}`);
  const goneItem = await student.get(`/api/marketplace/items/${itemId}`);
  check(
    'only the seller can delete; then it is gone',
    delOther.status === 403 && delSeller.status === 204 && goneItem.status === 404,
    [delOther.status, delSeller.status, goneItem.status],
  );

  // SkillSwap & Team Finder
  const post = await alumni.post('/api/marketplace/skills', {
    kind: 'offer',
    title: `[smoke] Python tutoring ${RUN}`,
    description: 'Happy to help with CS-101 problem sets.',
    skills: 'python, smoke-test',
  });
  const postId = post.data?.post?.id;
  check('post a SkillSwap offer', post.status === 201 && postId, post.data);
  const skillFound = await student.get('/api/marketplace/skills?kind=offer&skill=smoke-test');
  check(
    'skill filter comes from the database',
    skillFound.data?.posts?.some((p) => p.id === postId),
    skillFound.data?.total,
  );
  const skillUnreadBefore = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  await student.post(`/api/marketplace/skills/${postId}/interest`);
  await student.post(`/api/marketplace/skills/${postId}/interest`);
  const skillUnreadAfter = (await alumni.get('/api/dashboard/notifications/unread-count')).data?.unread ?? 0;
  check('contacting a post notifies the author exactly once', skillUnreadAfter === skillUnreadBefore + 1, [
    skillUnreadBefore,
    skillUnreadAfter,
  ]);
  const editOther = await student.patch(`/api/marketplace/skills/${postId}`, { title: 'Hijacked' });
  const closeOwn = await alumni.patch(`/api/marketplace/skills/${postId}`, { status: 'closed' });
  check(
    'only the author can edit or close a post',
    editOther.status === 403 && closeOwn.data?.post?.status === 'closed',
    [editOther.status, closeOwn.status],
  );
  const skillDelOther = await student.del(`/api/marketplace/skills/${postId}`);
  const skillDelOwn = await alumni.del(`/api/marketplace/skills/${postId}`);
  check('only the author can delete a post', skillDelOther.status === 403 && skillDelOwn.status === 204, [
    skillDelOther.status,
    skillDelOwn.status,
  ]);

  // ------------------------------------------------------------------ reviews (Assignment 2 journey 3b)
  section('reviews');
  const cafes = (await student.get('/api/reviews/entities?type=cafe')).data?.entities || [];
  check('review hub lists places with their average rating', cafes.length > 0, cafes.length);
  const popularList = (await student.get('/api/reviews/popular?type=teacher')).data?.popular || [];
  const avgs = popularList.map((p) => p.avgRating);
  check(
    'popular on campus is ranked by average rating',
    avgs.every((a, i) => i === 0 || avgs[i - 1] >= a),
    avgs,
  );
  const filteredReviews = await student.get('/api/reviews/reviews?type=teacher&minRating=4');
  check(
    'tab + rating filter',
    filteredReviews.data.reviews.every((r) => r.entity.type === 'teacher' && r.rating >= 4),
    filteredReviews.data.total,
  );
  check('reviews never expose the author id', !hasKeyDeep(filteredReviews.data, ['authorId']), null);
  const target = cafes[0];
  const before = target.avgRating;
  const written = await student.post('/api/reviews/reviews', {
    entityId: target.id,
    rating: 1,
    title: `[smoke] review ${RUN}`,
    body: 'Smoke test review, removed at the end of the run.',
    anonymous: true,
  });
  check(
    'write an anonymous review',
    written.status === 201 && written.data?.review?.author?.name === 'Anonymous Student',
    written.data,
  );
  const again = await student.post('/api/reviews/reviews', {
    entityId: target.id,
    rating: 5,
    title: 'Again',
    body: 'A second review of the same place should be refused.',
  });
  check('one review per student per place', again.status === 409, again.status);
  const after = ((await student.get('/api/reviews/entities?type=cafe')).data?.entities || []).find(
    (e) => e.id === target.id,
  );
  check(
    'average rating recalculates',
    after && after.reviewCount === target.reviewCount + 1 && (before === null || after.avgRating <= before),
    { before, after: after?.avgRating },
  );
  const othersView = await alumni.get(`/api/reviews/reviews/${written.data?.review?.id}`);
  check(
    "another student sees 'Anonymous Student', not the author",
    othersView.data?.review?.author?.name === 'Anonymous Student' && othersView.data?.review?.mine === false,
    othersView.data?.review?.author,
  );

  // Phase 2: helpful votes, edit, entity page, compare, delete
  const reviewId = written.data?.review?.id;
  const ownVote = await student.post(`/api/reviews/reviews/${reviewId}/helpful`);
  const vote = await alumni.post(`/api/reviews/reviews/${reviewId}/helpful`);
  const voteTwice = await alumni.post(`/api/reviews/reviews/${reviewId}/helpful`);
  check(
    'helpful vote counts once and never on your own review',
    ownVote.status === 409 && vote.data?.helpfulCount === 1 && voteTwice.data?.helpfulCount === 1,
    [ownVote.status, vote.data, voteTwice.data],
  );
  const votedView = await alumni.get(`/api/reviews/reviews/${reviewId}`);
  check(
    'voters are never exposed',
    votedView.data?.review?.votedHelpful === true && !hasKeyDeep(votedView.data, ['helpfulIds', 'authorId']),
    votedView.data,
  );
  const unvote = await alumni.del(`/api/reviews/reviews/${reviewId}/helpful`);
  check('a helpful vote can be taken back', unvote.data?.helpfulCount === 0, unvote.data);
  const pageBefore = await student.get(`/api/reviews/entities/${target.id}`);
  check(
    'entity page shows the star breakdown and my review',
    pageBefore.data?.myReviewId === reviewId &&
      Object.values(pageBefore.data?.distribution || {}).reduce((a, n) => a + n, 0) === pageBefore.data?.entity?.reviewCount,
    pageBefore.data,
  );
  const reviewEditOther = await alumni.patch(`/api/reviews/reviews/${reviewId}`, { rating: 5 });
  const reviewEdit = await student.patch(`/api/reviews/reviews/${reviewId}`, { rating: 5 });
  const pageAfter = await student.get(`/api/reviews/entities/${target.id}`);
  check(
    'only the author edits a review; the average follows',
    reviewEditOther.status === 403 &&
      reviewEdit.data?.review?.edited === true &&
      pageAfter.data?.entity?.avgRating > pageBefore.data?.entity?.avgRating,
    [reviewEditOther.status, reviewEdit.status, pageBefore.data?.entity?.avgRating, pageAfter.data?.entity?.avgRating],
  );
  const teachers = (await student.get('/api/reviews/entities?type=teacher')).data?.entities || [];
  const compared = await student.get(`/api/reviews/compare?ids=${cafes[0].id},${cafes[1]?.id}`);
  const mixed = await student.get(`/api/reviews/compare?ids=${cafes[0].id},${teachers[0]?.id}`);
  check('compare works within one tab only', compared.data?.compare?.length === 2 && mixed.status === 400, [
    compared.status,
    mixed.status,
  ]);
  const reviewDelOther = await alumni.del(`/api/reviews/reviews/${reviewId}`);
  const reviewDel = await student.del(`/api/reviews/reviews/${reviewId}`);
  const pageGone = await student.get(`/api/reviews/entities/${target.id}`);
  check(
    'only the author deletes a review; the count follows',
    reviewDelOther.status === 403 && reviewDel.status === 204 && pageGone.data?.entity?.reviewCount === target.reviewCount,
    [reviewDelOther.status, reviewDel.status, pageGone.data?.entity?.reviewCount],
  );

  // Alumni directory and mentorship. A profile the demo alumni already had is put back at the end.
  const savedProfile = (await alumni.get('/api/reviews/alumni/me')).data?.profile;
  const studentJoin = await student.put('/api/reviews/alumni/me', { headline: 'Not an alumnus' });
  const mentorMail = `smoke-${RUN}@example.com`;
  const joined = await alumni.put('/api/reviews/alumni/me', {
    headline: `[smoke] Engineer ${RUN}`,
    field: 'software',
    contactPreference: 'email',
    contactValue: mentorMail,
  });
  const mentorId = joined.data?.profile?.id;
  check('only alumni join the directory', studentJoin.status === 403 && joined.status === 200 && mentorId, [
    studentJoin.status,
    joined.data,
  ]);
  const dir = await student.get(`/api/reviews/alumni?q=${RUN}`);
  const mentorView = await student.get(`/api/reviews/alumni/${mentorId}`);
  check(
    'the directory never shows a mentor contact',
    dir.data?.total === 1 && mentorView.status === 200 && !JSON.stringify([dir.data, mentorView.data]).includes(mentorMail),
    dir.data,
  );
  const asked = await student.post(`/api/reviews/alumni/${mentorId}/mentorship`, { topic: `[smoke] interviews ${RUN}` });
  const askedTwice = await student.post(`/api/reviews/alumni/${mentorId}/mentorship`, { topic: `[smoke] again ${RUN}` });
  check('one live mentorship request per mentor', asked.status === 201 && askedTwice.status === 409, [
    asked.status,
    askedTwice.status,
  ]);
  const askedId = asked.data?.request?.id;
  const selfAccept = await student.patch(`/api/reviews/mentorship/${askedId}`, { action: 'accept' });
  const mentorAccept = await alumni.patch(`/api/reviews/mentorship/${askedId}`, { action: 'accept' });
  const mentorOpen = await student.get(`/api/reviews/alumni/${mentorId}`);
  check(
    'only the mentor accepts; then the student sees the contact',
    selfAccept.status === 403 && mentorAccept.status === 200 && mentorOpen.data?.profile?.contact === mentorMail,
    [selfAccept.status, mentorAccept.status, mentorOpen.data?.profile],
  );
  if (savedProfile) {
    await alumni.put('/api/reviews/alumni/me', { ...savedProfile, contactValue: savedProfile.contact });
  } else {
    await alumni.del('/api/reviews/alumni/me');
  }

  // Opportunities board (FR-5)
  const oppDeadline = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const postedOpp = await alumni.post('/api/reviews/opportunities', {
    type: 'referral',
    title: `[smoke] Cloud Engineer Referral ${RUN}`,
    organization: 'Systems Limited',
    location: 'Islamabad',
    description: 'Alumni referral for final-year CS/SE students with cloud and Node.js experience.',
    deadline: oppDeadline,
    applyLink: 'https://www.systemsltd.com/careers',
  });
  const oppId = postedOpp.data?.opportunity?.id;
  check('post an opportunity', postedOpp.status === 201 && Boolean(oppId), postedOpp.data);
  const allOpps = (await student.get('/api/reviews/opportunities')).data?.opportunities || [];
  const openOpps = (await student.get('/api/reviews/opportunities?open=true')).data?.opportunities || [];
  check(
    'past-deadline opportunities show as closed and drop out of open=true',
    allOpps.some((o) => o.closed === true) && openOpps.length > 0 && openOpps.every((o) => o.closed === false),
    { all: allOpps.length, open: openOpps.length },
  );
  const filteredOpps = (await student.get('/api/reviews/opportunities?type=referral&open=true')).data?.opportunities || [];
  check(
    'opportunity type + open filters come from the database',
    filteredOpps.some((o) => o.id === oppId) && filteredOpps.every((o) => o.type === 'referral' && !o.closed),
    filteredOpps.length,
  );
  const recWidget = await student.get('/api/dashboard/recommended');
  const recItems = list(recWidget.data, 'items');
  check(
    'dashboard recommended-opportunities widget returns live open opportunities',
    recWidget.status === 200 && recItems.length > 0 && recItems.every((i) => String(i.url).startsWith('/opportunities/')),
    recWidget.data,
  );
  const oppEditOther = await student.patch(`/api/reviews/opportunities/${oppId}`, { title: 'Hijacked Opportunity' });
  const oppEditPoster = await alumni.patch(`/api/reviews/opportunities/${oppId}`, { location: 'Islamabad · Hybrid' });
  const oppEditStaff = await moderator.patch(`/api/reviews/opportunities/${oppId}`, { location: 'Remote · Pakistan' });
  check(
    'only the poster or staff can edit an opportunity',
    oppEditOther.status === 403 && oppEditPoster.status === 200 && oppEditStaff.status === 200,
    [oppEditOther.status, oppEditPoster.status, oppEditStaff.status],
  );
  const oppDelOther = await student.del(`/api/reviews/opportunities/${oppId}`);
  const oppDelPoster = await alumni.del(`/api/reviews/opportunities/${oppId}`);
  check(
    'only the poster or staff can delete an opportunity',
    oppDelOther.status === 403 && oppDelPoster.status === 204,
    [oppDelOther.status, oppDelPoster.status],
  );

  // ------------------------------------------------------------------ database privacy checks
  section('database privacy');
  await mongoose.connect(config.mongoUri);
  const db = mongoose.connection.db;
  const hb = await db.collection('support_helpbox').findOne({ question });
  const identityFields = ['userId', 'ownerId', 'authorId', 'user', 'email', 'ip', 'ipAddress', 'createdBy', 'name'];
  check('help-box document was stored', Boolean(hb), null);
  check('help-box document carries no identity', hb && !identityFields.some((f) => f in hb), hb && Object.keys(hb));
  const users = await db
    .collection('auth_users')
    .find({}, { projection: { passwordHash: 1 } })
    .toArray();
  check(
    'passwords are stored as bcrypt hashes',
    users.length > 0 && users.every((u) => /^\$2[aby]\$/.test(u.passwordHash || '')),
    users.length,
  );
  const lfDoc = await db.collection('lostfound_items').findOne({ title: `[smoke] Black wallet ${RUN}` });
  check('lost & found item stored in a slug-prefixed collection', Boolean(lfDoc), null);

  // ------------------------------------------------------------------ delete my data
  section('delete my data');
  const del = await fresh.del('/api/auth/me', { password: 'Passw0rd1' });
  check('delete my data removes the account', del.status === 200 || del.status === 204, del);
  const relogin = await new Agent('x').post('/api/auth/login', { email: freshEmail, password: 'Passw0rd1' });
  check('deleted account can no longer sign in', relogin.status === 401, relogin.status);
  check(
    'deleted account is gone from the database',
    (await db.collection('auth_users').countDocuments({ email: freshEmail })) === 0,
    null,
  );

  // ------------------------------------------------------------------ cleanup
  await db.collection('campus_bills').deleteMany({ title: /^\[smoke\]/ });
  const smokeRides = await db
    .collection('rideshare_rides')
    .find({ from: /^\[smoke\]/ })
    .toArray();
  await db.collection('rideshare_requests').deleteMany({ rideId: { $in: smokeRides.map((r) => String(r._id)) } });
  await db.collection('rideshare_rides').deleteMany({ from: /^\[smoke\]/ });
  await db.collection('rideshare_trips').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('lostfound_items').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('marketplace_items').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('marketplace_skillposts').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('reviews_reviews').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('reviews_opportunities').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('reviews_mentorship').deleteMany({ topic: /^\[smoke\]/ });
  // Notifications triggered by the smoke records (seat requests, interest, bills, complaints) mention "[smoke]".
  await db.collection('dashboard_notifications').deleteMany({ $or: [{ title: /\[smoke\]/ }, { body: /\[smoke\]/ }] });
  await db.collection('support_complaints').deleteMany({ title: /^\[smoke\]/ });
  await db.collection('support_helpbox').deleteMany({ question: /^\[smoke\]/ });
  await mongoose.disconnect();

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log(failures.map((f) => `  - ${f}`).join('\n'));
    process.exitCode = 1;
  }
}

main().catch(async (err) => {
  console.error(`\nsmoke test crashed: ${err.stack || err.message}`);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
