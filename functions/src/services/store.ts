import type { Firestore, Transaction } from 'firebase-admin/firestore';

import type { FobManagerRecord } from '../../../shared/fobs';
import type {
  PublicEvent,
  ServiceErrorCode,
  ServiceEvent,
  ServiceKind,
  ServiceRequest,
  ServiceStatus,
} from '../../../shared/services';

/** A refusal the app can explain. Anything else is a bug or an outage. */
export class ServiceError extends Error {
  constructor(readonly code: ServiceErrorCode) {
    super(code);
    this.name = 'ServiceError';
  }
}

export type NewEvent = Omit<ServiceEvent, 'id'>;

/** A counter or a day's salt. Deleted some time after `expiresAt`. */
export type Limit = {
  count: number;
  salt?: string;
  /** When it was last used, for alerts. */
  at?: number;
  expiresAt: number;
};

/** One atomic change. Firestore needs every read to come before the first write. */
export interface ServiceTx {
  request(id: string): Promise<ServiceRequest | null>;
  requestsByUid(uid: string, max?: number): Promise<ServiceRequest[]>;
  requestsByEmail(email: string, max?: number): Promise<ServiceRequest[]>;
  /**
   * Every space request for this date. It also takes the day's lock, so that of two approvals at
   * once the second sees the first. Whoever calls this must also call `touchDay`.
   */
  lockDay(date: string): Promise<ServiceRequest[]>;
  /** Someone on the app's list of managers, by personKey. */
  manager(person: string): Promise<FobManagerRecord | null>;
  limit(key: string): Promise<Limit | null>;
  /** The public list of events, or null before anything was ever listed. */
  listed(): Promise<PublicEvent[] | null>;
  spacesFrom(date: string): Promise<ServiceRequest[]>;
  /** The ids of a request's events that carry a note or message. */
  notedEvents(requestId: string): Promise<string[]>;

  touchDay(date: string, at: number): void;
  putRequest(r: ServiceRequest): void;
  putPhoto(requestId: string, jpeg: Buffer): void;
  deletePhoto(requestId: string): void;
  /** When the photo may be deleted, or null to keep it. */
  setPhotoExpiry(requestId: string, at: number | null): void;
  putLimit(key: string, l: Limit): void;
  putListed(events: PublicEvent[], at: number): void;
  /** The one change an event can have: what was written in it may be about the person. */
  clearNote(eventId: string): void;
  addEvent(e: NewEvent): void;
}

export interface ServiceStore {
  newId(): string;
  /** `fn` may run again after a conflict, so it must have no side effects of its own. */
  run<T>(fn: (tx: ServiceTx) => Promise<T>): Promise<T>;
  /** Newest first: all that still matter, and those finished lately. */
  byKind(kind: ServiceKind): Promise<ServiceRequest[]>;
  count(kind: ServiceKind, statuses: ServiceStatus[]): Promise<number>;
  spacesOn(date: string): Promise<ServiceRequest[]>;
  /** Both days included. */
  spacesBetween(first: string, last: string): Promise<ServiceRequest[]>;
  /** Newest first. */
  events(requestId: string): Promise<ServiceEvent[]>;
  photo(requestId: string): Promise<Buffer | null>;
  /** The requests whose photos may be deleted by now. */
  expiredPhotos(now: number, max: number): Promise<string[]>;
  allManagers(): Promise<FobManagerRecord[]>;
  /** Deletes a few counters that have expired. */
  sweepLimits(now: number, max: number): Promise<void>;
}

const LIST_LIMIT = 2000;
/** How far back finished requests are listed, counted over every kind. */
const RECENT = 1000;
const LIVE: ServiceStatus[] = ['new', 'inProgress', 'pending', 'approved'];

/**
 * Collections: serviceRequests, servicePhotos, spaceDays, serviceEvents, serviceLimits. Also the one
 * public document, meta/events.
 */
export function firestoreServiceStore(db: Firestore): ServiceStore {
  const col = (name: string) => db.collection(name);
  const requests = () => col('serviceRequests');
  const onDate = (date: string) => requests().where('date', '==', date);

  const wrap = (t: Transaction): ServiceTx => {
    const doc = async <T>(c: string, id: string) =>
      ((await t.get(col(c).doc(id))).data() as T | undefined) ?? null;
    const by = async (field: 'uid' | 'email', value: string, max = LIST_LIMIT) =>
      (await t.get(requests().where(field, '==', value).limit(max))).docs.map(
        (d) => d.data() as ServiceRequest,
      );
    return {
      request: (id) => doc('serviceRequests', id),
      requestsByUid: (uid, max) => by('uid', uid, max),
      requestsByEmail: (email, max) => by('email', email, max),
      lockDay: async (date) => {
        await t.get(col('spaceDays').doc(date));
        return (await t.get(onDate(date))).docs.map((d) => d.data() as ServiceRequest);
      },
      manager: (person) => doc('fobManagers', person),
      limit: (key) => doc('serviceLimits', key),
      listed: async () =>
        ((await t.get(db.doc('meta/events'))).data()?.events as PublicEvent[] | undefined) ?? null,
      spacesFrom: async (date) =>
        (await t.get(requests().where('date', '>=', date))).docs.map(
          (d) => d.data() as ServiceRequest,
        ),
      notedEvents: async (id) =>
        (await t.get(col('serviceEvents').where('requestId', '==', id))).docs
          .filter((d) => d.data().note !== null)
          .map((d) => d.id),
      clearNote: (id) => void t.update(col('serviceEvents').doc(id), { note: null }),
      touchDay: (date, at) => void t.set(col('spaceDays').doc(date), { at }),
      putRequest: (r) => void t.set(requests().doc(r.id), r),
      putPhoto: (id, jpeg) => void t.set(col('servicePhotos').doc(id), { jpeg }),
      deletePhoto: (id) => void t.delete(col('servicePhotos').doc(id)),
      setPhotoExpiry: (id, at) => void t.update(col('servicePhotos').doc(id), { expiresAt: at }),
      putLimit: (key, l) => void t.set(col('serviceLimits').doc(key), l),
      putListed: (events, updatedAt) =>
        void t.set(db.doc('meta/events'), { schemaVersion: 1, updatedAt, events }),
      addEvent: (e) => {
        const ref = col('serviceEvents').doc();
        t.create(ref, { ...e, id: ref.id });
      },
    };
  };

  return {
    newId: () => requests().doc().id,
    run: (fn) => db.runTransaction((t) => fn(wrap(t))),
    // Two queries, because "the newest of one kind" would need a composite index.
    byKind: async (kind) => {
      const [live, recent] = await Promise.all([
        requests().where('kind', '==', kind).where('status', 'in', LIVE).limit(LIST_LIMIT).get(),
        requests().orderBy('createdAt', 'desc').limit(RECENT).get(),
      ]);
      const found = new Map(
        [...recent.docs, ...live.docs].map((d) => [d.id, d.data() as ServiceRequest]),
      );
      return [...found.values()]
        .filter((r) => r.kind === kind)
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    count: async (kind, statuses) =>
      (
        await requests().where('kind', '==', kind).where('status', 'in', statuses).count().get()
      ).data().count,
    spacesOn: async (date) =>
      (await onDate(date).get()).docs.map((d) => d.data() as ServiceRequest),
    // Only space requests have a date.
    spacesBetween: async (first, last) =>
      (await requests().where('date', '>=', first).where('date', '<=', last).get()).docs.map(
        (d) => d.data() as ServiceRequest,
      ),
    events: async (id) =>
      (await col('serviceEvents').where('requestId', '==', id).get()).docs
        .map((d) => d.data() as ServiceEvent)
        .sort((a, b) => b.at - a.at),
    photo: async (id) => {
      const jpeg = (await col('servicePhotos').doc(id).get()).data()?.jpeg as
        Uint8Array | undefined;
      return jpeg ? Buffer.from(jpeg) : null;
    },
    expiredPhotos: async (now, max) =>
      (await col('servicePhotos').where('expiresAt', '<', now).limit(max).select().get()).docs.map(
        (d) => d.id,
      ),
    allManagers: async () =>
      (await col('fobManagers').limit(LIST_LIMIT).get()).docs.map(
        (d) => d.data() as FobManagerRecord,
      ),
    sweepLimits: async (now, max) => {
      const old = await col('serviceLimits').where('expiresAt', '<', now).limit(max).get();
      if (old.empty) return;
      const batch = db.batch();
      old.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    },
  };
}
