import { lazy } from 'react';
import { Star, Briefcase, GraduationCap } from 'lucide-react';
import { placeholder } from '@core/pages/Placeholder.jsx';

const ReviewHub = lazy(() => import('./pages/ReviewHub.jsx'));
const WriteReview = lazy(() => import('./pages/WriteReview.jsx'));
const ReviewConfirmation = lazy(() => import('./pages/ReviewConfirmation.jsx'));
const ReviewDetail = lazy(() => import('./pages/ReviewDetail.jsx'));
const Opportunities = lazy(() => import('./pages/Opportunities.jsx'));
const PostOpportunity = lazy(() => import('./pages/PostOpportunity.jsx'));
const OpportunityDetail = lazy(() => import('./pages/OpportunityDetail.jsx'));

export default {
  slug: 'reviews',
  title: 'Review Hub & Opportunities',
  nav: [
    { label: 'Review Hub', path: '/reviews', icon: Star, group: 'main', order: 40 },
    { label: 'Opportunities', path: '/opportunities', icon: Briefcase, group: 'main', order: 50 },
    { label: 'Alumni', path: '/alumni', icon: GraduationCap, group: 'more', order: 220 },
  ],
  routes: [
    { path: '/reviews', component: ReviewHub, title: 'Review Hub' },
    { path: '/reviews/new', component: WriteReview, title: 'Write a Review' },
    { path: '/reviews/confirmation', component: ReviewConfirmation, title: 'Review submitted' },
    { path: '/reviews/:id', component: ReviewDetail, title: 'Review' },
    { path: '/opportunities', component: Opportunities, title: 'Opportunities' },
    { path: '/opportunities/new', component: PostOpportunity, title: 'Post an Opportunity' },
    { path: '/opportunities/:id/edit', component: PostOpportunity, title: 'Edit Opportunity' },
    { path: '/opportunities/:id', component: OpportunityDetail, title: 'Opportunity' },
    // Alumni directory is Phase 3 (docs/modules/reviews/README.md).
    { path: '/alumni', component: placeholder('reviews', 'Alumni Directory'), title: 'Alumni' },
  ],
  publicRoutes: [],
  adminRoutes: [],
  slots: {},
};
