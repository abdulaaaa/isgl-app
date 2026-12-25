// Invented people and records for the manager screen tests. Not shipped code.
import type { AdminFobRow, AdminRow, DetailReply } from '../../../shared/fobReplies';
import type { Fob, FobEvent, FobRequest } from '../../../shared/fobs';

export const NOW = new Date('2026-12-24T17:00:00Z'); // noon in Indiana
export const DAY = 86_400_000;
export const ago = (days: number) => NOW.getTime() - days * DAY;

export function request(patch: Partial<FobRequest> = {}): FobRequest {
  return {
    id: 'r1',
    uid: null,
    kind: 'permanent',
    status: 'pending',
    name: 'Amina Example',
    email: 'amina@example.com',
    phone: '7655550101',
    reason: 'new',
    note: '',
    visitStart: null,
    visitEnd: null,
    partySize: null,
    purpose: null,
    message: null,
    fobKey: null,
    numberMissing: false,
    isTest: false,
    source: 'app',
    portalId: null,
    appManaged: true,
    createdAt: ago(12),
    updatedAt: ago(12),
    ...patch,
  };
}

export function fob(patch: Partial<Fob> = {}): Fob {
  return {
    number: '42',
    status: 'active',
    uid: null,
    holderName: 'Amina Example',
    holderEmail: 'amina@example.com',
    holderPhone: '7655550101',
    requestId: 'r1',
    otherRequestIds: [],
    issuedAt: ago(30),
    expiresAt: null,
    doorUpdate: { state: 'none', by: null, at: null },
    updatedAt: ago(30),
    ...patch,
  };
}

export function row(
  r: Partial<FobRequest> = {},
  extra: Partial<Omit<AdminRow, 'request'>> = {},
): AdminRow {
  const req = request(r);
  return { request: req, fob: null, status: req.status, doorUpdate: false, ...extra };
}

export function fobRow(f: Partial<Fob> = {}, extra: Partial<AdminFobRow> = {}): AdminFobRow {
  const value = fob(f);
  return {
    key: value.number,
    fob: value,
    status: value.status,
    doorUpdate: false,
    requestId: value.requestId,
    ...extra,
  };
}

export function event(patch: Partial<FobEvent> = {}): FobEvent {
  return {
    id: 'e1',
    requestId: 'r1',
    fobKey: null,
    type: 'approved',
    actorUid: 'm1',
    actorName: 'Bilal Example',
    note: null,
    at: ago(1),
    ...patch,
  };
}

export function detail(patch: Partial<DetailReply> = {}): DetailReply {
  return {
    row: row(),
    events: [],
    others: [],
    blocked: false,
    canLink: false,
    heldFobs: [],
    ...patch,
  };
}
