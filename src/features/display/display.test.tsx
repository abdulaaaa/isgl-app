import { act, render, screen } from '@testing-library/react-native';

import type { PublicEvent } from '../../../shared/services';
import { fakeSource, wrapper } from '../../data/testUtils';
import DisplayScreen from './DisplayScreen';
import { perPage, upcoming } from './upcoming';

const event = (id: string, date: string, start = '18:00', end = '20:00'): PublicEvent => ({
  id,
  title: `Event ${id}`,
  organization: '',
  place: 'Kitchen',
  date,
  start,
  end,
});
// 1:00 PM in Indiana.
const NOW = new Date('2026-12-23T18:00:00Z');

describe('upcoming', () => {
  it('drops what is over and says what is on now', () => {
    const list = [
      event('yesterday', '2026-12-22'),
      event('over', '2026-12-23', '10:00', '13:00'),
      event('on', '2026-12-23', '12:30', '14:00'),
      event('tonight', '2026-12-23'),
      event('later', '2027-01-02'),
    ];
    expect(upcoming(list, NOW).map((e) => [e.id, e.state])).toEqual([
      ['on', 'now'],
      ['tonight', 'today'],
      ['later', 'later'],
    ]);
  });

  it('always fits at least one', () => {
    expect(perPage(500, 148)).toBe(3);
    expect(perPage(50, 148)).toBe(1);
  });
});

async function show(getEvents: () => Promise<PublicEvent[]>, now = NOW) {
  const { W } = wrapper({ ...fakeSource({}), getEvents });
  const view = await render(<DisplayScreen now={now} />, { wrapper: W });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
  return view;
}

it('shows the events and turns the page by itself', async () => {
  const events = Array.from({ length: 30 }, (_, i) => event(`n${i}`, '2027-01-05'));
  const view = await show(async () => events);
  const first = screen.getAllByTestId('display-event').length;
  expect(first).toBeLessThan(30);
  const page = () => screen.getByText(/^\d+ of \d+$/).props.children;
  const before = page();
  await view.rerender(<DisplayScreen now={new Date(NOW.getTime() + 12_000)} />);
  expect(page()).not.toBe(before);
});

it('says so when there are none', async () => {
  await show(async () => []);
  expect(screen.getByText('No upcoming events')).toBeTruthy();
});
