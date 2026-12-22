import { useEffect, useRef } from 'react';
import { prefersReducedMotion, sectionProgress } from './motion.js';
import styles from './Landing.module.css';

const RING_TOKENS = ['--nc-ring-1', '--nc-ring-2', '--nc-ring-3', '--nc-ring-4', '--nc-ring-3', '--nc-ring-2'];

/**
 * The fixed 3D robot behind the landing page. Purely decorative: without WebGL, or if the 3D code cannot load, the page
 * works the same on its paper background.
 */
export default function Robot({ rootRef, number }) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const numberRef = useRef(number);

  useEffect(() => {
    numberRef.current = number;
    sceneRef.current?.setNumber(number);
  }, [number]);

  useEffect(() => {
    if (!window.WebGLRenderingContext) return undefined;
    let cancelled = false;
    const getProgress = () => {
      const sections = [...(rootRef.current?.querySelectorAll('section') ?? [])];
      return sectionProgress(
        sections.map((s, i) => (i === 0 ? 0 : s.getBoundingClientRect().top + window.scrollY)),
        window.scrollY,
      );
    };

    import('./robotScene.js')
      .then(({ createRobotScene }) => {
        if (cancelled) return;
        const css = getComputedStyle(document.documentElement);
        sceneRef.current = createRobotScene(canvasRef.current, {
          getProgress,
          ringColours: RING_TOKENS.map((t) => css.getPropertyValue(t).trim()),
          reducedMotion: prefersReducedMotion(),
        });
        sceneRef.current.setNumber(numberRef.current);
        canvasRef.current.dataset.ready = 'true';
      })
      .catch((err) => {
        if (import.meta.env.DEV) console.warn('[landing] 3D robot not available:', err);
      });

    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [rootRef]);

  return <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />;
}
