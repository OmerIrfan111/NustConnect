import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import styles from './Button.module.css';

/**
 * Button. Variants follow the design board: primary (ink, teal on hover), secondary (teal), outline (thin ink line), danger (red).
 * - `to` renders a router <Link> that looks like a button (use it for navigation, a <button> for actions).
 * - `arrow` adds the landing page's arrow at the end: for the one main step forward on a page.
 * - `disabled` gives the dashed disabled look; `loading` also disables it and sets aria-busy.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  to,
  href,
  type = 'button',
  disabled = false,
  loading = false,
  fullWidth = false,
  arrow = false,
  className = '',
  children,
  ...rest
}) {
  const off = disabled || loading;
  const cls = [
    styles.btn,
    styles[variant],
    styles[size],
    fullWidth ? styles.full : '',
    off ? styles.disabled : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      {children}
      {arrow && <ArrowRight size={16} strokeWidth={1.8} className={styles.arrow} aria-hidden="true" />}
    </>
  );

  if (to && !off) {
    return (
      <Link to={to} className={cls} {...rest}>
        {content}
      </Link>
    );
  }
  if (href && !off) {
    return (
      <a href={href} className={cls} {...rest}>
        {content}
      </a>
    );
  }
  return (
    <button type={type} className={cls} disabled={off} aria-busy={loading || undefined} {...rest}>
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      {content}
    </button>
  );
}
