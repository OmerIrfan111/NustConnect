import { CATEGORY } from '../constants.js';
import styles from './ItemImage.module.css';

/** The item's first photo, or a tinted category tile (as in the prototype) when there is none. */
export default function ItemImage({ item, large = false, index = 0 }) {
  const photo = item.photos?.[index];
  const cat = CATEGORY[item.category] || CATEGORY.other;
  if (photo) {
    return <img src={photo} alt={item.title} loading="lazy" className={`${styles.img} ${large ? styles.large : ''}`} />;
  }
  const Icon = cat.icon;
  return (
    <div
      className={`${styles.tile} ${styles[cat.tone]} ${large ? styles.large : ''}`}
      role="img"
      aria-label={`${cat.label}: no photo`}
    >
      <Icon size={large ? 72 : 40} strokeWidth={1.5} aria-hidden="true" />
    </div>
  );
}
