import type { MonthScheduleDoc, SyncMetaDoc } from '../../shared/schema';
import type { KhateebState, ScheduleStore, ScheduleTx } from './sync';

/** In-memory store for tests. */
export class MemoryStore implements ScheduleStore {
  months = new Map<string, MonthScheduleDoc>();
  meta: SyncMetaDoc | null = null;
  khateebState: KhateebState | null = null;
  commits = 0;
  failNextCommit = false;
  /** Runs once, between a transaction's work and its commit, to stage a competing write. */
  beforeCommit: (() => Promise<void>) | null = null;
  private version = 0;
  async getMonth(month: string) {
    return this.months.get(month) ?? null;
  }
  async transaction<T>(fn: (tx: ScheduleTx) => Promise<T>): Promise<T> {
    for (;;) {
      const version = this.version;
      const writes: (() => void)[] = [];
      const read = async <V>(value: V) => {
        if (writes.length > 0) throw new Error('read after write in a transaction');
        return value;
      };
      const result = await fn({
        getMonth: (month) => read(this.months.get(month) ?? null),
        getMeta: () => read(this.meta),
        getKhateebState: () => read(this.khateebState),
        setMonth: (doc) => writes.push(() => this.months.set(doc.month, doc)),
        setMeta: (meta) => writes.push(() => (this.meta = meta)),
        setKhateebState: (state) => writes.push(() => (this.khateebState = state)),
      });
      const hook = this.beforeCommit;
      this.beforeCommit = null;
      await hook?.();
      if (this.version !== version) continue;
      if (writes.length === 0) return result;
      if (this.failNextCommit) {
        this.failNextCommit = false;
        throw new Error('injected commit failure');
      }
      writes.forEach((write) => write());
      this.commits++;
      this.version++;
      return result;
    }
  }
}
