/**
 * Seed data for rideshare. Run: npm run seed -- rideshare.
 * Replaces only sample rides and trips (isSample) and the requests on those rides. The first three mirror the Assignment 2 prototype.
 * Dates are relative to the day the seed runs (Pakistan time), so the sample rides are always upcoming.
 */
const Ride = require('./models/Ride');
const RideRequest = require('./models/RideRequest');
const Trip = require('./models/Trip');
const { PKT_OFFSET } = require('./validation');

/** YYYY-MM-DD of today + `days` in Pakistan time. */
function pktDay(days) {
  const d = new Date(Date.now() + 5 * 3600000 + days * 86400000);
  return d.toISOString().slice(0, 10);
}
const at = (days, hhmm) => new Date(`${pktDay(days)}T${hhmm}:00${PKT_OFFSET}`);

const driver = (name, department, batch) => ({
  driverId: `sample-driver-${name.toLowerCase().replace(/\s+/g, '-')}`,
  driverName: name,
  driverVerified: true,
  driverDepartment: department,
  driverBatch: batch,
});

const SAMPLES = [
  {
    ...driver('Ahmed Khan', 'BSCS', '2023'),
    from: 'Islamabad F-10',
    to: 'NUST H-12',
    departAt: at(1, '08:00'),
    seatsTotal: 3,
    seatsAvailable: 2,
    pricePerSeat: 250,
    pickupPoint: 'F-10 Markaz',
    notes: 'Daily morning ride to campus. Please be on time. Share fuel cost, no smoking.',
  },
  {
    ...driver('Usman Ali', 'BEE', '2022'),
    from: 'Rawalpindi Saddar',
    to: 'NUST H-12',
    departAt: at(1, '08:30'),
    seatsTotal: 3,
    seatsAvailable: 3,
    pricePerSeat: 200,
    pickupPoint: 'Saddar metro station',
    notes: 'Pickup next to the metro station exit.',
  },
  {
    ...driver('Hassan Ahmed', 'BBA', '2024'),
    from: 'Islamabad G-11',
    to: 'NUST H-12',
    departAt: at(1, '09:00'),
    seatsTotal: 2,
    seatsAvailable: 1,
    pricePerSeat: 180,
    pickupPoint: 'G-11 Markaz',
    notes: '',
  },
  {
    ...driver('Sara Khan', 'BSCS', '2023'),
    from: 'NUST H-12',
    to: 'Islamabad F-10',
    departAt: at(1, '17:30'),
    seatsTotal: 3,
    seatsAvailable: 3,
    pricePerSeat: 250,
    pickupPoint: 'SEECS parking',
    notes: 'Evening ride back after the last lecture.',
  },
  {
    ...driver('Bilal Raza', 'BME', '2022'),
    from: 'NUST H-12',
    to: 'Lahore',
    departAt: at(3, '07:00'),
    seatsTotal: 4,
    seatsAvailable: 3,
    pricePerSeat: 2500,
    pickupPoint: 'NUST main gate',
    notes: 'Weekend trip home via the motorway. One bag per person.',
  },
  {
    ...driver('Ayesha Malik', 'BS Physics', '2025'),
    from: 'Islamabad I-8',
    to: 'NUST H-12',
    departAt: at(2, '08:15'),
    seatsTotal: 2,
    seatsAvailable: 0,
    pricePerSeat: 200,
    pickupPoint: 'I-8 Markaz',
    notes: 'Full this week, sorry.',
  },
  {
    ...driver('Zain Ali', 'BSCS', '2024'),
    from: 'NUST H-12',
    to: 'Murree',
    departAt: at(4, '10:00'),
    seatsTotal: 3,
    seatsAvailable: 2,
    pricePerSeat: 800,
    pickupPoint: 'Concordia food court',
    notes: 'Day trip to Murree; split the toll and fuel.',
  },
  {
    ...driver('Hamza Malik', 'BEE', '2023'),
    from: 'Rawalpindi Bahria Town',
    to: 'NUST H-12',
    departAt: at(2, '07:45'),
    seatsTotal: 3,
    seatsAvailable: 2,
    pricePerSeat: 300,
    pickupPoint: 'Bahria Phase 4 gate',
    notes: '',
  },
];

const organizer = (name) => ({
  organizerId: `sample-driver-${name.toLowerCase().replace(/\s+/g, '-')}`,
  organizerName: name,
  organizerVerified: true,
});
const going = (name, status = 'going') => ({
  userId: `sample-student-${name.toLowerCase().replace(/\s+/g, '-')}`,
  name,
  status,
  respondedAt: new Date(),
});

const TRIPS = [
  {
    ...organizer('Zain Ali'),
    title: 'Murree day trip',
    destination: 'Murree, Mall Road',
    meetingPoint: 'Concordia food court',
    startAt: at(4, '10:00'),
    endAt: at(4, '21:00'),
    visibility: 'open',
    description: 'Day trip to Murree. Lunch on Mall Road, back by evening. Ride seats are on RideShare.',
    attendees: [going('Hamza Malik'), going('Ayesha Malik', 'maybe')],
  },
  {
    ...organizer('Sara Khan'),
    title: 'Margalla Trail 5 sunrise hike',
    destination: 'Trail 5, Margalla Hills',
    meetingPoint: 'NUST Gate 1',
    startAt: at(6, '05:30'),
    visibility: 'open',
    description: 'Easy 2-hour hike. Bring water and good shoes. Breakfast at Daman-e-Koh after.',
    attendees: [going('Bilal Raza'), going('Usman Ali'), going('Hassan Ahmed', 'maybe')],
  },
  {
    ...organizer('Ahmed Khan'),
    title: 'Web Engineering project meetup',
    destination: 'SEECS library, group room 2',
    meetingPoint: '',
    startAt: at(2, '15:00'),
    visibility: 'open',
    description: 'Final project integration session. Bring your laptop.',
    attendees: [going('Usman Ali')],
  },
];

module.exports = async function seed() {
  const old = await Ride.find({ isSample: true }, { _id: 1 }).lean();
  await RideRequest.deleteMany({ rideId: { $in: old.map((r) => String(r._id)) } });
  await Ride.deleteMany({ isSample: true });
  await Ride.insertMany(SAMPLES.map((r) => ({ ...r, isSample: true })));
  await Trip.deleteMany({ isSample: true });
  await Trip.insertMany(TRIPS.map((t) => ({ ...t, isSample: true })));
  console.log(
    `[seed] rideshare: ${SAMPLES.length} sample rides (replaced ${old.length}) and ${TRIPS.length} sample trips, from ${pktDay(1)}`,
  );
};
