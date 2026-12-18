import { Badge, Button } from '@core/ui';
import { CONDITION_LABEL, formatPKR } from '../constants.js';
import ItemImage from './ItemImage.jsx';
import styles from './ProductCard.module.css';

/** One product in the WF-04 grid: image, name, price, condition, seller, View Details. */
export default function ProductCard({ item }) {
  return (
    <article className={styles.card} aria-labelledby={`item-${item.id}`}>
      <ItemImage item={item} />
      <h3 id={`item-${item.id}`} className={styles.title}>
        {item.title}
      </h3>
      <p className={styles.price}>
        {formatPKR(item.price)} {item.status === 'sold' && <Badge variant="full">Sold</Badge>}
        {item.archived && <Badge variant="neutral">Archived</Badge>}
      </p>
      <p className={styles.meta}>Condition: {CONDITION_LABEL[item.condition] || item.condition}</p>
      <p className={styles.meta}>Seller: {item.seller.name}</p>
      <Button variant="outline" to={`/marketplace/${item.id}`} fullWidth aria-label={`View details: ${item.title}`}>
        View Details
      </Button>
    </article>
  );
}
