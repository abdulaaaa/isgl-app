import type { FobManagerRecord } from '../../../shared/fobs';
import {
  PublicEventsSchema,
  ServiceEventSchema,
  ServiceRequestSchema,
  type PublicEvent,
  type ServiceEvent,
  type ServiceRequest,
} from '../../../shared/services';
import type { Limit, ServiceStore, ServiceTx } from './store';

const copy = <T>(x: T): T => structuredClone(x);

/**
 * Firestore's behaviour that matters here: reads before writes, all-or-nothing commits, and a retry
 * when something read was changed by someone else. Every write is checked against the schema.
 */
export function memoryServiceStore() {
  const docs = new Map<string, { v: number; data: unknown }>();
  let clock = 0;
  let ids = 0;
  const put = (path: string, data: unknown) => void docs.set(path, { v: ++clock, data });
  const all = <T>(c: string) =>
    [...docs].filter(([k]) => k.startsWith(`${c}/`)).map(([, d]) => copy(d.data) as T);
  const requests = () => all<ServiceRequest>('serviceRequests');
  let largest = 0;

  const store: ServiceStore = {
    newId: () => `request${++ids}`,
    async run(fn) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const seen = new Map<string, number>();
        const pending: (() => void)[] = [];
        const read = async <T>(path: string): Promise<T | null> => {
          if (pending.length > 0) throw new Error('read after write in a transaction');
          const d = docs.get(path);
          seen.set(path, d?.v ?? 0);
          await Promise.resolve();
          return d ? (copy(d.data) as T) : null;
        };
        const query = async (match: (r: ServiceRequest) => boolean, max = Infinity) => {
          if (pending.length > 0) throw new Error('read after write in a transaction');
          const found = requests().filter(match).slice(0, max);
          found.forEach((r) => {
            const path = `serviceRequests/${r.id}`;
            seen.set(path, docs.get(path)!.v);
          });
          await Promise.resolve();
          return found;
        };
        const later = (path: string, data: unknown) => void pending.push(() => put(path, data));
        const tx: ServiceTx = {
          request: (id) => read(`serviceRequests/${id}`),
          requestsByUid: (uid, max) => query((r) => r.uid === uid, max),
          requestsByEmail: (email, max) => query((r) => r.email === email, max),
          lockDay: async (date) => {
            await read(`spaceDays/${date}`);
            return query((r) => r.kind === 'space' && r.date === date);
          },
          manager: (person) => read(`fobManagers/${person}`),
          limit: (key) => read<Limit>(`serviceLimits/${key}`),
          listed: async () =>
            (await read<{ events: PublicEvent[] }>('meta/events'))?.events ?? null,
          notedEvents: async (id) => {
            const noted = all<ServiceEvent>('serviceEvents').filter(
              (e) => e.requestId === id && e.note,
            );
            await Promise.all(noted.map((e) => read(`serviceEvents/${e.id}`)));
            return noted.map((e) => e.id);
          },
          clearNote: (id) =>
            later(`serviceEvents/${id}`, {
              ...(docs.get(`serviceEvents/${id}`)!.data as ServiceEvent),
              note: null,
            }),
          spacesFrom: (date) => query((r) => r.kind === 'space' && r.date >= date),
          touchDay: (date, at) => later(`spaceDays/${date}`, { at }),
          putRequest: (r) => {
            expect(ServiceRequestSchema.parse(r)).toEqual(r);
            later(`serviceRequests/${r.id}`, copy(r));
          },
          putPhoto: (id, jpeg) => later(`servicePhotos/${id}`, { jpeg: Buffer.from(jpeg) }),
          setPhotoExpiry: (id, expiresAt) =>
            void pending.push(() => {
              const held = docs.get(`servicePhotos/${id}`);
              if (!held) throw new Error('no photo to update');
              put(`servicePhotos/${id}`, { ...(held.data as object), expiresAt });
            }),
          deletePhoto: (id) => void pending.push(() => docs.delete(`servicePhotos/${id}`)),
          putLimit: (key, l) => later(`serviceLimits/${key}`, l),
          putListed: (events, updatedAt) => {
            const doc = { schemaVersion: 1, updatedAt, events };
            expect(PublicEventsSchema.parse(doc)).toEqual(doc);
            later('meta/events', copy(doc));
          },
          addEvent: (e) => {
            const event = { ...e, id: `event${++ids}` };
            expect(ServiceEventSchema.parse(event)).toEqual(event);
            later(`serviceEvents/${event.id}`, event);
          },
        };
        const result = await fn(tx);
        if ([...seen].some(([p, v]) => (docs.get(p)?.v ?? 0) !== v)) continue;
        pending.forEach((w) => w());
        largest = Math.max(largest, pending.length);
        return result;
      }
      throw new Error('transaction kept conflicting');
    },
    byKind: async (kind) =>
      requests()
        .filter((r) => r.kind === kind)
        .sort((a, b) => b.createdAt - a.createdAt),
    count: async (kind, statuses) =>
      requests().filter((r) => r.kind === kind && statuses.includes(r.status)).length,
    spacesOn: async (date) => requests().filter((r) => r.kind === 'space' && r.date === date),
    spacesBetween: async (first, last) =>
      requests().filter((r) => r.kind === 'space' && r.date >= first && r.date <= last),
    events: async (id) =>
      all<ServiceEvent>('serviceEvents')
        .filter((e) => e.requestId === id)
        .sort((a, b) => b.at - a.at),
    photo: async (id) => {
      const d = docs.get(`servicePhotos/${id}`);
      return d ? Buffer.from((d.data as { jpeg: Uint8Array }).jpeg) : null;
    },
    expiredPhotos: async (now, max) =>
      [...docs]
        .filter(([k]) => k.startsWith('servicePhotos/'))
        .filter(([, d]) => ((d.data as { expiresAt?: number | null }).expiresAt ?? now) < now)
        .slice(0, max)
        .map(([k]) => k.slice('servicePhotos/'.length)),
    allManagers: async () => all<FobManagerRecord>('fobManagers'),
    sweepLimits: async (now, max) => {
      [...docs]
        .filter(([k, d]) => k.startsWith('serviceLimits/') && (d.data as Limit).expiresAt < now)
        .slice(0, max)
        .forEach(([k]) => docs.delete(k));
    },
  };
  return {
    store,
    seed: put,
    requests,
    events: () => all<ServiceEvent>('serviceEvents'),
    forget: (path: string) => void docs.delete(path),
    listed: () => all<{ events: PublicEvent[] }>('meta')[0]?.events ?? [],
    paths: (c: string) => [...docs.keys()].filter((k) => k.startsWith(`${c}/`)),
    everything: () => JSON.stringify([...docs]),
    /** The most writes any one change made. */
    largest: () => largest,
  };
}
