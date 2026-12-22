import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { Button } from '@core/ui';
import { prefersReducedMotion } from '../motion.js';
import Robot from '../robot/Robot.jsx';
import { FEATURES, SEARCHES, SERVICES, STEPS } from './content.js';
import { sectionProgress, useSection, useTypewriter } from './motion.js';
import styles from './Landing.module.css';

const TAB_INTERVAL_MS = 2400;
const RAIL = ['Intro', 'Services', 'Join'];

const two = (n) => String(n).padStart(2, '0');
const cx = (...names) => names.filter(Boolean).join(' ');

/** Four small corner marks just outside a box. */
const Brackets = () => (
  <span className={styles.brackets} aria-hidden="true">
    <i />
    <i />
    <i />
    <i />
  </span>
);

function Arrows({ noun, onMove }) {
  return (
    <div className={styles.arrows}>
      <button type="button" aria-label={`Previous ${noun}`} onClick={() => onMove(-1)}>
        <ArrowLeft size={24} strokeWidth={1.4} aria-hidden="true" />
      </button>
      <button type="button" aria-label={`Next ${noun}`} onClick={() => onMove(1)}>
        <ArrowRight size={24} strokeWidth={1.4} aria-hidden="true" />
      </button>
    </div>
  );
}

function SearchPrompt() {
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const navigate = useNavigate();
  const idle = !q && !focused;
  const [typed, index] = useTypewriter(SEARCHES, idle);

  const onSubmit = (e) => {
    e.preventDefault();
    const term = q.trim();
    if (term) navigate(`/search?q=${encodeURIComponent(term)}`);
    else document.getElementById('services')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <form className={cx(styles.prompt, styles.reveal)} role="search" onSubmit={onSubmit}>
      <span className={styles.promptTab} aria-hidden="true">
        <Search size={18} strokeWidth={1.8} />
      </span>
      <div className={styles.promptBox}>
        <label htmlFor="landing-search" className="nc-sr-only">
          Search rides, items, reviews and services
        </label>
        <input
          id="landing-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={focused ? 'Search campus…' : ''}
          autoComplete="off"
          className={styles.promptInput}
        />
        {idle && (
          <span className={styles.typed} aria-hidden="true">
            {typed}
            <i className={styles.caret} />
          </span>
        )}
        <button type="submit" className={styles.promptGo} aria-label="Search">
          <ArrowRight size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <Brackets />
      </div>
      <p className={styles.promptNext} aria-hidden="true">
        {SEARCHES[(index + 1) % SEARCHES.length]}
      </p>
    </form>
  );
}

function Intro({ onActive }) {
  const [ref, seen] = useSection(onActive);
  return (
    <section ref={ref} className={cx(styles.section, styles.intro, seen && styles.seen)} aria-labelledby="hero-title">
      <span className={styles.rule} aria-hidden="true" />
      <span className={styles.baseline} aria-hidden="true" />
      <div className={styles.titleBlock}>
        <p className={cx(styles.kicker, styles.reveal, styles.d1)}>For verified NUST students</p>
        <h1 id="hero-title" className={cx(styles.title, styles.reveal, styles.d2)}>
          <span>One campus.</span> <span>One community.</span>
        </h1>
      </div>
      <SearchPrompt />
      <ul className={cx(styles.features, styles.reveal, styles.d1)}>
        {FEATURES.map((f) => (
          <li key={f.label}>
            <Link to={f.to}>{f.label}</Link>
          </li>
        ))}
      </ul>
      <div className={cx(styles.lead, styles.reveal, styles.d3)}>
        <p>Everything connected: rides, marketplace, reviews, opportunities and support in one place.</p>
        <Button to="/register" arrow>
          Get Started
        </Button>
      </div>
      <a className={cx(styles.scroll, styles.reveal, styles.d4)} href="#services">
        <span>Scroll</span>
        <span className={styles.scrollArrow}>
          <ArrowDown size={30} strokeWidth={1.4} aria-hidden="true" />
        </span>
      </a>
    </section>
  );
}

function Services({ onActive }) {
  const [ref, seen] = useSection(onActive);
  const [active, setActive] = useState(0);
  // Auto-advance stops for good once the visitor picks a service, and never starts with reduced motion.
  const [auto, setAuto] = useState(() => !prefersReducedMotion());
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (!auto || hover || !seen) return undefined;
    const timer = setInterval(() => setActive((i) => (i + 1) % SERVICES.length), TAB_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [auto, hover, seen]);

  const pick = (i) => {
    setAuto(false);
    setActive((i + SERVICES.length) % SERVICES.length);
  };
  const service = SERVICES[active];

  return (
    <section
      ref={ref}
      id="services"
      className={cx(styles.section, seen && styles.seen)}
      aria-labelledby="services-title"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setAuto(false)}
    >
      <div className={cx(styles.tabs, styles.reveal)}>
        <div className={styles.tabTrack} style={{ '--active': active }} role="group" aria-label="Services">
          {SERVICES.map((s, i) => (
            <button
              key={s.title}
              type="button"
              className={cx(styles.tab, i === active && styles.tabActive, i < active && styles.tabPast)}
              aria-pressed={i === active}
              onClick={() => pick(i)}
            >
              <span aria-hidden="true">{two(i + 1)}</span>
              <span>{s.title}</span>
              {i === active && <Brackets />}
            </button>
          ))}
        </div>
      </div>

      <h2 id="services-title" className={cx(styles.gateway, styles.reveal, styles.d2)}>
        <span className={styles.gatewayBox}>Everything</span> <span>you need on campus</span>
      </h2>

      <div className={cx(styles.service, styles.reveal, styles.d1)}>
        <div key={service.title} className={styles.serviceBody}>
          <h3>{service.title}</h3>
          <p>{service.body}</p>
          <Link to={service.to} className={styles.textLink}>
            Open {service.title} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <Arrows noun="service" onMove={(dir) => pick(active + dir)} />
      </div>
    </section>
  );
}

function Steps({ step, setStep, onActive }) {
  const [ref, seen] = useSection(onActive);
  return (
    <section ref={ref} className={cx(styles.section, seen && styles.seen)} aria-labelledby="how-title">
      <div className={cx(styles.stepHead, styles.reveal)}>
        <h2 id="how-title">How it works</h2>
        <p>
          Step {two(step + 1)} of {two(STEPS.length)}
        </p>
      </div>
      <div className={cx(styles.stepBlock, styles.reveal, styles.d1)}>
        <div aria-live="polite">
          <div key={step} className={styles.step}>
            <h3>{STEPS[step].title}</h3>
            <p>{STEPS[step].body}</p>
          </div>
        </div>
        <Button to="/register" arrow>
          Create Account
        </Button>
        <Arrows noun="step" onMove={(dir) => setStep((step + dir + STEPS.length) % STEPS.length)} />
      </div>
      <p className={styles.ghost} aria-hidden="true">
        {STEPS[(step + 1) % STEPS.length].title}
      </p>
    </section>
  );
}

/** Landing page: three full-screen sections over a fixed 3D robot that turns, comes closer and counts the steps. */
export default function Landing() {
  const rootRef = useRef(null);
  const [step, setStep] = useState(0);
  const [section, setSection] = useState(0);
  const onIntro = useCallback(() => setSection(0), []);
  const onServices = useCallback(() => setSection(1), []);
  const onSteps = useCallback(() => setSection(2), []);

  const getProgress = () => {
    const sections = [...(rootRef.current?.querySelectorAll('section') ?? [])];
    return sectionProgress(
      sections.map((s, i) => (i === 0 ? 0 : s.getBoundingClientRect().top + window.scrollY)),
      window.scrollY,
    );
  };

  return (
    <div ref={rootRef} className={styles.landing}>
      <div className={styles.guides} aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <Robot className={styles.canvas} getProgress={getProgress} number={String(step + 1)} />
      <div className={styles.rail} style={{ '--at': section }} aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} />
        ))}
        <span>{RAIL[section]}</span>
      </div>
      <Intro onActive={onIntro} />
      <Services onActive={onServices} />
      <Steps step={step} setStep={setStep} onActive={onSteps} />
    </div>
  );
}
