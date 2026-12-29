/**
 * Remembers one answer for a while, so that calls close together read it once. Each server instance
 * has its own copy. Ask for a fresh one before a decision that depends on it.
 */
export function cached<T>(load: () => Promise<T>, maxAgeMs: number, now: () => number = Date.now) {
  let held: { at: number; value: Promise<T> } | undefined;
  return (fresh = false): Promise<T> => {
    if (!fresh && held && now() - held.at < maxAgeMs) return held.value;
    const next = { at: now(), value: load() };
    held = next;
    // A failure is not an answer worth keeping.
    next.value.catch(() => {
      if (held === next) held = undefined;
    });
    return next.value;
  };
}

/** The same for something looked up by name, for ten minutes each. Only a few names stay held. */
export function keepMonths<T>(load: (month: string) => Promise<T>) {
  const months = new Map<string, () => Promise<T>>();
  return (month: string): Promise<T> => {
    let held = months.get(month);
    if (!held) {
      if (months.size >= 6) months.clear();
      const read = cached(() => load(month), 10 * 60_000);
      held = () => read();
      months.set(month, held);
    }
    return held();
  };
}
