// What the service functions answer. Types only: shared by the functions that build the replies and
// the app that shows them.
import type { ServiceEvent, ServiceKind, ServiceRequest, Slot, Space } from './services';

/** Never more than a person may see about their own request. */
type Mine<R> = R extends ServiceRequest
  ? Omit<R, 'uid' | 'emailVerified' | 'accountDeleted'>
  : never;
export type MyServiceRequest = Mine<ServiceRequest>;

/** `tracked` is false when it was sent without signing in, or anonymously. */
export type SubmitReply = { tracked: boolean };
export type MineReply = { requests: MyServiceRequest[] };
export type CancelSpaceReply = { request: MyServiceRequest };
export type ServiceMemberReplies = {
  submit: SubmitReply;
  mine: MineReply;
  cancelSpace: CancelSpaceReply;
};

type Row<R> = R extends ServiceRequest ? Omit<R, 'uid'> : never;
export type ServiceRow = Row<ServiceRequest>;

/** Only the kinds this manager handles. */
export type ServiceOverviewReply = { kinds: { kind: ServiceKind; open: number }[] };
/** Newest first. */
export type ServiceListReply = { requests: ServiceRow[] };

/** Another booking on the same day. `space` is null for a portal booking of a place we don't list. */
export type DayBooking = Omit<Slot, 'date'> & {
  source: 'app' | 'portal';
  space: Space | null;
  place: string;
  title: string;
  clashes: boolean;
};
/** One line of the managers' booking calendar. */
export type MonthBooking = Omit<DayBooking, 'clashes'> & {
  date: string;
  /** For one made in the app: the request to open. */
  requestId: string | null;
  /** Asked for, not yet approved. */
  waiting: boolean;
};
export type ServiceBookingsReply = {
  /** In order. */
  bookings: MonthBooking[];
  portalChecked: boolean;
};
export type ServiceDetailReply = {
  request: ServiceRow;
  /** Newest first. */
  events: ServiceEvent[];
  /** Approved bookings that day, for a space request. */
  sameDay: DayBooking[];
  /** False when the portal's bookings could not be read or understood. */
  portalChecked: boolean;
};
/** JPEG as base64, without a data: prefix. */
export type PhotoReply = { photo: string };

export type ServiceAdminReplies = {
  overview: ServiceOverviewReply;
  list: ServiceListReply;
  bookings: ServiceBookingsReply;
  detail: ServiceDetailReply;
  photo: PhotoReply;
  removePhoto: ServiceDetailReply;
  setStatus: ServiceDetailReply;
  approveSpace: ServiceDetailReply;
  addEvent: ServiceDetailReply;
  declineSpace: ServiceDetailReply;
  cancelSpaceFor: ServiceDetailReply;
  addNote: ServiceDetailReply;
  erase: ServiceDetailReply;
};
