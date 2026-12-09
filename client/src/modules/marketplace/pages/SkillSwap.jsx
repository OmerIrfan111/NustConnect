import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Users } from 'lucide-react';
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
  Tabs,
} from '@core/ui';
import SkillCard from '../components/SkillCard.jsx';
import { KINDS } from '../skillConstants.js';
import styles from './SkillSwap.module.css';

const KEYS = ['kind', 'skill', 'q', 'mine'];

/** SkillSwap & Team Finder (FR-11): offers, requests and team posts, with search and skill tags. */
export default function SkillSwap() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [data, setData] = useState({ posts: [], total: 0, topSkills: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const query = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const apiParams = Object.fromEntries(new URLSearchParams(query));
      const { data: body } = await http.get('/marketplace/skills', { params: apiParams });
      setData({ posts: body.posts || [], total: body.total || 0, topSkills: body.topSkills || [] });
    } catch (err) {
      setError(err?.message || 'Could not load SkillSwap.');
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

  const filtered = KEYS.some((k) => params.get(k));
  const clearAll = () => {
    setQ('');
    setParams(new URLSearchParams(), { replace: true });
  };
  const skill = params.get('skill') || '';
  const skillItems = [
    { value: '', label: 'All skills' },
    ...data.topSkills.map((s) => ({ value: s.skill, label: `${s.skill} (${s.count})` })),
  ];
  const { posts, total } = data;

  return (
    <div className={styles.page}>
      <PageHeader
        title="SkillSwap & Team Finder"
        subtitle="Offer a skill, ask for help, or find teammates for a project."
        actions={
          <Button to="/skillswap/new">
            <Plus size={16} aria-hidden="true" /> New post
          </Button>
        }
      />

      <Tabs
        label="Kind of post"
        items={[{ value: '', label: 'All' }, ...KINDS.map((k) => ({ value: k.value, label: k.label }))]}
        value={params.get('kind') || ''}
        onChange={(v) => update({ kind: v })}
      />

      <SearchBar
        value={q}
        onChange={setQ}
        onSearch={(text) => update({ q: text })}
        allowEmpty
        placeholder="Search skills, projects, people…"
        label="Search SkillSwap"
      />

      {(data.topSkills.length > 0 || skill) && (
        <Chips label="Skill" items={skillItems} value={skill} onChange={(v) => update({ skill: v })} />
      )}

      <label className={styles.mine}>
        <input
          type="checkbox"
          checked={params.get('mine') === 'true'}
          onChange={(e) => update({ mine: e.target.checked ? 'true' : '' })}
        />{' '}
        My posts only
      </label>

      <section aria-labelledby="ss-count" aria-busy={loading} className={styles.results}>
        <h2 id="ss-count" className={styles.count} aria-live="polite">
          {loading ? 'Loading posts…' : `${total} ${total === 1 ? 'post' : 'posts'}`}
        </h2>
        {!loading && posts.some((p) => p.isSample) && (
          <SampleDataBanner>Sample data: seeded posts are demo examples, not real students.</SampleDataBanner>
        )}
        {loading ? (
          <Skeleton rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : posts.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No posts match"
            description={filtered ? 'Try another skill or clear the filters.' : 'Nothing has been posted yet.'}
            action={
              filtered ? (
                <Button variant="outline" onClick={clearAll}>
                  Clear search and filters
                </Button>
              ) : (
                <Button to="/skillswap/new">Make the first post</Button>
              )
            }
          />
        ) : (
          <ul className={styles.grid}>
            {posts.map((p) => (
              <li key={p.id}>
                <SkillCard post={p} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
