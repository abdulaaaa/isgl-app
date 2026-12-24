import type { FobRequest } from '../../../shared/fobs';
import { emailFor, queueEmail, type EmailedChange } from './email';

const request = (over: Partial<FobRequest> = {}): FobRequest => ({
  id: 'r1',
  uid: 'u1',
  kind: 'permanent',
  status: 'ready',
  name: 'Amina Example',
  email: 'amina@example.com',
  phone: '7655550101',
  reason: 'new',
  note: 'REQUESTER-NOTE',
  visitStart: null,
  visitEnd: null,
  partySize: null,
  purpose: null,
  message: null,
  fobKey: '4242',
  numberMissing: false,
  isTest: false,
  source: 'app',
  portalId: null,
  appManaged: true,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});
const visit = { kind: 'visit', visitStart: '2027-01-04', visitEnd: '2027-01-06' } as const;

describe('emailFor', () => {
  it.each<[EmailedChange, Partial<FobRequest>, RegExp]>([
    ['ready', {}, /pickup locker outside the office/],
    ['approved', {}, /handed over/],
    ['rejected', {}, /not approved/],
    ['revoked', {}, /return the fob to the office/],
    ['approved', visit, /visit for Jan 4, 2027 to Jan 6, 2027 is approved/],
    ['approved', { ...visit, visitEnd: '2027-01-04' }, /visit for Jan 4, 2027 is approved/],
    ['rejected', visit, /visit request .* was not approved/],
    ['revoked', visit, /has been ended/],
  ])('%s %j', (change, over, text) => {
    expect(emailFor(request(over), change, 5)!.body).toMatch(text);
  });

  it('has exactly the fields the queue reader expects', () => {
    const e = emailFor(request(), 'ready', 5)!;
    expect(Object.keys(e).sort()).toEqual(['body', 'createdAt', 'subject', 'to']);
    expect(e).toMatchObject({ to: 'amina@example.com', createdAt: 5 });
  });

  it("includes the manager's message, but not the fob number or the requester's note", () => {
    const { body } = emailFor(request({ message: 'Bring your ID.' }), 'ready', 5)!;
    expect(body).toContain('Message from ISGL: Bring your ID.');
    expect(body).not.toMatch(/4242|REQUESTER-NOTE|PIN/);
  });

  it.each(['', 'nobody', 'a@example.com,b@example.com', 'a@b'])('sends nothing to %j', (email) => {
    expect(emailFor(request({ email }), 'ready', 5)).toBeNull();
  });

  it('sends nothing for a test record', () => {
    expect(emailFor(request({ isTest: true }), 'ready', 5)).toBeNull();
  });
});

describe('queueEmail', () => {
  it('reports a failure instead of throwing', async () => {
    const down = jest.fn().mockRejectedValue(new Error('down'));
    await expect(queueEmail(down, request(), 'ready', 5)).resolves.toBe(false);
  });

  it('does not push when there is no address', async () => {
    const push = jest.fn().mockResolvedValue(undefined);
    await expect(queueEmail(push, request({ email: '' }), 'ready', 5)).resolves.toBe(true);
    expect(push).not.toHaveBeenCalled();
  });
});
