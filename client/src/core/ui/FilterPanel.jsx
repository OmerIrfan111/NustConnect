import { useId, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import styles from './FilterPanel.module.css';

/**
 * FilterPanel: the filter fields of a board. On desktop a ruled column beside the results (`layout="column"`) or a boxed row
 * above them (`layout="row"`). On tablets and phones it folds into one "Filters" button, so the results come first.
 * `active` is the number of filters in use, shown on that button.
 */
export default function FilterPanel({ title = 'Filters', layout = 'column', active = 0, className = '', children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const Icon = open ? Minus : Plus;
  return (
    <aside className={`${styles.panel} ${styles[layout]} ${className}`} aria-label={title}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          {title}
          {active > 0 && ` (${active})`}
        </span>
        <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
      </button>
      <div id={id} className={`${styles.fields} ${open ? styles.open : ''}`}>
        {children}
      </div>
    </aside>
  );
}
