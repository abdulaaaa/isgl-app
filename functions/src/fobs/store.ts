import { createHash } from 'node:crypto';

import type { Firestore, Query, Transaction } from 'firebase-admin/firestore';
import {
  normaliseEmail,
  type Fob,
  type FobErrorCode,
  type FobEvent,
  type FobManagerRecord,
  type FobRequest,
} from '../../../shared/fobs';

/** A refusal the app can explain. Anything else is a bug or an outage. */
export class FobError extends Error {
  constructor(readonly code: FobErrorCode) {
    super(code);
    this.name = 'FobError';
  }
}

/**
 * Names a person by their email without storing it, so that a block or a visit allowance still
 * applies after they delete their account and sign in again with a new uid.
 */
export const personKey = (email: string) =>
  createHash('sha256').update(normaliseEmail(email)).digest('hex');

/** Someone who may not get a visitor PIN. The document id is their personKey. */
export interface FobBlock {
  by: string;
  at: number;
}

export type NewEvent = Omit<FobEvent, 'id'>;

/** One atomic change. Firestore needs every read to come before the first write. */
export interface FobTx {
  request(id: string): Promise<FobRequest | null>;
  requestsByUid(uid: string): Promise<FobRequest[]>;
  requestsByEmail(email: string): Promise<FobRequest[]>;
  /** The fob with this normalised number. */
  fob(key: string): Promise<Fob | null>;
  block(person: string): Promise<FobBlock | null>;
  /** Someone on the app's list of managers, by personKey. */
  manager(person: string): Promise<FobManagerRecord | null>;
  state<T>(name: string): Promise<T | null>;

  putRequest(r: FobRequest): void;
  putFob(key: string, f: Fob): void;
  deleteFob(key: string): void;
  putBlock(person: string, b: FobBlock): void;
  deleteBlock(person: string): void;
  putManager(person: string, m: FobManagerRecord): void;
  deleteManager(person: string): void;
  putState(name: string, value: object): void;
  addEvent(e: NewEvent): void;
}

export interface FobStore {
  newId(): string;
  /** `fn` may run again after a conflict, so it must have no side effects of its own. */
  run<T>(fn: (tx: FobTx) => Promise<T>): Promise<T>;
  allRequests(): Promise<FobRequest[]>;
  allFobs(): Promise<{ key: string; fob: Fob }[]>;
  /** Pending and ready, test records included. */
  openRequests(): Promise<FobRequest[]>;
  testRequestIds(): Promise<string[]>;
  /** Lost, revoked and out-of-date fobs: the ones that may still open the door. */
  fobsToCheck(today: string): Promise<Fob[]>;
  /** By account, or by email unless it is empty. */
  fobsHeldBy(uid: string | null, email: string): Promise<{ key: string; fob: Fob }[]>;
  allManagers(): Promise<{ key: string; manager: FobManagerRecord }[]>;
  /** Oldest first. */
  events(requestId: string): Promise<FobEvent[]>;
}

const LIST_LIMIT = 2000;

/** Collections: fobRequests, fobs, fobEvents, fobBlocks, fobManagers, fobState. */
export function firestoreFobStore(db: Firestore): FobStore {
  const col = (name: string) => db.collection(name);
  const wrap = (t: Transaction): FobTx => {
    const doc = async <T>(c: string, id: string) =>
      ((await t.get(col(c).doc(id))).data() as T | undefined) ?? null;
    const many = async (q: Query) => (await t.get(q)).docs.map((d) => d.data() as FobRequest);
    return {
      request: (id) => doc('fobRequests', id),
      requestsByUid: (uid) => many(col('fobRequests').where('uid', '==', uid)),
      requestsByEmail: (email) => many(col('fobRequests').where('email', '==', email)),
      fob: (key) => doc('fobs', key),
      block: (uid) => doc('fobBlocks', uid),
      manager: (person) => doc('fobManagers', person),
      state: (name) => doc('fobState', name),
      putRequest: (r) => void t.set(col('fobRequests').doc(r.id), r),
      putFob: (key, f) => void t.set(col('fobs').doc(key), f),
      deleteFob: (key) => void t.delete(col('fobs').doc(key)),
      putBlock: (uid, b) => void t.set(col('fobBlocks').doc(uid), b),
      deleteBlock: (uid) => void t.delete(col('fobBlocks').doc(uid)),
      putManager: (person, m) => void t.set(col('fobManagers').doc(person), m),
      deleteManager: (person) => void t.delete(col('fobManagers').doc(person)),
      putState: (name, value) => void t.set(col('fobState').doc(name), value),
      addEvent: (e) => {
        const ref = col('fobEvents').doc();
        t.create(ref, { ...e, id: ref.id });
      },
    };
  };
  const fobsIn = async (...queries: Query[]) => {
    const found = await Promise.all(queries.map((q) => q.limit(LIST_LIMIT).get()));
    const byKey = new Map(found.flatMap((s) => s.docs).map((d) => [d.id, d.data() as Fob]));
    return [...byKey].map(([key, fob]) => ({ key, fob }));
  };
  return {
    newId: () => col('fobRequests').doc().id,
    run: (fn) => db.runTransaction((t) => fn(wrap(t))),
    allRequests: async () =>
      (await col('fobRequests').limit(LIST_LIMIT).get()).docs.map((d) => d.data() as FobRequest),
    allFobs: async () =>
      (await col('fobs').limit(LIST_LIMIT).get()).docs.map((d) => ({
        key: d.id,
        fob: d.data() as Fob,
      })),
    openRequests: async () =>
      (
        await col('fobRequests').where('status', 'in', ['pending', 'ready']).limit(LIST_LIMIT).get()
      ).docs.map((d) => d.data() as FobRequest),
    testRequestIds: async () =>
      (await col('fobRequests').where('isTest', '==', true).get()).docs.map((d) => d.id),
    fobsToCheck: async (today) =>
      fobsIn(
        col('fobs').where('status', 'in', ['lost', 'revoked']),
        col('fobs').where('expiresAt', '<', today),
      ).then((found) => found.map((f) => f.fob)),
    fobsHeldBy: (uid, email) =>
      fobsIn(
        ...(uid === null ? [] : [col('fobs').where('uid', '==', uid)]),
        ...(email === '' ? [] : [col('fobs').where('holderEmail', '==', email)]),
      ),
    allManagers: async () =>
      (await col('fobManagers').limit(LIST_LIMIT).get()).docs.map((d) => ({
        key: d.id,
        manager: d.data() as FobManagerRecord,
      })),
    // Sorted here so no composite index is needed.
    events: async (requestId) =>
      (await col('fobEvents').where('requestId', '==', requestId).get()).docs
        .map((d) => d.data() as FobEvent)
        .sort((a, b) => a.at - b.at),
  };
}
