import styles from '../pages/Phase2.module.css';

/** 5 to 1 star rows with a bar sized by share of reviews. Screen readers get "5 stars: 3 reviews". */
export default function RatingBars({ distribution = {}, total = 0 }) {
  return (
    <ul className={styles.bars} aria-label="Rating breakdown">
      {[5, 4, 3, 2, 1].map((star) => {
        const n = distribution[star] || 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <li key={star} className={styles.bar} aria-label={`${star} stars: ${n} ${n === 1 ? 'review' : 'reviews'}`}>
            <span aria-hidden="true">{star} star</span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.fill} style={{ width: `${pct}%` }} />
            </span>
            <span aria-hidden="true">{n}</span>
          </li>
        );
      })}
    </ul>
  );
}
