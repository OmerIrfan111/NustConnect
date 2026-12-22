import { useLayoutEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import Logo from '../brand/Logo.jsx';
import { registry, visibleFor } from '../modules/registry.js';
import { useAuth } from '../../modules/auth/useAuth.js';
import styles from './Sidebar.module.css';

function NavItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <li>
      <NavLink
        to={item.path}
        onClick={onNavigate}
        className={({ isActive }) => `${styles.item} ${isActive ? styles.active : ''}`}
      >
        <span className={styles.icon} aria-hidden="true">
          {Icon ? <Icon size={17} strokeWidth={1.6} /> : <span className={styles.dot} />}
        </span>
        <span className={styles.label}>{item.label}</span>
      </NavLink>
    </li>
  );
}

// Public pages (FAQ, Donations, map) and private pages use separate shells, so moving between them mounts a new sidebar.
// The scroll position is kept here so the menu stays where the user left it.
let savedScroll = 0;

/** Sidebar built entirely from module manifests: one block per nav group (registry.nav). */
export default function Sidebar({ open, onNavigate, id }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navRef = useRef(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    nav.scrollTop = savedScroll;
    // Opened from a link elsewhere: bring the current item into view if it is outside the visible part.
    const current = nav.querySelector('[aria-current="page"]');
    if (!current) return;
    const box = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < box.top) nav.scrollTop -= box.top - item.top + 12;
    else if (item.bottom > box.bottom) nav.scrollTop += item.bottom - box.bottom + 12;
  }, [pathname]);

  const groups = registry.nav
    .map((g) => ({ ...g, items: visibleFor(g.items, user?.role) }))
    .filter((g) => g.items.length > 0);

  return (
    <aside id={id} className={`${styles.sidebar} ${open ? styles.open : ''}`} aria-label="Sidebar">
      <div className={styles.brand}>
        <Logo to="/dashboard" size={28} onClick={onNavigate} />
      </div>
      <nav
        ref={navRef}
        className={styles.nav}
        aria-label="Modules"
        onScroll={(e) => {
          savedScroll = e.currentTarget.scrollTop;
        }}
      >
        {groups.map((g) => (
          <div key={g.key}>
            {g.label && (
              <p id={`nav-${g.key}`} className={styles.groupLabel}>
                {g.label}
              </p>
            )}
            <ul className={styles.list} aria-labelledby={g.label ? `nav-${g.key}` : undefined}>
              {g.items.map((item) => (
                <NavItem key={item.path} item={item} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
