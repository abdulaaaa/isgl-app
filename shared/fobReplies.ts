// What the key fob functions answer. Types only: shared by the functions that build the replies and
// the app that shows them.
import type {
  Fob,
  FobEvent,
  FobRequest,
  FobStatus,
  Gender,
  ManagerArea,
  ManagerRole,
  RequestKind,
  RequestReason,
  RequestStatus,
} from './fobs';

// Members: never more than a person may see about themselves.

export type MemberFob = { number: string; issuedAt: number | null; expiresAt: string | null };

export type MemberRequest = {
  id: string;
  kind: RequestKind;
  status: RequestStatus | 'expired';
  reason: RequestReason | null;
  note: string;
  visitStart: string | null;
  visitEnd: string | null;
  partySize: number | null;
  purpose: string | null;
  message: string | null;
  createdAt: number;
  updatedAt: number;
  fob: MemberFob | null;
  numberMissing: boolean;
};

export type HomeReply = {
  requests: MemberRequest[];
  /** Manages key fobs. */
  isManager: boolean;
  managerAreas: ManagerArea[];
  /** Chooses managers and changes what the masjid tells people. */
  isLead: boolean;
  /** Set for someone signed in with an emailed code, who has visits and forms only. */
  visitorEmail: string | null;
  profile: { name: string; phone: string; gender: Gender | null };
  /** The visit whose PIN can be asked for today. */
  canViewPinToday: string | null;
};
export type RequestReply = { request: MemberRequest };
export type RequestVisitReply = { request: MemberRequest; needsApproval: boolean };
export type ViewPinReply = { pin: string; validUntil: number };
export type DeleteAccountReply = { deleted: true };

export type MemberReplies = {
  home: HomeReply;
  requestFob: RequestReply;
  requestVisit: RequestVisitReply;
  cancelRequest: RequestReply;
  confirmPickup: RequestReply;
  reportLost: RequestReply;
  viewPin: ViewPinReply;
  deleteAccount: DeleteAccountReply;
};
export type MemberReply = MemberReplies[keyof MemberReplies];

// Managers.

export type OverviewReply = {
  manager: { name: string; role: ManagerRole };
  counts: { pending: number; ready: number; doorUpdates: number; visitsPending: number };
};

export type AdminRow = {
  request: FobRequest;
  fob: Fob | null;
  status: RequestStatus | 'expired';
  doorUpdate: boolean;
};

export type AdminFobRow = {
  key: string;
  fob: Fob;
  status: FobStatus | 'expired';
  doorUpdate: boolean;
  requestId: string;
};

export type RequestsReply = { requests: AdminRow[] };
export type FobsReply = { fobs: AdminFobRow[] };
export type VisitorsReply = { visitors: AdminRow[] };

export type DetailReply = {
  row: AdminRow;
  /** Newest first. */
  events: FobEvent[];
  others: { id: string; kind: RequestKind; status: RequestStatus | 'expired'; createdAt: number }[];
  blocked: boolean;
  canLink: boolean;
  heldFobs: { key: string; number: string }[];
};

export type ManagerRow = {
  email: string;
  name: string;
  role: ManagerRole;
  areas: ManagerArea[];
  /** Who added them here, or null when their access still comes from the portal. */
  by: string | null;
  at: number | null;
  isYou: boolean;
};
export type ManagersReply = { managers: ManagerRow[]; canEdit: boolean };

export type AdminReply =
  OverviewReply | RequestsReply | FobsReply | VisitorsReply | DetailReply | ManagersReply;
