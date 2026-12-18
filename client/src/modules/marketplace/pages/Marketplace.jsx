import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, ShoppingBag } from 'lucide-react';
import http from '@core/api/http.js';
import {
  Button,
  Chips,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SampleDataBanner,
  SearchBar,
  Skeleton,
} from '@core/ui';
import ProductCard from '../components/ProductCard.jsx';
import { AVAILABILITY, CATEGORIES, CHIP_ITEMS, CONDITIONS, PRICE_RANGES, PROJECT_TYPES, SORTS } from '../constants.js';
import styles from './Marketplace.module.css';

const KEYS = ['q', 'category', 'condition', 'price', 'status', 'sort', 'mine', 'projectType'];

/** Turns the page's URL state into API query parameters (the price range "min-max" becomes minPrice / maxPrice). */
export function toApiParams(params) {
  const out = {};
  for (const k of KEYS) {
    const v = params.get(k);
    if (!v) continue;
    if (k === 'projectType' && params.get('category') !== 'fyp') continue; // only for FYP/ESE Hardware
    if (k === 'price') {
      const [min, max] = v.split('-');
      if (min) out.minPrice = min;
      if (max) out.maxPrice = max;
    } else out[k] = v;
  }
  return out;
}

/** Student Marketplace (WF-04): search, category chips, filters and a 3-column product grid. */
export default function Marketplace() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const query = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await http.get('/marketplace/items', { params: toApiParams(new URLSearchParams(query)) });
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err?.message || 'Could not load the marketplace.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const select = (key, label, options) => (
    <Input as="select" label={label} value={params.get(key) || ''} onChange={(e) => update({ [key]: e.target.value })}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Input>
  );

  const filtered = KEYS.some((k) => params.get(k));
  const clearAll = () => {
    setQ('');
    setParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Student Marketplace"
        subtitle="Buy, sell and exchange items within your campus community."
        actions={
          <Button to="/marketplace/new">
            <Plus size={16} aria-hidden="true" /> Post an Item
          </Button>
        }
      />

      <SearchBar
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onSearch={(text) => update({ q: text })}
        allowEmpty
        placeholder="Search for items…"
        label="Search for items"
      />

      <Chips
        label="Category"
        items={CHIP_ITEMS}
        value={params.get('category') || ''}
        onChange={(v) => update({ category: v })}
      />

      <div className={styles.layout}>
        <aside className={styles.filters} aria-labelledby="mk-filters">
          <h2 id="mk-filters" className={styles.filtersTitle}>
            Filters
          </h2>
          {select('category', 'Category', [{ value: '', label: 'All categories' }, ...CATEGORIES])}
          {params.get('category') === 'fyp' &&
            select('projectType', 'Project type', [{ value: '', label: 'Any project' }, ...PROJECT_TYPES])}
          {select('price', 'Price range', PRICE_RANGES)}
          {select('condition', 'Item condition', [{ value: '', label: 'Any condition' }, ...CONDITIONS])}
          {select('status', 'Availability', AVAILABILITY)}
          <label className={styles.mine}>
            <input
              type="checkbox"
              checked={params.get('mine') === 'true'}
              onChange={(e) => update({ mine: e.target.checked ? 'true' : '' })}
            />{' '}
            My listings only
          </label>
          {filtered && (
            <Button variant="outline" onClick={clearAll} fullWidth>
              Clear all
            </Button>
          )}
        </aside>

        <section className={styles.results} aria-labelledby="mk-count" aria-busy={loading}>
          <div className={styles.resultsHead}>
            <h2 id="mk-count" className={styles.count} aria-live="polite">
              {loading ? 'Loading items…' : `${total} ${total === 1 ? 'item' : 'items'}`}
            </h2>
            <div className={styles.sort}>{select('sort', 'Sort by', SORTS)}</div>
          </div>
          {!loading && items.some((i) => i.isSample) && (
            <SampleDataBanner>Sample data: seeded listings are demo items, not real offers.</SampleDataBanner>
          )}
          {loading ? (
            <Skeleton rows={4} />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No items match"
              description={filtered ? 'Try another category or a wider price range.' : 'Nothing is listed yet.'}
              action={
                filtered ? (
                  <Button variant="outline" onClick={clearAll}>
                    Clear search and filters
                  </Button>
                ) : (
                  <Button to="/marketplace/new">Post the first item</Button>
                )
              }
            />
          ) : (
            <ul className={styles.grid}>
              {items.map((item) => (
                <li key={item.id}>
                  <ProductCard item={item} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
