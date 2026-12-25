import type { createTransport } from 'nodemailer';

import { messageOf, parseLogin, sendMail } from './mail';

const email = { to: 'amina@example.com', subject: 'Your visit', body: 'Hello', createdAt: 1 };
const LOGIN = 'office@example.com abcd efgh ijkl mnop\n';

function fake(send: () => Promise<unknown> = async () => ({})) {
  const transport = { sendMail: jest.fn(send), close: jest.fn() };
  const create = jest.fn(() => transport);
  return { transport, create, asCreate: create as unknown as typeof createTransport };
}

it('reads the mailbox, however the app password was pasted', () => {
  const login = { user: 'office@example.com', pass: 'abcdefghijklmnop' };
  expect(parseLogin(LOGIN)).toEqual(login);
  expect(parseLogin('office@example.com abcdefghijklmnop')).toEqual(login);
  for (const bad of ['', 'abcd efgh', 'office@example.com']) {
    expect(() => parseLogin(bad)).toThrow(/^MAIL_LOGIN is not set up$/);
  }
});

it('sends one email over an encrypted connection, then closes it', async () => {
  const f = fake();
  await sendMail(LOGIN, email, f.asCreate);
  expect(f.create).toHaveBeenCalledWith(
    expect.objectContaining({ host: 'smtp.gmail.com', port: 465, secure: true }),
  );
  expect(f.transport.sendMail.mock.calls).toEqual([[messageOf(email, 'office@example.com')]]);
  expect(f.transport.close).toHaveBeenCalledTimes(1);
});

it('fails once and says so, instead of trying again', async () => {
  const f = fake(() => Promise.reject(new Error('down')));
  await expect(sendMail(LOGIN, email, f.asCreate)).rejects.toThrow('down');
  expect(f.transport.sendMail).toHaveBeenCalledTimes(1);
  expect(f.transport.close).toHaveBeenCalledTimes(1);
});

it('can\u2019t be made to write to anyone else through a subject or a name', () => {
  const message = messageOf(
    { ...email, subject: 'Hi\r\nBcc: other@example.com' },
    'office@example.com',
  );
  expect(message.subject).toBe('Hi Bcc: other@example.com');
  expect(message.to).toEqual({ name: '', address: 'amina@example.com' });
  expect(message).toMatchObject({ disableFileAccess: true, disableUrlAccess: true });
});
