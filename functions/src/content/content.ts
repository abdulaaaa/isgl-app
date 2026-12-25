// How leads change what the masjid tells people. Without Firebase itself, so it can be tested.
import {
  contentActionSchema,
  DEFAULT_CONTENT,
  published,
  SECTION_SCHEMAS,
  SECTIONS,
  type Content,
  type ContentState,
  type PublishedContent,
  type Section,
} from '../../../shared/content';
import { localDate, type FobManagerRecord } from '../../../shared/fobs';
import { CallError, label, parse, type CallerToken } from '../fobs/calls';
import { findManager, type PortalAccess } from '../fobs/roles';

/** One save, for finding out later who changed what. */
export type ContentEvent = {
  section: Section;
  at: number;
  byUid: string;
  byName: string;
  /** What was there before, except people: removing someone must really remove them. */
  before: unknown;
};

export interface ContentTx {
  manager(person: string): Promise<FobManagerRecord | null>;
  /** Null until something is first saved. */
  current(): Promise<ContentState | null>;
  /** Writes what leads edit, what everyone reads, and the record of the change, together. */
  save(state: ContentState, open: PublishedContent, event: ContentEvent): void;
}

export interface ContentDeps {
  run<T>(fn: (tx: ContentTx) => Promise<T>): Promise<T>;
  now: () => number;
  portalAccess: PortalAccess;
  warn: (label: string) => void;
}

const START: ContentState = {
  content: DEFAULT_CONTENT,
  versions: Object.fromEntries(SECTIONS.map((s) => [s, 0])) as Record<Section, number>,
};

const refuse = (reason: string) => new CallError('failed-precondition', reason);

export async function contentCall(
  deps: ContentDeps,
  auth: CallerToken | undefined,
  data: unknown,
): Promise<ContentState> {
  try {
    if (!auth) throw new CallError('unauthenticated');
    const action = parse(contentActionSchema, data);
    const value =
      action.action === 'save' ? parse(SECTION_SCHEMAS[action.section], action.value) : null;
    const { email, email_verified } = auth.token;
    const caller = { uid: auth.uid, email: email ?? '', emailVerified: email_verified === true };

    return await deps.run(async (tx) => {
      const manager = await findManager(tx, deps.portalAccess, caller);
      // Donation links are in here, so managers of one area can neither see nor change it.
      if (manager?.role !== 'lead') throw refuse('not-lead');
      const state = (await tx.current()) ?? START;
      if (action.action === 'read') return state;

      const { section, version } = action;
      if (state.versions[section] !== version) throw refuse('changed');
      const next: ContentState = {
        content: { ...state.content, [section]: value } as Content,
        versions: { ...state.versions, [section]: version + 1 },
      };
      const now = deps.now();
      tx.save(next, published(next.content, localDate(new Date(now)), now), {
        section,
        at: now,
        byUid: caller.uid,
        byName: manager.name,
        before: section === 'team' ? null : state.content[section],
      });
      return next;
    });
  } catch (e) {
    if (e instanceof CallError) throw e;
    deps.warn(`contentAdmin failed: ${label(e)}`);
    throw new CallError('internal');
  }
}
