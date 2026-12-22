import { lazy } from 'react';
import { Star, Briefcase, GraduationCap } from 'lucide-react';

const ReviewHub = lazy(() => import('./pages/ReviewHub.jsx'));
const WriteReview = lazy(() => import('./pages/WriteReview.jsx'));
const ReviewConfirmation = lazy(() => import('./pages/ReviewConfirmation.jsx'));
const ReviewDetail = lazy(() => import('./pages/ReviewDetail.jsx'));
const Opportunities = lazy(() => import('./pages/Opportunities.jsx'));
const PostOpportunity = lazy(() => import('./pages/PostOpportunity.jsx'));
const OpportunityDetail = lazy(() => import('./pages/OpportunityDetail.jsx'));
const EntityPage = lazy(() => import('./pages/EntityPage.jsx'));
const Compare = lazy(() => import('./pages/Compare.jsx'));
const Alumni = lazy(() => import('./pages/Alumni.jsx'));
const AlumniDetail = lazy(() => import('./pages/AlumniDetail.jsx'));
const AlumniProfileForm = lazy(() => import('./pages/AlumniProfileForm.jsx'));
const MentorshipRequests = lazy(() => import('./pages/MentorshipRequests.jsx'));

export default {
  slug: 'reviews',
  title: 'Review Hub & Opportunities',
  nav: [
    { label: 'Review Hub', path: '/reviews', icon: Star, group: 'learn', order: 20 },
    { label: 'Opportunities', path: '/opportunities', icon: Briefcase, group: 'learn', order: 30 },
    { label: 'Alumni', path: '/alumni', icon: GraduationCap, group: 'learn', order: 40 },
  ],
  routes: [
    { path: '/reviews', component: ReviewHub, title: 'Review Hub' },
    { path: '/reviews/new', component: WriteReview, title: 'Write a Review' },
    { path: '/reviews/confirmation', component: ReviewConfirmation, title: 'Review submitted' },
    { path: '/reviews/compare', component: Compare, title: 'Compare' },
    { path: '/reviews/place/:id', component: EntityPage, title: 'Reviews' },
    { path: '/reviews/:id/edit', component: WriteReview, title: 'Edit review' },
    { path: '/reviews/:id', component: ReviewDetail, title: 'Review' },
    { path: '/opportunities', component: Opportunities, title: 'Opportunities' },
    { path: '/opportunities/new', component: PostOpportunity, title: 'Post an Opportunity' },
    { path: '/opportunities/:id/edit', component: PostOpportunity, title: 'Edit Opportunity' },
    { path: '/opportunities/:id', component: OpportunityDetail, title: 'Opportunity' },
    { path: '/alumni', component: Alumni, title: 'Alumni' },
    { path: '/alumni/profile', component: AlumniProfileForm, title: 'My alumni profile' },
    { path: '/alumni/requests', component: MentorshipRequests, title: 'Mentorship requests' },
    { path: '/alumni/:id', component: AlumniDetail, title: 'Alumni' },
  ],
  publicRoutes: [],
  adminRoutes: [],
  slots: {},
};
