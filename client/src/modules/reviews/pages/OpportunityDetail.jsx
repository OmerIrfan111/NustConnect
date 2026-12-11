import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Calendar, ExternalLink, MapPin, Pencil, Trash2 } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, ErrorState, Loading, ReportButton, SampleDataBanner } from '@core/ui';
import { deadlineStatus, formatDate, OPPORTUNITY_BADGE, OPPORTUNITY_LABEL } from '../constants.js';
import styles from './OpportunityDetail.module.css';

/** Single Opportunity view (`/opportunities/:id`): full description, deadline, Apply CTA, moderation report & poster/staff actions. */
export default function OpportunityDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/reviews/opportunities/${id}`);
      setData(body);
    } catch (err) {
      setError(
        err?.status === 404
          ? 'This opportunity does not exist or was removed.'
          : err?.message || 'Could not load the opportunity.',
      );
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async () => {
    if (!window.confirm('Delete this opportunity? This cannot be undone.')) return;
    setBusy(true);
    setActionError('');
    try {
      await http.delete(`/reviews/opportunities/${id}`);
      navigate('/opportunities', { replace: true });
    } catch (err) {
      setActionError(err?.message || 'Could not delete the opportunity.');
      setBusy(false);
    }
  };

  const back = (
    <Link to="/opportunities" className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to Opportunities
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
  if (!data) return <Loading label="Loading opportunity" />;

  const { opportunity, canManage } = data;
  const status = deadlineStatus(opportunity.deadline);
  const closed = Boolean(opportunity.closed || status.closed);
  const isMailto = String(opportunity.applyLink || '').toLowerCase().startsWith('mailto:');
  const externalProps = !closed && !isMailto ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const posterName = opportunity.postedBy?.name || opportunity.postedByName;
  const posterVerified = Boolean(opportunity.postedBy?.verified);

  return (
    <div className={styles.page}>
      {back}
      {opportunity.isSample && (
        <SampleDataBanner>Sample opportunity: a seeded demo example, not a live posting.</SampleDataBanner>
      )}

      <div className={styles.info}>
        <div className={styles.badges}>
          <Badge variant={OPPORTUNITY_BADGE[opportunity.type] || 'neutral'}>
            {OPPORTUNITY_LABEL[opportunity.type] || opportunity.type}
          </Badge>
          <Badge variant={closed ? 'full' : status.urgent ? 'new' : 'neutral'}>
            {closed ? 'Closed' : status.label}
          </Badge>
        </div>

        <h1 className={styles.title}>{opportunity.title}</h1>

        <div className={styles.meta}>
          <span className={styles.metaItem}>
            <Building2 size={16} aria-hidden="true" />
            <strong>{opportunity.organization}</strong>
          </span>
          <span className={styles.metaItem}>
            <MapPin size={16} aria-hidden="true" />
            <span>{opportunity.location}</span>
          </span>
          <span className={styles.metaItem}>
            <Calendar size={16} aria-hidden="true" />
            <span>Deadline: {formatDate(opportunity.deadline)}</span>
          </span>
        </div>

        <Card>
          <h2 className={styles.h2}>About this opportunity</h2>
          <p className={styles.description}>{opportunity.description}</p>
          <div className={styles.applyRow}>
            <Button
              variant={closed ? 'outline' : 'secondary'}
              href={closed ? undefined : opportunity.applyLink}
              disabled={closed}
              {...externalProps}
            >
              Apply now {!closed && !isMailto && <ExternalLink size={16} aria-hidden="true" />}
            </Button>
            {closed && <span className={styles.muted}>Applications for this opportunity have closed.</span>}
          </div>
        </Card>

        <Card>
          <h2 className={styles.h2}>Posted by</h2>
          <p className={styles.poster}>
            <span>{posterName}</span>
            {posterVerified && <Badge variant="verified" />}
          </p>
        </Card>

        {actionError && (
          <p role="alert" className={styles.error}>
            {actionError}
          </p>
        )}

        {canManage ? (
          <Card className={styles.manage}>
            <h2 className={styles.h2}>{opportunity.mine ? 'Manage your post' : 'Staff controls'}</h2>
            <div className={styles.actions}>
              <Button to={`/opportunities/${opportunity.id}/edit`} variant="outline">
                <Pencil size={16} aria-hidden="true" /> Edit
              </Button>
              <Button variant="outline" onClick={remove} disabled={busy}>
                <Trash2 size={16} aria-hidden="true" /> Delete
              </Button>
            </div>
          </Card>
        ) : (
          <div className={styles.actions}>
            <ReportButton targetType="opportunity" targetId={opportunity.id} label="Report opportunity" />
          </div>
        )}
      </div>
    </div>
  );
}
