import { lazy } from 'react';
import { Car, CalendarDays } from 'lucide-react';
import { placeholder } from '@core/pages/Placeholder.jsx';

const FindRide = lazy(() => import('./pages/FindRide.jsx'));
const PostRide = lazy(() => import('./pages/PostRide.jsx'));
const RideDetails = lazy(() => import('./pages/RideDetails.jsx'));
const RequestConfirmation = lazy(() => import('./pages/RequestConfirmation.jsx'));

export default {
  slug: 'rideshare',
  title: 'RideShare & Trips',
  nav: [
    { label: 'RideShare', path: '/rides', icon: Car, group: 'main', order: 20 },
    { label: 'Trips & Meetups', path: '/trips', icon: CalendarDays, group: 'more', order: 200 },
  ],
  routes: [
    { path: '/rides', component: FindRide, title: 'Find a Ride' },
    { path: '/rides/new', component: PostRide, title: 'Post a Ride' },
    { path: '/rides/:id', component: RideDetails, title: 'Ride Details' },
    { path: '/rides/:id/confirmation', component: RequestConfirmation, title: 'Request sent' },
    // Trips & Meetups are Phase 2 (docs/modules/rideshare/README.md).
    { path: '/trips', component: placeholder('rideshare', 'Trips & Meetups'), title: 'Trips & Meetups' },
    { path: '/trips/:id', component: placeholder('rideshare', 'Trip details'), title: 'Trip' },
  ],
  publicRoutes: [],
  adminRoutes: [],
  slots: {},
};
