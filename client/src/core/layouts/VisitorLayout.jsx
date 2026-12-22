import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { Button } from '@core/ui';
import Logo from '../brand/Logo.jsx';
import Footer from './Footer.jsx';
import { useAuth } from '../../modules/auth/useAuth.js';
import styles from './VisitorLayout.module.css';

const LINKS = [
  { label: 'Home', to: '/', end: true },
  { label: 'Explore Services', to: '/#services' },
  { label: 'About', to: '/about' },
];

export function VisitorNav() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  return (
    <header className={styles.top}>
      <div className={styles.inner}>
        <Logo />
        <button
          type="button"
          className={styles.burger}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="visitor-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav id="visitor-menu" className={`${styles.nav} ${open ? styles.open : ''}`} aria-label="Main">
          {LINKS.map((l) =>
            l.to.includes('#') ? (
              <Link key={l.label} to={l.to} className={styles.link}>
                {l.label}
              </Link>
            ) : (
              <NavLink
                key={l.label}
                to={l.to}
                end={l.end}
                className={({ isActive }) => `${styles.link} ${isActive && !location.hash ? styles.active : ''}`}
              >
                {l.label}
              </NavLink>
            ),
          )}
          {isAuthenticated ? (
            <Button to="/dashboard" className={styles.menuButton}>
              Go to Dashboard
            </Button>
          ) : (
            <>
              <Button to="/login" variant="outline" className={styles.menuButton}>
                Login
              </Button>
              <Button to="/register" className={styles.menuButton}>
                Register
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

/** One-line announcement above the header on the landing page. Scrolls away with the page. */
function Announcement() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className={styles.announcement}>
      <Link to="/skillswap">
        <b>New:</b> SkillSwap &amp; Team Finder is here <ArrowUpRight size={13} aria-hidden="true" />
      </Link>
      <button type="button" aria-label="Dismiss announcement" onClick={() => setOpen(false)}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function VisitorLayout({ children }) {
  const isLanding = useLocation().pathname === '/';
  return (
    <div className={`${styles.page} ${isLanding ? styles.paper : ''}`}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      {isLanding && <Announcement />}
      <VisitorNav />
      <main id="main" className={styles.main}>
        {children ?? <Outlet />}
      </main>
      <Footer />
    </div>
  );
}
