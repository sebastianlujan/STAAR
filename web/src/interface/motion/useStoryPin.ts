import { useEffect, useRef, type RefObject } from 'react';
import { loadGsap } from './loadGsap';

const SCROLL_PER_STEP = 70;

export function useStoryPin(count: number, onStep: (step: number) => void): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  });
  useEffect(() => {
    const target = ref.current;
    if (!target || !window.matchMedia('(min-width: 48rem) and (prefers-reduced-motion: no-preference)').matches) return;
    const navHeight = getComputedStyle(document.documentElement).getPropertyValue('--nav-h').trim();
    let kill = () => {};
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      void loadGsap().then((ScrollTrigger) => {
        if (cancelled) return;
        let shown = 0;
        const trigger = ScrollTrigger.create({
          trigger: target,
          start: `top ${navHeight}`,
          end: `+=${count * SCROLL_PER_STEP}%`,
          pin: true,
          onUpdate: ({ progress }) => {
            const next = Math.min(count - 1, Math.floor(progress * count));
            if (next === shown) return;
            shown = next;
            latest.current(next);
          },
        });
        kill = () => trigger.kill();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      kill();
    };
  }, [count]);
  return ref;
}
