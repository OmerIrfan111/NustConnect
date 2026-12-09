import { Link } from 'react-router-dom';
import { Badge, Card } from '@core/ui';
import { KIND_BADGE, KIND_LABEL } from '../skillConstants.js';
import styles from './SkillCard.module.css';

/** One SkillSwap post in a list: kind, title, a short description, skill tags and the author. */
export default function SkillCard({ post }) {
  return (
    <Card className={styles.card}>
      <p className={styles.head}>
        <Badge variant={KIND_BADGE[post.kind]}>{KIND_LABEL[post.kind]}</Badge>
        {post.status === 'closed' && <Badge variant="full">Closed</Badge>}
      </p>
      <h3 className={styles.title}>
        <Link to={`/skillswap/${post.id}`} className={styles.link}>
          {post.title}
        </Link>
      </h3>
      <p className={styles.description}>{post.description}</p>
      <ul className={styles.tags} aria-label="Skills">
        {post.skills.map((s) => (
          <li key={s} className={styles.tag}>
            {s}
          </li>
        ))}
      </ul>
      <p className={styles.owner}>
        {post.owner.name} {post.owner.verified && <Badge variant="verified" />}
      </p>
    </Card>
  );
}
