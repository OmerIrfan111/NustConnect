import { Link } from 'react-router-dom';
import { Building2, Calendar, ExternalLink, MapPin } from 'lucide-react';
import { Badge, Button, Card } from '@core/ui';
import { deadlineStatus, formatDate, OPPORTUNITY_BADGE, OPPORTUNITY_LABEL } from '../constants.js';
import styles from './OpportunityCard.module.css';

/** One opportunity card on /opportunities: type, deadline status, title, organization, location, poster and Apply CTA. */
export default function OpportunityCard({ opportunity, now }) {
  const status = deadlineStatus(opportunity.deadline, now);
  const closed = Boolean(opportunity.closed || status.closed);
  const isMailto = String(opportunity.applyLink || '').toLowerCase().startsWith('mailto:');
  const externalProps = !closed && !isMailto ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const posterName = opportunity.postedBy?.name || opportunity.postedByName;
  const posterVerified = Boolean(opportunity.postedBy?.verified);

  return (
    <Card className={styles.card}>
      <div className={styles.head}>
        <Badge variant={OPPORTUNITY_BADGE[opportunity.type] || 'neutral'}>
          {OPPORTUNITY_LABEL[opportunity.type] || opportunity.type}
        </Badge>
        <Badge variant={closed ? 'full' : status.urgent ? 'new' : 'neutral'}>
          {closed ? 'Closed' : status.label}
        </Badge>
      </div>

      <h3 className={styles.title}>
        <Link to={`/opportunities/${opportunity.id}`} className={styles.link}>
          {opportunity.title}
        </Link>
      </h3>

      <div className={styles.meta}>
        <span className={styles.metaItem}>
          <Building2 size={14} aria-hidden="true" />
          <span>{opportunity.organization}</span>
        </span>
        <span className={styles.metaItem}>
          <MapPin size={14} aria-hidden="true" />
          <span>{opportunity.location}</span>
        </span>
        <span className={styles.metaItem}>
          <Calendar size={14} aria-hidden="true" />
          <span>Due {formatDate(opportunity.deadline)}</span>
        </span>
      </div>

      <p className={styles.description}>{opportunity.description}</p>

      <div className={styles.footer}>
        <p className={styles.poster}>
          <span>{posterName}</span>
          {posterVerified && <Badge variant="verified" />}
        </p>
        <Button
          size="sm"
          variant={closed ? 'outline' : 'secondary'}
          href={closed ? undefined : opportunity.applyLink}
          disabled={closed}
          {...externalProps}
        >
          Apply {!closed && !isMailto && <ExternalLink size={14} aria-hidden="true" />}
        </Button>
      </div>
    </Card>
  );
}
