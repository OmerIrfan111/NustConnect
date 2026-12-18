import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Car, Plus, Search } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, EmptyState, ErrorState, Input, PageHeader, SampleDataBanner, Skeleton } from '@core/ui';
import RideCard from '../components/RideCard.jsx';
import { DEPARTURE_OPTIONS, PRICE_OPTIONS, SEAT_OPTIONS, todayPKT } from '../format.js';
import styles from './FindRide.module.css';

const SEARCH_KEYS = ['from', 'to', 'date', 'passengers'];
const FILTER_KEYS = ['departure', 'maxPrice', 'minSeats', 'pickup'];

/** Find a Ride (WF-03). Search and filters live in the URL, so results can be shared and survive a refresh. */
export default function FindRide() {
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState(() => Object.fromEntries(SEARCH_KEYS.map((k) => [k, params.get(k) || ''])));
  const [pickup, setPickup] = useState(params.get('pickup') || '');
  const [rides, setRides] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const query = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await http.get('/rideshare/rides', { params: Object.fromEntries(new URLSearchParams(query)) });
      setRides(data.rides || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err?.message || 'Could not load rides.');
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

  const onSearch = (e) => {
    e.preventDefault();
    update({ ...draft, pickup });
  };

  const clearAll = () => {
    setDraft(Object.fromEntries(SEARCH_KEYS.map((k) => [k, ''])));
    setPickup('');
    setParams(new URLSearchParams(), { replace: true });
  };

  const field = (key) => ({ value: draft[key], onChange: (e) => setDraft((d) => ({ ...d, [key]: e.target.value })) });
  const filtered = [...SEARCH_KEYS, ...FILTER_KEYS].some((k) => params.get(k));

  return (
    <div className={styles.page}>
      <PageHeader
        title="Find a Ride"
        subtitle="Share your journey and travel smarter with fellow students."
        actions={
          <>
            <Button to="/rides/mine" variant="outline">
              My rides
            </Button>
            <Button to="/rides/new">
              <Plus size={16} aria-hidden="true" /> Post a Ride
            </Button>
          </>
        }
      />

      <form className={styles.search} onSubmit={onSearch} role="search" aria-label="Search rides">
        <Input label="From" placeholder="e.g. Islamabad F-10" {...field('from')} />
        <Input label="Destination" placeholder="e.g. NUST H-12" {...field('to')} />
        <Input label="Travel Date" type="date" min={todayPKT()} {...field('date')} />
        <Input
          label="Number of Passengers"
          type="number"
          min="1"
          max="6"
          inputMode="numeric"
          placeholder="1"
          {...field('passengers')}
        />
        <Button type="submit" className={styles.searchBtn}>
          <Search size={16} aria-hidden="true" /> Search Rides
        </Button>
      </form>

      <div className={styles.layout}>
        <aside className={styles.filters} aria-labelledby="filters-title">
          <h2 id="filters-title" className={styles.filtersTitle}>
            Filters
          </h2>
          <Input
            as="select"
            label="Departure time"
            value={params.get('departure') || ''}
            onChange={(e) => update({ departure: e.target.value })}
          >
            {DEPARTURE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Input>
          <Input
            as="select"
            label="Price range"
            value={params.get('maxPrice') || ''}
            onChange={(e) => update({ maxPrice: e.target.value })}
          >
            {PRICE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Input>
          <Input
            as="select"
            label="Available seats"
            value={params.get('minSeats') || ''}
            onChange={(e) => update({ minSeats: e.target.value })}
          >
            {SEAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Input>
          <Input
            label="Pickup location"
            placeholder="e.g. Markaz"
            value={pickup}
            onChange={(e) => setPickup(e.target.value)}
            onBlur={() => update({ pickup })}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), update({ pickup }))}
          />
          {filtered && (
            <Button variant="outline" onClick={clearAll} fullWidth>
              Clear all
            </Button>
          )}
        </aside>

        <section className={styles.results} aria-labelledby="results-title" aria-busy={loading}>
          <h2 id="results-title" className={styles.count} aria-live="polite">
            {loading ? 'Searching rides…' : `${total} ${total === 1 ? 'ride' : 'rides'} available`}
          </h2>
          {!loading && rides.some((r) => r.isSample) && (
            <SampleDataBanner>Sample data: some rides below are seeded demo offers, not real rides.</SampleDataBanner>
          )}
          {loading ? (
            <Skeleton rows={3} />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : rides.length === 0 ? (
            <EmptyState
              icon={Car}
              title="No rides match your search"
              description={
                filtered
                  ? 'Try another date, fewer passengers or a wider price range.'
                  : 'Nobody has posted a ride yet.'
              }
              action={
                filtered ? (
                  <Button variant="outline" onClick={clearAll}>
                    Clear search and filters
                  </Button>
                ) : (
                  <Button to="/rides/new">Post the first ride</Button>
                )
              }
            />
          ) : (
            <ul className={styles.list}>
              {rides.map((ride) => (
                <li key={ride.id}>
                  <RideCard ride={ride} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
