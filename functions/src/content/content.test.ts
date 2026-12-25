import {
  DEFAULT_CONTENT,
  type ContentState,
  type PublishedContent,
  type Section,
} from '../../../shared/content';
import type { FobManagerRecord } from '../../../shared/fobs';
import { personKey } from '../fobs/store';
import { contentCall, type ContentDeps, type ContentEvent } from './content';

const NOW = Date.parse('2026-12-24T17:00:00Z');
const token = (name: string, verified = true) => ({
  uid: name.toLowerCase(),
  token: { email: `${name.toLowerCase()}@example.com`, email_verified: verified, name },
});
const boss = token('Boss');
const link = { ...DEFAULT_CONTENT.links[0]!, label: 'Give' };
const refusal = (reason: string) => ({ code: 'failed-precondition', reason });

function setup() {
  const managers = new Map<string, FobManagerRecord>();
  const written: {
    state: ContentState | null;
    open: PublishedContent | null;
    events: ContentEvent[];
  } = { state: null, open: null, events: [] };
  const portal: Record<string, unknown> = {
    boss: { active: true, role: 'Super Admin', name: 'Boss', email: 'boss@example.com' },
    helper: { active: true, role: 'Manager', name: 'Helper', keyFob: true, maintenance: true },
  };
  const deps: ContentDeps = {
    run: (fn) =>
      fn({
        manager: async (p) => managers.get(p) ?? null,
        current: async () => written.state,
        save: (state, open, event) => {
          written.state = state;
          written.open = open;
          written.events.push(event);
        },
      }),
    now: () => NOW,
    portalAccess: async (uid) => portal[uid] ?? null,
    warn: jest.fn(),
  };
  const call = (auth: ReturnType<typeof token> | undefined, action: object) =>
    contentCall(deps, auth, action);
  return {
    deps,
    written,
    call,
    save: (section: Section, value: unknown, version = 0, auth = boss) =>
      call(auth, { action: 'save', section, version, value }),
    add: (name: string, over: Partial<FobManagerRecord>) =>
      managers.set(personKey(`${name}@example.com`), {
        email: `${name}@example.com`,
        name,
        role: 'manager',
        active: true,
        by: 'Boss',
        at: NOW,
        ...over,
      }),
  };
}

describe('who may use it', () => {
  it.each(['read', 'save'])('only leads can %s', async (action) => {
    const t = setup();
    t.add('amina', { role: 'manager' });
    t.add('gone', { role: 'lead', active: false });
    t.add('sara', { role: 'lead' });
    const ask =
      action === 'read' ? { action } : { action, section: 'links', version: 0, value: [link] };
    await expect(t.call(undefined, ask)).rejects.toMatchObject({ code: 'unauthenticated' });
    for (const who of [
      token('Stranger'),
      token('Helper'),
      token('Amina'),
      token('Gone'),
      token('Sara', false),
    ]) {
      await expect(t.call(who, ask)).rejects.toMatchObject(refusal('not-lead'));
    }
    expect(t.written.state).toBeNull();
    await expect(t.call(token('Sara'), ask)).resolves.toBeDefined();
    await expect(setup().call(boss, ask)).resolves.toBeDefined();
  });
});

describe('saving', () => {
  it('starts from the defaults and writes both copies with a record of the change', async () => {
    const t = setup();
    expect((await t.call(boss, { action: 'read' })).content).toEqual(DEFAULT_CONTENT);
    const reply = await t.save('links', [link]);
    expect(reply).toEqual(t.written.state);
    expect(reply.versions).toMatchObject({ links: 1, school: 0 });
    expect(reply.content.school).toEqual(DEFAULT_CONTENT.school);
    expect(t.written.open?.links).toMatchObject([{ label: 'Give' }]);
    expect(t.written.open?.school?.timing).toBe(DEFAULT_CONTENT.school.timing);
    expect(t.written.events).toEqual([
      {
        section: 'links',
        at: NOW,
        byUid: 'boss',
        byName: 'Boss',
        before: DEFAULT_CONTENT.links,
      },
    ]);
  });

  it('refuses a change to something that has changed since, one section at a time', async () => {
    const t = setup();
    await t.save('links', [link]);
    await expect(t.save('links', [])).rejects.toMatchObject(refusal('changed'));
    await expect(t.save('documents', [])).resolves.toBeDefined();
    await expect(t.save('links', [], 1)).resolves.toBeDefined();
  });

  it('refuses a value that isn\u2019t right for its section', async () => {
    const t = setup();
    const bad = [
      t.save('links', [{ ...link, url: 'https://zeffy.com@evil.example' }]),
      t.save('links', DEFAULT_CONTENT.school),
      t.save('school', undefined),
      t.save('elsewhere' as Section, []),
    ];
    for (const b of bad) await expect(b).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(t.written.state).toBeNull();
  });

  it('never publishes the team while it is off, and keeps no copy of people removed', async () => {
    const t = setup();
    const people = [
      { id: 'p', hidden: false, name: 'Amina Example', role: '', group: 'board', email: '' },
    ];
    await t.save('team', { hidden: true, people });
    expect(JSON.stringify(t.written.open)).not.toContain('Amina');
    await t.save('team', { hidden: false, people }, 1);
    expect(t.written.open?.team).toHaveLength(1);
    await t.save('team', { hidden: false, people: [] }, 2);
    expect(JSON.stringify(t.written)).not.toContain('Amina');
  });
});

it('says nothing about a failure', async () => {
  const t = setup();
  t.deps.run = () => Promise.reject(Object.assign(new Error('amina@example.com'), { code: 14 }));
  await expect(t.call(boss, { action: 'read' })).rejects.toMatchObject({ code: 'internal' });
  expect(t.deps.warn).toHaveBeenCalledWith('contentAdmin failed: Error 14');
});
