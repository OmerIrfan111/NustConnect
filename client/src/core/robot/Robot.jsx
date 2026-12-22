import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../motion.js';
import styles from './Robot.module.css';

const RING_TOKENS = ['--nc-ring-1', '--nc-ring-2', '--nc-ring-3', '--nc-ring-4', '--nc-ring-3', '--nc-ring-2'];
const POSES = { standing: 0, close: 1 };

/**
 * The NUSTConnect robot, drawn with three.js on a transparent canvas that fills its parent. Purely decorative: without
 * WebGL, or if the 3D code cannot load, the page works the same without it.
 * - `pose`: 'standing' (whole body on its block) or 'close' (head and shoulders, facing the visitor).
 * - `getProgress`: instead of a pose, a function that returns 0..2 while the page scrolls (landing page).
 * - `number`: shown on the face once the progress reaches the last section.
 * - `facing`: 'left' (default) or 'right', for the standing pose.
 * - `eyesClosed`: the robot shuts its eyes (while a password is typed).
 * - `minWidth`: below this window width nothing is loaded or drawn.
 */
export default function Robot({
  pose = 'standing',
  getProgress,
  number = '',
  facing = 'left',
  eyesClosed = false,
  minWidth = 0,
  className = '',
}) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const live = useRef({});
  live.current = { getProgress: getProgress ?? (() => POSES[pose]), number, eyesClosed };

  useEffect(() => sceneRef.current?.setNumber(number), [number]);
  useEffect(() => sceneRef.current?.setEyesClosed(eyesClosed), [eyesClosed]);

  useEffect(() => {
    if (!window.WebGLRenderingContext || window.innerWidth < minWidth) return undefined;
    let cancelled = false;

    import('./robotScene.js')
      .then(({ createRobotScene }) => {
        if (cancelled) return;
        const css = getComputedStyle(document.documentElement);
        const scene = createRobotScene(canvasRef.current, {
          getProgress: () => live.current.getProgress(),
          ringColours: RING_TOKENS.map((t) => css.getPropertyValue(t).trim()),
          facing,
          reducedMotion: prefersReducedMotion(),
        });
        scene.setNumber(live.current.number);
        scene.setEyesClosed(live.current.eyesClosed);
        sceneRef.current = scene;
        canvasRef.current.dataset.ready = 'true';
      })
      .catch((err) => {
        if (import.meta.env.DEV) console.warn('[robot] 3D robot not available:', err);
      });

    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [facing, minWidth]);

  return <canvas ref={canvasRef} className={`${styles.canvas} ${className}`} aria-hidden="true" />;
}
