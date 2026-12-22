import { useState } from 'react';
import Logo from '@core/brand/Logo.jsx';
import Robot from '@core/robot/Robot.jsx';
import styles from './AuthLayout.module.css';

/** Below this width the form takes the whole screen, so the 3D robot is not even downloaded. */
const ROBOT_MIN_WIDTH = 861;
const isPassword = (el) => el.matches?.('input[type="password"]');

/** Split screen: the robot and the promise on the left, the form on the right. The robot looks away while a password is typed. */
export default function AuthLayout({ children }) {
  const [secret, setSecret] = useState(false);
  return (
    <div className={styles.page} onFocus={(e) => setSecret(isPassword(e.target))} onBlur={() => setSecret(false)}>
      <aside className={styles.brand}>
        <Logo size={30} />
        <Robot className={styles.robot} facing="right" eyesClosed={secret} minWidth={ROBOT_MIN_WIDTH} />
        <div className={styles.promise}>
          <h1 className={styles.headline}>
            <span>One campus.</span> <span>One community.</span>{' '}
            <span className={styles.last}>Everything connected.</span>
          </h1>
          <p className={styles.badge}>Verified NUST community: sign-up needs a NUST email</p>
        </div>
      </aside>
      <main className={styles.formSide}>
        <div className={styles.card}>{children}</div>
      </main>
    </div>
  );
}
