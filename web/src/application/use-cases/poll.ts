import type { Watch } from '../ports/capability';

export const poll =
  <T>(load: () => Promise<T>, intervalMs: number): Watch<T> =>
  (onValue, onError) => {
    let active = true;
    const run = () =>
      load().then(
        (value) => active && onValue(value),
        () => active && onError({ kind: 'unreachable' }),
      );
    void run();
    const timer = setInterval(() => void run(), intervalMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
  };
