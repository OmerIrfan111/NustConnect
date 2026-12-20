import { Button } from '@core/ui';
import styles from './StaticPage.module.css';

export default function NotFound() {
  return (
    <section className={styles.center}>
      <div>
        <p className={styles.code}>404</p>
        <h1 className={styles.title}>Page not found</h1>
        <p style={{ color: 'var(--nc-text-2)' }}>The page you are looking for does not exist or has moved.</p>
        <div className={styles.actions}>
          <Button to="/">Go home</Button>
          <Button to="/dashboard" variant="outline">
            Open dashboard
          </Button>
        </div>
      </div>
    </section>
  );
}
