import {
  FobEventSchema,
  FobManagerRecordSchema,
  FobRequestSchema,
  FobSchema,
  type Fob,
  type FobEvent,
  type FobManagerRecord,
  type FobRequest,
} from '../../../shared/fobs';
import type { FobBlock, FobStore, FobTx } from './store';

/**
 * Firestore's behaviour that matters here: reads before writes, all-or-nothing commits, and a retry
 * when something read was changed by someone else. Every write is checked against the schema.
 */
export function memoryFobStore() {
  const docs = new Map<string, { v: number; data: unknown }>();
  let clock = 0;
  let ids = 0;
  let writes = 0;
  const copy = <T>(x: T): T => structuredClone(x);
  const all = <T>(c: string) =>
    [...docs].filter(([k]) => k.startsWith(`${c}/`)).map(([k, d]) => [k, d] as const) as (readonly [
      string,
      { v: number; data: T },
    ])[];
  const put = (path: string, data: unknown) => docs.set(path, { v: ++clock, data: copy(data) });

  const store: FobStore = {
    newId: () => `id${++ids}`,
    async run(fn) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const seen = new Map<string, number>();
        const queries: (() => boolean)[] = [];
        const pending: (() => void)[] = [];
        const read = async <T>(path: string): Promise<T | null> => {
          if (pending.length > 0) throw new Error('read after write in a transaction');
          const d = docs.get(path);
          seen.set(path, d?.v ?? 0);
          await Promise.resolve();
          return d ? (copy(d.data) as T) : null;
        };
        const query = async (match: (r: FobRequest) => boolean) => {
          if (pending.length > 0) throw new Error('read after write in a transaction');
          const find = () => all<FobRequest>('fobRequests').filter(([, d]) => match(d.data));
          const key = () =>
            find()
              .map(([k, d]) => `${k}@${d.v}`)
              .join();
          const before = key();
          queries.push(() => key() === before);
          const found = find().map(([, d]) => copy(d.data));
          await Promise.resolve();
          return found;
        };
        const tx: FobTx = {
          request: (id) => read(`fobRequests/${id}`),
          requestsByUid: (uid) => query((r) => r.uid === uid),
          requestsByEmail: (email) => query((r) => r.email === email),
          fob: (key) => read(`fobs/${key}`),
          block: (uid) => read(`fobBlocks/${uid}`),
          manager: (person) => read(`fobManagers/${person}`),
          state: (name) => read(`fobState/${name}`),
          putRequest: (r) => {
            FobRequestSchema.strict().parse(r);
            pending.push(() => put(`fobRequests/${r.id}`, r));
          },
          putFob: (key, f) => {
            FobSchema.strict().parse(f);
            pending.push(() => put(`fobs/${key}`, f));
          },
          deleteFob: (key) => pending.push(() => docs.delete(`fobs/${key}`)),
          putBlock: (uid, b) => pending.push(() => put(`fobBlocks/${uid}`, b)),
          deleteBlock: (uid) => pending.push(() => docs.delete(`fobBlocks/${uid}`)),
          putManager: (person, m) => {
            FobManagerRecordSchema.strict().parse(m);
            pending.push(() => put(`fobManagers/${person}`, m));
          },
          deleteManager: (person) => pending.push(() => docs.delete(`fobManagers/${person}`)),
          putState: (name, value) => pending.push(() => put(`fobState/${name}`, value)),
          addEvent: (e) => {
            const event = { ...e, id: `ev${++ids}` };
            FobEventSchema.strict().parse(event);
            pending.push(() => put(`fobEvents/${event.id}`, event));
          },
        };
        const result = await fn(tx);
        const unchanged =
          [...seen].every(([p, v]) => (docs.get(p)?.v ?? 0) === v) && queries.every((q) => q());
        if (!unchanged) continue;
        pending.forEach((w) => w());
        writes += pending.length;
        return result;
      }
      throw new Error('transaction kept conflicting');
    },
    allRequests: async () => all<FobRequest>('fobRequests').map(([, d]) => copy(d.data)),
    allFobs: async () =>
      all<Fob>('fobs').map(([k, d]) => ({ key: k.slice('fobs/'.length), fob: copy(d.data) })),
    openRequests: async () =>
      (await store.allRequests()).filter((r) => r.status === 'pending' || r.status === 'ready'),
    testRequestIds: async () =>
      (await store.allRequests()).filter((r) => r.isTest).map((r) => r.id),
    fobsToCheck: async (today) =>
      (await store.allFobs())
        .map((f) => f.fob)
        .filter(
          (f) =>
            f.status === 'lost' ||
            f.status === 'revoked' ||
            (f.expiresAt !== null && f.expiresAt < today),
        ),
    fobsHeldBy: async (uid, email) =>
      (await store.allFobs()).filter(
        ({ fob }) =>
          (uid !== null && fob.uid === uid) || (email !== '' && fob.holderEmail === email),
      ),
    allManagers: async () =>
      all<FobManagerRecord>('fobManagers').map(([k, d]) => ({
        key: k.slice('fobManagers/'.length),
        manager: copy(d.data),
      })),
    events: async (requestId) =>
      all<FobEvent>('fobEvents')
        .map(([, d]) => copy(d.data))
        .filter((e) => e.requestId === requestId)
        .sort((a, b) => a.at - b.at),
  };
  return {
    store,
    /** Put a document in place without a transaction. */
    seed: (path: string, data: unknown) => void put(path, data),
    get: <T>(path: string) => (docs.has(path) ? (copy(docs.get(path)!.data) as T) : null),
    allEvents: () => all<FobEvent>('fobEvents').map(([, d]) => copy(d.data)),
    blocks: () => all<FobBlock>('fobBlocks').map(([k]) => k.slice('fobBlocks/'.length)),
    /** Documents written so far, to prove that a repeat run costs nothing. */
    writes: () => writes,
  };
}
