import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Briefcase, Plus } from 'lucide-react';
import http from '@core/api/http.js';
import {
  Button,
  Chips,
  EmptyState,
  ErrorState,
  PageHeader,
  SampleDataBanner,
  SearchBar,
  Skeleton,
} from '@core/ui';
import OpportunityCard from '../components/OpportunityCard.jsx';
import { OPPORTUNITY_TYPES } from '../constants.js';
import styles from './Opportunities.module.css';

const FILTER_KEYS = ['type', 'q', 'open', 'mine'];

/** Opportunities Board (FR-5): internships, graduate jobs and alumni referrals with type chips, search and deadlines. */
export default function Opportunities() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [data, setData] = useState({ opportunities: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const query = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const apiParams = Object.fromEntries(new URLSearchParams(query));
      const { data: body } = await http.get('/reviews/opportunities', { params: apiParams });
      setData({ opportunities: body.opportunities || [], total: body.total || 0 });
    } catch (err) {
      setError(err?.message || 'Could not load opportunities.');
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

  const filtered = FILTER_KEYS.some((k) => params.get(k));
  const clearAll = () => {
    setQ('');
    setParams(new URLSearchParams(), { replace: true });
  };

  const chipItems = [
    { value: '', label: 'All' },
    ...OPPORTUNITY_TYPES.map((t) => ({ value: t.value, label: t.label })),
  ];
  const { opportunities, total } = data;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Opportunities"
        subtitle="Internships, graduate jobs and alumni referrals shared with the NUST community."
        actions={
          <Button to="/opportunities/new">
            <Plus size={16} aria-hidden="true" /> Post an opportunity
          </Button>
        }
      />

      <div className={styles.controls}>
        <Chips
          label="Opportunity type"
          items={chipItems}
          value={params.get('type') || ''}
          onChange={(v) => update({ type: v })}
        />

        <SearchBar
          value={q}
          onChange={setQ}
          onSearch={(text) => update({ q: text })}
          allowEmpty
          placeholder="Search roles, organizations, locations…"
          label="Search opportunities"
        />

        <div className={styles.toggles}>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={params.get('open') === 'true'}
              onChange={(e) => update({ open: e.target.checked ? 'true' : '' })}
            />{' '}
            Open only (hide closed)
          </label>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={params.get('mine') === 'true'}
              onChange={(e) => update({ mine: e.target.checked ? 'true' : '' })}
            />{' '}
            My posts only
          </label>
        </div>
      </div>

      <section aria-labelledby="opp-count" aria-busy={loading} className={styles.results}>
        <h2 id="opp-count" className={styles.count} aria-live="polite">
          {loading ? 'Loading opportunities…' : `${total} ${total === 1 ? 'opportunity' : 'opportunities'}`}
        </h2>

        {!loading && opportunities.some((o) => o.isSample) && (
          <SampleDataBanner>
            Sample data: seeded opportunities are demo examples for the board, not live job postings.
          </SampleDataBanner>
        )}

        {loading ? (
          <Skeleton rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : opportunities.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No opportunities match"
            description={
              filtered
                ? 'Try another category, broaden your search or clear the filters.'
                : 'No opportunities have been posted yet.'
            }
            action={
              filtered ? (
                <Button variant="outline" onClick={clearAll}>
                  Clear search and filters
                </Button>
              ) : (
                <Button to="/opportunities/new">Post an opportunity</Button>
              )
            }
          />
        ) : (
          <ul className={styles.grid}>
            {opportunities.map((opp) => (
              <li key={opp.id} className={styles.item}>
                <OpportunityCard opportunity={opp} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
