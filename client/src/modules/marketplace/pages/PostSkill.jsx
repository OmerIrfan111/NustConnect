import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader } from '@core/ui';
import { CONTACTS, KINDS, MAX_SKILLS } from '../skillConstants.js';
import styles from './PostSkill.module.css';

const EMPTY = { kind: '', title: '', description: '', skills: '', contactPreference: 'in-app' };

/** Client-side checks mirror the server, which re-validates everything. */
export function validate(form) {
  const e = {};
  if (!form.kind) e.kind = 'Choose offer, request or team';
  if (form.title.trim().length < 3) e.title = 'Give the post a title (at least 3 characters)';
  if (form.description.trim().length < 10) e.description = 'Describe it in at least 10 characters';
  const skills = form.skills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (skills.length === 0) e.skills = 'Add at least one skill, separated by commas';
  else if (skills.length > MAX_SKILLS) e.skills = `Add at most ${MAX_SKILLS} skills`;
  return e;
}

/** New post and edit post (same form; `/skillswap/:id/edit` loads the post first). */
export default function PostSkill() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(Boolean(id));

  useEffect(() => {
    if (!id) return;
    let live = true;
    http
      .get(`/marketplace/skills/${id}`)
      .then(({ data }) => {
        if (!live) return;
        const p = data.post;
        if (!data.isOwner) setLoadError('Only the author can edit this post.');
        else
          setForm({
            kind: p.kind,
            title: p.title,
            description: p.description,
            skills: p.skills.join(', '),
            contactPreference: p.contactPreference,
          });
      })
      .catch((err) => live && setLoadError(err?.message || 'Could not load the post.'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id]);

  const field = (key) => ({
    value: form[key],
    error: errors[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = {
      kind: form.kind,
      title: form.title.trim(),
      description: form.description.trim(),
      skills: form.skills,
      contactPreference: form.contactPreference,
    };
    try {
      const { data } = id
        ? await http.patch(`/marketplace/skills/${id}`, body)
        : await http.post('/marketplace/skills', body);
      navigate(`/skillswap/${data.post.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not save the post.');
      setBusy(false);
    }
  };

  const back = (
    <Link to={id ? `/skillswap/${id}` : '/skillswap'} className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back
    </Link>
  );
  if (loading) return <Loading label="Loading post" />;
  if (loadError) {
    return (
      <div className={styles.page}>
        {back}
        <ErrorState message={loadError} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {back}
      <PageHeader
        title={id ? 'Edit post' : 'New SkillSwap post'}
        subtitle="Visible to verified NUST students. You can close or delete it any time."
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}
        <Input as="select" label="What kind of post?" {...field('kind')}>
          <option value="">Choose…</option>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.single}: {k.hint}
            </option>
          ))}
        </Input>
        <Input label="Title" maxLength={100} placeholder="e.g. Python tutoring for CS-101" {...field('title')} />
        <Input
          as="textarea"
          rows={5}
          maxLength={1500}
          label="Description"
          placeholder="What you offer or need, your level, when you are free…"
          {...field('description')}
        />
        <Input
          label={`Skills (comma separated, up to ${MAX_SKILLS})`}
          placeholder="e.g. python, data structures"
          {...field('skills')}
        />
        <Input as="select" label="How should people reach you?" {...field('contactPreference')}>
          {CONTACTS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Input>
        <div className={styles.actions}>
          <Button type="submit" loading={busy}>
            {id ? 'Save changes' : 'Publish post'}
          </Button>
          <Button to={id ? `/skillswap/${id}` : '/skillswap'} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
