import { lazy } from 'react';
import { ShoppingBag, Users } from 'lucide-react';

const Marketplace = lazy(() => import('./pages/Marketplace.jsx'));
const PostItem = lazy(() => import('./pages/PostItem.jsx'));
const ProductDetails = lazy(() => import('./pages/ProductDetails.jsx'));
const SkillSwap = lazy(() => import('./pages/SkillSwap.jsx'));
const PostSkill = lazy(() => import('./pages/PostSkill.jsx'));
const SkillDetails = lazy(() => import('./pages/SkillDetails.jsx'));

export default {
  slug: 'marketplace',
  title: 'Marketplace & SkillSwap',
  nav: [
    { label: 'Marketplace', path: '/marketplace', icon: ShoppingBag, group: 'trade', order: 20 },
    { label: 'SkillSwap', path: '/skillswap', icon: Users, group: 'trade', order: 30 },
  ],
  routes: [
    { path: '/marketplace', component: Marketplace, title: 'Marketplace' },
    { path: '/marketplace/new', component: PostItem, title: 'Post an Item' },
    { path: '/marketplace/:id/edit', component: PostItem, title: 'Edit listing' },
    { path: '/marketplace/:id', component: ProductDetails, title: 'Product Details' },
    { path: '/skillswap', component: SkillSwap, title: 'SkillSwap' },
    { path: '/skillswap/new', component: PostSkill, title: 'New SkillSwap Post' },
    { path: '/skillswap/:id/edit', component: PostSkill, title: 'Edit SkillSwap Post' },
    { path: '/skillswap/:id', component: SkillDetails, title: 'SkillSwap Post' },
  ],
  publicRoutes: [],
  adminRoutes: [],
  slots: {},
};
