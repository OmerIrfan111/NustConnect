import { BookOpen, Cpu, Home, Laptop, Package } from 'lucide-react';

/** WF-04 category chips, in design order. `tone` picks the placeholder tile colour when a listing has no photo. */
export const CATEGORIES = [
  { value: 'electronics', label: 'Electronics', icon: Laptop, tone: 'teal' },
  { value: 'books', label: 'Books', icon: BookOpen, tone: 'amber' },
  { value: 'hostel', label: 'Hostel Essentials', icon: Home, tone: 'navy' },
  { value: 'fyp', label: 'FYP/ESE Hardware', icon: Cpu, tone: 'teal' },
  { value: 'other', label: 'Other', icon: Package, tone: 'amber' },
];
export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]));
export const CHIP_ITEMS = [
  { value: '', label: 'All Items' },
  ...CATEGORIES.map(({ value, label }) => ({ value, label })),
];

export const CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'like-new', label: 'Like new' },
  { value: 'good', label: 'Good' },
  { value: 'used', label: 'Used' },
];
export const CONDITION_LABEL = Object.fromEntries(CONDITIONS.map((c) => [c.value, c.label]));

/** Price range select: value is "min-max" (either side may be empty). */
export const PRICE_RANGES = [
  { value: '', label: 'Any price' },
  { value: '-1000', label: 'Under PKR 1,000' },
  { value: '1000-3000', label: 'PKR 1,000 – 3,000' },
  { value: '3000-5000', label: 'PKR 3,000 – 5,000' },
  { value: '5000-', label: 'Over PKR 5,000' },
];

export const AVAILABILITY = [
  { value: '', label: 'Available' },
  { value: 'sold', label: 'Sold' },
  { value: 'all', label: 'All' },
];

export const SORTS = [
  { value: '', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
];

export const formatPKR = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
