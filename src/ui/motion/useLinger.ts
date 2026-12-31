import { useEffect, useState } from 'react';

/** Whether to keep something on screen: while it is open, and `ms` longer so it can close. */
export function useLinger(open: boolean, ms: number): boolean {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setShown(false), ms);
    return () => clearTimeout(timer);
  }, [open, ms]);
  return open || shown;
}

/** The last value there was, so that something closing can still show what it was opened for. */
export function useLast<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}
