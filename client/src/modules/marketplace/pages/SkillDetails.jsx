import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, ErrorState, Loading, ReportButton, SampleDataBanner } from '@core/ui';
import { CONTACTS, KIND_BADGE, KIND_LABEL } from '../skillConstants.js';
import styles from './SkillDetails.module.css';

/** One SkillSwap post: details, author, Contact (notifies the author) and owner controls. */
export default function SkillDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/marketplace/skills/${id}`);
      setData(body);
    } catch (err) {
      setError(
        err?.status === 404 ? 'This post does not exist or was removed.' : err?.message || 'Could not load the post.',
      );
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
    } catch (err) {
      setActionError(err?.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const contact = () =>
    run(async () => {
      await http.post(`/marketplace/skills/${id}/interest`);
      setData((d) => ({ ...d, contacted: true }));
      setNotice('The author has been notified that you are interested.');
    });

  const setStatus = (status) =>
    run(async () => {
      const { data: body } = await http.patch(`/marketplace/skills/${id}`, { status });
      setData((d) => ({ ...d, post: body.post }));
    });

  const remove = () =>
    run(async () => {
      if (!window.confirm('Delete this post? This cannot be undone.')) return;
      await http.delete(`/marketplace/skills/${id}`);
      navigate('/skillswap?mine=true', { replace: true });
    });

  const back = (
    <Link to="/skillswap" className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to SkillSwap
    </Link>
  );

  if (error) {
    return (
      <div className={styles.page}>
        {back}
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return <Loading label="Loading post" />;

  const { post, isOwner, contacted, interestCount } = data;
  const closed = post.status === 'closed';
  const contactLabel = CONTACTS.find((c) => c.value === post.contactPreference)?.label;

  return (
    <div className={styles.page}>
      {back}
      {post.isSample && <SampleDataBanner>Sample post: a demo example, not a real student.</SampleDataBanner>}

      <div className={styles.info}>
        <p className={styles.badges}>
          <Badge variant={KIND_BADGE[post.kind]}>{KIND_LABEL[post.kind]}</Badge>
          {closed && <Badge variant="full">Closed</Badge>}
        </p>
        <h1 className={styles.title}>{post.title}</h1>

        <Card>
          <h2 className={styles.h2}>Description</h2>
          <p className={styles.description}>{post.description}</p>
          <ul className={styles.tags} aria-label="Skills">
            {post.skills.map((s) => (
              <li key={s} className={styles.tag}>
                {s}
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <h2 className={styles.h2}>Posted by</h2>
          <p className={styles.owner}>
            {post.owner.name} {post.owner.verified && <Badge variant="verified" />}
          </p>
          {contactLabel && <p className={styles.muted}>Preferred contact: {contactLabel}</p>}
        </Card>

        {actionError && (
          <p role="alert" className={styles.error}>
            {actionError}
          </p>
        )}
        {notice && (
          <p role="status" className={styles.notice}>
            {notice}
          </p>
        )}

        {isOwner ? (
          <Card className={styles.manage}>
            <h2 className={styles.h2}>Your post</h2>
            <p className={styles.muted}>
              {interestCount === 1 ? '1 person has' : `${interestCount || 0} people have`} contacted you about this
              post.
            </p>
            <div className={styles.actions}>
              <Button to={`/skillswap/${post.id}/edit`} variant="outline">
                <Pencil size={16} aria-hidden="true" /> Edit
              </Button>
              {closed ? (
                <Button variant="outline" onClick={() => setStatus('open')} loading={busy}>
                  Reopen
                </Button>
              ) : (
                <Button onClick={() => setStatus('closed')} loading={busy}>
                  Close post
                </Button>
              )}
              <Button variant="outline" onClick={remove} disabled={busy}>
                <Trash2 size={16} aria-hidden="true" /> Delete
              </Button>
            </div>
          </Card>
        ) : (
          <div className={styles.actions}>
            <Button onClick={contact} loading={busy} disabled={closed || contacted}>
              <MessageCircle size={16} aria-hidden="true" />{' '}
              {contacted ? 'Author notified' : closed ? 'Closed' : 'Contact'}
            </Button>
            <ReportButton targetType="skillpost" targetId={post.id} label="Report post" />
          </div>
        )}
      </div>
    </div>
  );
}
