'use client';

import { Button } from '@/interface/ui/atoms/Button/Button';

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section role="alert">
      <h1>Something went wrong</h1>
      <p>The app hit an unexpected error. Your data is untouched.</p>
      <Button onClick={reset}>Try again</Button>
    </section>
  );
}
