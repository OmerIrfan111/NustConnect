import { lazy } from 'react';
import { ShoppingBag, Users } from 'lucide-react';
import { placeholder } from '@core/pages/Placeholder.jsx';

const Marketplace = lazy(() => import('./pages/Marketplace.jsx'));
const PostItem = lazy(() => import('./pages/PostItem.jsx'));
const ProductDetails = lazy(() => import('./pages/ProductDetails.jsx'));

export default {
  slug: 'marketplace',
  title: 'Marketplace & SkillSwap',
  nav: [
    { label: 'Marketplace', path: '/marketplace', icon: ShoppingBag, group: 'main', order: 30 },
    { label: 'SkillSwap', path: '/skillswap', icon: Users, group: 'more', order: 210 },
  ],
  routes: [
    { path: '/marketplace', component: Marketplace, title: 'Marketplace' },
    { path: '/marketplace/new', component: PostItem, title: 'Post an Item' },
    { path: '/marketplace/:id', component: ProductDetails, title: 'Product Details' },
    // SkillSwap & Team Finder is Phase 3 (docs/modules/marketplace/README.md).
    { path: '/skillswap', component: placeholder('marketplace', 'SkillSwap & Team Finder'), title: 'SkillSwap' },
  ],
  publicRoutes: [],
  adminRoutes: [],
  slots: {},
};
