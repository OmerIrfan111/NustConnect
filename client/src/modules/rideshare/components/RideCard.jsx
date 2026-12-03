import { ArrowRight } from 'lucide-react';
import { Avatar, Badge, Button } from '@core/ui';
import { formatDate, formatPKR, formatTime, seatsLabel } from '../format.js';
import styles from './RideCard.module.css';

/** One result row of Find a Ride (WF-03 / design board "RideCard"). */
export default function RideCard({ ride }) {
  const { driver } = ride;
  return (
    <article className={styles.card} aria-labelledby={`ride-${ride.id}`}>
      <Avatar name={driver.name} size="lg" className={styles.avatar} />
      <div className={styles.main}>
        <p className={styles.driver}>
          <span>{driver.name}</span>
          {driver.verified && <Badge variant="verified" />}
        </p>
        <h3 id={`ride-${ride.id}`} className={styles.route}>
          {ride.from} <ArrowRight size={16} aria-label="to" className={styles.arrow} /> {ride.to}
        </h3>
        <p className={styles.meta}>
          <time dateTime={ride.departAt}>
            {formatDate(ride.departAt)} · {formatTime(ride.departAt)}
          </time>
          {ride.pickupPoint && <> · Pickup: {ride.pickupPoint}</>}
        </p>
      </div>
      <div className={styles.side}>
        {ride.full ? <Badge variant="full" /> : <p className={styles.seats}>{seatsLabel(ride.seatsAvailable)}</p>}
        <p className={styles.price}>
          {formatPKR(ride.pricePerSeat)} <span>/ passenger</span>
        </p>
      </div>
      <Button
        variant="outline"
        to={`/rides/${ride.id}`}
        className={styles.cta}
        aria-label={`View details: ${ride.from} to ${ride.to}`}
      >
        View Details
      </Button>
    </article>
  );
}
