import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import {
  DEFAULT_CONTENT,
  published,
  siteOf,
  type Content,
  type ContentState,
  type PublishedContent,
  type Section,
} from '../../../shared/content';
import type { AuthState } from '../../auth';
import { MASJID } from '../../config/masjid';
import { MSA_LINKS } from '../../config/msa';
import { PERSIST_KEY, validatePersistedClient } from '../../data/persist';
import { fakeSource } from '../../data/testUtils';
import { appStorage } from '../../state/storage';
import { decMonth, FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import { check, dayInput, LISTS, parseDay, toValues } from '../info-admin/fields';
import ManageInfoScreen from '../info-admin/ManageInfoScreen';
import { AskedInfo, InfoRows, TodayAnnouncements } from './InfoRows';
import { InfoContent } from './InfoContent';
import { linkIcon } from './words';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => {
  const { View: MockView } = require('react-native');
  return { SymbolView: (props: object) => <MockView testID="symbol" {...props} /> };
});
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
/* eslint-enable @typescript-eslint/no-require-imports */

let mockAuth: AuthState;
const mockCall = jest.fn();
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: () => () => undefined,
}));

const TODAY = '2026-12-23';
const news = (id: string, over: object = {}) => ({
  id,
  hidden: false,
  title: `News ${id}`,
  body: 'All are welcome',
  important: false,
  from: '2026-12-20',
  until: null,
  linkLabel: '',
  linkUrl: '',
  ...over,
});
const person = (id: string, name: string) => ({
  id,
  hidden: false,
  name,
  role: 'Treasurer',
  group: 'board' as const,
  email: '',
});
const publish = (over: Partial<Content> = {}) =>
  published({ ...DEFAULT_CONTENT, ...over }, TODAY, 1);

const open = jest.spyOn(Linking, 'openURL');
beforeEach(() => {
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
  open.mockResolvedValue(undefined);
  appStorage.remove(PERSIST_KEY);
  mockParams = {};
  mockAuth = {
    status: 'signedIn',
    user: { uid: 'l1', email: 'boss@example.com', emailVerified: true, name: 'Boss Example' },
  } as AuthState;
});
afterEach(() => jest.useRealTimers());

/** `content` is what the server has: null for nothing yet, an Error when it can't be read. */
async function show(ui: React.ReactElement, content: PublishedContent | null | Error = null) {
  const source = {
    ...fakeSource({ '2026-12': decMonth() }),
    getContent: jest.fn(async () => {
      if (content instanceof Error) throw content;
      return content;
    }),
  };
  await render(ui, { wrapper: makeWrap(source) });
  return { source };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

describe('what opens', () => {
  it('opens each donation link outside the app, naming the site', async () => {
    await show(<InfoContent page="give" />);
    await screen.findByText('Zakat');
    const buttons = screen.getAllByRole('button', { name: 'Give on zeffy.com' });
    expect(buttons).toHaveLength(2);
    await fireEvent.press(buttons[1]!);
    expect(open).toHaveBeenCalledWith(DEFAULT_CONTENT.links[1]!.url);
  });

  it('never shows an old donation link when the current ones can\u2019t be loaded', async () => {
    await show(<InfoContent page="give" />, new Error('offline'));
    await screen.findByText('This couldn\u2019t be loaded');
    expect(screen.queryByText('Zakat')).toBeNull();
  });

  it('shows only the school dates there are', async () => {
    const { fall } = DEFAULT_CONTENT.school;
    const spring = { ...fall, starts: '', ends: '' };
    await show(
      <InfoContent page="school" />,
      publish({ school: { ...DEFAULT_CONTENT.school, fall, spring } }),
    );
    await screen.findByText('Sep 13, 2026 to Dec 15, 2026');
    expect(screen.queryByText('Spring')).toBeNull();
  });

  it('shows this year\u2019s dates, and sends people to ISGL\u2019s own page to register', async () => {
    await show(<InfoContent page="school" />);
    await screen.findByText('Sundays 10:45 AM \u2013 2:00 PM');
    expect(screen.getByText('Jan 11, 2027 to May 5, 2027')).toBeTruthy();
    expect(screen.getByText('Email ieb@masjidisgl.org')).toBeTruthy();
    await press('Dates, fees and registration');
    expect(open).toHaveBeenCalledWith('https://www.masjidisgl.org/ieb');
  });

  it('groups documents and people, and says when there is nothing', async () => {
    const doc = { hidden: false, detail: '', url: 'https://drive.google.com/x' };
    const documents = [
      { ...doc, id: 'd1', title: 'Constitution', category: 'Policies' },
      { ...doc, id: 'd2', title: 'Form', category: '' },
    ];
    await show(<InfoContent page="documents" />, publish({ documents }));
    await screen.findByText('Constitution');
    expect(screen.getByText('Policies')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    await screen.unmount();
    appStorage.remove(PERSIST_KEY);
    const team = { hidden: false, people: [person('p1', 'Amina Example')] };
    await show(<InfoContent page="team" />, publish({ team }));
    await screen.findByText('Amina Example');
    await screen.unmount();
    appStorage.remove(PERSIST_KEY);
    await show(<InfoContent page="team" />);
    await screen.findByText('Nothing here right now');
  });
});

describe('Purdue MSA', () => {
  it('lists its links, even when the masjid\u2019s own content can\u2019t be loaded', async () => {
    await show(<InfoContent page="msa" />, new Error('offline'));
    for (const l of MSA_LINKS) {
      expect(l.url.startsWith('mailto:') || siteOf(l.url)).toBeTruthy();
      await fireEvent.press(await screen.findByLabelText(`Purdue MSA: ${l.label}`));
      expect(open).toHaveBeenLastCalledWith(l.url);
    }
  });
});

describe('Getting here', () => {
  it('gives the address, the entrance and directions, even offline', async () => {
    await show(<InfoContent page="directions" />, new Error('offline'));
    await screen.findByText(MASJID.address);
    expect(screen.getByText('Women\u2019s entrance')).toBeTruthy();
    expect(screen.getByText(MASJID.gettingHere.womensEntrance)).toBeTruthy();
    await press('Get directions');
    await fireEvent.press(screen.getByRole('link', { name: MASJID.address }));
    expect(open.mock.calls).toEqual([[MASJID.gettingHere.mapUrl], [MASJID.gettingHere.mapUrl]]);
  });
});

describe('ways in', () => {
  it('lists only what have something', async () => {
    const { source } = await show(<InfoRows />, publish({ announcements: [news('a')] }));
    await screen.findByText('Announcements');
    expect(source.getContent).toHaveBeenCalled();
    expect(screen.getByText('Give')).toBeTruthy();
    expect(screen.getByText('Sunday School')).toBeTruthy();
    expect(screen.getByText('Purdue MSA')).toBeTruthy();
    for (const none of ['Documents', 'Magazine', 'Our team']) {
      expect(screen.queryByText(none)).toBeNull();
    }
  });

  it('shows the first announcement on Today and a way to the rest', async () => {
    const announcements = [
      news('a'),
      news('b', { important: true, linkUrl: 'https://example.org/x', linkLabel: 'Sign up' }),
      news('later', { from: '2026-12-30' }),
    ];
    await show(<TodayAnnouncements date={TODAY} place="above" />, publish({ announcements }));
    await screen.findByText('News b');
    expect(screen.queryByText('News a')).toBeNull();
    await press('Sign up');
    expect(open).toHaveBeenCalledWith('https://example.org/x');
    await press('See all 2 announcements');
    expect(screen.getByText('News a')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    await press('Show less');
    expect(screen.queryByText('News a')).toBeNull();
  });

  it('cuts a long message short on Today, with a way to read it all', async () => {
    const announcements = [news('a', { body: 'word '.repeat(60) })];
    await show(<TodayAnnouncements date={TODAY} place="below" />, publish({ announcements }));
    expect((await screen.findByText(/^word word/)).props.numberOfLines).toBe(3);
    await press('Read more');
    expect(screen.getByText(/^word word/).props.numberOfLines).toBeUndefined();
  });

  it('opens and closes a row in place', async () => {
    await show(<InfoRows />);
    const row = await screen.findByRole('button', { name: 'Sunday School' });
    expect(row).toBeCollapsed();
    expect(screen.queryByText('Sundays 10:45 AM \u2013 2:00 PM')).toBeNull();
    await fireEvent.press(row);
    expect(row).toBeExpanded();
    await screen.findByText('Sundays 10:45 AM \u2013 2:00 PM');
    await fireEvent.press(row);
    expect(screen.queryByText('Sundays 10:45 AM \u2013 2:00 PM')).toBeNull();
  });

  it('opens what a link asked for, once', async () => {
    await show(
      <>
        <AskedInfo page="msa" />
        <InfoRows except="msa" />
      </>,
    );
    await screen.findByText('Give');
    expect(screen.getByRole('button', { name: 'Purdue MSA' })).toBeExpanded();
    expect(screen.getByLabelText(`Purdue MSA: ${MSA_LINKS[0]!.label}`)).toBeTruthy();
    expect(screen.queryByText('Students')).toBeTruthy();
  });

  it('knows a site only by its real name', () => {
    expect(linkIcon('https://chat.whatsapp.com/x')).toBe('chat');
    expect(linkIcon('https://notwhatsapp.com/x')).toBe('globe');
  });
});

it('throws away a saved copy that isn\u2019t right', () => {
  const query = (data: unknown) => ({
    queryKey: ['content', 1],
    state: { status: 'success', data },
  });
  const saved = {
    clientState: { mutations: [], queries: [query(publish()), query({ links: 1 })] },
  };
  expect(validatePersistedClient(saved as never).clientState.queries).toHaveLength(1);
});

describe('dates as typed', () => {
  it.each([
    ['9/13/2026', '2026-09-13'],
    [' 09-03-2026 ', '2026-09-03'],
    ['2/30/2026', null],
    ['13/1/2026', null],
    ['9/13/26', null],
    ['soon', null],
  ])('%s is %s', (typed, iso) => expect(parseDay(typed)).toBe(iso));
  it('come back as they were', () => expect(parseDay(dayInput('2026-09-03'))).toBe('2026-09-03'));
});

it('explains a last day before the first', () => {
  const { fields, schema } = LISTS.announcements;
  const values = { ...toValues(fields, news('a')), until: '12/1/2026' };
  expect(check(fields, schema, values, { id: 'a', hidden: false })).toEqual({
    errors: { until: 'The last day can\u2019t be before the first.' },
  });
});

describe('leads', () => {
  const versions = Object.fromEntries(
    Object.keys(DEFAULT_CONTENT).map((s) => [s, 0]),
  ) as ContentState['versions'];
  let state: ContentState;
  /** Answers like the contentAdmin function. */
  function server(over: Partial<Content> = {}) {
    state = { content: { ...DEFAULT_CONTENT, ...over }, versions: { ...versions } };
    mockCall.mockImplementation(
      async (
        _: string,
        sent: { action: string; section: Section; version: number; value: never },
      ) => {
        if (sent.action === 'read') return state;
        if (sent.version !== state.versions[sent.section]) {
          throw Object.assign(new Error('x'), { details: { reason: 'changed' } });
        }
        state = {
          content: { ...state.content, [sent.section]: sent.value },
          versions: { ...state.versions, [sent.section]: sent.version + 1 },
        };
        return state;
      },
    );
  }
  const saves = () => mockCall.mock.calls.map(([, s]) => s).filter((s) => s.action === 'save');
  const at = (section: string) => {
    mockParams = { section };
    return show(<ManageInfoScreen />);
  };

  it('adds an announcement once, however often Save is tapped', async () => {
    server();
    await at('announcements');
    await screen.findByText('Nothing here yet.');
    await press('Add an announcement');
    await press('Save');
    expect(screen.getByText('Fill this in.')).toBeTruthy();
    expect(saves()).toHaveLength(0);
    await type('Title', 'Dinner');
    // The second tap comes while the first is still being saved.
    const answer = mockCall.getMockImplementation()!;
    let finish = () => undefined as void;
    const held = new Promise<void>((resolve) => (finish = resolve));
    mockCall.mockImplementation(async (...args) => {
      await held;
      return answer(...args);
    });
    const save = button('Save');
    await fireEvent.press(save);
    await fireEvent.press(save);
    await act(async () => finish());
    await screen.findByText('Saved');
    expect(saves()).toHaveLength(1);
    expect(state.content.announcements).toMatchObject([
      { title: 'Dinner', from: TODAY, until: null, hidden: false },
    ]);
    expect(screen.getByRole('button', { name: 'Dinner' })).toBeTruthy();
  });

  it('says where a link goes and refuses a disguised one', async () => {
    server();
    await at('links');
    await fireEvent.press(await screen.findByRole('button', { name: 'Zakat' }));
    expect(screen.getByText('Goes to zeffy.com')).toBeTruthy();
    await type('Link', 'https://zeffy.com@evil.example/pay');
    expect(screen.queryByText(/^Goes to/)).toBeNull();
    await press('Save');
    expect(screen.getByText(/^Use a full link/)).toBeTruthy();
    await type('Link', 'https://www.example.org/zakat');
    expect(screen.getByText('Goes to example.org')).toBeTruthy();
    await press('Save');
    await screen.findByText('Saved');
    expect(state.content.links[1]).toMatchObject({
      id: 'zakat',
      group: 'give',
      url: 'https://www.example.org/zakat',
    });
  });

  it('hides, moves and removes', async () => {
    server();
    await at('links');
    await fireEvent.press(await screen.findByRole('button', { name: 'Zakat' }));
    await press('Move up');
    await waitFor(() => expect(state.content.links[0]!.id).toBe('zakat'));
    await waitFor(() => expect(button('Move down')).toBeEnabled());
    await fireEvent(screen.getByLabelText('Hide it for now'), 'valueChange', true);
    await press('Save');
    await fireEvent.press(await screen.findByRole('button', { name: 'Zakat, hidden' }));
    await press('Remove');
    await press('Remove');
    await waitFor(() => expect(state.content.links.map((l) => l.id)).not.toContain('zakat'));
    expect(state.content.links).toHaveLength(DEFAULT_CONTENT.links.length - 1);
  });

  it('keeps what was typed when another lead got there first, then saves over the new version', async () => {
    server();
    await at('announcements');
    await screen.findByText('Nothing here yet.');
    await press('Add an announcement');
    await type('Title', 'Mine');
    await act(async () => {
      state = {
        content: { ...state.content, announcements: [news('theirs')] },
        versions: { ...state.versions, announcements: 1 },
      };
    });
    await press('Save');
    await screen.findByText('Another lead changed this first');
    await screen.findByRole('button', { name: 'News theirs' });
    expect(screen.getByLabelText('Title').props.value).toBe('Mine');
    await press('Save');
    await screen.findByText('Saved');
    expect(state.content.announcements.map((a) => a.title)).toEqual(['News theirs', 'Mine']);
  });

  it('saves the school dates as typed', async () => {
    server();
    await at('school');
    await fireEvent.changeText(await screen.findByLabelText('Spring: first class'), '1/10/2027');
    await type('Spring: last class', 'May');
    await press('Save');
    expect(screen.getByText('Write a date like 9/13/2026.')).toBeTruthy();
    await type('Spring: last class', '');
    await press('Save');
    await screen.findByText('Saved');
    expect(state.content.school.spring).toMatchObject({ starts: '2027-01-10', ends: '' });
    expect(state.content.school.fall).toEqual(DEFAULT_CONTENT.school.fall);
  });

  it('turns the team page on only when asked', async () => {
    server({ team: { hidden: true, people: [person('p1', 'Amina Example')] } });
    await at('team');
    const toggle = await screen.findByLabelText('Show the team page');
    await fireEvent(toggle, 'valueChange', true);
    await waitFor(() => expect(state.content.team.hidden).toBe(false));
    expect(state.content.team.people).toHaveLength(1);
  });

  it('shows others nothing', async () => {
    mockCall.mockRejectedValue(Object.assign(new Error('x'), { details: { reason: 'not-lead' } }));
    await at('links');
    await screen.findByText('Only leads can open this page.');
    expect(screen.queryByText('Zakat')).toBeNull();
  });
});
