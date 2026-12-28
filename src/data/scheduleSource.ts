import { doc, getDoc, type Firestore } from 'firebase/firestore/lite';
import { createContext, useContext } from 'react';

import { PublishedContentSchema, type PublishedContent } from '../../shared/content';
import { PublicEventsSchema, type PublicEvent } from '../../shared/services';
import {
  MonthScheduleDocSchema,
  SyncMetaDocSchema,
  type MonthScheduleDoc,
  type SyncMetaDoc,
} from '../../shared/schema';

export interface ScheduleSource {
  /** null when the month is not published. Throws ScheduleValidationError for invalid docs. */
  getMonth(month: string): Promise<MonthScheduleDoc | null>;
  getSyncMeta(): Promise<SyncMetaDoc | null>;
  /** What the masjid tells people; null until a lead first saves something. */
  getContent?(): Promise<PublishedContent | null>;
  /** ISGL's approved public events, in order. */
  getEvents?(): Promise<PublicEvent[]>;
}

export class ScheduleValidationError extends Error {
  constructor(what: string, detail: string) {
    super(`Invalid ${what}: ${detail}`);
    this.name = 'ScheduleValidationError';
  }
}

/** `early` may hold a month that was asked for before the app started. It gets the same checks. */
export function firestoreScheduleSource(
  db: Firestore,
  early: (month: string) => Promise<unknown> = async () => null,
): ScheduleSource {
  return {
    async getMonth(month) {
      const ready = MonthScheduleDocSchema.safeParse(await early(month));
      if (ready.success && ready.data.month === month) return ready.data;
      const snap = await getDoc(doc(db, 'schedules', month));
      if (!snap.exists()) return null;
      const parsed = MonthScheduleDocSchema.safeParse(snap.data());
      if (!parsed.success) {
        throw new ScheduleValidationError(`schedule ${month}`, parsed.error.message);
      }
      if (parsed.data.month !== month) {
        throw new ScheduleValidationError(
          `schedule ${month}`,
          `doc is for month ${parsed.data.month}`,
        );
      }
      return parsed.data;
    },
    async getSyncMeta() {
      const snap = await getDoc(doc(db, 'meta', 'sync'));
      if (!snap.exists()) return null;
      const parsed = SyncMetaDocSchema.safeParse(snap.data());
      if (!parsed.success) throw new ScheduleValidationError('sync meta', parsed.error.message);
      return parsed.data;
    },
    async getEvents() {
      const snap = await getDoc(doc(db, 'meta', 'events'));
      if (!snap.exists()) return [];
      const parsed = PublicEventsSchema.safeParse(snap.data());
      if (!parsed.success) throw new ScheduleValidationError('events', parsed.error.message);
      return parsed.data.events;
    },
    async getContent() {
      const snap = await getDoc(doc(db, 'meta', 'content'));
      if (!snap.exists()) return null;
      const parsed = PublishedContentSchema.safeParse(snap.data());
      if (!parsed.success) throw new ScheduleValidationError('content', parsed.error.message);
      return parsed.data as PublishedContent;
    },
  };
}

export const ScheduleSourceContext = createContext<ScheduleSource | null>(null);

export function useScheduleSource(): ScheduleSource {
  const s = useContext(ScheduleSourceContext);
  if (!s) throw new Error('useScheduleSource must be used inside <QueryProvider>');
  return s;
}
