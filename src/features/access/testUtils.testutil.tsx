// Shared by the Access screen tests. Not shipped code. Everyone here is invented.
import type { MemberRequest, HomeReply } from '../../../shared/fobReplies';

export const USER = {
  uid: 'u1',
  email: 'amina@example.com',
  emailVerified: true,
  name: 'Amina Example',
};

export function req(patch: Partial<MemberRequest> = {}): MemberRequest {
  return {
    id: 'r1',
    kind: 'permanent',
    status: 'pending',
    reason: 'new',
    note: '',
    visitStart: null,
    visitEnd: null,
    partySize: null,
    purpose: null,
    message: null,
    createdAt: Date.parse('2026-12-01T12:00:00Z'),
    updatedAt: Date.parse('2026-12-01T12:00:00Z'),
    fob: null,
    numberMissing: false,
    ...patch,
  };
}

export const visit = (patch: Partial<MemberRequest> = {}) =>
  req({
    id: 'v1',
    kind: 'visit',
    status: 'approved',
    reason: null,
    visitStart: '2026-12-23',
    visitEnd: '2026-12-23',
    partySize: 2,
    purpose: 'Prayer',
    ...patch,
  });

export function homeReply(requests: MemberRequest[] = [], patch: Partial<HomeReply> = {}) {
  return {
    requests,
    isManager: false,
    managerAreas: [],
    isLead: false,
    visitorEmail: null,
    profile: { name: 'Amina Example', phone: '765 555 0100', gender: null },
    canViewPinToday: null,
    ...patch,
  } satisfies HomeReply;
}
