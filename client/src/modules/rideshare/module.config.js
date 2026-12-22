import { lazy } from 'react';
import { Car, CalendarDays } from 'lucide-react';

const FindRide = lazy(() => import('./pages/FindRide.jsx'));
const PostRide = lazy(() => import('./pages/PostRide.jsx'));
const RideDetails = lazy(() => import('./pages/RideDetails.jsx'));
const RequestConfirmation = lazy(() => import('./pages/RequestConfirmation.jsx'));
const MyRides = lazy(() => import('./pages/MyRides.jsx'));
const Trips = lazy(() => import('./pages/Trips.jsx'));
const PostTrip = lazy(() => import('./pages/PostTrip.jsx'));
const TripDetails = lazy(() => import('./pages/TripDetails.jsx'));

export default {
  slug: 'rideshare',
  title: 'RideShare & Trips',
  nav: [
    { label: 'RideShare', path: '/rides', icon: Car, group: 'travel', order: 20 },
    { label: 'Trips & Meetups', path: '/trips', icon: CalendarDays, group: 'travel', order: 30 },
  ],
  routes: [
    { path: '/rides', component: FindRide, title: 'Find a Ride' },
    { path: '/rides/new', component: PostRide, title: 'Post a Ride' },
    { path: '/rides/mine', component: MyRides, title: 'My rides' },
    { path: '/rides/:id', component: RideDetails, title: 'Ride Details' },
    { path: '/rides/:id/edit', component: PostRide, title: 'Edit ride' },
    { path: '/rides/:id/confirmation', component: RequestConfirmation, title: 'Request sent' },
    { path: '/trips', component: Trips, title: 'Trips & Meetups' },
    { path: '/trips/new', component: PostTrip, title: 'Plan a trip' },
    { path: '/trips/:id', component: TripDetails, title: 'Trip' },
    { path: '/trips/:id/edit', component: PostTrip, title: 'Edit trip' },
  ],
  publicRoutes: [],
  adminRoutes: [],
  slots: {},
};
