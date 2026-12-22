import { useEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** How far the page is through its sections: 0, 1, 2 at each section's top, fractions in between. */
export function sectionProgress(tops, y) {
  if (tops.length < 2 || y <= tops[0]) return 0;
  for (let i = 0; i < tops.length - 1; i++) {
    if (y < tops[i + 1]) return i + (y - tops[i]) / (tops[i + 1] - tops[i]);
  }
  return tops.length - 1;
}

/** Tracks a section: `seen` turns true once (for reveal animations), `active` while it fills most of the screen. */
export function useSection(onActive) {
  const ref = useRef(null);
  const callback = useRef(onActive);
  callback.current = onActive;
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setSeen(true);
        if (entry.intersectionRatio > 0.5) callback.current?.();
      },
      { threshold: [0.15, 0.55] },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return [ref, seen];
}

/** Types each phrase, holds it, deletes it, then moves on. Returns [visible text, index of the current phrase]. */
export function useTypewriter(phrases, running) {
  const [state, setState] = useState({ index: 0, length: 0, deleting: false });
  const still = prefersReducedMotion();
  const phrase = phrases[state.index];

  useEffect(() => {
    if (!running || still) return undefined;
    const { length, deleting } = state;
    let delay = deleting ? 14 : 38;
    let next;
    if (!deleting && length < phrase.length) next = { ...state, length: length + 1 };
    else if (!deleting) {
      delay = 2600;
      next = { ...state, deleting: true };
    } else if (length > 0) next = { ...state, length: Math.max(0, length - 2) };
    else {
      delay = 250;
      next = { index: (state.index + 1) % phrases.length, length: 0, deleting: false };
    }
    const timer = setTimeout(() => setState(next), delay);
    return () => clearTimeout(timer);
  }, [state, phrase, phrases, running, still]);

  return [still ? phrase : phrase.slice(0, state.length), state.index];
}
